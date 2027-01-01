//! Game loop, state machine, combat AI, rendering and UI.
use std::time::{Duration, Instant};

use gr_engine::anim::{draw_sprite, Animator, SpriteSheet};
use gr_engine::audio::Audio;
use gr_engine::color::Rgb;
use gr_engine::grid::Grid;
use gr_engine::input::{Action, Gamepad, InputState};
use gr_engine::light::{DynLightBuf, GiField, Light};
use gr_engine::term::{sleep_ms, Term};
use gr_engine::world::{TileKind, World};

use crate::actor::*;
use crate::content::{self, Choice, Line};
use crate::levels::{self, EnemyKind, Level};
use crate::sprites;

const HUD_ROWS: usize = 3;
const FRAME_MS: u64 = 33;
const NUM_LEVELS: usize = 5;

fn c(h: u32) -> Rgb { Rgb::from_hex(h) }

#[derive(Clone)]
struct Script {
    lines: Vec<(String, String)>,
    idx: usize,
    ch: f32,
    then: Then,
}

#[derive(Clone, Copy, PartialEq)]
enum Then { Play, Card(usize), Choice(usize), Ending, Title }

enum Mode {
    Title { t: f32, sel: usize },
    Card { t: f32, level: usize },
    Script(Script),
    Play,
    Pause { sel: usize },
    Choice { level: usize, sel: usize },
    Ending { t: f32 },
    Dead { t: f32 },
}

struct Particle { x: f32, y: f32, vx: f32, vy: f32, life: f32, max: f32, ch: char, col: Rgb }
struct FloatText { x: f32, y: f32, text: String, col: Rgb, life: f32 }
struct Proj { x: f32, y: f32, vx: f32, vy: f32, life: f32, dmg: i32, team: Team, ch: char, col: Rgb }

pub struct Game {
    term: Term,
    grid: Grid,
    input: InputState,
    pad: Gamepad,
    audio: Audio,
    sheets: Vec<SpriteSheet>,

    mode: Mode,
    time: f32,
    honor: i32,
    mercy: i32,
    level_idx: usize,
    world: World,
    gi: GiField,
    dl: DynLightBuf,
    level: Option<Level>,
    actors: Vec<Actor>,
    particles: Vec<Particle>,
    floats: Vec<FloatText>,
    projs: Vec<Proj>,

    // player state
    resolve: f32,
    combo: u32,
    combo_t: f32,
    atk_step: u32,
    atk_t: f32,
    atk_dur: f32,
    dodge_cd: f32,
    iframe: f32,
    hitstop: f32,
    spirit: bool,
    shake: f32,
    lights_flicker: Vec<f32>,
    intro_done: bool,
    outro_started: bool,
    boss_dead: bool,
    vw: usize,
    vh: usize,
    cam: (i32, i32),
    started: bool,
    show_fps: bool,
    fps_acc: f32,
    fps_n: u32,
    fps_shown: f32,
}

impl Game {
    pub fn run() -> i32 {
        let term = match Term::enter() { Some(t) => t, None => { eprintln!("ghost-ronin needs an interactive terminal (TTY)."); return 1; } };
        let (w, h) = (term.w, term.h);
        let sheets = vec![
            sprites::player(), sprites::bandit(), sprites::spearman(), sprites::archer(),
            sprites::oni(), sprites::duelist(), sprites::maiden(), sprites::wisp(),
        ];
        let audio = Audio::start(std::env::var("GR_NO_AUDIO").is_err());
        let mut g = Game {
            term, grid: Grid::new(w, h), input: InputState::default(), pad: Gamepad::open(), audio, sheets,
            mode: Mode::Title { t: 0.0, sel: 0 }, time: 0.0, honor: 50, mercy: 50, level_idx: 0,
            world: World::new(1, 1, levels::floor()), gi: GiField { w: 1, h: 1, ambient: vec![Rgb::black()] },
            dl: DynLightBuf::new(1, 1), level: None, actors: vec![], particles: vec![], floats: vec![], projs: vec![],
            resolve: 40.0, combo: 0, combo_t: 0.0, atk_step: 0, atk_t: 0.0, atk_dur: 0.0, dodge_cd: 0.0,
            iframe: 0.0, hitstop: 0.0, spirit: false, shake: 0.0, lights_flicker: vec![], intro_done: false,
            outro_started: false, boss_dead: false, vw: w, vh: h.saturating_sub(HUD_ROWS), cam: (0, 0),
            started: false, show_fps: std::env::var("GR_FPS").is_ok(), fps_acc: 0.0, fps_n: 0, fps_shown: 0.0,
        };
        g.audio.music("music_title");
        g.main_loop();
        0
    }

    fn main_loop(&mut self) {
        let mut last = Instant::now();
        while !self.input.quit {
            let frame_start = Instant::now();
            let dt = (frame_start.duration_since(last).as_secs_f32()).min(0.1);
            last = frame_start;
            self.frame(dt);
            let spent = frame_start.elapsed().as_millis() as u64;
            if spent < FRAME_MS { sleep_ms(FRAME_MS - spent); }
        }
        self.audio.stop_music();
        self.term.restore();
    }

    fn frame(&mut self, dt: f32) {
        if self.term.resize_check() {
            self.grid.resize(self.term.w, self.term.h);
        }
        self.input.begin_frame();
        let mut buf = Vec::new();
        self.term.read_input(&mut buf);
        if !buf.is_empty() { self.input.feed_bytes(&buf); }
        self.pad.poll(&mut self.input);
        self.input.tick(dt);
        self.time += dt;
        self.fps_acc += dt; self.fps_n += 1;
        if self.fps_acc >= 0.5 { self.fps_shown = self.fps_n as f32 / self.fps_acc; self.fps_acc = 0.0; self.fps_n = 0; }

        let tf0 = Instant::now();
        match std::mem::replace(&mut self.mode, Mode::Play) {
            Mode::Title { t, sel } => self.tick_title(dt, t, sel),
            Mode::Card { t, level } => self.tick_card(dt, t, level),
            Mode::Script(s) => self.tick_script(dt, s),
            Mode::Play => self.tick_play(dt),
            Mode::Pause { sel } => self.tick_pause(sel),
            Mode::Choice { level, sel } => self.tick_choice(level, sel),
            Mode::Ending { t } => self.tick_ending(dt, t),
            Mode::Dead { t } => self.tick_dead(dt, t),
        }
        if self.input.quit { return; }
        let tf1 = Instant::now();
        if std::env::var("GR_PROFILE").is_ok() {
            use std::io::Write;
            if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open("/tmp/gr_prof.txt") {
                let _ = writeln!(f, "tick_us={}", (tf1 - tf0).as_micros());
            }
        }
        let t1 = Instant::now();
        let out = self.grid.flush().to_string();
        let t2 = Instant::now();
        self.term.write_raw(&out);
        let t3 = Instant::now();
        if std::env::var("GR_PROFILE").is_ok() {
            use std::io::Write;
            if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open("/tmp/gr_prof.txt") {
                let _ = writeln!(f, "{} bytes flush_us={} write_us={}", out.len(), (t2 - t1).as_micros(), (t3 - t2).as_micros());
            }
        }
    }

    // ---------------------------------------------------------------- input helpers

    fn confirm(&self) -> bool {
        self.input.hit(Action::Interact) || self.input.hit(Action::Confirm) || self.input.hit(Action::Light)
    }
    fn up(&self) -> bool { self.input.hit(Action::Up) || self.input.hit(Action::MenuUp) || self.input.hit(Action::Left) }
    fn down(&self) -> bool { self.input.hit(Action::Down) || self.input.hit(Action::MenuDown) || self.input.hit(Action::Right) }

    // ---------------------------------------------------------------- title

    fn tick_title(&mut self, dt: f32, t: f32, sel: usize) {
        let mut sel = sel;
        let has_save = self.save_exists();
        let items: Vec<&str> = if has_save { vec!["BEGIN THE GHOST'S ROAD", "CONTINUE THE ROAD", "QUIT"] } else { vec!["BEGIN THE GHOST'S ROAD", "QUIT"] };
        if self.up() || self.down() {
            sel = if self.down() { (sel + 1) % items.len() } else { (sel + items.len() - 1) % items.len() };
            self.audio.sfx("sfx_ui_move");
        }
        if self.confirm() {
            self.audio.sfx("sfx_ui_select");
            match items[sel] {
                "BEGIN THE GHOST'S ROAD" => {
                    self.honor = 50; self.mercy = 50; self.level_idx = 0;
                    self.mode = Mode::Script(Script { lines: to_lines(content::PROLOGUE), idx: 0, ch: 0.0, then: Then::Card(0) });
                }
                "CONTINUE THE ROAD" => {
                    if let Some((lvl, h, m)) = load_save() {
                        self.level_idx = lvl.min(NUM_LEVELS - 1); self.honor = h; self.mercy = m;
                        self.mode = Mode::Script(Script { lines: to_lines(content::PROLOGUE), idx: 0, ch: 0.0, then: Then::Card(self.level_idx) });
                    }
                }
                _ => { self.input.quit = true; self.mode = Mode::Title { t, sel }; return; }
            }
            return;
        }
        self.render_title(t, sel, &items);
        self.mode = Mode::Title { t: t + dt, sel };
    }

