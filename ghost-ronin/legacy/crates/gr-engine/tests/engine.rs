use gr_engine::color::Rgb;
use gr_engine::light::{visible, DynLightBuf, GiField, Light};
use gr_engine::world::{Tile, TileKind, World};

fn flat_world(w: i32, h: i32) -> World {
    let t = Tile::new(TileKind::Floor, '.', Rgb::new(0.3, 0.3, 0.3), Rgb::new(0.05, 0.05, 0.05)).bounce(0.6);
    World::new(w, h, t)
}

#[test]
fn tonemap_is_in_range_and_monotonic() {
    let a = Rgb::new(0.1, 0.1, 0.1).tonemap();
    let b = Rgb::new(1.0, 1.0, 1.0).tonemap();
    assert!(a.0 < b.0);
    assert!(b.0 <= 255);
}

#[test]
fn direct_line_of_sight() {
    let mut w = flat_world(10, 10);
    assert!(visible(&w, 0.5, 0.5, 8.5, 0.5));
    w.set(4, 0, Tile::new(TileKind::Wall, '#', Rgb::white(), Rgb::black()).opaque());
    assert!(!visible(&w, 0.5, 0.5, 8.5, 0.5));
}

#[test]
fn gi_diffuses_and_ambient_never_zero() {
    let mut w = flat_world(20, 20);
    let lamp = Tile::new(TileKind::Lantern, '*', Rgb::white(), Rgb::black())
        .emit(Rgb::new(1.0, 0.6, 0.2), 1.0).opaque();
    w.set(10, 10, lamp);
    let gi = GiField::bake(&w, Rgb::new(0.2, 0.3, 0.6), 10);
    let near = gi.at(11, 10).luminance();
    let far = gi.at(2, 2).luminance();
    assert!(near >= far, "near lamp should be brighter than far corner: {} vs {}", near, far);
    assert!(far > 0.0, "moon ambient should keep the world readable");
}

#[test]
fn dynamic_light_falls_off_and_shadowed() {
    let mut w = flat_world(20, 20);
    w.set(5, 5, Tile::new(TileKind::Wall, '#', Rgb::white(), Rgb::black()).opaque());
    let mut dl = DynLightBuf::new(20, 20);
    let l = Light { x: 2.0, y: 5.0, color: Rgb::white(), radius: 10.0, intensity: 1.0, no_shadow: false };
    dl.compute(&w, 0, 0, &[l], 0.5);
    let at1 = dl.energy_at(3, 5).luminance();
    let at2 = dl.energy_at(8, 5).luminance();
    assert!(at1 > at2, "light falls off with distance");
    assert_eq!(at2, 0.0, "wall blocks the light behind it");
    assert!(dl.haze_at(3, 5) > 0.0, "volumetric haze accumulates in lit cells");
}
