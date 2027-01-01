//! ASCII sprite sheets. Every frame is a small glyph grid; palette maps glyph -> color.
use gr_engine::anim::{Clip, SpriteSheet};
use gr_engine::color::Rgb;

fn c(h: u32) -> Rgb { Rgb::from_hex(h) }

fn sheet(name: &'static str, palette: Vec<(char, Rgb)>, clips: Vec<Clip>) -> SpriteSheet {
    SpriteSheet { name, palette, clips }
}

fn clip(name: &'static str, fps: f32, looping: bool, frames: Vec<Vec<&'static str>>) -> Clip {
    Clip { name, frames, fps, looping }
}

pub fn player() -> SpriteSheet {
    sheet(
        "ghost_ronin",
        vec![
            ('#', c(0xBFD8E8)), ('o', c(0xF2F6FA)), ('/', c(0xE8EEF4)), ('\\', c(0xE8EEF4)),
            (':', c(0xB03040)), ('~', c(0x7FD8E8)), ('|', c(0xD8E4F0)),
        ],
        vec![
            clip("idle", 2.0, true, vec![
                vec![" .#.  ", " #o#  ", " ###/ ", " #:#  ", " # #  "],
                vec![" .#.  ", " #o#  ", " ###| ", " #:#  ", " # #  "],
                vec![" .#.  ", " #o#  ", " ###/ ", " #:#  ", "  #   "],
            ]),
            clip("walk", 7.0, true, vec![
                vec![" .#.  ", " #o#  ", " ###/ ", " #:#  ", " #  # "],
                vec![" .#.  ", " #o#  ", " ###/ ", " #:#  ", "  ##  "],
                vec![" .#.  ", " #o#  ", " ###\\ ", " #:#  ", " #  # "],
                vec![" .#.  ", " #o#  ", " ###/ ", " #:#  ", "  ##  "],
            ]),
            clip("atk1", 16.0, false, vec![
                vec![" .#./ ", " #o#  ", " ###  ", " #:#  ", " #  # "],
                vec![" .#.  ", " #o#/ ", " ###  ", " #:#  ", " #  # "],
                vec![" .#.  ", " #o#  ", " ######", " #:#  ", " #  # "],
            ]),
            clip("atk2", 16.0, false, vec![
                vec![" .#.  ", " #o#  ", " ###/ ", " #:#  ", " #  # "],
                vec![" .#.  ", " #o#  ", "#####/", " #:#  ", "  ##  "],
                vec![" .#.  ", " #o#  ", " ###\\ ", " #:#  ", " #  # "],
            ]),
            clip("atk3", 14.0, false, vec![
                vec![" .#.  ", " #o#\\ ", " ###  ", " #:#  ", " #  # "],
                vec![" .#.  ", " #o#  ", " ###\\ ", " #:#  ", " #   #"],
                vec![" .#.  ", " #o#  ", " ###  ", " #:#  ", " #  # "],
            ]),
            clip("heavy", 11.0, false, vec![
                vec!["~.#.~ ", " #o#  ", " ###  ", " #:#  ", " #  # "],
                vec![" .#.  ", " #o#\\ ", "###   ", " #:#  ", " #  # "],
                vec![" .#.  ", " #o#  ", "#####/", " #:#  ", " #  # "],
                vec![" .#.  ", " #o#  ", " ###  ", " #:#  ", " #  # "],
            ]),
            clip("dodge", 14.0, false, vec![
                vec!["~.#.  ", " #o#  ", " ###/ ", " #:#  ", "  ##  "],
                vec![" ~.#. ", "  #o# ", "  ###/", "  #:# ", "   #  "],
                vec!["  .#. ", "  #o# ", "  ###/", "  #:# ", "   #  "],
            ]),
            clip("guard", 3.0, true, vec![
                vec![" .#.  ", " #o#| ", " ###| ", " #:#| ", " # #  "],
                vec![" .#.  ", " #o#| ", " ###| ", " #:#| ", " # #  "],
            ]),
            clip("hit", 12.0, false, vec![
                vec![" .#.  ", " #o#  ", " ~~~  ", " #:#  ", " #  # "],
                vec![" .#.  ", " #o#  ", " ###  ", " #:#  ", " #  # "],
            ]),
            clip("dead", 4.0, false, vec![
                vec![" .#.  ", " #o#  ", " ~~~  ", "  #   ", "   ~~ "],
                vec!["  .#. ", "  #o# ", "  ~~~ ", "   #  ", "  ~~  "],
                vec!["   ~  ", "  .#. ", "  #o# ", "  ~~~ ", "  ~~  "],
            ]),
            clip("spirit", 6.0, true, vec![
                vec!["~ .#. ~", "# #o# #", "~ ### ~", "# #:# #", "~ # # ~"],
                vec!["# .#. #", "~ #o# ~", "# ### #", "~ #:# ~", "# # # #"],
            ]),
        ],
    )
}

