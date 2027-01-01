// Story content, tiles, level builders, sprite sheets — web port of gr-game.

export const TITLE_LINES = [
  "  ____ _   _  ___  ____ _____   ____   ___  _   _ ___ _   _ ",
  " / ___| | | |/ _ \\/ ___|_   _| |  _ \\ / _ \\| \\ | |_ _| \\ | |",
  "| |  _| |_| | | | \\___ \\ | |   | |_) | | | |  \\| || ||  \\| |",
  "| |_| |  _  | |_| |___) || |   |  _ <| |_| | |\\  || || |\\  |",
  " \\____|_| |_|\\___/|____/ |_|   |_| \\_\\\\___/|_| \\_|___|_| \\_|",
];
export const TAGLINE = "~ a n  a s h - b o u n d  s p i r i t ~";

export const PROLOGUE = [
  ["THE CHRONICLE", "1189. The Genpei War is over. The victors have become something worse."],
  ["THE CHRONICLE", "In Ashina Province, Lord Kurogane sold his own people to the sea-wolves."],
  ["THE CHRONICLE", "One man stood against him. His name was Kaze. They called him the Ghost."],
  ["THE CHRONICLE", "He was betrayed on the bridge at Kiyomizu, and his body was thrown to the river."],
  ["KAZE", "I did not drown. I did not wake. I am neither alive nor dead."],
  ["KAZE", "Above me I see the lanterns of my village burning. I will walk the land until order is restored."],
];

export const LEVELS = [
  {
    title: "I. VILLAGE OF EMBERS", subtitle: "Ashina • Dusk",
    intro: [
      ["KAZE", "Awai Village. I knew every roof here. The bandits have been kind enough to light them for me."],
      ["KAZE", "Find the shrine maiden, Hina. She still believes the dead keep their promises."],
    ],
    outro: [
      ["HINA", "Kaze... the river gave you back. Then hear me: Kurogane's men took the torii road."],
      ["KAZE", "Then the torii road will open a path to him."],
    ],
    choices: [
      { text: "SPARE the young looter and send him home.", honor: 15, mercy: 15, reply: "Run. Tell the next village a ghost still keeps watch." },
      { text: "STRIKE him down for the house he burned.", honor: -5, mercy: -20, reply: "The ash drinks his blood. It does not thank you." },
    ],
  },
  {
    title: "II. THE WEEPING TORII", subtitle: "Torii Road • Nightfall",
    intro: [
      ["HINA", "A thousand gates, and under every one of them a ronin waits for you."],
      ["KAZE", "Then let them meet the reason I came back."],
    ],
    outro: [
      ["KAZE", "Bamboo bends, but it does not break. Neither, it seems, do I."],
      ["HINA", "Beyond the gates lies the marsh. The lanterns there are not lit by the living."],
    ],
    choices: [
      { text: "RELEASE the wounded spearman back to his lord.", honor: 20, mercy: 10, reply: "Go. Tell Kurogane what waits for him on the road." },
      { text: "Leave no messenger to warn the castle.", honor: -10, mercy: -15, reply: "He kneels in the mud and does not rise." },
    ],
  },
  {
    title: "III. LANTERN MARSH", subtitle: "Drowned Temple • Midnight",
    intro: [
      ["KAZE", "The fishermen say the marsh keeps the dead in debt. I intend to collect."],
      ["WISPS", "Lost soul... turn back... the water remembers you..."],
    ],
    outro: [
      ["KAZE", "The lanterns burn without oil. Then something else feeds them."],
      ["HINA", "The mountain path. The castle gates are open for you. They think you are already dead."],
    ],
    choices: [
      { text: "Let the ghost-wisps carry the drowned souls home.", honor: 10, mercy: 25, reply: "The marsh grows quiet. Somewhere, a bell rings." },
      { text: "Scatter the wisps and take their lantern-fire.", honor: -5, mercy: -10, reply: "Cold fire settles in your chest like a stone." },
    ],
  },
  {
    title: "IV. THE ONI'S COURT", subtitle: "Kurogane Castle • Storm",
    intro: [
      ["ONI", "Little ghost. My lord paid good silver to watch your shadow drown."],
      ["KAZE", "Silver floats. Try to remember that when you meet the river."],
    ],
    outro: [
      ["KAZE", "The great hall is open. I can hear his blade on the floor."],
    ],
    choices: [
      { text: "SALUTE the fallen oni captain before passing.", honor: 25, mercy: 0, reply: "A warrior's end is honored, even in a traitor's house." },
      { text: "SPIT on his banner and take the gate.", honor: -15, mercy: 0, reply: "The banner falls. The wind carries it nowhere." },
    ],
  },
  {
    title: "V. CROWN OF ASH", subtitle: "The Keep • The Last Duel",
    intro: [
      ["LORD KUROGANE", "Kaze. My oldest blade. I had hoped the river would keep you."],
      ["KAZE", "It kept me. It has been waiting for you."],
    ],
    outro: [
      ["LORD KUROGANE", "Finish it, ghost... or has the dead learned mercy?"],
    ],
    choices: [
      { text: "SHEATHE your blade. Let the province judge him.", honor: 30, mercy: 20, reply: "Then let the living decide what the living deserve." },
      { text: "END him. The ghost's debt is paid in blood.", honor: -20, mercy: -30, reply: "The blade falls once. The province is quiet." },
    ],
  },
];

