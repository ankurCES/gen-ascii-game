//! Hand-built level worlds: Village of Embers, Weeping Torii, Lantern Marsh,
//! Oni's Court, Crown of Ash.
use gr_engine::color::Rgb;
use gr_engine::light::Light;
use gr_engine::world::{Tile, TileKind, World};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum EnemyKind { Bandit, Spearman, Archer, Oni, Duelist, Looter, Maiden }

#[derive(Clone, Copy, Debug)]
pub struct Spawn { pub kind: EnemyKind, pub x: f32, pub y: f32 }

pub struct Level {
    pub world: World,
    pub spawn: (f32, f32),
    pub enemies: Vec<Spawn>,
    /// (tile x, tile y, color, radius, intensity)
    pub lamps: Vec<(i32, i32, Rgb, f32, f32)>,
    pub moon: Rgb,
    pub fog: f32,
    pub exit: (i32, i32),
    /// spot where the looter (level 1) stands for the mercy choice
    pub choice_spot: Option<(f32, f32)>,
}

fn c(h: u32) -> Rgb { Rgb::from_hex(h) }

pub fn floor() -> Tile { Tile::new(TileKind::Floor, '·', c(0x3A3F4A), c(0x15171D)).bounce(0.6) }
pub fn path() -> Tile { Tile::new(TileKind::Path, '·', c(0x5A5040), c(0x1C1A16)).bounce(0.5) }
pub fn grass() -> Tile { let mut t = Tile::new(TileKind::Grass, '"', c(0x2E6B3A), c(0x0E1A12)).bounce(0.5); t.anim = 1; t }
pub fn water() -> Tile { let mut t = Tile::new(TileKind::Water, '~', c(0x1E5A8A), c(0x081622)).bounce(0.9); t.anim = 2; t }
pub fn wall() -> Tile { Tile::new(TileKind::Wall, '#', c(0x6A5E52), c(0x1A1612)).solid().opaque().bounce(0.3) }
pub fn tree() -> Tile { let mut t = Tile::new(TileKind::Tree, '&', c(0x1F4E2A), c(0x08120B)).solid().opaque(); t.anim = 3; t }
pub fn rock() -> Tile { Tile::new(TileKind::Rock, 'o', c(0x6A6E74), c(0x15171A)).solid().opaque() }
pub fn lantern(col: Rgb) -> Tile { Tile::new(TileKind::Lantern, '*', col, c(0x2A1A08)).solid().opaque().emit(col, 1.2) }
pub fn torii() -> Tile { Tile::new(TileKind::Torii, 'H', c(0xC23A22), c(0x2A0E08)).solid().opaque().emit(c(0xFF6A3A), 0.25) }
pub fn bridge() -> Tile { Tile::new(TileKind::Bridge, '=', c(0x8A6A3A), c(0x1A140C)).bounce(0.5) }
pub fn ash_tile() -> Tile { Tile::new(TileKind::Ash, '.', c(0x55504A), c(0x141312)).bounce(0.4) }
pub fn blood() -> Tile { Tile::new(TileKind::Blood, ',', c(0x8A1A1A), c(0x200A0A)).bounce(0.4) }
pub fn hut_roof() -> Tile { Tile::new(TileKind::Wall, '=', c(0x7A4A2A), c(0x1E140C)).solid().opaque() }
pub fn ember() -> Tile { Tile::new(TileKind::Blood, '%', c(0xFF8A3A), c(0x3A1404)).emit(c(0xFF6A2A), 0.9) }

pub struct Lcg(pub u32);
impl Lcg {
    pub fn next(&mut self) -> u32 { self.0 = self.0.wrapping_mul(1664525).wrapping_add(1013904223); self.0 >> 8 }
    pub fn range(&mut self, lo: i32, hi: i32) -> i32 { lo + (self.next() % ((hi - lo + 1).max(1) as u32)) as i32 }
}

struct Build { w: World, lamps: Vec<(i32, i32, Rgb, f32, f32)> }

