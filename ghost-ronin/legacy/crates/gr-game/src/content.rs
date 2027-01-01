//! Story content: narrative arcs, dialogue lines, moral choices and endings.

pub struct Line {
    pub speaker: &'static str,
    pub text: &'static str,
}

pub struct Choice {
    pub text: &'static str,
    pub honor: i32,
    pub mercy: i32,
    pub reply: &'static str,
}

pub struct LevelScript {
    pub title: &'static str,
    pub subtitle: &'static str,
    pub music: &'static str,
    pub intro: &'static [Line],
    pub outro: &'static [Line],
    pub choices: &'static [Choice],
}

pub const TITLE: &str = "GHOST RONIN";
pub const TAGLINE: &str = "A mournful blade walks the ash of a broken land.";

pub const PROLOGUE: &[Line] = &[
    Line { speaker: "THE CHRONICLE", text: "1189. The Genpei War is over. The victors have become something worse." },
    Line { speaker: "THE CHRONICLE", text: "In Ashina Province, Lord Kurogane sold his own people to the Mongol sea-wolves." },
    Line { speaker: "THE CHRONICLE", text: "One man stood against him. His name was Kaze. They called him the Ghost." },
    Line { speaker: "THE CHRONICLE", text: "He was betrayed on the bridge at Kiyomizu, and his body was thrown to the river." },
    Line { speaker: "KAZE", text: "I did not drown. I did not wake. I am neither alive nor dead." },
    Line { speaker: "KAZE", text: "Above me I see the lanterns of my village burning. I will walk the land until order is restored." },
];

pub const CONTROLS: &[Line] = &[
    Line { speaker: "THE CHRONICLE", text: "MOVE: WASD / Arrows / D-Pad     LIGHT: J / Space / A     HEAVY: K / X" },
    Line { speaker: "THE CHRONICLE", text: "DODGE: L / X-key / B     GUARD: G / H / RB     SPIRIT SIGHT: F / Q" },
    Line { speaker: "THE CHRONICLE", text: "INTERACT & ADVANCE: E / Enter / Y     PAUSE: P / Esc / Start" },
    Line { speaker: "THE CHRONICLE", text: "Time your strike. Parry with Guard a heartbeat before the blow lands." },
];