export function endingFor(honor, mercy) {
  if (honor >= 65 && mercy >= 55) return { title: "ENDING — THE WIND THAT RETURNS", body: [
    "The cherry trees of Ashina bloom a season early.",
    "The people say a pale ronin was seen on the torii road—",
    "and that the wind smelled of river water and peace.",
    "You honored the living and the dead.",
    "The Ghost Ronin is at rest."] };
  if (mercy >= 50) return { title: "ENDING — THE MERCIFUL SHADE", body: [
    "Ashina remembers a presence that never spilled more blood than it had to.",
    "A quiet shrine is raised on the bridge at Kiyomizu.",
    "You are forgotten by lords, and kept by the poor.",
    "The Ghost Ronin walks on, unseen and unfeared."] };
  if (honor >= 50) return { title: "ENDING — THE STEEL THAT JUDGES", body: [
    "The province is orderly. The fields are tilled in silence.",
    "Every village knows the law now: the ghost's law.",
    "No one sings on the torii road.",
    "The Ghost Ronin has restored order. It is not the same as peace."] };
  return { title: "ENDING — THE CRIMSON GHOST", body: [
    "Ashina is quiet in the way a battlefield is quiet.",
    "Ravens follow the pale figure through the burning villages.",
    "The river never gave you back. Something else did.",
    "The Ghost Ronin has become the storm it hunted."] };
}

// ------------------------------------------------------------------ tiles

const T = (glyph, fg, bg, o = {}) => ({ glyph, fg, bg, solid: !!o.solid, opaque: !!o.opaque, emit: o.emit || null, bounce: o.bounce ?? 0, anim: o.anim || 0, kind: o.kind || "F" });

export const TILES = {
  // Ghost of Tsushima palette: jade grass, glowing teal water, gold lanterns, crimson torii, warm earth
  floor: T("·", [0.30, 0.32, 0.36], [0.11, 0.12, 0.15], { bounce: 0.6 }),
  path: T("·", [0.52, 0.43, 0.30], [0.13, 0.11, 0.08], { bounce: 0.5 }),
  grass: T("\"", [0.30, 0.56, 0.22], [0.05, 0.11, 0.05], { bounce: 0.55, anim: 1 }),
  water: T("~", [0.10, 0.50, 0.58], [0.02, 0.08, 0.13], { bounce: 0.95, anim: 2, emit: [0.015, 0.085, 0.105] }),
  wall: T("#", [0.52, 0.44, 0.36], [0.12, 0.10, 0.08], { solid: 1, opaque: 1, bounce: 0.3 }),
  roof: T("=", [0.60, 0.34, 0.18], [0.14, 0.09, 0.05], { solid: 1, opaque: 1, kind: "R" }),
  tree: T("&", [0.24, 0.50, 0.20], [0.03, 0.08, 0.035], { solid: 1, opaque: 1, anim: 3 }),
  rock: T("o", [0.48, 0.49, 0.52], [0.10, 0.11, 0.12], { solid: 1, opaque: 1, kind: "K" }),
  lantern: T("*", [1.0, 0.80, 0.40], [0.18, 0.11, 0.03], { solid: 1, opaque: 1, emit: [1.0, 0.66, 0.24], kind: "L" }),
  torii: T("H", [0.90, 0.24, 0.14], [0.18, 0.05, 0.03], { solid: 1, opaque: 1, emit: [0.55, 0.16, 0.08], kind: "T" }),
  bridge: T("=", [0.62, 0.48, 0.26], [0.12, 0.09, 0.05], { bounce: 0.5 }),
  ash: T(".", [0.42, 0.38, 0.34], [0.09, 0.085, 0.08], { bounce: 0.4 }),
  blood: T(",", [0.70, 0.14, 0.12], [0.13, 0.04, 0.04], { bounce: 0.4 }),
  ember: T("%", [1.0, 0.58, 0.22], [0.24, 0.08, 0.02], { emit: [0.95, 0.42, 0.14], kind: "E" }),
  void: T(" ", [0, 0, 0], [0, 0, 0], { kind: "V" }),
};

