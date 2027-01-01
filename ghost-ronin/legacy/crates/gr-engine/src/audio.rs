//! Zero-dependency procedural audio: synthesizes WAV clips into a cache dir and
//! plays them with the OS player (afplay on macOS, aplay/paplay/ffplay on Linux).
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::mpsc::{channel, Sender};
use std::thread;

const SR: u32 = 22050;

fn cache_dir() -> PathBuf {
    let mut d = std::env::temp_dir();
    d.push("ghost-ronin-audio");
    let _ = std::fs::create_dir_all(&d);
    d
}

fn write_wav(path: &PathBuf, samples: &[f32]) {
    let mut f = match std::fs::File::create(path) { Ok(f) => f, Err(_) => return };
    let data_len = (samples.len() * 2) as u32;
    let mut hdr: Vec<u8> = Vec::with_capacity(44);
    hdr.extend_from_slice(b"RIFF");
    hdr.extend_from_slice(&(36 + data_len).to_le_bytes());
    hdr.extend_from_slice(b"WAVEfmt ");
    hdr.extend_from_slice(&16u32.to_le_bytes());
    hdr.extend_from_slice(&1u16.to_le_bytes()); // PCM
    hdr.extend_from_slice(&1u16.to_le_bytes()); // mono
    hdr.extend_from_slice(&SR.to_le_bytes());
    hdr.extend_from_slice(&(SR * 2).to_le_bytes());
    hdr.extend_from_slice(&2u16.to_le_bytes());
    hdr.extend_from_slice(&16u16.to_le_bytes());
    hdr.extend_from_slice(b"data");
    hdr.extend_from_slice(&data_len.to_le_bytes());
    let _ = f.write_all(&hdr);
    let mut body = Vec::with_capacity(samples.len() * 2);
    for s in samples {
        let v = (s.clamp(-1.0, 1.0) * 32000.0) as i16;
        body.extend_from_slice(&v.to_le_bytes());
    }
    let _ = f.write_all(&body);
}

struct Rng(u32);
impl Rng {
    fn new(seed: u32) -> Self { Rng(seed.max(1)) }
    fn next(&mut self) -> f32 {
        self.0 ^= self.0 << 13; self.0 ^= self.0 >> 17; self.0 ^= self.0 << 5;
        (self.0 as f32 / u32::MAX as f32) * 2.0 - 1.0
    }
}

fn env(i: usize, n: usize, attack: f32, decay: f32) -> f32 {
    let t = i as f32 / SR as f32;
    let a = (t / attack.max(0.0001)).min(1.0);
    a * (-t * decay).exp()
}

/// Karplus-Strong plucked string (koto-like).
fn pluck(freq: f32, dur: f32, damp: f32, seed: u32) -> Vec<f32> {
    let n = (dur * SR as f32) as usize;
    let period = (SR as f32 / freq).max(2.0) as usize;
    let mut buf = vec![0.0f32; period];
    let mut rng = Rng::new(seed);
    for b in buf.iter_mut() { *b = rng.next(); }
    let mut out = vec![0.0f32; n];
    let mut idx = 0usize;
    for o in out.iter_mut() {
        let cur = buf[idx];
        let nxt = buf[(idx + 1) % period];
        *o = cur * 0.7;
        buf[idx] = (cur + nxt) * 0.5 * damp;
        idx = (idx + 1) % period;
    }
    out
}

fn mix(dst: &mut Vec<f32>, src: &[f32], at: f32, gain: f32) {
    let start = (at * SR as f32) as usize;
    for (i, s) in src.iter().enumerate() {
        if start + i >= dst.len() { break; }
        dst[start + i] += s * gain;
    }
}

fn note(semi: f32, base: f32) -> f32 { base * 2f32.powf(semi / 12.0) }

/// Hirajoshi scale (D): D Eb G A Bb -> semitone offsets from D.
const HIRAJOSHI: [f32; 5] = [0.0, 1.0, 5.0, 7.0, 8.0];