pub fn bandit() -> SpriteSheet {
    sheet(
        "bandit",
        vec![('b', c(0xB5502E)), ('x', c(0x6E2B1E)), ('o', c(0xE8C9A0)), ('/', c(0xCFD6DC)), ('#', c(0x7A3B22))],
        vec![
            clip("idle", 2.0, true, vec![
                vec![" .b.  ", " bo#/ ", " ###  ", " # #  "],
                vec![" .b.  ", " bo#  ", " ##x/ ", " # #  "],
            ]),
            clip("walk", 6.0, true, vec![
                vec![" .b.  ", " bo#/ ", " ###  ", " #  # "],
                vec![" .b.  ", " bo#/ ", " ###  ", "  ##  "],
            ]),
            clip("atk", 9.0, false, vec![
                vec![" .b./ ", " bo#  ", " ###  ", " # #  "],
                vec![" .b.  ", " bo#  ", " ####/", " # #  "],
                vec![" .b.  ", " bo#  ", " ###  ", " # #  "],
            ]),
            clip("hit", 10.0, false, vec![
                vec![" .b.  ", " bo#  ", " ~#~  ", " # #  "],
                vec![" .b.  ", " bo#  ", " ###  ", " # #  "],
            ]),
            clip("dead", 3.0, false, vec![
                vec![" .b.  ", " bo#  ", " ~##  ", " # #  "],
                vec!["      ", " ~~~  ", " bbo  ", " ##x  "],
            ]),
        ],
    )
}

pub fn spearman() -> SpriteSheet {
    sheet(
        "spearman",
        vec![('s', c(0x4E6E9E)), ('#', c(0x34507A)), ('o', c(0xE8C9A0)), ('-', c(0xCFD6DC)), ('>', c(0xF0F4F8)), ('~', c(0x8A9AB8))],
        vec![
            clip("idle", 2.0, true, vec![
                vec!["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", " # #  "],
                vec!["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", " # #  "],
            ]),
            clip("walk", 6.0, true, vec![
                vec!["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", " #  # "],
                vec!["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", "  ##  "],
            ]),
            clip("atk", 8.0, false, vec![
                vec!["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", " # #  "],
                vec!["   >  ", "   -  ", " .s.- ", " #o#  ", " ##   ", " # #  "],
                vec!["    > ", "    - ", " .s. -", " #o#  ", " ##   ", " # #  "],
                vec!["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", " # #  "],
            ]),
            clip("hit", 10.0, false, vec![
                vec![" .s.  ", " #o#  ", " ~#~  ", " # #  ", "  -   ", "  >   "],
                vec![" .s.  ", " #o#  ", " ##-  ", " # #  ", "      ", "      "],
            ]),
            clip("dead", 3.0, false, vec![
                vec![" .s.  ", " #o#  ", " ~##  ", " # #  ", "      ", "      "],
                vec!["      ", " ~~~  ", " sso  ", " ###  ", "  -   ", "  >   "],
            ]),
        ],
    )
}

pub fn archer() -> SpriteSheet {
    sheet(
        "archer",
        vec![('a', c(0x5E7A3A)), ('#', c(0x3E5528)), ('o', c(0xE8C9A0)), (')', c(0xB89B60)), ('(', c(0xB89B60)), ('-', c(0xE0E6EC)), ('~', c(0x93A87A))],
        vec![
            clip("idle", 2.0, true, vec![
                vec![" .a.  ", " #o#) ", " ##( -", " # #  "],
                vec![" .a.  ", " #o#) ", " ##(- ", " # #  "],
            ]),
            clip("walk", 6.0, true, vec![
                vec![" .a.  ", " #o#) ", " ##( -", " #  # "],
                vec![" .a.  ", " #o#) ", " ##(- ", "  ##  "],
            ]),
            clip("atk", 7.0, false, vec![
                vec![" .a.  ", " #o#) ", " ##(- ", " # #  "],
                vec![" .a.  ", " #o#)-", " ##(  ", " # #  "],
                vec![" .a.  ", " #o#) ", " ##( -", " # #  "],
            ]),
            clip("hit", 10.0, false, vec![
                vec![" .a.  ", " #o#  ", " ~#~  ", " # #  "],
                vec![" .a.  ", " #o#  ", " ##   ", " # #  "],
            ]),
            clip("dead", 3.0, false, vec![
                vec![" .a.  ", " #o#  ", " ~##  ", " # #  "],
                vec!["      ", " ~~~  ", " aao  ", " ###  "],
            ]),
        ],
    )
}