impl Build {
    fn new(w: i32, h: i32, fill: Tile) -> Self { Self { w: World::new(w, h, fill), lamps: Vec::new() } }
    fn rect(&mut self, x0: i32, y0: i32, x1: i32, y1: i32, t: Tile) { self.w.fill_rect(x0, y0, x1, y1, t); }
    fn outline(&mut self, x0: i32, y0: i32, x1: i32, y1: i32, t: Tile) { self.w.rect_outline(x0, y0, x1, y1, t); }
    fn lamp(&mut self, x: i32, y: i32, col: Rgb, r: f32, i: f32) {
        self.w.set(x, y, lantern(col));
        self.lamps.push((x, y, col, r, i));
    }
    fn scatter_kind(&mut self, seed: u32, n: i32, t: Tile, only: TileKind, x0: i32, y0: i32, x1: i32, y1: i32) {
        let mut r = Lcg(seed);
        let mut placed = 0; let mut tries = 0;
        while placed < n && tries < n * 20 {
            tries += 1;
            let x = r.range(x0, x1); let y = r.range(y0, y1);
            if self.w.get(x, y).kind != only { continue; }
            self.w.set(x, y, t); placed += 1;
        }
    }
    fn scatter(&mut self, seed: u32, n: i32, t: Tile, x0: i32, y0: i32, x1: i32, y1: i32, avoid: &dyn Fn(i32, i32) -> bool) {
        let mut r = Lcg(seed);
        let mut placed = 0;
        let mut tries = 0;
        while placed < n && tries < n * 20 {
            tries += 1;
            let x = r.range(x0, x1); let y = r.range(y0, y1);
            if avoid(x, y) { continue; }
            if self.w.get(x, y).kind == TileKind::Void || self.w.get(x, y).solid { continue; }
            self.w.set(x, y, t); placed += 1;
        }
    }
}

pub fn build(level: usize) -> Level {
    match level {
        0 => village(),
        1 => torii_road(),
        2 => marsh(),
        3 => court(),
        _ => crown(),
    }
}

fn village() -> Level {
    let (w, h) = (92, 46);
    let mut b = Build::new(w, h, grass());
    let mut r = Lcg(0xC0FFEE);
    // border forest
    for x in 0..w { b.w.set(x, 0, tree()); b.w.set(x, h - 1, tree()); }
    for y in 0..h { b.w.set(0, y, tree()); b.w.set(w - 1, y, tree()); }
    // river running down the east side, with a bridge
    for y in 2..h - 2 { for x in 76..81 { b.w.set(x, y, water()); } }
    for x in 76..81 { b.w.set(x, 23, bridge()); }
    b.w.set(76, 23, bridge()); b.w.set(80, 23, bridge());
    // central road
    for x in 4..76 { b.w.set(x, 23, path()); }
    for y in 4..42 { b.w.set(40, y, if y == 23 { path() } else { path() }); }
    // a dozen huts
    let huts = [(8, 10), (18, 10), (28, 8), (8, 30), (20, 32), (30, 30), (50, 8), (60, 10), (52, 32), (62, 30), (44, 14), (44, 34)];
    let mut hi = 0;
    for &(hx, hy) in &huts {
        b.rect(hx, hy, hx + 8, hy + 5, wall());
        // doorway facing road
        let dy = if hy < 23 { hy + 5 } else { hy };
        b.w.set(hx + 4, dy, floor());
        b.w.set(hx + 4, if hy < 23 { dy + 1 } else { dy - 1 }, floor());
        // roof ridge
        for x in hx..=hx + 8 { b.w.set(x, hy + 2, hut_roof()); }
        // inside floor + hearth ember
        for y in hy + 1..hy + 5 { for x in hx + 1..hx + 8 { b.w.set(x, y, floor()); } }
        if hi % 2 == 0 { b.w.set(hx + 2, hy + 3, ember()); b.lamps.push((hx + 2, hy + 3, c(0xFF7A2A), 9.0, 0.8)); }
        hi += 1;
    }
    // scattered trees, rocks, ash, grass tufts
    let is_road = |x: i32, y: i32| (y == 23) || (x == 40);
    b.scatter(7, 70, tree(), 3, 3, w - 4, h - 4, &|x, y| is_road(x, y) || (74..82).contains(&x));
    b.scatter(9, 26, rock(), 3, 3, w - 4, h - 4, &|x, y| is_road(x, y) || (74..82).contains(&x));
    b.scatter(11, 90, ash_tile(), 3, 3, w - 4, h - 4, &|x, y| is_road(x, y) || (74..82).contains(&x));
    let _ = &mut r;
    // lanterns along the road
    for x in (6..74).step_by(12) { b.lamp(x, 22, c(0xFFB24A), 10.0, 1.1); }
    // torii at the east end
    b.w.set(72, 21, torii()); b.w.set(72, 25, torii()); b.w.set(72, 22, torii()); b.w.set(72, 24, torii());
    let mut enemies = vec![
        Spawn { kind: EnemyKind::Bandit, x: 24.0, y: 21.0 },
        Spawn { kind: EnemyKind::Bandit, x: 33.0, y: 25.0 },
        Spawn { kind: EnemyKind::Bandit, x: 48.0, y: 21.0 },
        Spawn { kind: EnemyKind::Bandit, x: 56.0, y: 25.0 },
        Spawn { kind: EnemyKind::Bandit, x: 64.0, y: 22.0 },
        Spawn { kind: EnemyKind::Spearman, x: 68.0, y: 24.0 },
    ];
    let choice_spot = Some((70.5, 23.5));
    enemies.push(Spawn { kind: EnemyKind::Looter, x: 71.0, y: 23.0 });
    enemies.push(Spawn { kind: EnemyKind::Maiden, x: 74.0, y: 23.0 });
    Level {
        world: b.w, spawn: (6.0, 23.5), enemies, lamps: b.lamps,
        moon: c(0x3A4A7A), fog: 0.35, exit: (74, 23), choice_spot,
    }
}