const clone = (t) => ({ ...t });

export class Grid {
  constructor(w, h, fill) { this.w = w; this.h = h; this.tiles = new Array(w * h).fill(fill); }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { return this.inb(x, y) ? this.tiles[y * this.w + x] : TILES.void; }
  set(x, y, t) { if (this.inb(x, y)) this.tiles[y * this.w + x] = t; }
  rect(x0, y0, x1, y1, t) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, t); }
  solid(x, y) { return !!this.get(x, y).solid; }
  opaque(x, y) { return !!this.get(x, y).opaque; }
}

function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 8) >>> 0; };
}

function scatter(g, seed, n, tile, x0, y0, x1, y1, avoid) {
  const r = lcg(seed); let placed = 0, tries = 0;
  while (placed < n && tries < n * 20) {
    tries++;
    const x = x0 + (r() % (x1 - x0 + 1)), y = y0 + (r() % (y1 - y0 + 1));
    if (avoid && avoid(x, y)) continue;
    if (g.solid(x, y) || g.get(x, y).kind === "V") continue;
    g.set(x, y, tile); placed++;
  }
}

function border(g, t) {
  for (let x = 0; x < g.w; x++) { g.set(x, 0, t); g.set(x, g.h - 1, t); }
  for (let y = 0; y < g.h; y++) { g.set(0, y, t); g.set(g.w - 1, y, t); }
}

function village() {
  const w = 92, h = 46, g = new Grid(w, h, TILES.grass), lamps = [];
  border(g, TILES.tree);
  for (let y = 2; y < h - 2; y++) for (let x = 76; x < 81; x++) g.set(x, y, TILES.water);
  for (let x = 76; x < 81; x++) g.set(x, 23, TILES.bridge);
  for (let x = 4; x < 76; x++) g.set(x, 23, TILES.path);
  for (let y = 4; y < 42; y++) g.set(40, y, TILES.path);
  const huts = [[8, 10], [18, 10], [28, 8], [8, 30], [20, 32], [30, 30], [50, 8], [60, 10], [52, 32], [62, 30], [44, 14], [44, 34]];
  huts.forEach(([hx, hy], hi) => {
    g.rect(hx, hy, hx + 8, hy + 5, TILES.wall);
    const dy = hy < 23 ? hy + 5 : hy;
    g.set(hx + 4, dy, TILES.floor);
    g.set(hx + 4, hy < 23 ? dy + 1 : dy - 1, TILES.floor);
    for (let x = hx; x <= hx + 8; x++) g.set(x, hy + 2, TILES.roof);
    for (let y = hy + 1; y < hy + 5; y++) for (let x = hx + 1; x < hx + 8; x++) g.set(x, y, TILES.floor);
    if (hi % 2 === 0) { g.set(hx + 2, hy + 3, TILES.ember); lamps.push([hx + 2, hy + 3, [1.0, 0.45, 0.16], 10, 0.9]); }
  });
  scatter(g, 7, 70, TILES.tree, 3, 3, w - 4, h - 4, (x, y) => y === 23 || x === 40 || (x >= 74 && x <= 82));
  scatter(g, 9, 26, TILES.rock, 3, 3, w - 4, h - 4, (x, y) => y === 23 || x === 40 || (x >= 74 && x <= 82));
  scatter(g, 11, 90, TILES.ash, 3, 3, w - 4, h - 4, (x, y) => y === 23 || x === 40 || (x >= 74 && x <= 82));
  for (let x = 6; x < 74; x += 12) { g.set(x, 22, TILES.lantern); lamps.push([x, 22, [1.0, 0.70, 0.29], 11, 1.2]); }
  g.set(72, 21, TILES.torii); g.set(72, 25, TILES.torii); g.set(72, 22, TILES.torii); g.set(72, 24, TILES.torii);
  return {
    name: "Awai Village", grid: g, lamps, spawn: [6, 23.5], exit: [74, 23], moon: [0.34, 0.36, 0.62], fog: 0.42,
    enemies: [["Bandit", 24, 21], ["Bandit", 33, 25], ["Bandit", 48, 21], ["Bandit", 56, 25], ["Bandit", 64, 22], ["Spearman", 68, 24], ["Looter", 71, 23], ["Maiden", 74, 23]],
  };
}

