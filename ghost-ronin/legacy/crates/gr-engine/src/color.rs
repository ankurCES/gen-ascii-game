//! Truecolor helpers. All lighting math happens in linear-ish [0,1] floats.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rgb {
    pub r: f32,
    pub g: f32,
    pub b: f32,
}

impl Rgb {
    pub const fn new(r: f32, g: f32, b: f32) -> Self {
        Self { r, g, b }
    }
    pub const fn black() -> Self {
        Self::new(0.0, 0.0, 0.0)
    }
    pub const fn white() -> Self {
        Self::new(1.0, 1.0, 1.0)
    }
    pub fn from_u8(r: u8, g: u8, b: u8) -> Self {
        Self::new(r as f32 / 255.0, g as f32 / 255.0, b as f32 / 255.0)
    }
    pub fn from_hex(h: u32) -> Self {
        Self::from_u8((h >> 16) as u8, (h >> 8) as u8, h as u8)
    }
    pub fn add(self, o: Rgb) -> Rgb {
        Rgb::new(self.r + o.r, self.g + o.g, self.b + o.b)
    }
    pub fn mul(self, o: Rgb) -> Rgb {
        Rgb::new(self.r * o.r, self.g * o.g, self.b * o.b)
    }
    pub fn scale(self, s: f32) -> Rgb {
        Rgb::new(self.r * s, self.g * s, self.b * s)
    }
    pub fn lerp(self, o: Rgb, t: f32) -> Rgb {
        Rgb::new(
            self.r + (o.r - self.r) * t,
            self.g + (o.g - self.g) * t,
            self.b + (o.b - self.b) * t,
        )
    }
    /// Filmic (Reinhard-style) tonemap + gamma so lights bloom softly into color.
    pub fn tonemap(self) -> (u8, u8, u8) {
        fn curve(x: f32) -> f32 {
            let x = x.max(0.0);
            let t = x / (1.0 + x); // reinhard
            t.powf(1.0 / 2.2)
        }
        (
            (curve(self.r * 1.6).clamp(0.0, 1.0) * 255.0) as u8,
            (curve(self.g * 1.6).clamp(0.0, 1.0) * 255.0) as u8,
            (curve(self.b * 1.6).clamp(0.0, 1.0) * 255.0) as u8,
        )
    }
    pub fn luminance(self) -> f32 {
        0.2126 * self.r + 0.7152 * self.g + 0.0722 * self.b
    }
}

impl std::ops::Add for Rgb {
    type Output = Rgb;
    fn add(self, o: Rgb) -> Rgb {
        Rgb::new(self.r + o.r, self.g + o.g, self.b + o.b)
    }
}
impl std::ops::Mul<f32> for Rgb {
    type Output = Rgb;
    fn mul(self, s: f32) -> Rgb {
        Rgb::new(self.r * s, self.g * s, self.b * s)
    }
}