pub fn oni() -> SpriteSheet {
    sheet(
        "oni",
        vec![('O', c(0xC03030)), ('#', c(0x7A1E1E)), ('o', c(0xFFD24A)), ('/', c(0xD0D6DC)), ('^', c(0xF0E0C0)), ('~', c(0xE05030))],
        vec![
            clip("idle", 2.0, true, vec![
                vec![" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "],
                vec![" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "],
            ]),
            clip("walk", 4.0, true, vec![
                vec![" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", " #   # "],
                vec![" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "],
            ]),
            clip("atk", 6.0, false, vec![
                vec![" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "],
                vec![" ^   ^ ", " O#o#O/", " ##/## ", " ####  ", "  # #  "],
                vec![" ^   ^ ", " O#o#O ", " ######", " ####  ", "  # #  "],
                vec![" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "],
            ]),
            clip("hit", 8.0, false, vec![
                vec![" ^   ^ ", " O#o#O ", " ##~## ", " ####  ", "  # #  "],
                vec![" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "],
            ]),
            clip("dead", 3.0, false, vec![
                vec![" ~   ~ ", " O#o#O ", " ##~## ", " ####  ", "  # #  "],
                vec!["      ", " ~~~  ", " OO#O  ", " ####  ", "  ~~  "],
            ]),
        ],
    )
}

pub fn duelist() -> SpriteSheet {
    sheet(
        "duelist",
        vec![('D', c(0xE8E4DA)), ('#', c(0x9AA0AA)), ('o', c(0xF6FAFC)), ('/', c(0xD8E8F0)), ('\\', c(0xD8E8F0)), ('^', c(0xE8C860)), ('~', c(0xC0D0E0))],
        vec![
            clip("idle", 2.0, true, vec![
                vec![" ^^.   ", " D#o#  ", " ###/  ", " ###   ", " # #   "],
                vec![" ^^.   ", " D#o#  ", " ###\\  ", " ###   ", " # #   "],
            ]),
            clip("walk", 5.0, true, vec![
                vec![" ^^.   ", " D#o#  ", " ###/  ", " ###   ", " #  #  "],
                vec![" ^^.   ", " D#o#  ", " ###/  ", " ###   ", "  ##   "],
            ]),
            clip("atk", 9.0, false, vec![
                vec![" ^^. / ", " D#o#  ", " ###   ", " ###   ", " # #   "],
                vec![" ^^.   ", " D#o#/ ", " ###   ", " ###   ", " # #   "],
                vec![" ^^.   ", " D#o#  ", " ######", " ###   ", " # #   "],
                vec![" ^^.   ", " D#o#  ", " ###   ", " ###   ", " # #   "],
            ]),
            clip("hit", 9.0, false, vec![
                vec![" ^^.   ", " D#o#  ", " ~##~  ", " ###   ", " # #   "],
                vec![" ^^.   ", " D#o#  ", " ###/  ", " ###   ", " # #   "],
            ]),
            clip("dead", 3.0, false, vec![
                vec![" ^^.   ", " D#o#  ", " ~##~  ", " ###   ", " # #   "],
                vec!["      ", " ~~~  ", " DD#o  ", " ###   ", "~~    "],
            ]),
        ],
    )
}

pub fn maiden() -> SpriteSheet {
    sheet(
        "maiden",
        vec![('m', c(0xF2EEE4)), ('#', c(0xC03030)), ('o', c(0xE8C9A0)), ('w', c(0x2A2020)), ('/', c(0xC8A050))],
        vec![
            clip("idle", 2.0, true, vec![
                vec![" .m.  ", " wom  ", " #m#  ", " #m#  ", "  m   "],
                vec![" .m.  ", " wom  ", " ###  ", " #m#  ", "  m   "],
            ]),
            clip("walk", 5.0, true, vec![
                vec![" .m.  ", " wom  ", " #m#  ", " #m#  ", "  m m "],
                vec![" .m.  ", " wom  ", " #m#  ", " ##m  ", "  m   "],
            ]),
            clip("talk", 4.0, true, vec![
                vec![" .m.  ", " wom  ", " #m# /", " #m#  ", "  m   "],
                vec![" .m.  ", " wom  ", " #m#  ", " #m#  ", "  m   "],
            ]),
        ],
    )
}

pub fn wisp() -> SpriteSheet {
    sheet(
        "wisp",
        vec![('~', c(0x7FD8E8)), ('*', c(0xE8FFFF)), ('o', c(0x2A8AA8))],
        vec![
            clip("idle", 5.0, true, vec![
                vec!["  ~  ", " ~*~ ", "~*o*~", " ~*~ ", "  ~  "],
                vec!["  *  ", " ~*~ ", "*~o*~", " ~*~ ", "  *  "],
                vec!["  ~  ", " ~*~ ", "~*o~*", " ~*~ ", "  ~  "],
            ]),
        ],
    )
}