fn torii_road() -> Level {
    let (w, h) = (100, 40);
    let mut b = Build::new(w, h, grass());
    for x in 0..w { b.w.set(x, 0, tree()); b.w.set(x, h - 1, tree()); }
    for y in 0..h { b.w.set(0, y, tree()); b.w.set(w - 1, y, tree()); }
    // winding path: horizontal spine at y=20, with a rise
    for x in 3..w - 3 { b.w.set(x, 20, path()); b.w.set(x, 21, path()); }
    for x in 46..56 { for y in 12..20 { b.w.set(x, y, path()); b.w.set(x + 1, y, path()); } }
    for x in 46..58 { b.w.set(x, 12, path()); b.w.set(x, 11, path()); }
    for x in 58..w - 4 { b.w.set(x, 11, path()); b.w.set(x, 12, path()); }
    for y in 11..21 { b.w.set(64, y, path()); b.w.set(65, y, path()); }
    // bamboo
    b.scatter(3, 380, tree(), 2, 2, w - 3, h - 3, &|x, y| (y == 20 || y == 21 || y == 11 || y == 12 || (46..=58).contains(&x) && (11..=20).contains(&y) || (64..=65).contains(&x)));
    // torii gates along the road
    for x in (8..w - 6).step_by(9) {
        let row = if x < 46 || x > 66 { 20 } else if x < 58 { 11 } else { 11 };
        b.w.set(x, row - 1, torii()); b.w.set(x, row + 2, torii());
        b.w.set(x, row, path()); b.w.set(x, row + 1, path());
        b.lamp(x + 2, row - 1, c(0xFF9A3A), 9.0, 1.0);
    }
    for x in (10..w - 8).step_by(18) { b.w.set(x, 19, rock()); }
    let enemies = vec![
        Spawn { kind: EnemyKind::Spearman, x: 16.0, y: 20.5 },
        Spawn { kind: EnemyKind::Archer, x: 26.0, y: 18.0 },
        Spawn { kind: EnemyKind::Spearman, x: 36.0, y: 21.5 },
        Spawn { kind: EnemyKind::Archer, x: 50.0, y: 15.0 },
        Spawn { kind: EnemyKind::Bandit, x: 52.0, y: 13.0 },
        Spawn { kind: EnemyKind::Spearman, x: 60.0, y: 11.5 },
        Spawn { kind: EnemyKind::Archer, x: 72.0, y: 12.0 },
        Spawn { kind: EnemyKind::Spearman, x: 78.0, y: 21.0 },
        Spawn { kind: EnemyKind::Duelist, x: 90.0, y: 20.5 },
    ];
    Level { world: b.w, spawn: (5.0, 20.5), enemies, lamps: b.lamps, moon: c(0x2A3A6A), fog: 0.55, exit: (95, 20), choice_spot: None }
}

