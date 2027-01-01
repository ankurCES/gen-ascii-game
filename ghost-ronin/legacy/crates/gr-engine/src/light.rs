//! Lighting: baked global illumination (radiosity diffusion) + dynamic lights with
//! occlusion and volumetric scattering.
use crate::color::Rgb;
use crate::world::World;

#[derive(Clone, Copy, Debug)]
pub struct Light {
    pub x: f32,
    pub y: f32,
    pub color: Rgb,
    pub radius: f32,
    pub intensity: f32,
    /// If true light ignores occlusion (e.g. player aura, flash).
    pub no_shadow: bool,
}

/// Baked ambient/GI energy per tile, in linear RGB.
pub struct GiField {
    pub w: i32,
    pub h: i32,
    pub ambient: Vec<Rgb>,
}

impl GiField {
    /// Radiosity-style diffusion: emitters inject energy, light bounces between
    /// floors (decaying each hop, blocked by opaque tiles), then a cool moon ambient
    /// fills what remains.
    pub fn bake(world: &World, moon: Rgb, bounces: usize) -> Self {
        let (w, h) = (world.w, world.h);
        let n = (w * h) as usize;
        let mut cur = vec![Rgb::black(); n];
        let mut nxt = vec![Rgb::black(); n];
        for y in 0..h {
            for x in 0..w {
                let t = world.get(x, y);
                let i = (y * w + x) as usize;
                cur[i] = t.emit.scale(0.55);
            }
        }
        for _ in 0..bounces {
            for y in 0..h {
                for x in 0..w {
                    let i = (y * w + x) as usize;
                    let t = world.get(x, y);
                    if t.opaque {
                        nxt[i] = cur[i];
                        continue;
                    }
                    let mut acc = t.emit.scale(0.55);
                    let surf = 0.22 * t.bounce.max(0.15); // < 0.25: the Jacobi diffusion must converge
                    let mut dirs = 0.0f32;
                    for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                        let nx = x + dx;
                        let ny = y + dy;
                        if !world.in_bounds(nx, ny) { continue; }
                        let nt = world.get(nx, ny);
                        if nt.opaque { continue; }
                        acc = acc.add(cur[(ny * w + nx) as usize].scale(surf));
                        dirs += 1.0;
                    }
                    if dirs > 0.0 {
                        nxt[i] = acc;
                    } else { nxt[i] = cur[i]; }
                }
            }
            std::mem::swap(&mut cur, &mut nxt);
        }
        // ambient moon fill: never pitch black, cooler in shadows
        for y in 0..h {
            for x in 0..w {
                let i = (y * w + x) as usize;
                let t = world.get(x, y);
                let base = if t.opaque { moon.scale(0.20) } else { moon.scale(0.34) };
                cur[i] = cur[i].add(base.mul(t.bg.lerp(Rgb::white(), 0.25)));
            }
        }
        GiField { w, h, ambient: cur }
    }

    #[inline]
    pub fn at(&self, x: i32, y: i32) -> Rgb {
        if x < 0 || y < 0 || x >= self.w || y >= self.h { Rgb::black() }
        else { self.ambient[(y * self.w + x) as usize] }
    }
}

/// Visibility test: line of sight on the tile grid sampling every half tile.
pub fn visible(world: &World, x0: f32, y0: f32, x1: f32, y1: f32) -> bool {
    let dx = x1 - x0;
    let dy = y1 - y0;
    let dist = (dx * dx + dy * dy).sqrt();
    if dist < 0.001 { return true; }
    let steps = (dist * 2.0).ceil() as i32;
    for s in 1..steps {
        let t = s as f32 / steps as f32;
        let x = (x0 + dx * t).floor() as i32;
        let y = (y0 + dy * t).floor() as i32;
        if world.opaque_at(x, y) { return false; }
    }
    true
}

/// Computes dynamic light for every tile in a rectangular view region.
/// Also returns a volumetric scatter term per tile (fog glow).
pub struct DynLightBuf {
    pub w: i32,
    pub h: i32,
    pub vx: i32,
    pub vy: i32,
    pub energy: Vec<Rgb>,
    pub haze: Vec<f32>,
}

impl DynLightBuf {
    pub fn new(vw: i32, vh: i32) -> Self {
        Self { w: vw, h: vh, vx: 0, vy: 0, energy: vec![Rgb::black(); (vw * vh) as usize], haze: vec![0.0; (vw * vh) as usize] }
    }
    pub fn compute(&mut self, world: &World, vx: i32, vy: i32, lights: &[Light], fog: f32) {
        self.vx = vx; self.vy = vy;
        for e in self.energy.iter_mut() { *e = Rgb::black(); }
        for h in self.haze.iter_mut() { *h = 0.0; }
        for l in lights {
            if l.intensity <= 0.0 { continue; }
            let r = l.radius;
            let x0 = (l.x - r).floor() as i32 - vx;
            let x1 = (l.x + r).ceil() as i32 - vx;
            let y0 = (l.y - r).floor() as i32 - vy;
            let y1 = (l.y + r).ceil() as i32 - vy;
            let x0 = x0.max(0); let y0 = y0.max(0);
            let x1 = x1.min(self.w - 1); let y1 = y1.min(self.h - 1);
            for cy in y0..=y1 {
                for cx in x0..=x1 {
                    let wx = cx + vx;
                    let wy = cy + vy;
                    let dx = wx as f32 + 0.5 - l.x;
                    let dy = (wy as f32 + 0.5 - l.y) * 2.0; // terminal cells are tall
                    let d = (dx * dx + dy * dy).sqrt();
                    if d >= r { continue; }
                    let fall = 1.0 - d / r;
                    let fall = fall * fall;
                    let vis = if l.no_shadow { 1.0 } else if visible(world, l.x, l.y, wx as f32 + 0.5, wy as f32 + 0.5) { 1.0 } else { 0.0 };
                    if vis <= 0.0 { continue; }
                    let i = (cy * self.w + cx) as usize;
                    let e = l.color.scale(fall * l.intensity * vis);
                    self.energy[i] = self.energy[i].add(e);
                    // volumetric: scattering along the light cone, brighter near source
                    self.haze[i] += (fall * l.intensity * fog * vis).min(1.5);
                }
            }
        }
    }
    #[inline]
    pub fn energy_at(&self, vx: i32, vy: i32) -> Rgb {
        let cx = vx - self.vx; let cy = vy - self.vy;
        if cx < 0 || cy < 0 || cx >= self.w || cy >= self.h { Rgb::black() }
        else { self.energy[(cy * self.w + cx) as usize] }
    }
    #[inline]
    pub fn haze_at(&self, vx: i32, vy: i32) -> f32 {
        let cx = vx - self.vx; let cy = vy - self.vy;
        if cx < 0 || cy < 0 || cx >= self.w || cy >= self.h { 0.0 }
        else { self.haze[(cy * self.w + cx) as usize] }
    }
}