    // ---------------------------------------------------------------- level card

    fn tick_card(&mut self, dt: f32, t: f32, level: usize) {
        if t > 0.6 && (self.confirm() || t > 4.2) {
            self.start_level(level);
            return;
        }
        self.render_card(t.max(0.01), level);
        self.mode = Mode::Card { t: t + dt, level };
    }

    fn start_level(&mut self, idx: usize) {
        let mut lvl = levels::build(idx);
        self.gi = GiField::bake(&lvl.world, lvl.moon, 14);
        self.world = std::mem::replace(&mut lvl.world, World::new(1, 1, levels::floor()));
        self.dl = DynLightBuf::new(1, 1);
        self.actors.clear();
        let mut rng = 0x1234_5678u32.wrapping_add(idx as u32 * 77);
        let mut p = Actor::from_kind(Kind::Player, lvl.spawn.0, lvl.spawn.1, 1);
        p.facing = 1;
        self.actors.push(p);
        let boss_name = match idx { 1 => "JUBEI, THE BLADE-BROKEN", 2 => "THE MARSH ONI", 3 => "ONI GENERAL GORŌ", _ => "LORD KUROGANE" };
        for s in &lvl.enemies {
            rng = rng.wrapping_mul(1664525).wrapping_add(1013904223);
            let mut a = Actor::from_enemy(s.kind, s.x, s.y, rng);
            if a.kind == Kind::Duelist { a.name = boss_name; }
            if a.kind == Kind::Oni && idx == 3 { a.name = "ONI GENERAL GORŌ"; }
            self.actors.push(a);
        }
        self.lights_flicker = vec![self.time; lvl.lamps.len()];
        self.level_idx = idx;
        self.level = Some(lvl);
        self.particles.clear(); self.floats.clear(); self.projs.clear();
        self.resolve = 40.0; self.combo = 0; self.combo_t = 0.0; self.atk_t = 0.0; self.iframe = 0.0;
        self.outro_started = false; self.boss_dead = false; self.spirit = false;
        let intro = to_lines(content::LEVELS[idx].intro);
        self.audio.music(content::LEVELS[idx].music);
        self.mode = Mode::Script(Script { lines: intro, idx: 0, ch: 0.0, then: Then::Play });
    }

    // ---------------------------------------------------------------- scripts / dialogue

    fn tick_script(&mut self, dt: f32, mut s: Script) {
        let total: usize = s.lines.get(s.idx).map(|(_, t)| t.chars().count()).unwrap_or(0);
        s.ch += dt * 46.0;
        let done = s.ch >= total as f32;
        if self.confirm() {
            if !done { s.ch = total as f32; }
            else {
                s.idx += 1; s.ch = 0.0;
                self.audio.sfx("sfx_talk");
                if s.idx >= s.lines.len() {
                    match s.then {
                        Then::Play => { self.mode = Mode::Play; self.intro_done = true; }
                        Then::Card(n) => { self.mode = Mode::Card { t: 0.0, level: n }; }
                        Then::Choice(l) => { self.mode = Mode::Choice { level: l, sel: 0 }; }
                        Then::Ending => { self.mode = Mode::Ending { t: 0.0 }; self.audio.music("music_title"); }
                        Then::Title => { self.mode = Mode::Title { t: 0.0, sel: 0 }; }
                    }
                    return;
                }
            }
        }
        // render scene behind then dialogue box
        self.render_play_scene();
        self.render_dialogue(&s, done);
        self.mode = Mode::Script(s);
    }

    fn tick_choice(&mut self, level: usize, sel: usize) {
        let chs = content::LEVELS[level].choices;
        let mut sel = sel;
        if self.up() && sel > 0 { sel -= 1; self.audio.sfx("sfx_ui_move"); }
        if self.down() && sel + 1 < chs.len() { sel += 1; self.audio.sfx("sfx_ui_move"); }
        if self.confirm() {
            let ch = &chs[sel];
            self.honor = (self.honor + ch.honor).clamp(0, 100);
            self.mercy = (self.mercy + ch.mercy).clamp(0, 100);
            self.audio.sfx("sfx_ghost");
            let reply = vec![(String::from(if ch.honor + ch.mercy >= 0 { "KAZE" } else { "KAZE" }), String::from(ch.reply))];
            let then = if level + 1 < NUM_LEVELS { Then::Card(level + 1) } else { Then::Ending };
            save_game(level, self.honor, self.mercy);
            self.mode = Mode::Script(Script { lines: reply, idx: 0, ch: 0.0, then });
            return;
        }
        self.render_play_scene();
        self.render_choice(level, sel);
        self.mode = Mode::Choice { level, sel };
    }

    fn tick_ending(&mut self, dt: f32, t: f32) {
        if t > 2.0 && self.confirm() { self.mode = Mode::Title { t: 0.0, sel: 0 }; return; }
        self.render_ending(t);
        self.mode = Mode::Ending { t: t + dt };
    }

    fn tick_dead(&mut self, dt: f32, t: f32) {
        if t > 1.0 && self.confirm() {
            self.start_level(self.level_idx);
            return;
        }
        self.render_play_scene();
        self.render_dead(t);
        self.mode = Mode::Dead { t: t + dt };
    }

    fn tick_pause(&mut self, sel: usize) {
        let items = ["RESUME", "RESTART THIS CHAPTER", "QUIT TO TITLE"];
        let mut sel = sel % items.len();
        if self.up() { sel = (sel + items.len() - 1) % items.len(); }
        if self.down() { sel = (sel + 1) % items.len(); }
        if self.input.hit(Action::Pause) || self.input.hit(Action::Back) { self.mode = Mode::Play; return; }
        if self.confirm() {
            match sel {
                0 => { self.mode = Mode::Play; return; }
                1 => { self.start_level(self.level_idx); return; }
                _ => { self.mode = Mode::Title { t: 0.0, sel: 0 }; return; }
            }
        }
        self.render_play_scene();
        self.render_pause(sel, &items);
        self.mode = Mode::Pause { sel };
    }

    // ---------------------------------------------------------------- play

