//! ASCII sprite sheets, clips and state machine animator.
use crate::color::Rgb;

/// A frame is a list of rows; characters map through the sheet palette.
/// ' ' is transparent.
#[derive(Clone)]
pub struct SpriteSheet {
    pub name: &'static str,
    pub palette: Vec<(char, Rgb)>,
    pub clips: Vec<Clip>,
}

#[derive(Clone)]
pub struct Clip {
    pub name: &'static str,
    pub frames: Vec<Vec<&'static str>>,
    pub fps: f32,
    pub looping: bool,
}

impl SpriteSheet {
    pub fn clip(&self, name: &str) -> Option<&Clip> {
        self.clips.iter().find(|c| c.name == name)
    }
    pub fn color(&self, ch: char) -> Rgb {
        self.palette.iter().find(|(c, _)| *c == ch).map(|(_, col)| *col).unwrap_or(Rgb::white())
    }
}

#[derive(Clone)]
pub struct Animator {
    pub clip: &'static str,
    pub frame: usize,
    pub t: f32,
    pub finished: bool,
}

impl Animator {
    pub fn new(clip: &'static str) -> Self {
        Self { clip, frame: 0, t: 0.0, finished: false }
    }
    pub fn play(&mut self, clip: &'static str) {
        if self.clip != clip { self.clip = clip; self.frame = 0; self.t = 0.0; self.finished = false; }
    }
    pub fn force(&mut self, clip: &'static str) {
        self.clip = clip; self.frame = 0; self.t = 0.0; self.finished = false;
    }
    pub fn update(&mut self, dt: f32, sheet: &SpriteSheet) {
        if let Some(c) = sheet.clip(self.clip) {
            if c.frames.is_empty() { return; }
            self.t += dt * c.fps;
            while self.t >= 1.0 {
                self.t -= 1.0;
                if self.frame + 1 < c.frames.len() {
                    self.frame += 1;
                } else if c.looping {
                    self.frame = 0;
                } else {
                    self.finished = true;
                }
            }
        }
    }
    pub fn rows<'a>(&self, sheet: &'a SpriteSheet) -> Option<&'a [&'static str]> {
        let c = sheet.clip(self.clip)?;
        if c.frames.is_empty() { return None; }
        Some(&c.frames[self.frame.min(c.frames.len() - 1)])
    }
}

/// Draw a sprite frame into a cell buffer through a shader closure.
#[allow(clippy::too_many_arguments)]
pub fn draw_sprite<F>(
    rows: &[&str],
    sheet: &SpriteSheet,
    ox: i32,
    oy: i32,
    flip: bool,
    mut put: F,
) where
    F: FnMut(i32, i32, char, Rgb),
{
    for (ry, row) in rows.iter().enumerate() {
        let chars: Vec<char> = row.chars().collect();
        for (rx, ch) in chars.iter().enumerate() {
            if *ch == ' ' || *ch == '.' { continue; }
            let w = chars.len() as i32;
            let x = if flip { ox + (w - 1 - rx as i32) } else { ox + rx as i32 };
            put(x, oy + ry as i32, *ch, sheet.color(*ch));
        }
    }
}
