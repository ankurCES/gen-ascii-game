use gr_engine::light::GiField;
use gr_game::content;
use gr_game::levels::{self, EnemyKind};

#[test]
fn every_level_builds_with_spawn_on_walkable_ground() {
    for i in 0..5 {
        let lvl = levels::build(i);
        assert!(lvl.world.w > 40 && lvl.world.h > 30);
        let (sx, sy) = lvl.spawn;
        let t = lvl.world.get(sx as i32, sy as i32);
        assert!(!t.solid, "level {} spawn is inside solid tile {:?}", i, t.kind);
        let (ex, ey) = lvl.exit;
        assert!(!lvl.world.get(ex, ey).solid, "level {} exit is solid", i);
        assert!(!lvl.enemies.is_empty());
        if i > 0 {
            assert!(lvl.enemies.iter().any(|e| e.kind == EnemyKind::Duelist), "level {} must have a duel", i);
        }
        // GI bake must be finite and non-black
        let gi = GiField::bake(&lvl.world, lvl.moon, 6);
        let l = gi.at(sx as i32, sy as i32).luminance();
        assert!(l.is_finite() && l > 0.0);
    }
}

#[test]
fn story_has_five_levels_each_with_a_moral_choice() {
    assert_eq!(content::LEVELS.len(), 5);
    for l in content::LEVELS {
        assert!(!l.choices.is_empty());
        for c in l.choices {
            assert!(c.honor != 0 || c.mercy != 0);
        }
    }
}

#[test]
fn endings_depend_on_the_moral_compass() {
    assert_ne!(content::ending_for(80, 80).title, content::ending_for(10, 10).title);
    assert_ne!(content::ending_for(10, 80).title, content::ending_for(80, 10).title);
    assert_ne!(content::ending_for(80, 10).title, content::ending_for(10, 10).title);
}