    fn tick_play(&mut self, dt: f32) {
        if self.input.hit(Action::Pause) {
            self.mode = Mode::Pause { sel: 0 };
            return;
        }
        let dt = if self.hitstop > 0.0 { self.hitstop -= dt; dt * 0.05 } else { dt };
        let slow = if self.spirit { 0.55 } else { 1.0 };
        let sdt = dt * slow;

        // ---- player intents
        let (ax, ay) = self.input.axis();
        let pl = 0usize;
        let pstate = self.actors[pl].state;
        let busy = matches!(pstate, AState::Attack | AState::Heavy | AState::Dodge | AState::Stagger);
        self.spirit = self.input.down(Action::Spirit) && self.resolve > 1.0;

        self.dodge_cd = (self.dodge_cd - sdt).max(0.0);
        self.iframe = (self.iframe - sdt).max(0.0);
        self.combo_t = (self.combo_t - dt).max(0.0);
        if self.combo_t <= 0.0 { self.combo = 0; self.atk_step = 0; }

        if self.input.hit(Action::Dodge) && self.dodge_cd <= 0.0 && !matches!(pstate, AState::Dodge) {
            let (mut dx, mut dy) = (ax, ay);
            if dx == 0.0 && dy == 0.0 { dx = self.actors[pl].facing as f32; }
            let len = (dx * dx + dy * dy).sqrt().max(0.001);
            let a = &mut self.actors[pl];
            a.state = AState::Dodge; a.state_t = 0.0; a.anim.force("dodge"); a.hit_done = false;
            a.kx = dx / len * 13.0; a.ky = dy / len * 13.0;
            self.iframe = 0.26; self.dodge_cd = 0.42;
            self.audio.sfx("sfx_dodge");
            let (ax0, ay0) = (self.actors[pl].x, self.actors[pl].y);
            for _ in 0..6 { self.spawn_particles(ax0, ay0, 0x7FD8E8, 2); }
        } else if self.input.hit(Action::Light) && !busy {
            let step = if self.atk_step >= 3 { 0 } else { self.atk_step };
            let clip = ["atk1", "atk2", "atk3"][step as usize % 3];
            let a = &mut self.actors[pl];
            a.state = AState::Attack; a.state_t = 0.0; a.anim.force(clip); a.hit_done = false;
            self.atk_step = (step + 1) % 3; self.atk_t = 0.0; self.atk_dur = 0.30;
            self.combo += 1; self.combo_t = 1.0;
            if ax != 0.0 { a.facing = if ax > 0.0 { 1 } else { -1 }; }
            self.audio.sfx(if step % 2 == 0 { "sfx_slash" } else { "sfx_slash2" });
        } else if self.input.hit(Action::Heavy) && !busy {
            let a = &mut self.actors[pl];
            a.state = AState::Heavy; a.state_t = 0.0; a.anim.force("heavy"); a.hit_done = false;
            self.atk_t = 0.0; self.atk_dur = 0.50;
            if ax != 0.0 { a.facing = if ax > 0.0 { 1 } else { -1 }; }
            self.audio.sfx("sfx_slash2");
        } else if self.input.hit(Action::Guard) && !busy {
            let a = &mut self.actors[pl];
            a.state = AState::Guard; a.state_t = 0.0; a.anim.force("guard");
            self.audio.sfx("sfx_ui_move");
        } else if matches!(pstate, AState::Guard) && !self.input.down(Action::Guard) {
            self.actors[pl].state = AState::Idle;
        }

        // player movement
        {
            let a = &mut self.actors[pl];
            a.state_t += sdt;
            if matches!(a.state, AState::Attack | AState::Heavy) {
                a.state_t += 0.0;
                if a.state_t > self.atk_dur { a.state = AState::Idle; }
            } else if matches!(a.state, AState::Dodge) {
                if a.state_t > 0.24 { a.state = AState::Idle; }
            } else if matches!(a.state, AState::Idle) {
                let moving = ax != 0.0 || ay != 0.0;
                if moving {
                    let len = (ax * ax + ay * ay).sqrt();
                    let sp = a.speed * sdt / len;
                    let nx = a.x + ax * sp;
                    let ny = a.y + ay * sp;
                    move_actor(&self.world, a, nx, ny, 0.32);
                    if ax != 0.0 { a.facing = if ax > 0.0 { 1 } else { -1 }; }
                    a.anim.play("walk");
                } else {
                    a.anim.play("idle");
                }
            }
            if self.spirit && a.state == AState::Idle { a.anim.play("spirit"); }
            a.anim.update(sdt, &self.sheets[a.sheet]);
        }

        // resolve for spirit sight
        if self.spirit { self.resolve = (self.resolve - 16.0 * dt).max(0.0); }
        else { self.resolve = (self.resolve + 2.5 * dt).min(100.0); }

        // player strike resolution: on the "hit frame" of the swing
        {
            let (px, py, facing, state, anim_frame, hit_done) = {
                let a = &self.actors[pl];
                (a.x, a.y, a.facing, a.state, a.anim.frame, a.hit_done)
            };
            let strike_frame = match state { AState::Attack => anim_frame >= 2, AState::Heavy => anim_frame >= 2, _ => false };
            if strike_frame && !hit_done {
                let (range, dmg, heavy) = if state == AState::Heavy { (3.2, 30, true) } else { (2.6, 14 + self.combo.min(6) as i32, false) };
                self.actors[pl].hit_done = true;
                let mut hits = 0;
                for i in 1..self.actors.len() {
                    let t = &self.actors[i];
                    if !t.alive || !matches!(t.team, Team::Enemy | Team::Neutral) { continue; }
                    if t.kind == Kind::Maiden || t.kind == Kind::Wisp { continue; }
                    let dx = t.x - px; let dy = t.y - py;
                    if dx.abs() > range || dy.abs() > 1.35 { continue; }
                    if dx * (facing as f32) < -0.6 { continue; }
                    let d = (dx * dx + dy * dy * 0.35).sqrt();
                    if d > range { continue; }
                    hits += 1;
                    if t.kind == Kind::Looter {
                        self.damage_actor(i, dmg, facing, heavy, "looter");
                    } else {
                        self.damage_actor(i, dmg, facing, heavy, "enemy");
                    }
                }
                if hits > 0 {
                    self.shake = 0.25;
                    self.hitstop = 0.055;
                    self.resolve = (self.resolve + 8.0).min(100.0);
                    self.audio.sfx("sfx_hit");
                }
            }
        }

        // ---- enemy AI
        let aggro_any = self.actors.iter().any(|a| a.kind == Kind::Player && a.alive);
        if aggro_any {
            let (px, py) = { let p = &self.actors[pl]; (p.x, p.y) };
            let n = self.actors.len();
            for i in 1..n {
                self.update_enemy(i, px, py, sdt);
            }
        }

        // projectiles
        for j in 0..self.projs.len() {
            let (nx, ny);
            {
                let pr = &self.projs[j];
                nx = pr.x + pr.vx * sdt; ny = pr.y + pr.vy * sdt;
            }
            let dead = {
                let pr = &mut self.projs[j];
                pr.x = nx; pr.y = ny; pr.life -= sdt;
                pr.life <= 0.0 || self.world.solid_at(nx.floor() as i32, ny.floor() as i32)
            };
            if dead { self.projs.remove(j); break; }
            // hit check against player
            let (px2, py2) = { let p = &self.actors[pl]; (p.x, p.y) };
            let pr = &self.projs[j];
            if pr.team == Team::Enemy && (pr.x - px2).abs() < 0.6 && (pr.y - py2).abs() < 0.6 {
                let dmg = pr.dmg;
                self.projs.remove(j);
                self.damage_player(dmg, 0);
                break;
            }
        }

        // particles / floats / timers
        self.update_fx(sdt);
        self.shake = (self.shake - dt * 1.8).max(0.0);
        // corpses cleanup
        self.actors.retain(|a| a.alive || a.corpse_t < 2.2 || a.kind == Kind::Player);

        // boss/exit → outro
        self.check_outro();

        // ambient footsteps particles
        if self.actors[pl].anim.clip == "walk" && (self.time * 7.0) as i32 % 2 == 0 {
            let a = &self.actors[pl];
            if (self.time * 14.0) as i32 % 2 == 0 {
                self.particles.push(Particle { x: a.x, y: a.y + 0.4, vx: 0.0, vy: -0.2, life: 0.25, max: 0.25, ch: '.', col: c(0x607080) });
            }
        }

        self.render_play_scene();
        self.render_hud();
        self.mode = Mode::Play;
    }

    fn anim_update(&mut self, i: usize, dt: f32) {
        let sh = self.actors[i].sheet;
        self.actors[i].anim.update(dt, &self.sheets[sh]);
    }

    fn damage_actor(&mut self, i: usize, dmg: i32, dir: i32, heavy: bool, what: &str) {
        let (x, y, kind, dead_already);
        {
            let a = &mut self.actors[i];
            dead_already = !a.alive;
            if dead_already { return; }
            let mult = if a.state == AState::Guard { 0.5 } else { 1.0 };
            a.hp -= (dmg as f32 * mult) as i32;
            a.flash = 0.14;
            a.kx += dir as f32 * if heavy { 9.0 } else { 4.5 };
            a.state = AState::Stagger;
            a.state_t = 0.0; a.hit_stun = if heavy { 0.55 } else { 0.28 };
            a.anim.force("hit");
            a.hit_done = false;
            x = a.x; y = a.y; kind = a.kind;
            if a.hp <= 0 {
                a.hp = 0; a.alive = false; a.state = AState::Dead; a.anim.force("dead"); a.corpse_t = 0.0;
            }
        }
        let col = if what == "looter" { 0xFFB24A } else { 0xFF6A4A };
        let txt = format!("-{}", if dead_already { 0 } else { dmg });
        self.floats.push(FloatText { x, y: y - 0.8, text: txt, col: c(col), life: 0.7 });
        self.spawn_particles(x, y, col, if heavy { 12 } else { 7 });
        if !self.actors[i].alive {
            self.audio.sfx("sfx_boom");
            self.spawn_particles(x, y, 0xC03030, 18);
            if self.actors[i].boss {
                self.boss_dead = true;
                self.shake = 0.6;
            }
            if kind == Kind::Looter {
                // attacking the looter is a moral act: register vengeance
                self.mercy = (self.mercy - 15).clamp(0, 100);
            }
        }
    }

    fn damage_player(&mut self, dmg: i32, from_dir: i32) {
        let pl = 0usize;
        if self.iframe > 0.0 { return; }
        let guarding = self.actors[pl].state == AState::Guard;
        let just_guarded = guarding && self.actors[pl].state_t < 0.22;
        if just_guarded {
            // PARRY
            self.audio.sfx("sfx_parry");
            self.resolve = (self.resolve + 18.0).min(100.0);
            self.iframe = 0.25;
            self.shake = 0.35;
            let (px, py) = (self.actors[pl].x, self.actors[pl].y);
            for i in 1..self.actors.len() {
                let a = &mut self.actors[i];
                if a.alive && a.team == Team::Enemy && (a.x - px).abs() < 3.0 && (a.y - py).abs() < 1.5 {
                    a.state = AState::Stagger; a.state_t = 0.0; a.hit_stun = 0.85; a.anim.force("hit");
                }
            }
            self.spawn_particles(px, py, 0xFFE8A0, 14);
            self.floats.push(FloatText { x: px, y: py - 1.0, text: String::from("PARRY!"), col: c(0xFFE8A0), life: 0.8 });
            return;
        }
        let taken = if guarding { (dmg as f32 * 0.35) as i32 } else { dmg };
        let (px, py);
        {
            let a = &mut self.actors[pl];
            a.hp -= taken;
            a.flash = 0.16;
            a.kx += from_dir as f32 * 3.0;
            px = a.x; py = a.y;
        }
        self.shake = 0.3;
        self.combo = 0; self.atk_step = 0; self.combo_t = 0.0;
        self.floats.push(FloatText { x: px, y: py - 0.8, text: format!("-{}", taken), col: c(0xFF4A4A), life: 0.7 });
        self.spawn_particles(px, py, 0xFF4A4A, 6);
        self.audio.sfx("sfx_hit");
        if self.actors[pl].hp <= 0 {
            let a = &mut self.actors[pl];
            a.hp = 0; a.alive = false; a.state = AState::Dead; a.anim.force("dead");
            self.audio.sfx("sfx_boom");
            self.mode = Mode::Dead { t: 0.0 };
        } else if !guarding {
            self.actors[pl].state = AState::Idle;
            self.iframe = 0.18;
        }
    }