function toriiRoad() {
  const w = 100, h = 40, g = new Grid(w, h, TILES.grass), lamps = [];
  border(g, TILES.tree);
  for (let x = 3; x < w - 3; x++) { g.set(x, 20, TILES.path); g.set(x, 21, TILES.path); }
  for (let x = 46; x < 56; x++) for (let y = 12; y < 20; y++) { g.set(x, y, TILES.path); g.set(x + 1, y, TILES.path); }
  for (let x = 46; x < 58; x++) { g.set(x, 12, TILES.path); g.set(x, 11, TILES.path); }
  for (let x = 58; x < w - 4; x++) { g.set(x, 11, TILES.path); g.set(x, 12, TILES.path); }
  for (let y = 11; y < 21; y++) { g.set(64, y, TILES.path); g.set(65, y, TILES.path); }
  scatter(g, 3, 380, TILES.tree, 2, 2, w - 3, h - 3, (x, y) => y === 20 || y === 21 || y === 11 || y === 12 || (x >= 46 && x <= 58 && y >= 11 && y <= 20) || x === 64 || x === 65);
  for (let x = 8; x < w - 6; x += 9) {
    const row = (x < 46 || x > 66) ? 20 : 11;
    g.set(x, row - 1, TILES.torii); g.set(x, row + 2, TILES.torii);
    g.set(x, row, TILES.path); g.set(x, row + 1, TILES.path);
    g.set(x + 2, row - 1, TILES.lantern); lamps.push([x + 2, row - 1, [1.0, 0.60, 0.23], 10, 1.1]);
  }
  for (let x = 10; x < w - 8; x += 18) g.set(x, 19, TILES.rock);
  return {
    name: "Torii Road", grid: g, lamps, spawn: [5, 20.5], exit: [95, 20], moon: [0.20, 0.30, 0.58], fog: 0.6,
    enemies: [["Spearman", 16, 20.5], ["Archer", 26, 18], ["Spearman", 36, 21.5], ["Archer", 50, 15], ["Bandit", 52, 13], ["Spearman", 60, 11.5], ["Archer", 72, 12], ["Spearman", 78, 21], ["Duelist", 90, 20.5]],
  };
}

function marsh() {
  const w = 96, h = 46, g = new Grid(w, h, TILES.water), lamps = [];
  border(g, TILES.tree);
  const isl = (cx, cy, rx, ry) => { for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) { const dx = (x - cx) / rx, dy = (y - cy) / ry; if (dx * dx + dy * dy <= 1) g.set(x, y, TILES.floor); } };
  isl(12, 23, 9, 7); isl(38, 14, 11, 8); isl(46, 36, 10, 7); isl(72, 22, 12, 9); isl(88, 34, 6, 5);
  for (let x = 20; x < 29; x++) { g.set(x, 22, TILES.bridge); g.set(x, 23, TILES.bridge); }
  for (let i = 0; i < 16; i++) { g.set(34 + (i >> 1), 27 + i, TILES.bridge); g.set(35 + (i >> 1), 27 + i, TILES.bridge); }
  for (let i = 0; i < 18; i++) { g.set(55 + i, 33 - (i >> 1), TILES.bridge); g.set(55 + i, 34 - (i >> 1), TILES.bridge); }
  for (let i = 0; i < 12; i++) { g.set(84, 30 - i, TILES.bridge); g.set(85, 30 - i, TILES.bridge); }
  for (let x = 84; x < 89; x++) g.set(x, 33, TILES.bridge);
  [[25, 19, [0.29, 0.91, 0.75]], [30, 27, [0.29, 0.91, 0.75]], [51, 20, [0.48, 0.54, 1.0]], [58, 30, [0.29, 0.91, 0.75]], [68, 14, [0.48, 0.54, 1.0]], [78, 30, [0.29, 0.91, 0.75]], [84, 18, [0.48, 0.54, 1.0]]].forEach(([x, y, c]) => {
    g.set(x, y, TILES.bridge); g.set(x, y - 1, TILES.lantern); lamps.push([x, y - 1, c, 12, 1.4]);
  });
  scatter(g, 21, 34, TILES.rock, 4, 4, w - 5, h - 5, (x, y) => g.get(x, y) !== TILES.floor);
  scatter(g, 23, 40, TILES.grass, 4, 4, w - 5, h - 5, (x, y) => g.get(x, y) !== TILES.floor);
  return {
    name: "Lantern Marsh", grid: g, lamps, spawn: [6, 23], exit: [90, 34], moon: [0.08, 0.34, 0.44], fog: 0.9,
    enemies: [["Bandit", 14, 22], ["Archer", 38, 12], ["Spearman", 42, 16], ["Bandit", 46, 35], ["Oni", 72, 21], ["Archer", 76, 25], ["Duelist", 88, 34]],
  };
}