fn koto_score(seed: u32, bars: usize, tempo: f32, base: f32, drone_gain: f32) -> Vec<f32> {
    let beat = 60.0 / tempo;
    let total = beat * 4.0 * bars as f32 + 2.0;
    let mut out = vec![0.0f32; (total * SR as f32) as usize];
    let mut rng = Rng::new(seed);
    // low drone
    let n = out.len();
    for i in 0..n {
        let t = i as f32 / SR as f32;
        let d = (t * base * 0.5 * std::f32::consts::TAU).sin() * 0.5
            + (t * base * 0.25 * std::f32::consts::TAU).sin() * 0.5;
        out[i] += d * drone_gain * (0.6 + 0.4 * (t * 0.25).sin());
    }
    // sparse plucked phrases
    for bar in 0..bars {
        let t0 = bar as f32 * 4.0 * beat;
        let count = 2 + (rng.next().abs() * 3.0) as usize;
        for k in 0..count {
            let deg = (rng.next().abs() * 5.0) as usize % 5;
            let oct = if rng.next() > 0.6 { 12.0 } else { 0.0 };
            let f = note(HIRAJOSHI[deg] + oct, base);
            let dur = 1.6 + rng.next().abs() * 1.4;
            let p = pluck(f, dur, 0.996, (bar as u32) * 31 + k as u32 + seed);
            let at = t0 + k as f32 * beat * (1.0 + rng.next().abs() * 0.5);
            mix(&mut out, &p, at, 0.22);
        }
        if bar % 4 == 0 {
            // distant taiko
            let mut taiko = vec![0.0f32; (0.5 * SR as f32) as usize];
            let mut r2 = Rng::new(seed + bar as u32);
            let mut phase = 0.0f32;
            for (i, s) in taiko.iter_mut().enumerate() {
                let t = i as f32 / SR as f32;
                phase += std::f32::consts::TAU * (70.0 * (-t * 6.0).exp() + 45.0) / SR as f32;
                *s = (phase.sin() * 0.8 + r2.next() * 0.15) * (-t * 9.0).exp();
            }
            mix(&mut out, &taiko, t0, 0.30);
            mix(&mut out, &taiko, t0 + beat * 2.5, 0.18);
        }
    }
    // soft fade in/out for a seamless loop
    let fade = (SR as f32 * 0.8) as usize;
    for i in 0..fade.min(out.len()) {
        let g = i as f32 / fade as f32;
        out[i] *= g;
        let j = out.len() - 1 - i;
        out[j] *= g;
    }
    out
}

fn sfx_slash(seed: u32, pitch: f32) -> Vec<f32> {
    let n = (0.28 * SR as f32) as usize;
    let mut out = vec![0.0f32; n];
    let mut rng = Rng::new(seed);
    let mut lp = 0.0f32;
    for (i, s) in out.iter_mut().enumerate() {
        let t = i as f32 / SR as f32;
        let noise = rng.next();
        lp += (noise - lp) * (0.35 + 0.4 * (-t * 10.0).exp());
        let sweep = (t * (900.0 * pitch * (1.0 - t * 3.0).max(0.1)) * std::f32::consts::TAU).sin();
        *s = (lp * 0.6 + sweep * 0.25) * env(i, n, 0.005, 11.0);
    }
    out
}
fn sfx_hit() -> Vec<f32> {
    let n = (0.30 * SR as f32) as usize;
    let mut out = vec![0.0f32; n];
    let mut rng = Rng::new(7);
    for (i, s) in out.iter_mut().enumerate() {
        let t = i as f32 / SR as f32;
        let f = 120.0 * (-t * 12.0).exp() + 50.0;
        let thud = (t * f * std::f32::consts::TAU).sin();
        *s = (thud * 0.8 + rng.next() * 0.25 * (-t * 30.0).exp()) * env(i, n, 0.002, 12.0);
    }
    out
}
fn sfx_parry() -> Vec<f32> {
    let n = (0.45 * SR as f32) as usize;
    let mut out = vec![0.0f32; n];
    let mut rng = Rng::new(21);
    for (i, s) in out.iter_mut().enumerate() {
        let t = i as f32 / SR as f32;
        let ring = (t * 2400.0 * std::f32::consts::TAU).sin() * 0.3
            + (t * 3170.0 * std::f32::consts::TAU).sin() * 0.2
            + (t * 4210.0 * std::f32::consts::TAU).sin() * 0.12;
        *s = (ring + rng.next() * 0.3 * (-t * 60.0).exp()) * env(i, n, 0.002, 8.0);
    }
    out
}
fn sfx_whoosh() -> Vec<f32> {
    let n = (0.32 * SR as f32) as usize;
    let mut out = vec![0.0f32; n];
    let mut rng = Rng::new(99);
    let mut lp = 0.0f32;
    for (i, s) in out.iter_mut().enumerate() {
        let t = i as f32 / SR as f32;
        let cutoff = 0.05 + 0.25 * (t * 3.0).sin().abs();
        lp += (rng.next() - lp) * cutoff;
        *s = lp * env(i, n, 0.05, 9.0) * 1.4;
    }
    out
}
fn sfx_ui(freq: f32, dur: f32) -> Vec<f32> {
    let n = (dur * SR as f32) as usize;
    let mut out = vec![0.0f32; n];
    for (i, s) in out.iter_mut().enumerate() {
        let t = i as f32 / SR as f32;
        *s = (t * freq * std::f32::consts::TAU).sin() * env(i, n, 0.004, 14.0) * 0.5;
    }
    out
}
fn sfx_ghost() -> Vec<f32> {
    let n = (1.1 * SR as f32) as usize;
    let mut out = vec![0.0f32; n];
    let mut rng = Rng::new(404);
    for (i, s) in out.iter_mut().enumerate() {
        let t = i as f32 / SR as f32;
        let f = 220.0 + 180.0 * (t * 3.0).sin();
        let trem = 0.5 + 0.5 * (t * 18.0).sin();
        *s = ((t * f * std::f32::consts::TAU).sin() * 0.3 + (t * f * 1.5 * std::f32::consts::TAU).sin() * 0.15
            + rng.next() * 0.05) * trem * env(i, n, 0.15, 3.2);
    }
    out
}
fn sfx_boom() -> Vec<f32> {
    let n = (0.9 * SR as f32) as usize;
    let mut out = vec![0.0f32; n];
    let mut rng = Rng::new(5);
    for (i, s) in out.iter_mut().enumerate() {
        let t = i as f32 / SR as f32;
        let f = 60.0 * (-t * 3.0).exp() + 30.0;
        *s = ((t * f * std::f32::consts::TAU).sin() * 0.9 + rng.next() * 0.2 * (-t * 8.0).exp()) * env(i, n, 0.004, 4.5);
    }
    out
}