    fn update_enemy(&mut self, i: usize, px: f32, py: f32, dt: f32) {
        let (state, alive, ethereal) = { let a = &self.actors[i]; (a.state, a.alive, a.ethereal) };
        if !alive { self.actors[i].corpse_t += dt; self.anim_update(i, dt); return; }
        if ethereal {
            // wisps drift in a slow circle
            let a = &mut self.actors[i];
            a.patrol_t += dt;
            a.x = a.home.0 + (a.patrol_t * 0.7).cos() * 1.6;
            a.y = a.home.1 + (a.patrol_t * 0.5).sin() * 1.0;
            a.anim.update(dt, &self.sheets[a.sheet]);
            return;
        }
        let (is_neutral, kind, range, speed, dmg) = { let a = &self.actors[i]; (a.team == Team::Neutral, a.kind, a.range, a.speed, a.dmg) };
        let stag = { let a = &mut self.actors[i]; a.state_t += dt; a.hit_stun = (a.hit_stun - dt).max(0.0); a.hit_stun };
        // knockback motion
        {
            let a = &mut self.actors[i];
            if a.kx.abs() > 0.05 || a.ky.abs() > 0.05 {
                let nx = a.x + a.kx * dt; let ny = a.y + a.ky * dt;
                move_actor(&self.world, a, nx, ny, 0.3);
                a.kx *= 0.86; a.ky *= 0.86;
            }
        }
        if matches!(state, AState::Stagger) {
            self.anim_update(i, dt);
            if stag <= 0.0 { self.actors[i].state = AState::Chase; }
            return;
        }
        // neutral NPCs idle
        if is_neutral {
            let a = &mut self.actors[i];
            if kind == Kind::Looter {
                // cower if player close
                let d = ((px - a.x).powi(2) + (py - a.y).powi(2)).sqrt();
                if d < 3.0 && d > 0.01 {
                    let nx = a.x - (px - a.x) / d * 0.8 * dt; let ny = a.y - (py - a.y) / d * 0.8 * dt;
                    move_actor(&self.world, a, nx, ny, 0.3);
                    a.anim.play("walk");
                } else { a.anim.play("idle"); }
            } else { a.anim.play("idle"); }
            a.anim.update(dt, &self.sheets[a.sheet]);
            return;
        }
        let dx = px - self.actors[i].x;
        let dy = py - self.actors[i].y;
        let dist = (dx * dx + dy * dy).sqrt();
        let facing_player = if dx.abs() > 0.2 { if dx > 0.0 { 1 } else { -1 } } else { self.actors[i].facing };

        match state {
            AState::Idle | AState::Patrol => {
                let a = &mut self.actors[i];
                a.patrol_t += dt;
                if a.patrol_t > 2.5 {
                    a.patrol_t = 0.0;
                    a.home = (a.home.0 + (a.rand() - 0.5) * 3.0, a.home.1 + (a.rand() - 0.5) * 2.0);
                }
                let tx = a.home.0 - a.x; let ty = a.home.1 - a.y;
                if tx.abs() + ty.abs() > 0.4 {
                    move_actor(&self.world, a, a.x + tx.signum() * speed * 0.35 * dt, a.y + ty.signum() * speed * 0.35 * dt, 0.3);
                    a.anim.play("walk");
                } else { a.anim.play("idle"); }
                let sees = dist < a.aggro && (gr_engine::light::visible(&self.world, a.x, a.y, px, py) || dist < 3.0);
                if sees { a.state = AState::Chase; }
                a.anim.update(dt, &self.sheets[a.sheet]);
            }
            AState::Chase => {
                let a = &mut self.actors[i];
                a.facing = facing_player;
                let want = if kind == Kind::Archer { 6.5 } else { range * 0.85 };
                if dist > a.aggro * 1.8 { a.state = AState::Idle; a.home = (a.x, a.y); a.anim.update(dt, &self.sheets[a.sheet]); return; }
                if dist > want {
                    let nx = a.x + dx / dist * speed * dt;
                    let ny = a.y + dy / dist * speed * dt;
                    move_actor(&self.world, a, nx, ny, 0.3);
                    a.anim.play("walk");
                } else if kind == Kind::Archer && dist < 3.5 {
                    // kite away
                    let nx = a.x - dx / dist * speed * dt;
                    let ny = a.y - dy / dist * speed * dt;
                    move_actor(&self.world, a, nx, ny, 0.3);
                    a.anim.play("walk");
                } else {
                    a.anim.play("idle");
                    if a.attack_cd <= 0.0 && a.kind != Kind::Archer || (a.attack_cd <= 0.0 && dist < 9.0) {
                        a.state = AState::Windup; a.state_t = 0.0; a.hit_done = false;
                        a.anim.force("atk");
                    }
                }
                a.attack_cd = (a.attack_cd - dt).max(0.0);
                a.anim.update(dt, &self.sheets[a.sheet]);
            }
            AState::Windup => {
                let a = &mut self.actors[i];
                let windup = match kind { Kind::Oni => 0.65, Kind::Duelist => 0.38, Kind::Spearman => 0.45, Kind::Archer => 0.5, _ => 0.40 };
                let f = (a.state_t / windup).min(1.0);
                a.anim.frame = if a.anim.clip == "atk" { if f < 0.5 { 0 } else { 1 } } else { 0 };
                a.facing = facing_player;
                if a.state_t >= windup {
                    a.state = AState::Strike; a.state_t = 0.0; a.hit_done = false;
                    if kind == Kind::Archer {
                        // fire arrow
                        let len = dist.max(0.01);
                        self.projs.push(Proj { x: a.x, y: a.y, vx: dx / len * 11.0, vy: dy / len * 11.0, life: 1.6, dmg, team: Team::Enemy, ch: '→', col: c(0xE0E6EC) });
                        a.attack_cd = 1.5 + a.rand() * 0.6;
                    } else {
                        self.audio.sfx("sfx_slash");
                    }
                }
                a.anim.update(dt, &self.sheets[a.sheet]);
            }
            AState::Strike => {
                let mut do_hit = false;
                let mut dir = 1i32;
                let mut rowlen = 1usize;
                {
                    let a = &mut self.actors[i];
                    if let Some(rows) = a.anim.rows(&self.sheets[a.sheet]) { rowlen = rows.len(); }
                    a.anim.frame = (rowlen.saturating_sub(1)).min(2);
                    if kind != Kind::Archer && !a.hit_done {
                        let reach = if kind == Kind::Oni { 2.6 } else { range + 0.2 };
                        a.hit_done = true;
                        if dist < reach && dy.abs() < 1.6 { do_hit = true; dir = if dx > 0.0 { 1 } else { -1 }; }
                    }
                    if a.state_t > 0.18 {
                        a.state = AState::Recover; a.state_t = 0.0;
                        let r = a.rand();
                        a.attack_cd = a.attack_cd.max(0.5 + r * 0.5);
                    }
                }
                if do_hit { self.damage_player(dmg, dir); }
                self.anim_update(i, dt);
            }
            AState::Recover => {
                let a = &mut self.actors[i];
                if a.state_t > 0.35 { a.state = AState::Chase; }
                a.anim.play("idle"); a.anim.update(dt, &self.sheets[a.sheet]);
            }
            _ => { self.anim_update(i, dt); }
        }
        // flash decay for rendering
        self.actors[i].flash = (self.actors[i].flash - dt).max(0.0);
    }

    fn spawn_particles(&mut self, x: f32, y: f32, hex: u32, n: usize) {
        let col = c(hex);
        for k in 0..n {
            let ang = k as f32 / n as f32 * std::f32::consts::TAU + self.time;
            let sp = 2.0 + (k % 3) as f32 * 1.6;
            self.particles.push(Particle {
                x, y, vx: ang.cos() * sp, vy: ang.sin() * sp * 0.5,
                life: 0.35 + (k % 4) as f32 * 0.05, max: 0.5,
                ch: *[b'*', b'+', b'.', b'\''].get(k % 4).unwrap() as char, col,
            });
        }
        if self.particles.len() > 400 { self.particles.drain(..100); }
    }