pub const LEVELS: &[LevelScript] = &[
    LevelScript {
        title: "I. VILLAGE OF EMBERS",
        subtitle: "Ashina • Dusk",
        music: "music_fields",
        intro: &[
            Line { speaker: "KAZE", text: "Awai Village. I knew every roof here. The bandits have been kind enough to light them for me." },
            Line { speaker: "KAZE", text: "Find the shrine maiden, Hina. She still believes the dead keep their promises." },
        ],
        outro: &[
            Line { speaker: "HINA", text: "Kaze... the river gave you back. Then hear me: Kurogane's men took the torii road." },
            Line { speaker: "KAZE", text: "Then the torii road will open a path to him." },
        ],
        choices: &[
            Choice { text: "SPARE the young looter and send him home.", honor: 15, mercy: 15, reply: "Run. Tell the next village a ghost still keeps watch." },
            Choice { text: "STRIKE him down for the house he burned.", honor: -5, mercy: -20, reply: "The ash drinks his blood. It does not thank you." },
        ],
    },
    LevelScript {
        title: "II. THE WEEPING TORII",
        subtitle: "Torii Road • Nightfall",
        music: "music_village",
        intro: &[
            Line { speaker: "HINA", text: "A thousand gates, and under every one of them a ronin waits for you." },
            Line { speaker: "KAZE", text: "Then let them meet the reason I came back." },
        ],
        outro: &[
            Line { speaker: "KAZE", text: "Bamboo bends, but it does not break. Neither, it seems, do I." },
            Line { speaker: "HINA", text: "Beyond the gates lies the marsh. The lanterns there are not lit by the living." },
        ],
        choices: &[
            Choice { text: "Release the wounded spearman back to his lord.", honor: 20, mercy: 10, reply: "Go. Tell Kurogane what waits for him on the road." },
            Choice { text: "Leave no messenger to warn the castle.", honor: -10, mercy: -15, reply: "He kneels in the mud and does not rise." },
        ],
    },
    LevelScript {
        title: "III. LANTERN MARSH",
        subtitle: "Drowned Temple • Midnight",
        music: "music_marsh",
        intro: &[
            Line { speaker: "KAZE", text: "The fishermen say the marsh keeps the dead in debt. I intend to collect." },
            Line { speaker: "WISPS", text: "Lost soul... turn back... the water remembers you..." },
        ],
        outro: &[
            Line { speaker: "KAZE", text: "The lanterns burn without oil. Then something else feeds them." },
            Line { speaker: "HINA", text: "The mountain path. The castle gates are open for you. They think you are already dead." },
        ],
        choices: &[
            Choice { text: "Let the ghost-wisps carry the drowned souls home.", honor: 10, mercy: 25, reply: "The marsh grows quiet. Somewhere, a bell rings." },
            Choice { text: "Scatter the wisps and take their lantern-fire.", honor: -5, mercy: -10, reply: "Cold fire settles in your chest like a stone." },
        ],
    },
    LevelScript {
        title: "IV. THE ONI'S COURT",
        subtitle: "Kurogane Castle • Storm",
        music: "music_castle",
        intro: &[
            Line { speaker: "ONI", text: "Little ghost. My lord paid good silver to watch your shadow drown." },
            Line { speaker: "KAZE", text: "Silver floats. Try to remember that when you meet the river." },
        ],
        outro: &[
            Line { speaker: "KAZE", text: "The great hall is open. I can hear his blade on the floor." },
        ],
        choices: &[
            Choice { text: "SALUTE the fallen oni captain before passing.", honor: 25, mercy: 0, reply: "A warrior's end is honored, even in a traitor's house." },
            Choice { text: "SPIT on his banner and take the gate.", honor: -15, mercy: 0, reply: "The banner falls. The wind carries it nowhere." },
        ],
    },
    LevelScript {
        title: "V. CROWN OF ASH",
        subtitle: "The Keep • The Last Duel",
        music: "music_duel",
        intro: &[
            Line { speaker: "LORD KUROGANE", text: "Kaze. My oldest blade. I had hoped the river would keep you." },
            Line { speaker: "KAZE", text: "It kept me. It has been waiting for you." },
        ],
        outro: &[
            Line { speaker: "LORD KUROGANE", text: "Finish it, ghost... or has the dead learned mercy?" },
        ],
        choices: &[
            Choice { text: "SHEATHE your blade. Let the province judge him.", honor: 30, mercy: 20, reply: "Then let the living decide what the living deserve." },
            Choice { text: "END him. The ghost's debt is paid in blood.", honor: -20, mercy: -30, reply: "The blade falls once. The province is quiet." },
        ],
    },
];

pub struct Ending {
    pub title: &'static str,
    pub body: &'static [&'static str],
}

pub fn ending_for(honor: i32, mercy: i32) -> Ending {
    if honor >= 65 && mercy >= 55 {
        Ending {
            title: "ENDING — THE WIND THAT RETURNS",
            body: &[
                "The cherry trees of Ashina bloom a season early.",
                "The people say a pale ronin was seen on the torii road—",
                "and that the wind smelled of river water and peace.",
                "You honored the living and the dead.",
                "The Ghost Ronin is at rest.",
            ],
        }
    } else if mercy >= 50 {
        Ending {
            title: "ENDING — THE MERCIFUL SHADE",
            body: &[
                "Ashina remembers a presence that never spilled more blood than it had to.",
                "A quiet shrine is raised on the bridge at Kiyomizu.",
                "You are forgotten by lords, and kept by the poor.",
                "The Ghost Ronin walks on, unseen and unfeared.",
            ],
        }
    } else if honor >= 50 {
        Ending {
            title: "ENDING — THE STEEL THAT JUDGES",
            body: &[
                "The province is orderly. The fields are tilled in silence.",
                "Every village knows the law now: the ghost's law.",
                "No one sings on the torii road.",
                "The Ghost Ronin has restored order. It is not the same as peace.",
            ],
        }
    } else {
        Ending {
            title: "ENDING — THE CRIMSON GHOST",
            body: &[
                "Ashina is quiet in the way a battlefield is quiet.",
                "Ravens follow the pale figure through the burning villages.",
                "The river never gave you back. Something else did.",
                "The Ghost Ronin has become the storm it hunted.",
            ],
        }
    }
}
