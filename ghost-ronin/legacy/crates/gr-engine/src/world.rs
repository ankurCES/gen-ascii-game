//! Tile world: glyph, base colours and physical properties per tile.
use crate::color::Rgb;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum TileKind {
    Void,
    Floor,
    Grass,
    Water,
    Wall,
    Tree,
    Lantern,
    Torii,
    Rock,
    Bridge,
    Path,
    Ash,
    Blood,
}

#[derive(Clone, Copy, Debug)]
pub struct Tile {
    pub glyph: char,
    pub fg: Rgb,
    pub bg: Rgb,
    pub solid: bool,
    pub opaque: bool,
    /// Emissive colour contribution (added regardless of lighting).
    pub emit: Rgb,
    /// How much this tile takes part in light bounce (0 = none).
    pub bounce: f32,
    pub kind: TileKind,
    /// Animation variant selector used by the renderer.
    pub anim: u8,
}

impl Tile {
    pub fn new(kind: TileKind, glyph: char, fg: Rgb, bg: Rgb) -> Self {
        Self { glyph, fg, bg, solid: false, opaque: false, emit: Rgb::black(), bounce: 0.0, kind, anim: 0 }
    }
    pub fn solid(mut self) -> Self { self.solid = true; self }
    pub fn opaque(mut self) -> Self { self.opaque = true; self }
    pub fn emit(mut self, c: Rgb, s: f32) -> Self { self.emit = c.scale(s); self }
    pub fn bounce(mut self, b: f32) -> Self { self.bounce = b; self }
}

pub struct World {
    pub w: i32,
    pub h: i32,
    pub tiles: Vec<Tile>,
}

impl World {
    pub fn new(w: i32, h: i32, fill: Tile) -> Self {
        Self { w, h, tiles: vec![fill; (w * h) as usize] }
    }
    #[inline]
    pub fn in_bounds(&self, x: i32, y: i32) -> bool {
        x >= 0 && y >= 0 && x < self.w && y < self.h
    }
    #[inline]
    pub fn get(&self, x: i32, y: i32) -> Tile {
        if self.in_bounds(x, y) { self.tiles[(y * self.w + x) as usize] } else { Tile::new(TileKind::Void, ' ', Rgb::black(), Rgb::black()) }
    }
    #[inline]
    pub fn set(&mut self, x: i32, y: i32, t: Tile) {
        if self.in_bounds(x, y) { self.tiles[(y * self.w + x) as usize] = t; }
    }
    pub fn solid_at(&self, x: i32, y: i32) -> bool { self.get(x, y).solid }
    pub fn opaque_at(&self, x: i32, y: i32) -> bool { self.get(x, y).opaque }
    pub fn fill_rect(&mut self, x0: i32, y0: i32, x1: i32, y1: i32, t: Tile) {
        for y in y0..=y1 { for x in x0..=x1 { self.set(x, y, t); } }
    }
    pub fn rect_outline(&mut self, x0: i32, y0: i32, x1: i32, y1: i32, t: Tile) {
        for x in x0..=x1 { self.set(x, y0, t); self.set(x, y1, t); }
        for y in y0..=y1 { self.set(x0, y, t); self.set(x1, y, t); }
    }
}