function court() {
  const w = 84, h = 42, g = new Grid(w, h, TILES.wall), lamps = [];
  const carve = (x0, y0, x1, y1) => g.rect(x0, y0, x1, y1, TILES.floor);
  carve(4, 16, 22, 26); carve(22, 20, 40, 22); carve(40, 8, 62, 34); carve(62, 20, 72, 22); carve(72, 10, 81, 32);
  g.rect(48, 14, 54, 28, TILES.blood);
  [[12, 19], [12, 23], [16, 19], [16, 23], [44, 12], [44, 30], [58, 12], [58, 30], [75, 14], [75, 28], [79, 14], [79, 28]].forEach(([x, y]) => g.set(x, y, TILES.rock));
  for (let x = 24; x < 40; x += 3) g.set(x, 21, TILES.blood);
  for (let x = 64; x < 72; x += 2) g.set(x, 21, TILES.blood);
  [[8, 18], [8, 24], [18, 18], [18, 24], [42, 10], [42, 32], [60, 10], [60, 32], [68, 19], [74, 12], [74, 30], [80, 17], [80, 25]].forEach(([x, y]) => {
    g.set(x, y, TILES.lantern); lamps.push([x, y, [1.0, 0.36, 0.16], 12, 1.35]);
  });
  return {
    name: "The Oni's Court", grid: g, lamps, spawn: [6, 21], exit: [80, 21], moon: [0.26, 0.15, 0.14], fog: 0.5,
    enemies: [["Bandit", 14, 20], ["Spearman", 18, 24], ["Archer", 44, 10], ["Archer", 44, 32], ["Bandit", 50, 20], ["Spearman", 56, 16], ["Spearman", 56, 26], ["Oni", 68, 21], ["Archer", 77, 12], ["Spearman", 78, 26], ["Duelist", 78, 30]],
  };
}

function crown() {
  const w = 72, h = 40, g = new Grid(w, h, TILES.wall), lamps = [];
  g.rect(3, 18, 20, 22, TILES.floor); g.rect(20, 19, 30, 21, TILES.path); g.rect(30, 6, 68, 34, TILES.floor);
  [[34, 10], [34, 30], [44, 10], [44, 30], [54, 10], [54, 30], [64, 10], [64, 30]].forEach(([x, y]) => g.set(x, y, TILES.rock));
  for (let x = 31; x < 68; x += 2) g.set(x, 20, TILES.blood);
  g.rect(62, 17, 66, 23, TILES.path);
  [[32, 8, [1.0, 0.29, 0.16]], [32, 32, [1.0, 0.29, 0.16]], [41, 8, [1.0, 0.48, 0.23]], [41, 32, [1.0, 0.48, 0.23]], [50, 8, [1.0, 0.29, 0.16]], [50, 32, [1.0, 0.29, 0.16]], [59, 8, [1.0, 0.48, 0.23]], [59, 32, [1.0, 0.48, 0.23]], [67, 12, [1.0, 0.35, 0.16]], [67, 28, [1.0, 0.35, 0.16]], [67, 20, [1.0, 0.70, 0.29]], [10, 17, [1.0, 0.70, 0.29]], [10, 23, [1.0, 0.70, 0.29]]].forEach(([x, y, c]) => {
    g.set(x, y, TILES.lantern); lamps.push([x, y, c, 12, 1.35]);
  });
  return {
    name: "Crown of Ash", grid: g, lamps, spawn: [6, 20.5], exit: [64, 20], moon: [0.22, 0.13, 0.22], fog: 0.55,
    enemies: [["Spearman", 16, 20.5], ["Archer", 38, 13], ["Archer", 38, 27], ["Oni", 48, 20.5], ["Spearman", 56, 15], ["Spearman", 56, 26], ["Duelist", 63, 20.5]],
  };
}

export function buildLevel(i) {
  return [village, toriiRoad, marsh, court, crown][i]();
}

// ------------------------------------------------------------------ sprites

const R = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