fn marsh() -> Level {
    let (w, h) = (96, 46);
    let mut b = Build::new(w, h, water());
    for x in 0..w { b.w.set(x, 0, tree()); b.w.set(x, h - 1, tree()); }
    for y in 0..h { b.w.set(0, y, tree()); b.w.set(w - 1, y, tree()); }
    // three islands
    let isl = |cx: i32, cy: i32, rx: i32, ry: i32, b: &mut Build| {
        for y in cy - ry..=cy + ry { for x in cx - rx..=cx + rx {
            let dx = (x - cx) as f32 / rx as f32; let dy = (y - cy) as f32 / ry as f32;
            if dx * dx + dy * dy <= 1.0 { b.w.set(x, y, floor()); }
        }}
    };
    isl(12, 23, 9, 7, &mut b);
    isl(38, 14, 11, 8, &mut b);
    isl(46, 36, 10, 7, &mut b);
    isl(72, 22, 12, 9, &mut b);
    isl(88, 34, 6, 5, &mut b);
    // bridges (1-tile wide planks)
    let walk = |b: &mut Build, pts: &[(i32, i32)]| { for &(x, y) in pts { b.w.set(x, y, bridge()); } };
    let mut p = Vec::new(); for x in 20..29 { p.push((x, 22)); p.push((x, 23)); } walk(&mut b, &p);
    let mut p = Vec::new(); for i in 0..16 { p.push((34 + i / 2, 27 + i)); p.push((35 + i / 2, 27 + i)); } walk(&mut b, &p);
    let mut p = Vec::new(); for i in 0..18 { p.push((55 + i, 33 - i / 2)); p.push((55 + i, 34 - i / 2)); } walk(&mut b, &p);
    let mut p = Vec::new(); for i in 0..12 { p.push((84, 30 - i)); p.push((85, 30 - i)); } walk(&mut b, &p);
    let mut p = Vec::new(); for x in 84..89 { p.push((x, 33)); } walk(&mut b, &p);
    // ghost lanterns on stilts
    for &(x, y, col) in &[(25, 19, 0x4AE8C0u32), (30, 27, 0x4AE8C0), (51, 20, 0x7A8AFF), (58, 30, 0x4AE8C0), (68, 14, 0x7A8AFF), (78, 30, 0x4AE8C0), (84, 18, 0x7A8AFF)] {
        b.w.set(x, y, bridge()); b.lamp(x, y - 1, c(col), 11.0, 1.3);
    }
    b.scatter_kind(21, 34, rock(), TileKind::Floor, 4, 4, w - 5, h - 5);
    b.scatter_kind(23, 40, grass(), TileKind::Floor, 4, 4, w - 5, h - 5);
    let enemies = vec![
        Spawn { kind: EnemyKind::Bandit, x: 14.0, y: 22.0 },
        Spawn { kind: EnemyKind::Archer, x: 38.0, y: 12.0 },
        Spawn { kind: EnemyKind::Spearman, x: 42.0, y: 16.0 },
        Spawn { kind: EnemyKind::Bandit, x: 46.0, y: 35.0 },
        Spawn { kind: EnemyKind::Oni, x: 72.0, y: 21.0 },
        Spawn { kind: EnemyKind::Archer, x: 76.0, y: 25.0 },
        Spawn { kind: EnemyKind::Duelist, x: 88.0, y: 34.0 },
    ];
    Level { world: b.w, spawn: (6.0, 23.0), enemies, lamps: b.lamps, moon: c(0x1A3A4A), fog: 0.85, exit: (90, 34), choice_spot: None }
}

