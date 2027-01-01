//! Actors: shared entity struct and their tuning tables.
use gr_engine::anim::Animator;
use crate::levels::EnemyKind;

pub const SH_PLAYER: usize = 0;
pub const SH_BANDIT: usize = 1;
pub const SH_SPEARMAN: usize = 2;
pub const SH_ARCHER: usize = 3;
pub const SH_ONI: usize = 4;
pub const SH_DUELIST: usize = 5;
pub const SH_MAIDEN: usize = 6;
pub const SH_WISP: usize = 7;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind { Player, Bandit, Spearman, Archer, Oni, Duelist, Looter, Maiden, Wisp }

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Team { Player, Enemy, Neutral }

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum AState { Idle, Patrol, Chase, Windup, Strike, Recover, Stagger, Dead, Talk, Guard, Dodge, Attack, Heavy }

pub struct Actor {
    pub kind: Kind,
    pub sheet: usize,
    pub name: &'static str,
    pub x: f32, pub y: f32,
    pub kx: f32, pub ky: f32, // knockback velocity
    pub hp: i32, pub max_hp: i32,
    pub team: Team,
    pub facing: i32,
    pub anim: Animator,
    pub state: AState,
    pub state_t: f32,
    pub speed: f32,
    pub aggro: f32,
    pub range: f32,
    pub dmg: i32,
    pub attack_cd: f32,
    pub hit_done: bool,
    pub flash: f32,
    pub boss: bool,
    pub rng: u32,
    pub home: (f32, f32),
    pub patrol_t: f32,
    pub alive: bool,
    pub corpse_t: f32,
    pub ethereal: bool,
    pub hit_stun: f32,
}

impl Actor {
    pub fn from_kind(kind: Kind, x: f32, y: f32, rng: u32) -> Actor {
        let mut a = Actor {
            kind, sheet: SH_BANDIT, name: "Bandit", x, y, kx: 0.0, ky: 0.0,
            hp: 30, max_hp: 30, team: Team::Enemy, facing: 1, anim: Animator::new("idle"),
            state: AState::Idle, state_t: 0.0, speed: 2.4, aggro: 8.0, range: 1.5, dmg: 10,
            attack_cd: 0.0, hit_done: false, flash: 0.0, boss: false, rng: rng.max(1),
            home: (x, y), patrol_t: 0.0, alive: true, corpse_t: 0.0, ethereal: false, hit_stun: 0.0,
        };
        match kind {
            Kind::Player => {
                a.name = "KAZE"; a.sheet = SH_PLAYER; a.team = Team::Player; a.hp = 100; a.max_hp = 100;
                a.speed = 5.6; a.dmg = 14; a.aggro = 0.0; a.range = 2.0;
            }
            Kind::Bandit | Kind::Looter => {
                a.sheet = SH_BANDIT; a.hp = 34; a.max_hp = 34; a.speed = 2.7; a.range = 1.5; a.dmg = 9;
                a.aggro = 8.5; a.name = if kind == Kind::Looter { "Looter" } else { "Ashigaru Bandit" };
                if kind == Kind::Looter { a.team = Team::Neutral; a.aggro = 0.0; a.name = "Frightened Looter"; }
            }
            Kind::Spearman => {
                a.sheet = SH_SPEARMAN; a.hp = 42; a.max_hp = 42; a.speed = 2.2; a.range = 2.9; a.dmg = 13; a.aggro = 9.0;
                a.name = "Spearman";
            }
            Kind::Archer => {
                a.sheet = SH_ARCHER; a.hp = 26; a.max_hp = 26; a.speed = 2.0; a.range = 7.5; a.dmg = 8; a.aggro = 11.0;
                a.name = "Ashina Archer";
            }
            Kind::Oni => {
                a.sheet = SH_ONI; a.hp = 120; a.max_hp = 120; a.speed = 1.7; a.range = 1.9; a.dmg = 22; a.aggro = 9.0;
                a.boss = true; a.name = "Oni Captain";
            }
            Kind::Duelist => {
                a.sheet = SH_DUELIST; a.hp = 110; a.max_hp = 110; a.speed = 3.2; a.range = 1.9; a.dmg = 16; a.aggro = 10.0;
                a.boss = true; a.name = "Blade-Broken Duelist";
            }
            Kind::Maiden => {
                a.sheet = SH_MAIDEN; a.team = Team::Neutral; a.hp = 50; a.max_hp = 50; a.speed = 2.0; a.aggro = 0.0;
                a.name = "Hina";
            }
            Kind::Wisp => {
                a.sheet = SH_WISP; a.team = Team::Neutral; a.hp = 1; a.max_hp = 1; a.speed = 1.2; a.aggro = 0.0;
                a.ethereal = true; a.name = "Wisp";
            }
        }
        a
    }
    pub fn from_enemy(k: EnemyKind, x: f32, y: f32, rng: u32) -> Actor {
        let kind = match k {
            EnemyKind::Bandit => Kind::Bandit, EnemyKind::Spearman => Kind::Spearman,
            EnemyKind::Archer => Kind::Archer, EnemyKind::Oni => Kind::Oni,
            EnemyKind::Duelist => Kind::Duelist, EnemyKind::Looter => Kind::Looter,
            EnemyKind::Maiden => Kind::Maiden,
        };
        let mut a = Actor::from_kind(kind, x, y, rng);
        if kind == Kind::Duelist {
            // boss duelist naming per level is set by the game
        }
        a
    }
    pub fn center(&self) -> (f32, f32) { (self.x, self.y) }
    pub fn rand(&mut self) -> f32 {
        self.rng = self.rng.wrapping_mul(1664525).wrapping_add(1013904223);
        ((self.rng >> 8) & 0xFFFF) as f32 / 65535.0
    }
}