export const SPRITES = {
  player: {
    pal: { "#": R(0xbfd8e8), o: R(0xf2f6fa), "/": R(0xe8eef4), "\\": R(0xe8eef4), ":": R(0xb03040), "~": R(0x7fd8e8), "|": R(0xd8e4f0) },
    clips: {
      idle: { fps: 2, loop: true, frames: [[" .#.  ", " #o#  ", " ###/ ", " #:#  ", " # #  "], [" .#.  ", " #o#  ", " ###| ", " #:#  ", " # #  "], [" .#.  ", " #o#  ", " ###/ ", " #:#  ", "  #   "]] },
      walk: { fps: 7, loop: true, frames: [[" .#.  ", " #o#  ", " ###/ ", " #:#  ", " #  # "], [" .#.  ", " #o#  ", " ###/ ", " #:#  ", "  ##  "], [" .#.  ", " #o#  ", " ###\\ ", " #:#  ", " #  # "], [" .#.  ", " #o#  ", " ###/ ", " #:#  ", "  ##  "]] },
      atk1: { fps: 16, loop: false, frames: [[" .#./ ", " #o#  ", " ###  ", " #:#  ", " #  # "], [" .#.  ", " #o#/ ", " ###  ", " #:#  ", " #  # "], [" .#.  ", " #o#  ", " ######", " #:#  ", " #  # "]] },
      atk2: { fps: 16, loop: false, frames: [[" .#.  ", " #o#  ", " ###/ ", " #:#  ", " #  # "], [" .#.  ", " #o#  ", "#####/", " #:#  ", "  ##  "], [" .#.  ", " #o#  ", " ###\\ ", " #:#  ", " #  # "]] },
      atk3: { fps: 14, loop: false, frames: [[" .#.  ", " #o#\\ ", " ###  ", " #:#  ", " #  # "], [" .#.  ", " #o#  ", " ###\\ ", " #:#  ", " #   #"], [" .#.  ", " #o#  ", " ###  ", " #:#  ", " #  # "]] },
      heavy: { fps: 11, loop: false, frames: [["~.#.~ ", " #o#  ", " ###  ", " #:#  ", " #  # "], [" .#.  ", " #o#\\ ", "###   ", " #:#  ", " #  # "], [" .#.  ", " #o#  ", "#####/", " #:#  ", " #  # "], [" .#.  ", " #o#  ", " ###  ", " #:#  ", " #  # "]] },
      dodge: { fps: 14, loop: false, frames: [["~.#.  ", " #o#  ", " ###/ ", " #:#  ", "  ##  "], [" ~.#. ", "  #o# ", "  ###/", "  #:# ", "   #  "], ["  .#. ", "  #o# ", "  ###/", "  #:# ", "   #  "]] },
      guard: { fps: 3, loop: true, frames: [[" .#.  ", " #o#| ", " ###| ", " #:#| ", " # #  "]] },
      hit: { fps: 12, loop: false, frames: [[" .#.  ", " #o#  ", " ~~~  ", " #:#  ", " #  # "], [" .#.  ", " #o#  ", " ###  ", " #:#  ", " #  # "]] },
      dead: { fps: 4, loop: false, frames: [[" .#.  ", " #o#  ", " ~~~  ", "  #   ", "   ~~ "], ["  .#. ", "  #o# ", "  ~~~ ", "   #  ", "  ~~  "], ["   ~  ", "  .#. ", "  #o# ", "  ~~~ ", "  ~~  "]] },
      spirit: { fps: 6, loop: true, frames: [["~ .#. ~", "# #o# #", "~ ### ~", "# #:# #", "~ # # ~"], ["# .#. #", "~ #o# ~", "# ### #", "~ #:# ~", "# # # #"]] },
    },
  },
  bandit: {
    pal: { b: R(0xb5502e), x: R(0x6e2b1e), o: R(0xe8c9a0), "/": R(0xcfd6dc), "#": R(0x7a3b22), "~": R(0x8a5a44) },
    clips: {
      idle: { fps: 2, loop: true, frames: [[" .b.  ", " bo#/ ", " ###  ", " # #  "], [" .b.  ", " bo#  ", " ##x/ ", " # #  "]] },
      walk: { fps: 6, loop: true, frames: [[" .b.  ", " bo#/ ", " ###  ", " #  # "], [" .b.  ", " bo#/ ", " ###  ", "  ##  "]] },
      atk: { fps: 9, loop: false, frames: [[" .b./ ", " bo#  ", " ###  ", " # #  "], [" .b.  ", " bo#  ", " ####/", " # #  "], [" .b.  ", " bo#  ", " ###  ", " # #  "]] },
      hit: { fps: 10, loop: false, frames: [[" .b.  ", " bo#  ", " ~#~  ", " # #  "], [" .b.  ", " bo#  ", " ###  ", " # #  "]] },
      dead: { fps: 3, loop: false, frames: [[" .b.  ", " bo#  ", " ~##  ", " # #  "], ["      ", " ~~~  ", " bbo  ", " ##x  "]] },
    },
  },
  spearman: {
    pal: { s: R(0x4e6e9e), "#": R(0x34507a), o: R(0xe8c9a0), "-": R(0xcfd6dc), ">": R(0xf0f4f8), "~": R(0x8a9ab8) },
    clips: {
      idle: { fps: 2, loop: true, frames: [["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", " # #  "]] },
      walk: { fps: 6, loop: true, frames: [["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", " #  # "], ["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", "  ##  "]] },
      atk: { fps: 8, loop: false, frames: [["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", " # #  "], ["   >  ", "   -  ", " .s.- ", " #o#  ", " ##   ", " # #  "], ["    > ", "    - ", " .s. -", " #o#  ", " ##   ", " # #  "], ["  >   ", "  -   ", " .s.  ", " #o#  ", " ##-  ", " # #  "]] },
      hit: { fps: 10, loop: false, frames: [[" .s.  ", " #o#  ", " ~#~  ", " # #  ", "  -   ", "  >   "], [" .s.  ", " #o#  ", " ##-  ", " # #  ", "      ", "      "]] },
      dead: { fps: 3, loop: false, frames: [[" .s.  ", " #o#  ", " ~##  ", " # #  ", "      ", "      "], ["      ", " ~~~  ", " sso  ", " ###  ", "  -   ", "  >   "]] },
    },
  },
  archer: {
    pal: { a: R(0x5e7a3a), "#": R(0x3e5528), o: R(0xe8c9a0), ")": R(0xb89b60), "(": R(0xb89b60), "-": R(0xe0e6ec), "~": R(0x93a87a) },
    clips: {
      idle: { fps: 2, loop: true, frames: [[" .a.  ", " #o#) ", " ##( -", " # #  "], [" .a.  ", " #o#) ", " ##(- ", " # #  "]] },
      walk: { fps: 6, loop: true, frames: [[" .a.  ", " #o#) ", " ##( -", " #  # "], [" .a.  ", " #o#) ", " ##(- ", "  ##  "]] },
      atk: { fps: 7, loop: false, frames: [[" .a.  ", " #o#) ", " ##(- ", " # #  "], [" .a.  ", " #o#)-", " ##(  ", " # #  "], [" .a.  ", " #o#) ", " ##( -", " # #  "]] },
      hit: { fps: 10, loop: false, frames: [[" .a.  ", " #o#  ", " ~#~  ", " # #  "], [" .a.  ", " #o#  ", " ##   ", " # #  "]] },
      dead: { fps: 3, loop: false, frames: [[" .a.  ", " #o#  ", " ~##  ", " # #  "], ["      ", " ~~~  ", " aao  ", " ###  "]] },
    },
  },
  oni: {
    pal: { O: R(0xc03030), "#": R(0x7a1e1e), o: R(0xffd24a), "/": R(0xd0d6dc), "^": R(0xf0e0c0), "~": R(0xe05030) },
    clips: {
      idle: { fps: 2, loop: true, frames: [[" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "]] },
      walk: { fps: 4, loop: true, frames: [[" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", " #   # "], [" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "]] },
      atk: { fps: 6, loop: false, frames: [[" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "], [" ^   ^ ", " O#o#O/", " ##/## ", " ####  ", "  # #  "], [" ^   ^ ", " O#o#O ", " ######", " ####  ", "  # #  "], [" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "]] },
      hit: { fps: 8, loop: false, frames: [[" ^   ^ ", " O#o#O ", " ##~## ", " ####  ", "  # #  "], [" ^   ^ ", " O#o#O ", " ##/## ", " ####  ", "  # #  "]] },
      dead: { fps: 3, loop: false, frames: [[" ~   ~ ", " O#o#O ", " ##~## ", " ####  ", "  # #  "], ["      ", " ~~~  ", " OO#O  ", " ####  ", "  ~~  "]] },
    },
  },
  duelist: {
    pal: { D: R(0xe8e4da), "#": R(0x9aa0aa), o: R(0xf6fafc), "/": R(0xd8e8f0), "\\": R(0xd8e8f0), "^": R(0xe8c860), "~": R(0xc0d0e0) },
    clips: {
      idle: { fps: 2, loop: true, frames: [[" ^^.   ", " D#o#  ", " ###/  ", " ###   ", " # #   "], [" ^^.   ", " D#o#  ", " ###\\  ", " ###   ", " # #   "]] },
      walk: { fps: 5, loop: true, frames: [[" ^^.   ", " D#o#  ", " ###/  ", " ###   ", " #  #  "], [" ^^.   ", " D#o#  ", " ###/  ", " ###   ", "  ##   "]] },
      atk: { fps: 9, loop: false, frames: [[" ^^. / ", " D#o#  ", " ###   ", " ###   ", " # #   "], [" ^^.   ", " D#o#/ ", " ###   ", " ###   ", " # #   "], [" ^^.   ", " D#o#  ", " ######", " ###   ", " # #   "], [" ^^.   ", " D#o#  ", " ###   ", " ###   ", " # #   "]] },
      hit: { fps: 9, loop: false, frames: [[" ^^.   ", " D#o#  ", " ~##~  ", " ###   ", " # #   "], [" ^^.   ", " D#o#  ", " ###/  ", " ###   ", " # #   "]] },
      dead: { fps: 3, loop: false, frames: [[" ^^.   ", " D#o#  ", " ~##~  ", " ###   ", " # #   "], ["      ", " ~~~  ", " DD#o  ", " ###   ", "~~    "]] },
    },
  },
  maiden: {
    pal: { m: R(0xf2eee4), "#": R(0xc03030), o: R(0xe8c9a0), w: R(0x2a2020), "/": R(0xc8a050) },
    clips: {
      idle: { fps: 2, loop: true, frames: [[" .m.  ", " wom  ", " #m#  ", " #m#  ", "  m   "], [" .m.  ", " wom  ", " ###  ", " #m#  ", "  m   "]] },
      walk: { fps: 5, loop: true, frames: [[" .m.  ", " wom  ", " #m#  ", " #m#  ", "  m m "], [" .m.  ", " wom  ", " #m#  ", " ##m  ", "  m   "]] },
      talk: { fps: 4, loop: true, frames: [[" .m.  ", " wom  ", " #m# /", " #m#  ", "  m   "], [" .m.  ", " wom  ", " #m#  ", " #m#  ", "  m   "]] },
    },
  },
  wisp: {
    pal: { "~": R(0x7fd8e8), "*": R(0xe8ffff), o: R(0x2a8aa8) },
    clips: {
      idle: { fps: 5, loop: true, frames: [["  ~  ", " ~*~ ", "~*o*~", " ~*~ ", "  ~  "], ["  *  ", " ~*~ ", "*~o*~", " ~*~ ", "  *  "], ["  ~  ", " ~*~ ", "~*o~*", " ~*~ ", "  ~  "]] },
    },
  },
};