    fn update_fx(&mut self, dt: f32) {
        for p in self.particles.iter_mut() {
            p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.0 * dt; p.life -= dt;
        }
        self.particles.retain(|p| p.life > 0.0);
        for f in self.floats.iter_mut() { f.y -= 1.6 * dt; f.life -= dt; }
        self.floats.retain(|f| f.life > 0.0);
    }

    fn check_outro(&mut self) {
        if self.outro_started { return; }
        let pl = &self.actors[0];
        if !pl.alive { return; }
        let lvl = self.level_idx;
        let all_boss_dead = {
            let lv = self.level.as_ref();
            let boss_exists = self.actors.iter().any(|a| a.boss);
            let alive_boss = self.actors.iter().any(|a| a.boss && a.alive);
            let _ = lv;
            boss_exists && !alive_boss
        };
        let is_last = lvl == NUM_LEVELS - 1;
        let exit = self.level.as_ref().map(|l| l.exit).unwrap_or((0, 0));
        let near_exit = (pl.x - exit.0 as f32).abs() < 2.2 && (pl.y - exit.1 as f32).abs() < 1.8;
        let enemies_left = self.actors.iter().any(|a| a.alive && a.team == Team::Enemy);
        // Level 0 has no boss: exit opens when the field is cleared.
        let open = if is_last { self.boss_dead } else if lvl == 0 { !enemies_left } else { all_boss_dead };
        if open && (near_exit || is_last) {
            self.outro_started = true;
            let outro = to_lines(content::LEVELS[lvl].outro);
            self.audio.music("music_fields");
            let then = if !content::LEVELS[lvl].choices.is_empty() { Then::Choice(lvl) } else if lvl + 1 < NUM_LEVELS { Then::Card(lvl + 1) } else { Then::Ending };
            self.mode = Mode::Script(Script { lines: outro, idx: 0, ch: 0.0, then });
        }
    }

    // ---------------------------------------------------------------- saving

    fn save_exists(&self) -> bool { save_path().exists() }
}

// ==================================================================== helpers (free fns)

fn to_lines(src: &[Line]) -> Vec<(String, String)> {
    src.iter().map(|l| (l.speaker.to_string(), l.text.to_string())).collect()
}

fn save_path() -> std::path::PathBuf {
    let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
    std::path::PathBuf::from(home).join(".ghost_ronin_save")
}
fn save_game(level: usize, honor: i32, mercy: i32) {
    let _ = std::fs::write(save_path(), format!("{} {} {}", level, honor, mercy));
}
fn load_save() -> Option<(usize, i32, i32)> {
    let s = std::fs::read_to_string(save_path()).ok()?;
    let mut it = s.split_whitespace();
    let l = it.next()?.parse().ok()?;
    let h = it.next()?.parse().ok()?;
    let m = it.next()?.parse().ok()?;
    Some((l, h, m))
}

/// Move actor with axis-separated solid collision against the tile grid.
fn move_actor(world: &World, a: &mut Actor, nx: f32, ny: f32, r: f32) -> bool {
    let mut moved = false;
    let solid = |x: f32, y: f32| world.solid_at(x.floor() as i32, y.floor() as i32);
    let cx = nx.clamp(r, world.w as f32 - r);
    if !solid(cx + r * (a.facing as f32), a.y) && !solid(cx, a.y - r * 0.6) && !solid(cx, a.y + r * 0.6) {
        if (cx - a.x).abs() > 0.0001 { a.x = cx; moved = true; }
    }
    let cy = ny.clamp(r, world.h as f32 - r);
    if !solid(a.x, cy + r * 0.7) && !solid(a.x - r, cy) && !solid(a.x + r, cy) {
        if (cy - a.y).abs() > 0.0001 { a.y = cy; moved = true; }
    }
    moved
}

fn wrap(text: &str, width: usize) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::new();
    for w in text.split_whitespace() {
        if cur.chars().count() + w.chars().count() + 1 > width && !cur.is_empty() {
            out.push(std::mem::take(&mut cur));
        }
        if !cur.is_empty() { cur.push(' '); }
        cur.push_str(w);
    }
    if !cur.is_empty() { out.push(cur); }
    out
}

// ==================================================================== rendering

impl Game {
    fn put_str(&mut self, x: i32, y: i32, s: &str, fg: Rgb, bg: Rgb) {
        for (i, ch) in s.chars().enumerate() {
            self.grid.put(x + i as i32, y, ch, fg, bg);
        }
    }
    fn put_str_clipped(&mut self, x: i32, y: i32, s: &str, fg: Rgb, bg: Rgb, maxw: usize) {
        for (i, ch) in s.chars().enumerate() {
            if i >= maxw { break; }
            self.grid.put(x + i as i32, y, ch, fg, bg);
        }
    }

    fn render_title(&mut self, t: f32, sel: usize, items: &[&str]) {
        let (w, h) = (self.grid.w, self.grid.h);
        let bg = Rgb::new(0.02, 0.025, 0.045);
        for y in 0..h { for x in 0..w {
            let n = ((x * 7 + y * 13) as f32 * 0.3 + t * 2.0).sin() * 0.5 + 0.5;
            let col = Rgb::new(0.03 + 0.02 * n, 0.04 + 0.02 * n, 0.08 + 0.05 * n);
            self.grid.put(x as i32, y as i32, ' ', col, col);
        }}
        // falling ash
        for k in 0..(w / 3).max(20) {
            let seed = (k as f32 * 12.9898).sin() * 43758.5453;
            let fx = (seed.fract().abs() * w as f32) as i32;
            let fy = ((t * (6.0 + (k % 5) as f32 * 2.0) + k as f32 * 7.0) as usize % h.max(1)) as i32;
            let ch = if k % 7 == 0 { '*' } else if k % 3 == 0 { '.' } else { '\'' };
            let col = if k % 7 == 0 { c(0xFF9A4A).scale(0.7) } else { c(0x8A8A9A).scale(0.6) };
            self.grid.put(fx, fy, ch, col, bg);
        }
        let title = [
            "  ▄████  ██░ ██  ▒█████    ██████ ▄▄▄█████▓  ██▀███   ▒█████   ███▄    █  ██▓ ███▄    █ ",
            " ▒██    ▒▓██░ ██▒▒██▒  ██▒▒██    ▒ ▓  ██▒ ▓▒▓██ ▒ ██▒▒██▒  ██▒▒██ ▀█   █░▓██▒ ██ ▀█   █ ",
            " ░ ▓██▄  ░▒██▀▀██░░██░  ██▒░ ▓██▄   ▒ ▓██░ ▒░▓██ ░▄█ ▒░██░  ██▒▓██  ▀█ ██▒▒██▒▓██  ▀█ ██▒",
            "   ▒   ██▒░▓█ ░██ ░██   ██░  ▒   ██▒░ ▓██▓ ░ ▒██▀▀█▄  ░██   ██░▓██▒  ▐▌██▒░██░▓██▒  ▐▌██▒",
            " ▒██████▒▒░▓█▒░██▓░▒███████▒▒██████▒▒  ▒██▒ ░ ░██▓ ▒██▒░▒███████▒▒██░   ▓██░░██░▒██░   ▓██░",
            " ▒ ▒▓▒ ▒ ░ ▒ ░░▒░▒░░ ▒░ ░ ░ ▒ ▒▓▒ ▒ ░  ▒ ░░   ░ ▒▓ ░▒▓░░ ▒░ ░ ░ ░ ▒░   ▒ ▒ ░░▓ ░ ▒░   ▒ ▒ ",
        ];
        let title_small = [
            "  G H O S T   R O N I N  ",
        ];
        let _ = title;
        let ty = (h as i32 / 2 - 8).max(1);
        // hand-drawn block logo (pure ASCII, renders anywhere)
        let logo: [&str; 6] = [
            "  ____ _   _  ___  ____ _____   ____   ___  _   _ ___ _   _ ",
            " / ___| | | |/ _ \\/ ___|_   _| |  _ \\ / _ \\| \\ | |_ _| \\ | |",
            "| |  _| |_| | | | \\___ \\ | |   | |_) | | | |  \\| || ||  \\| |",
            "| |_| |  _  | |_| |___) || |   |  _ <| |_| | |\\  || || |\\  |",
            " \\____|_| |_|\\___/|____/ |_|   |_| \\_\\\\___/|_| \\_|___|_| \\_|",
            "                    ~ a n  a s h - b o u n d  s p i r i t ~ ",
        ];
        let lw = 62;
        let lx = (w as i32 - lw) / 2;
        for (i, row) in logo.iter().enumerate() {
            let y = ty + i as i32;
            let glow = if i < 5 { 0xDCE8F4 } else { 0x8AA8C0 };
            let col = c(glow);
            for (j, ch) in row.chars().enumerate() {
                if ch == ' ' { continue; }
                let shimmer = ((j as f32 * 0.12 + t * 1.5).sin() * 0.5 + 0.5) * 0.25 + 0.75;
                self.grid.put(lx + j as i32, y, ch, col.scale(shimmer), bg);
            }
        }
        let _ = title_small;
        let tag = content::TAGLINE;
        let tx = (w as i32 - tag.chars().count() as i32) / 2;
        self.put_str(tx, ty + 7, tag, c(0xB8A88A), bg);

        // menu
        let my = ty + 11;
        for (i, it) in items.iter().enumerate() {
            let s = if i == sel { format!("> {} <", it) } else { format!("  {}  ", it) };
            let col = if i == sel { c(0xFFD27A) } else { c(0x9AA6B4) };
            let x = (w as i32 - s.chars().count() as i32) / 2;
            self.put_str(x, my + i as i32 * 2, &s, col, bg);
        }
        let hint = "WASD/Arrows: move   J/A: strike   K/X: heavy   L/B: dodge   G/RB: guard   F/Q: spirit sight   E/Y: talk";
        let hx = (w as i32 - hint.chars().count() as i32) / 2;
        if hx >= 0 { self.put_str(hx, h as i32 - 3, hint, c(0x5A6A7A), bg); }
        let credit = "v0.1  •  truecolor ASCII engine  •  radiosity GI + volumetric lights";
        let cx = (w as i32 - credit.chars().count() as i32) / 2;
        self.put_str(cx.max(0), h as i32 - 1, credit, c(0x44505E), bg);
    }

