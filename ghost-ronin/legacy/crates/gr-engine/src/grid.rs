//! Cell grid + diffing ANSI truecolor flusher. Only changed cells are redrawn.
use crate::color::Rgb;

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Cell {
    pub ch: char,
    pub fg: Rgb,
    pub bg: Rgb,
}

impl Cell {
    pub fn blank() -> Self {
        Self { ch: ' ', fg: Rgb::black(), bg: Rgb::black() }
    }
}

pub struct Grid {
    pub w: usize,
    pub h: usize,
    pub cells: Vec<Cell>,
    prev: Vec<Cell>,
    out: String,
    cursor: (usize, usize),
    cursor_known: bool,
}

impl Grid {
    pub fn new(w: usize, h: usize) -> Self {
        let n = w * h;
        Self {
            w, h,
            cells: vec![Cell::blank(); n],
            prev: vec![Cell::blank(); n],
            out: String::with_capacity(w * h * 24),
            cursor: (0, 0),
            cursor_known: false,
        }
    }
    pub fn resize(&mut self, w: usize, h: usize) {
        if w == self.w && h == self.h { return; }
        *self = Grid::new(w.max(1), h.max(1));
    }
    #[inline]
    pub fn put(&mut self, x: i32, y: i32, ch: char, fg: Rgb, bg: Rgb) {
        if x < 0 || y < 0 || x as usize >= self.w || y as usize >= self.h { return; }
        let c = &mut self.cells[y as usize * self.w + x as usize];
        c.ch = ch; c.fg = fg; c.bg = bg;
    }
    pub fn clear(&mut self) {
        for c in self.cells.iter_mut() { *c = Cell::blank(); }
    }
    pub fn flush(&mut self) -> &str {
        self.out.clear();
        self.out.push_str("\x1b[?25l");
        for y in 0..self.h {
            for x in 0..self.w {
                let i = y * self.w + x;
                let c = self.cells[i];
                if c == self.prev[i] { continue; }
                if !self.cursor_known || self.cursor != (x, y) {
                    self.out.push_str(&format!("\x1b[{};{}H", y + 1, x + 1));
                }
                let (fr, fg, fb) = (c.fg.r * 255.0, c.fg.g * 255.0, c.fg.b * 255.0);
                let (br, bg, bb) = (c.bg.r * 255.0, c.bg.g * 255.0, c.bg.b * 255.0);
                self.out.push_str(&format!(
                    "\x1b[38;2;{};{};{}m\x1b[48;2;{};{};{}m{}",
                    fr as u8, fg as u8, fb as u8, br as u8, bg as u8, bb as u8, c.ch
                ));
                self.prev[i] = c;
                self.cursor = (x + 1, y);
                self.cursor_known = true;
            }
        }
        self.out.push_str("\x1b[0m");
        &self.out
    }
    pub fn invalidate(&mut self) {
        for c in self.prev.iter_mut() { c.ch = '\0'; }
        self.cursor_known = false;
    }
}