// Enemy archetypes: hp, speed, range, dmg, aggro, sheet, name, boss, neutral
export const KINDS = {
  Player:    { sheet: "player",   hp: 100, speed: 5.6, range: 2.0, dmg: 14, aggro: 0,  team: "P", name: "KAZE" },
  Bandit:    { sheet: "bandit",   hp: 34,  speed: 2.7, range: 1.5, dmg: 9,  aggro: 8.5, team: "E", name: "Ashigaru Bandit" },
  Looter:    { sheet: "bandit",   hp: 34,  speed: 2.7, range: 1.5, dmg: 0,  aggro: 0,  team: "N", name: "Frightened Looter" },
  Spearman:  { sheet: "spearman", hp: 42,  speed: 2.2, range: 2.9, dmg: 13, aggro: 9,  team: "E", name: "Spearman" },
  Archer:    { sheet: "archer",   hp: 26,  speed: 2.0, range: 7.5, dmg: 8,  aggro: 11, team: "E", name: "Ashina Archer" },
  Oni:       { sheet: "oni",      hp: 120, speed: 1.7, range: 1.9, dmg: 22, aggro: 9,  team: "E", name: "Oni Captain", boss: true },
  Duelist:   { sheet: "duelist",  hp: 110, speed: 3.2, range: 1.9, dmg: 16, aggro: 10, team: "E", name: "Blade-Broken Duelist", boss: true },
  Maiden:    { sheet: "maiden",   hp: 50,  speed: 2.0, range: 0,   dmg: 0,  aggro: 0,  team: "N", name: "Hina" },
  Wisp:      { sheet: "wisp",     hp: 1,   speed: 1.2, range: 0,   dmg: 0,  aggro: 0,  team: "N", name: "Wisp", ethereal: true },
};
export const BOSS_NAMES = ["", "JUBEI, THE BLADE-BROKEN", "THE MARSH ONI", "ONI GENERAL GORŌ", "LORD KUROGANE"];