    fn render_card(&mut self, t: f32, level: usize) {
        let (w, h) = (self.grid.w, self.grid.h);
        let bg = Rgb::new(0.015, 0.015, 0.02);
        self.grid.clear();
        for y in 0..h { for x in 0..w { self.grid.put(x as i32, y as i32, ' ', bg, bg); } }
        let lv = &content::LEVELS[level];
        let fade = (t * 1.6).min(1.0);
        let col = c(0xE8DCC0).scale(fade);
        let ty = h as i32 / 2 - 3;
        // decorative torii
        let art = [
            "        ======  ======        ",
            "        |    |  |    |        ",
            "   -----+----+--+----+-----   ",
            "        |    |  |    |        ",
            "        |    |  |    |        ",
            "        |    |  |    |        ",
        ];
        let ax = (w as i32 - 30) / 2;
        for (i, row) in art.iter().enumerate() {
            self.put_str(ax, ty - 4 + i as i32, row, c(0xC23A22).scale(0.5 + 0.5 * fade), bg);
        }
        let tx = (w as i32 - lv.title.chars().count() as i32) / 2;
        self.put_str(tx, ty + 3, lv.title, col, bg);
        let sx = (w as i32 - lv.subtitle.chars().count() as i32) / 2;
        self.put_str(sx, ty + 5, lv.subtitle, c(0x9A9A8A).scale(fade), bg);
        if t > 1.2 {
            let p = "PRESS E / ENTER TO CONTINUE";
            let px = (w as i32 - p.chars().count() as i32) / 2;
            let blink = if ((self.time * 2.5) as i32) % 2 == 0 { 0xB0A080 } else { 0x605848 };
            self.put_str(px, ty + 8, p, c(blink), bg);
        }
    }

    fn render_dialogue(&mut self, s: &Script, done: bool) {
        let (w, h) = (self.grid.w, self.grid.h);
        let box_h = 6usize.min(h);
        let y0 = h - box_h;
        let bg = Rgb::new(0.04, 0.045, 0.07);
        let edge = Rgb::new(0.25, 0.3, 0.4);
        for y in y0..h { for x in 0..w { self.grid.put(x as i32, y as i32, ' ', Rgb::new(0.8, 0.85, 0.9), bg); } }
        // frame
        for x in 0..w { self.grid.put(x as i32, y0 as i32, '-', edge, bg); self.grid.put(x as i32, (h - 1) as i32, '-', edge, bg); }
        for y in y0..h { self.grid.put(0, y as i32, '|', edge, bg); self.grid.put(w as i32 - 1, y as i32, '|', edge, bg); }
        let (spk, text) = match s.lines.get(s.idx) { Some(l) => (l.0.clone(), l.1.clone()), None => (String::new(), String::new()) };
        let name_col = match spk.as_str() {
            "KAZE" => c(0x9AD8F0), "HINA" => c(0xF0C0C8), "LORD KUROGANE" => c(0xE06050), "THE CHRONICLE" => c(0xC8B070), _ => c(0xC8B890),
        };
        self.put_str_clipped(2, y0 as i32, &format!("< {} >", spk), name_col, bg, w.saturating_sub(4));
        let lines = wrap(&text, w.saturating_sub(6).max(10));
        let shown = s.ch as usize;
        let mut left = shown;
        for (i, ln) in lines.iter().enumerate().take(box_h - 2) {
            if left == 0 { break; }
            let cnt = ln.chars().count().min(left);
            let part: String = ln.chars().take(cnt).collect();
            self.put_str_clipped(2, y0 as i32 + 2 + i as i32, &part, Rgb::new(0.92, 0.92, 0.9), bg, w.saturating_sub(4));
            left = left.saturating_sub(ln.chars().count() + 1);
        }
        if done {
            let blink = if ((self.time * 3.0) as i32) % 2 == 0 { 0xFFD27A } else { 0x807050 };
            self.put_str(w as i32 - 12, (h - 1) as i32, " [E] next  ", c(blink), bg);
        }
    }

    fn render_choice(&mut self, level: usize, sel: usize) {
        let (w, h) = (self.grid.w, self.grid.h);
        let chs: &[Choice] = content::LEVELS[level].choices;
        let box_h = 4 + chs.len() * 2;
        let y0 = h.saturating_sub(box_h + 1);
        let bg = Rgb::new(0.05, 0.04, 0.06);
        let edge = Rgb::new(0.4, 0.3, 0.25);
        for y in y0..h { for x in 0..w { self.grid.put(x as i32, y as i32, ' ', Rgb::new(0.8, 0.8, 0.8), bg); } }
        for x in 0..w { self.grid.put(x as i32, y0 as i32, '=', edge, bg); self.grid.put(x as i32, (h - 1) as i32, '=', edge, bg); }
        self.put_str(2, y0 as i32 + 1, "THE MORAL COMPASS — what kind of ghost will you be?", c(0xFFD27A), bg);
        for (i, ch) in chs.iter().enumerate() {
            let active = i == sel;
            let prefix = if active { "> " } else { "  " };
            let col = if active { c(0xFFFFFF) } else { c(0x9A9AA8) };
            let txt = format!("{}{}", prefix, ch.text);
            self.put_str_clipped(2, y0 as i32 + 3 + i as i32 * 2, &txt, col, bg, w.saturating_sub(4));
            if active {
                let eff = format!("  honor {:+}   mercy {:+}", ch.honor, ch.mercy);
                let ex = w.saturating_sub(eff.chars().count() + 3);
                self.put_str_clipped(ex as i32, y0 as i32 + 3 + i as i32 * 2, &eff, if ch.honor + ch.mercy >= 0 { c(0x8AE0A0) } else { c(0xE08080) }, bg, w.saturating_sub(3));
            }
        }
    }

    fn render_pause(&mut self, sel: usize, items: &[&str]) {
        let (w, h) = (self.grid.w, self.grid.h);
        let bg = Rgb::new(0.03, 0.035, 0.05);
        let bx0 = (w as i32 / 2 - 22).max(0);
        let bx1 = (bx0 + 44).min(w as i32 - 1);
        let by0 = (h as i32 / 2 - 5).max(0);
        let by1 = (by0 + 10).min(h as i32 - 1);
        for y in by0..=by1 { for x in bx0..=bx1 { self.grid.put(x, y, ' ', Rgb::new(0.8, 0.8, 0.8), bg); } }
        for x in bx0..=bx1 { self.grid.put(x, by0, '=', Rgb::new(0.4, 0.45, 0.55), bg); self.grid.put(x, by1, '=', Rgb::new(0.4, 0.45, 0.55), bg); }
        for y in by0..=by1 { self.grid.put(bx0, y, '|', Rgb::new(0.4, 0.45, 0.55), bg); self.grid.put(bx1, y, '|', Rgb::new(0.4, 0.45, 0.55), bg); }
        let title = "PAUSED — the ash waits";
        self.put_str(bx0 + (bx1 - bx0 - title.chars().count() as i32) / 2, by0 + 1, title, c(0xFFD27A), bg);
        for (i, it) in items.iter().enumerate() {
            let s = if i == sel { format!("> {} <", it) } else { format!("  {}  ", it) };
            let col = if i == sel { c(0xFFFFFF) } else { c(0x9AA6B4) };
            self.put_str(bx0 + 4, by0 + 3 + i as i32 * 2, &s, col, bg);
        }
    }