pub fn generate_all() {
    let d = cache_dir();
    let exists = |n: &str| d.join(format!("{n}.wav")).exists();
    if exists("music_fields") { return; }
    let tracks: Vec<(&str, Vec<f32>)> = vec![
        ("music_fields", koto_score(11, 6, 56.0, 146.83, 0.05)),
        ("music_village", koto_score(23, 8, 50.0, 130.81, 0.07)),
        ("music_marsh", koto_score(37, 8, 46.0, 164.81, 0.09)),
        ("music_castle", koto_score(51, 8, 62.0, 110.0, 0.08)),
        ("music_duel", koto_score(67, 6, 84.0, 123.47, 0.06)),
        ("music_title", koto_score(3, 8, 52.0, 138.59, 0.07)),
        ("sfx_slash", sfx_slash(1, 1.0)),
        ("sfx_slash2", sfx_slash(2, 1.25)),
        ("sfx_hit", sfx_hit()),
        ("sfx_parry", sfx_parry()),
        ("sfx_dodge", sfx_whoosh()),
        ("sfx_ui_move", sfx_ui(660.0, 0.06)),
        ("sfx_ui_select", sfx_ui(880.0, 0.14)),
        ("sfx_ghost", sfx_ghost()),
        ("sfx_boom", sfx_boom()),
        ("sfx_talk", sfx_ui(440.0, 0.08)),
        ("sfx_pickup", sfx_ui(1320.0, 0.2)),
    ];
    for (name, samples) in tracks {
        write_wav(&d.join(format!("{name}.wav")), &samples);
    }
}

fn player_cmd(path: &PathBuf) -> Option<Command> {
    let candidates: &[(&str, &[&str])] = if cfg!(target_os = "macos") {
        &[("afplay", &[])]
    } else {
        &[("paplay", &[]), ("aplay", &["-q"]), ("ffplay", &["-nodisp", "-autoexit", "-loglevel", "quiet"])]
    };
    for (bin, args) in candidates {
        if Command::new(bin).arg("--version").stdout(Stdio::null()).stderr(Stdio::null()).status().is_ok()
            || which(bin)
        {
            let mut c = Command::new(bin);
            c.args(*args).arg(path).stdout(Stdio::null()).stderr(Stdio::null()).stdin(Stdio::null());
            return Some(c);
        }
    }
    None
}

fn which(bin: &str) -> bool {
    if let Ok(path) = std::env::var("PATH") {
        for p in path.split(':') {
            if std::path::Path::new(p).join(bin).exists() { return true; }
        }
    }
    false
}

pub struct Audio {
    tx: Sender<Cmd>,
    pub enabled: bool,
}

enum Cmd { Sfx(String), Music(String), StopMusic }

impl Audio {
    pub fn start(enabled: bool) -> Self {
        generate_all();
        let (tx, rx) = channel::<Cmd>();
        thread::spawn(move || {
            let mut current = String::new();
            loop {
                match rx.recv_timeout(std::time::Duration::from_millis(120)) {
                    Ok(Cmd::Sfx(n)) => {
                        if let Some(mut c) = player_cmd(&cache_dir().join(format!("{n}.wav"))) { let _ = c.spawn(); }
                    }
                    Ok(Cmd::Music(n)) => { current = n; }
                    Ok(Cmd::StopMusic) => { current.clear(); }
                    Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
                    Err(_) => break,
                }
                if !current.is_empty() && !enabled_bool() {
                    let p = cache_dir().join(format!("{current}.wav"));
                    if let Some(mut c) = player_cmd(&p) {
                        if let Ok(mut child) = c.spawn() { let _ = child.wait(); }
                    }
                }
            }
        });
        Self { tx, enabled }
    }
    pub fn sfx(&self, name: &str) { if self.enabled { let _ = self.tx.send(Cmd::Sfx(name.to_string())); } }
    pub fn music(&self, name: &str) { if self.enabled { let _ = self.tx.send(Cmd::Music(name.to_string())); } }
    pub fn stop_music(&self) { let _ = self.tx.send(Cmd::StopMusic); }
}

// Audio stays enabled in the mixer thread; the Audio handle gates sfx sends.
fn enabled_bool() -> bool { true }