fn court() -> Level {
    let (w, h) = (84, 42);
    let mut b = Build::new(w, h, wall());
    // great hall: carve rooms and corridors into the wall mass
    let carve = |b: &mut Build, x0: i32, y0: i32, x1: i32, y1: i32| { b.rect(x0, y0, x1, y1, floor()); };
    carve(&mut b, 4, 16, 22, 26);     // entry hall
    carve(&mut b, 22, 20, 40, 22);    // corridor
    carve(&mut b, 40, 8, 62, 34);     // courtyard
    carve(&mut b, 62, 20, 72, 22);    // inner gate
    carve(&mut b, 72, 10, 81, 32);    // throne room
    b.rect(48, 14, 54, 28, blood());  // the blood court
    for &(x, y) in &[(12, 19), (12, 23), (16, 19), (16, 23), (44, 12), (44, 30), (58, 12), (58, 30), (75, 14), (75, 28), (79, 14), (79, 28)] {
        b.w.set(x, y, rock());
    }
    for x in (24..40).step_by(3) { b.w.set(x, 21, blood()); }
    for x in (64..72).step_by(2) { b.w.set(x, 21, blood()); }
    for &(x, y, col) in &[(8, 18, 0xFF5A2A), (8, 24, 0xFF5A2A), (18, 18, 0xFF5A2A), (18, 24, 0xFF5A2A),
        (42, 10, 0xFF7A3A), (42, 32, 0xFF7A3A), (60, 10, 0xFF7A3A), (60, 32, 0xFF7A3A), (68, 19, 0xFF5A2A),
        (74, 12, 0xFF5A2A), (74, 30, 0xFF5A2A), (80, 17, 0xFF5A2A), (80, 25, 0xFF5A2A)] {
        b.lamp(x, y, c(col), 11.0, 1.25);
    }
    let enemies = vec![
        Spawn { kind: EnemyKind::Bandit, x: 14.0, y: 20.0 },
        Spawn { kind: EnemyKind::Spearman, x: 18.0, y: 24.0 },
        Spawn { kind: EnemyKind::Archer, x: 44.0, y: 10.0 },
        Spawn { kind: EnemyKind::Archer, x: 44.0, y: 32.0 },
        Spawn { kind: EnemyKind::Bandit, x: 50.0, y: 20.0 },
        Spawn { kind: EnemyKind::Spearman, x: 56.0, y: 16.0 },
        Spawn { kind: EnemyKind::Spearman, x: 56.0, y: 26.0 },
        Spawn { kind: EnemyKind::Oni, x: 68.0, y: 21.0 },
        Spawn { kind: EnemyKind::Archer, x: 77.0, y: 12.0 },
        Spawn { kind: EnemyKind::Spearman, x: 78.0, y: 26.0 },
        Spawn { kind: EnemyKind::Duelist, x: 78.0, y: 30.0 },
    ];
    Level { world: b.w, spawn: (6.0, 21.0), enemies, lamps: b.lamps, moon: c(0x2A2028), fog: 0.45, exit: (80, 21), choice_spot: None }
}

fn crown() -> Level {
    let (w, h) = (72, 40);
    let mut b = Build::new(w, h, wall());
    // approach corridor then the keep arena
    b.rect(3, 18, 20, 22, floor());
    b.rect(20, 19, 30, 21, path());
    b.rect(30, 6, 68, 34, floor());
    for &(x, y) in &[(34, 10), (34, 30), (44, 10), (44, 30), (54, 10), (54, 30), (64, 10), (64, 30)] {
        b.w.set(x, y, rock());
    }
    // ember carpet toward the throne
    for x in 31..68 { if x % 2 == 0 { b.w.set(x, 20, blood()); } }
    b.rect(62, 17, 66, 23, path());
    for &(x, y, col) in &[(32, 8, 0xFF4A2A), (32, 32, 0xFF4A2A), (41, 8, 0xFF7A3A), (41, 32, 0xFF7A3A),
        (50, 8, 0xFF4A2A), (50, 32, 0xFF4A2A), (59, 8, 0xFF7A3A), (59, 32, 0xFF7A3A),
        (67, 12, 0xFF5A2A), (67, 28, 0xFF5A2A), (67, 20, 0xFFB24A), (10, 17, 0xFFB24A), (10, 23, 0xFFB24A)] {
        b.lamp(x, y, c(col), 12.0, 1.3);
    }
    let enemies = vec![
        Spawn { kind: EnemyKind::Spearman, x: 16.0, y: 20.5 },
        Spawn { kind: EnemyKind::Archer, x: 38.0, y: 13.0 },
        Spawn { kind: EnemyKind::Archer, x: 38.0, y: 27.0 },
        Spawn { kind: EnemyKind::Oni, x: 48.0, y: 20.5 },
        Spawn { kind: EnemyKind::Spearman, x: 56.0, y: 15.0 },
        Spawn { kind: EnemyKind::Spearman, x: 56.0, y: 26.0 },
        Spawn { kind: EnemyKind::Duelist, x: 63.0, y: 20.5 },
    ];
    Level { world: b.w, spawn: (6.0, 20.5), enemies, lamps: b.lamps, moon: c(0x201825), fog: 0.5, exit: (64, 20), choice_spot: None }
}