    fn render_dead(&mut self, t: f32) {
        let (w, h) = (self.grid.w, self.grid.h);
        let bg = Rgb::new(0.05, 0.01, 0.01);
        let bw = 40.min(w);
        let bx = (w - bw) / 2;
        let by = h / 2 - 2;
        for y in by..by + 4 { for x in bx..bx + bw { self.grid.put(x as i32, y as i32, ' ', Rgb::new(0.9, 0.6, 0.6), bg); } }
        let msg = "THE RIVER CLAIMS YOU AGAIN";
        let x = (w - msg.len()) / 2;
        self.put_str(x as i32, by as i32 + 1, msg, c(0xE05A4A), bg);
        if t > 1.0 {
            let m2 = "PRESS E / ENTER TO RISE ONCE MORE";
            let x2 = (w - m2.len()) / 2;
            self.put_str(x2 as i32, by as i32 + 5, m2, c(0xC8B890), Rgb::black());
        }
    }

    fn render_ending(&mut self, t: f32) {
        let (w, h) = (self.grid.w, self.grid.h);
        let bg = Rgb::new(0.02, 0.022, 0.03);
        for y in 0..h { for x in 0..w { self.grid.put(x as i32, y as i32, ' ', bg, bg); } }
        let e = content::ending_for(self.honor, self.mercy);
        let fade = (t * 0.9).min(1.0);
        let mut y = (h as i32 / 2 - 6).max(1);
        let tx = (w as i32 - e.title.chars().count() as i32) / 2;
        self.put_str(tx, y, e.title, c(0xFFD27A).scale(fade), bg);
        y += 2;
        for line in e.body {
            let x = (w as i32 - line.chars().count() as i32) / 2;
            self.put_str(x, y, line, c(0xD8D8D0).scale(fade), bg);
            y += 2;
        }
        y += 1;
        let stat = format!("HONOR {}   MERCY {}   —   The Moral Compass remembers.", self.honor, self.mercy);
        let sx = (w as i32 - stat.chars().count() as i32) / 2;
        self.put_str(sx, y, &stat, c(0x9AA6B4), bg);
        if t > 2.0 {
            let p = "PRESS E / ENTER";
            let px = (w as i32 - p.chars().count() as i32) / 2;
            self.put_str(px, y + 2, p, if ((self.time * 2.0) as i32) % 2 == 0 { c(0xC8B890) } else { c(0x605848) }, bg);
        }
    }

    fn render_play_scene(&mut self) {
        let vw = self.grid.w;
        let vh = self.grid.h.saturating_sub(HUD_ROWS).max(4);
        self.vw = vw; self.vh = vh;
        if self.level.is_none() { return; }

        // camera
        let (px, py) = { let p = &self.actors[0]; (p.x, p.y) };
        let mut vx = (px - vw as f32 / 2.0).round() as i32;
        let mut vy = (py - vh as f32 / 2.0).round() as i32;
        vx = vx.clamp(0, (self.level.as_ref().unwrap().world.w - vw as i32).max(0));
        vy = vy.clamp(0, (self.level.as_ref().unwrap().world.h - vh as i32).max(0));
        if self.shake > 0.0 {
            let s = self.shake * 2.0;
            vx += ((self.time * 61.0).sin() * s) as i32;
            vy += ((self.time * 53.0).cos() * s) as i32;
        }
        self.cam = (vx, vy);

        // dynamic lights
        let mut lights: Vec<Light> = Vec::new();
        let spirit = self.spirit;
        lights.push(Light { x: px, y: py + 0.3, color: c(0x9AD8F0), radius: if spirit { 13.0 } else { 7.0 }, intensity: if spirit { 1.3 } else { 0.55 }, no_shadow: true });
        if spirit {
            lights.push(Light { x: px, y: py + 0.3, color: c(0x7A8AFF), radius: 22.0, intensity: 0.6, no_shadow: true });
        }
        if let Some(lv) = &self.level {
            for (k, &(lx, ly, col, r, inten)) in lv.lamps.iter().enumerate() {
                if lx < vx - 14 || lx > vx + vw as i32 + 14 || ly < vy - 14 || ly > vy + vh as i32 + 14 { continue; }
                let fl = 0.82 + 0.18 * ((self.time * (5.0 + k as f32 * 0.37)).sin() + (self.time * 11.3 + k as f32).sin() * 0.4);
                lights.push(Light { x: lx as f32 + 0.5, y: ly as f32 + 0.5, color: col, radius: r, intensity: inten * fl * (if spirit { 1.25 } else { 1.0 }), no_shadow: false });
            }
        }
        // enemy auras (subtle red when close) and attacker's blade flash
        for a in &self.actors {
            if a.alive && a.team == Team::Enemy && a.state == AState::Windup {
                lights.push(Light { x: a.x, y: a.y, color: c(0xFF5A3A), radius: 3.5, intensity: 0.6 + 0.6 * ((self.time * 20.0).sin() * 0.5 + 0.5), no_shadow: true });
            }
            if a.kind == Kind::Player && matches!(a.state, AState::Attack | AState::Heavy) && !a.hit_done {
                lights.push(Light { x: a.x + a.facing as f32 * 1.2, y: a.y, color: c(0xFFFFFF), radius: 4.0, intensity: 1.2, no_shadow: true });
            }
        }
        let fog = self.level.as_ref().map(|l| l.fog).unwrap_or(0.3);
        self.dl.compute(&self.world, vx, vy, &lights, fog);

        // tiles
        let haze_rgb = Rgb::new(0.50, 0.40, 0.30);
        for cy in 0..vh {
            for cx in 0..vw {
                let wx = vx + cx as i32;
                let wy = vy + cy as i32;
                let t = self.world.get(wx, wy);
                let amb = self.gi.at(wx, wy);
                let e = self.dl.energy_at(wx, wy);
                let haze = self.dl.haze_at(wx, wy);
                let mut light = amb.add(e);
                if spirit { light = light.scale(1.0).add(Rgb::new(0.05, 0.08, 0.14)); }
                let hz = haze_rgb.scale(haze * 0.30);
                let bg = t.bg.mul(light).add(t.emit.scale(0.12)).add(hz.scale(0.45));
                let fg = t.fg.mul(light.add(Rgb::new(0.10, 0.10, 0.12))).add(t.emit.scale(0.90)).add(hz);
                let ch = match t.anim {
                    1 => {
                        let k = ((wx * 3 + wy * 7) as f32 * 0.7 + self.time * 1.6).sin();
                        if k > 0.55 { '"' } else if k > -0.2 { '\'' } else { ',' }
                    }
                    2 => {
                        let k = ((wx as f32 * 0.5 + wy as f32 * 0.9 + self.time * 1.8).sin() * 0.5 + 0.5) * 3.0;
                        ['~', '-', '"', '~'][(k as usize) % 4]
                    }
                    3 => {
                        let k = ((wx as f32 * 1.3 + wy as f32 * 0.4 + self.time * 1.1).sin() * 0.5 + 0.5) * 2.0;
                        if k > 1.0 { '&' } else { '%' }
                    }
                    _ => t.glyph,
                };
                if t.kind == TileKind::Void { continue; }
                self.grid.put(cx as i32, cy as i32, ch, to_cell(fg), to_cell(bg));
            }
        }
        // exit beacon (spirit-light column)
        if let Some(lv) = &self.level {
            let (ex, ey) = lv.exit;
            if (ex - vx).abs() < vw as i32 && (ey - vy).abs() < vh as i32 {
                let open = self.boss_dead || !self.actors.iter().any(|a| a.boss && a.alive) && self.level_idx == 0 && !self.actors.iter().any(|a| a.team == Team::Enemy && a.alive);
                let col = if open { c(0x8AE0A0) } else { c(0x605848) };
                let glyph = if open { '^' } else { 'x' };
                self.grid.put(ex - vx, ey - vy - 1, glyph, col, Rgb::new(0.05, 0.08, 0.06));
            }
        }

        // actors (sorted by y)
        let mut order: Vec<usize> = (0..self.actors.len()).collect();
        order.sort_by(|&a, &b| self.actors[a].y.partial_cmp(&self.actors[b].y).unwrap_or(std::cmp::Ordering::Equal));
        for &i in &order {
            let a = &self.actors[i];
            let sh = a.sheet;
            let rows = match a.anim.rows(&self.sheets[sh]) { Some(r) => r, None => continue };
            let sheet: &SpriteSheet = &self.sheets[sh];
            let ox = (a.x.round() as i32) - vx - (rows.first().map(|r| r.chars().count()).unwrap_or(4) as i32 / 2);
            let oy = (a.y.round() as i32) - vy - rows.len() as i32 + 1;
            let amb = self.gi.at(a.x.floor() as i32, a.y.floor() as i32);
            let e = self.dl.energy_at(a.x.floor() as i32, a.y.floor() as i32);
            let light = amb.add(e).add(Rgb::new(0.12, 0.12, 0.14));
            let flash = a.flash;
            let grid = &mut self.grid;
            let vwi = vw as i32; let vhi = vh as i32;
            draw_sprite(rows, sheet, ox, oy, a.facing < 0, |x, y, ch, col| {
                if x < 0 || y < 0 || x >= vwi || y >= vhi { return; }
                let lit = col.mul(light).add(Rgb::new(1.0, 1.0, 1.0).scale(flash * 4.0));
                grid.put(x, y, ch, to_cell(lit), grid.cells[y as usize * vwi as usize + x as usize].bg);
            });
            // spirit sight: outline enemies through walls
            if spirit && a.team == Team::Enemy && a.alive {
                let sx = a.x.round() as i32 - vx; let sy = a.y.round() as i32 - vy - rows.len() as i32;
                if sx >= 1 && sy >= 0 && sx < vw as i32 && sy < vh as i32 {
                    self.grid.put(sx, sy, '!', c(0x7A8AFF), Rgb::new(0.04, 0.05, 0.1));
                }
            }
            // health pip over enemies
            if a.alive && a.team == Team::Enemy && a.hp < a.max_hp && !a.boss {
                let sx = a.x.round() as i32 - vx; let sy = oy - 1;
                if sy >= 0 && sx >= 0 && sx < vw as i32 && sy < vh as i32 {
                    let frac = a.hp as f32 / a.max_hp as f32;
                    let col = if frac > 0.5 { c(0xE0C060) } else { c(0xE05A4A) };
                    self.grid.put(sx, sy, if frac > 0.5 { '-' } else { '=' }, col, Rgb::black());
                }
            }
        }
        // projectiles
        for pr in &self.projs {
            let sx = pr.x.round() as i32 - vx; let sy = pr.y.round() as i32 - vy;
            if sx >= 0 && sy >= 0 && sx < vw as i32 && sy < vh as i32 {
                self.grid.put(sx, sy, pr.ch, pr.col, Rgb::black());
            }
        }
        // particles
        for p in &self.particles {
            let sx = p.x.round() as i32 - vx; let sy = p.y.round() as i32 - vy;
            if sx >= 0 && sy >= 0 && sx < vw as i32 && sy < vh as i32 {
                let fade = (p.life / p.max).clamp(0.0, 1.0);
                self.grid.put(sx, sy, p.ch, p.col.scale(0.4 + 0.6 * fade), Rgb::black());
            }
        }
        // floating text
        let floats: Vec<(i32, i32, String, Rgb)> = self.floats.iter().map(|f| {
            let a = (f.life / 0.7).clamp(0.0, 1.0);
            (f.x.round() as i32 - vx - f.text.chars().count() as i32 / 2, f.y.round() as i32 - vy, f.text.clone(), f.col.scale(0.5 + 0.5 * a))
        }).collect();
        for (sx, sy, text, col) in floats {
            self.put_str(sx, sy, &text, col, Rgb::black());
        }
        // fog vignette on far edges of screen
        let fog_edge = 0.35;
        for cy in 0..vh {
            for cx in 0..vw {
                let dx = (cx as f32 / vw as f32 - 0.5).abs();
                let dy = (cy as f32 / vh as f32 - 0.5).abs();
                let dark = ((dx * dx + dy * dy) * 1.6 * fog_edge).min(0.75);
                if dark > 0.05 {
                    let i = cy * vw + cx;
                    let cell = &mut self.grid.cells[i];
                    cell.bg = to_cell(cell.bg.scale(1.0 - dark));
                }
            }
        }
    }

    fn render_hud(&mut self) {
        let (w, h) = (self.grid.w, self.grid.h);
        let y0 = h - HUD_ROWS;
        let bg = Rgb::new(0.05, 0.06, 0.09);
        for y in y0..h { for x in 0..w { self.grid.put(x as i32, y as i32, ' ', Rgb::new(0.8, 0.85, 0.9), bg); } }
        for x in 0..w { self.grid.put(x as i32, y0 as i32, '-', Rgb::new(0.25, 0.3, 0.4), bg); }
        let (hp, max_hp) = { let p = &self.actors[0]; (p.hp, p.max_hp) };
        let hp_frac = (hp as f32 / max_hp as f32).clamp(0.0, 1.0);
        // HP
        let barw = 18usize;
        let filled = (hp_frac * barw as f32).round() as usize;
        self.put_str(1, y0 as i32 + 1, "HP", c(0xE0E8F0), bg);
        self.put_str(4, y0 as i32 + 1, "[", c(0x808898), bg);
        for i in 0..barw {
            let (ch, col) = if i < filled {
                (if hp_frac < 0.3 { '+' } else { '#' }, if hp_frac < 0.3 { c(0xE05A4A) } else { c(0x7AE08A) })
            } else { ('-', c(0x30343C)) };
            self.grid.put(5 + i as i32, y0 as i32 + 1, ch, col, bg);
        }
        self.put_str(5 + barw as i32, y0 as i32 + 1, "]", c(0x808898), bg);
        let hp_txt = format!("{:3}/{}", hp, max_hp);
        self.put_str(6 + barw as i32, y0 as i32 + 1, &hp_txt, c(0xD8DEE6), bg);
        // RESOLVE
        let rx = 6 + barw as i32 + hp_txt.len() as i32 + 2;
        let rfilled = ((self.resolve / 100.0) * 10.0).round() as usize;
        self.put_str(rx, y0 as i32 + 1, "SP", c(0x8AD8F0), bg);
        for i in 0..10 {
            let col = if i < rfilled { if self.spirit { c(0xFFFFFF) } else { c(0x4AC8E8) } } else { c(0x22303A) };
            self.grid.put(rx + 3 + i as i32, y0 as i32 + 1, if i < rfilled { '=' } else { '.' }, col, bg);
        }
        let cx = rx + 15;
        if self.combo > 1 {
            let s = format!("COMBO x{}", self.combo);
            self.put_str_clipped(cx, y0 as i32 + 1, &s, c(0xFFD27A), bg, 20);
        }
        // Moral compass
        let cw = 15usize;
        let comp_x = (w as i32 - cw as i32 - 18).max(cx + 16);
        let needle = ((self.mercy as f32 / 100.0) * (cw as f32 - 1.0)).round() as usize;
        self.put_str(comp_x, y0 as i32 + 1, "V", c(0xE06050), bg);
        for i in 0..cw {
            let ch = if i == needle { '*' } else if i == cw / 2 { '|' } else { '-' };
            let col = if i == needle { c(0xFFFFFF) } else { if i < cw / 2 { c(0xA05040) } else { c(0x4080A0) } };
            self.grid.put(comp_x + 1 + i as i32, y0 as i32 + 1, ch, col, bg);
        }
        self.put_str(comp_x + cw as i32 + 2, y0 as i32 + 1, "M", c(0x5AA0E0), bg);
        let stat = format!("H{:02} M{:02}", self.honor, self.mercy);
        self.put_str_clipped(comp_x + cw as i32 + 4, y0 as i32 + 1, &stat, c(0x9AA6B4), bg, 10);
        // second row: hints / level
        let lv = &content::LEVELS[self.level_idx];
        let hint = if self.spirit {
            "SPIRIT SIGHT — the dead show the living where to strike"
        } else if self.level_idx == 0 {
            "J strike  K heavy  G guard  L dodge  F spirit sight  E talk  P pause"
        } else {
            "Cut down the captain to open the gate  •  P pause"
        };
        self.put_str_clipped(1, h as i32 - 1, &format!("{}  |  {}", lv.title, hint), c(0x7A8698), bg, w.saturating_sub(24));
        if self.show_fps {
            let s = format!("{:2.0}fps", self.fps_shown);
            self.put_str(w as i32 - s.len() as i32 - 1, h as i32 - 1, &s, c(0x5A6A7A), bg);
        }
        // boss bar
        if let Some(b) = self.actors.iter().find(|a| a.boss && a.alive) {
            let frac = (b.hp as f32 / b.max_hp as f32).clamp(0.0, 1.0);
            let bw = 30usize.min(w.saturating_sub(24));
            let bx = (w as i32 - bw as i32) / 2;
            let by = if h > 4 { 0 } else { 0 };
            let tx = (w as i32 - b.name.chars().count() as i32) / 2;
            self.put_str_clipped(tx, by, b.name, c(0xE8C070), Rgb::black(), w);
            for i in 0..bw {
                let ch = if (i as f32 / bw as f32) < frac { '#' } else { '-' };
                self.grid.put(bx + i as i32, by + 1, ch, if (i as f32 / bw as f32) < frac { c(0xD0503A) } else { c(0x302828) }, Rgb::black());
            }
        }
    }
}

/// Quantize a linear-ish Rgb to display through the filmic tonemap once.
fn to_cell(c: Rgb) -> Rgb {
    let (r, g, b) = c.tonemap();
    // 5-bit quantization: collapses imperceptible flicker into identical cells so the
    // diffing renderer sends far fewer ANSI sequences per frame.
    let q = |v: u8| (v & 0xF8) as f32 / 255.0;
    Rgb::new(q(r), q(g), q(b))
}
