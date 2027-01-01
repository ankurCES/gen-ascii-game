// Everything you hear, written in Walzer (engine/vendor/walzer). A scene's music is data (the `music`
// statement), so a model can compose without any of its text being run as code.
import * as W from '../vendor/walzer/index.js';
const { chord, degree, note, sound, stack, song, rand, perlin, sine, saw } = W;

/** Named scores: the same fields as the `music` statement. */
export const SONGS = {
  calm: { key: 'D:ritusen', bpm: 72, chords: 'Dadd9 Gmaj7 Bm7 A7sus4', lead: '<[0 ~ 2 4 ~ 3 ~ ~] [~ ~ 5 4 ~ 2 ~ ~] [1 ~ ~ 3 ~ ~ 2 ~] ~>', voice: 'harp', pad: 'warm', bass: 'drone', drums: 'none' },
  mystery: { key: 'C#:hirajoshi', bpm: 66, chords: 'C#m9 Amaj7 F#m9 G#m7', lead: '<[0 ~ ~ 3 ~ 2 ~ ~] ~ [4 ~ 3 ~ ~ 1 ~ ~] [~ ~ ~ 2 ~ ~ 0 ~]>', voice: 'kalimba', pad: 'breath', bass: 'drone', drums: 'heart' },
  tense: { key: 'C:phrygian', bpm: 96, chords: 'Cm Dbmaj7 Cm Bbm7', lead: '<[0 ~ 1 ~ 0 ~ ~ ~] [~ 4 ~ 3 ~ 1 ~ ~]>', voice: 'marimba', pad: 'strings', bass: 'pulse', drums: 'ritual' },
  battle: { key: 'D:iwato', bpm: 132, chords: 'Dm Ebmaj7 Dm Cm7', lead: '<[0 0 ~ 2 ~ 1 0 ~] [3 ~ 2 ~ 4 3 ~ 1]>', voice: 'brass', pad: 'strings', bass: 'drive', drums: 'taiko' },
  sorrow: { key: 'B:minor', bpm: 58, chords: 'Bm9 Gmaj7 Em9 F#m7', lead: '<[4 ~ ~ 2 ~ ~ 1 ~] [0 ~ ~ ~ ~ ~ ~ ~] [3 ~ ~ 2 ~ ~ 4 ~] ~>', voice: 'piano', pad: 'breath', bass: 'drone', drums: 'none' },
  wonder: { key: 'E:lydian', bpm: 84, chords: 'Emaj9 F#7 G#m7 Bmaj7', lead: '<[0 2 4 ~ 6 ~ 4 ~] [7 ~ 6 4 ~ 2 ~ ~]>', voice: 'vibes', pad: 'choir', bass: 'pulse', drums: 'none' },
  synth: { key: 'A:dorian', bpm: 104, chords: 'Am9 D7 Fmaj7 Em7', lead: '<[0 ~ 2 ~ 4 ~ 6 4] [~ 3 ~ 2 ~ 0 ~ ~]>', voice: 'lead', pad: 'neon', bass: 'drive', drums: 'electro' },
  dread: { key: 'G:locrian', bpm: 54, chords: 'Gm Gm Ebm Abm', lead: '<~ [~ ~ ~ 0 ~ ~ 1 ~] ~ [~ 4 ~ ~ ~ ~ ~ ~]>', voice: 'bell', pad: 'strings', bass: 'drone', drums: 'heart' },
};
// name: [sound, gain, extra shaping]
const VOICE = { harp: ['harp', .42], piano: ['grand', .4], kalimba: ['kalimba_tanzania', .46], marimba: ['marimba', .5], vibes: ['vibraphone', .32], choir: ['voxOo', .3, (p) => p.attack(.08).release(.6)], brass: ['brassLead', .3, (p) => p.attack(.03).release(.3)], bell: ['tubularBells', .36], lead: ['supersaw', .11, (p) => p.lpf(1600, 2, 1).lpdecay(.3).adsr(.01, .3, .5, .3)], pluck: ['pluck', .1] };
const PAD = { none: null, warm: ['warmPad', .2], breath: ['voxAh', .1, (p) => p.lpf(1100)], choir: ['voxOo', .13], strings: ['sawtooth', .05, (p) => p.unison(3).detune(.12).lpf(perlin.slow(2).range(500, 1400))], neon: ['supersaw', .06, (p) => p.lpf(sine.slow(8).range(500, 2200)).chorus(.3)] };
const BASS = { none: null, drone: ['x', 'sub', .15], pulse: ['x ~ ~ x ~ ~ x ~', 'bass', .17], drive: ['x x ~ x x ~ x x', 'bass', .17] };
// [light layer, heavy layer]: [sound, rhythm, gain]
const DRUMS = {
  none: [[], [['bassDrum', 'x ~ ~ ~ x ~ ~ ~', .5], ['sh', '~ x ~ x ~ x ~ x', .2]]],
  heart: [[['kickSoft', 'x ~ [~ x] ~ ~ ~ ~ ~', .55]], [['bassDrum', 'x ~ ~ x ~ ~ x ~', .6], ['rim', '~ ~ x ~ ~ x ~ ~', .22]]],
  taiko: [[['bassDrum', 'x ~ ~ x ~ ~ x ~', .7], ['rim', '~ x ~ ~ x ~ ~ x', .22]], [['lt', 'x x ~ x x ~ x [x x]', .5], ['mt', '~ ~ x ~ ~ x ~ ~', .42], ['timpani', 'x ~ ~ ~ ~ ~ ~ ~', .5]]],
  march: [[['snareSoft', 'x ~ x x x ~ x ~', .3], ['bassDrum', 'x ~ ~ ~ x ~ ~ ~', .6]], [['snareSoft', '[x x] x x x [x x] x x x', .4], ['timpani', 'x ~ ~ ~ x ~ x ~', .5]]],
  ritual: [[['shaker', 'x x x x x x x x', .25], ['tb', '~ ~ x ~ ~ ~ x ~', .2]], [['bassDrum', 'x ~ x ~ ~ x ~ ~', .65], ['ht', '~ x ~ ~ x ~ ~ x', .38]]],
  electro: [[['hh', 'x x x x x x x x', .26], ['kick808', 'x ~ ~ x ~ ~ ~ ~', .7]], [['snareElectronic', '~ ~ x ~ ~ ~ x ~', .42], ['oh', '~ x ~ x ~ x ~ x', .16], ['kick808', 'x ~ x ~ x ~ x ~', .6]]],
};
export const KINDS = { voice: Object.keys(VOICE), pad: Object.keys(PAD), bass: Object.keys(BASS), drums: Object.keys(DRUMS) };
const pick = (T, k, d) => (Object.hasOwn(T, k) ? T[k] : T[d]), voiceOf = (p, [snd, g, f], k = 1) => { p = p.sound(snd).gain(g * k); return f ? f(p) : p; };

/** music statement (or a SONGS name) -> Walzer program. `boss` turns the same theme into its fight version. Throws on unreadable notation. */
export function compose(m, boss = false) {
  const named = typeof m === 'string' ? SONGS[m] || SONGS.mystery : m; if (typeof named === 'function') return named(W);
  const s = { ...(SONGS[named.mood] || SONGS.mystery), ...named }, bpm = Math.round(boss ? Math.min(160, Math.max(112, s.bpm * 1.35)) : s.bpm);
  const ch = String(s.chords).replace(/[<>,|]/g, ' ').replace(/([A-G][#b]?) +(?=(maj|min|m|sus|dim|aug|add)\d)/g, '$1').trim().split(/\s+/).slice(0, 8); if (!ch.every((c) => /^[A-G][#b]?[a-zA-Z0-9#]{0,8}(\/[A-G][#b]?)?$/.test(c))) throw new Error('music: cannot read chords "' + s.chords + '"');
  const key = /^([A-G][#b]?)\d?:([a-z1-9 #-]{3,30})$/i.exec(s.key); if (!key) throw new Error('music: key must look like "D:dorian"');
  // the notation allows repeats inside repeats, so bound them: at most 3 multipliers of 8
  const lead = String(s.lead).slice(0, 240); if (!/^[-\d\s~<>[\]_@!?.,*/]+$/.test(lead) || (lead.match(/[*!]/g) || []).length > 3 || /[*!@/]\s*(\d{2,}|9|0)/.test(lead)) throw new Error('music: cannot read lead "' + lead + '"');
  const C = `<${ch.join(' ')}>`, n = ch.length, bars = Math.min(32, n * Math.max(2, Math.ceil(8 / n))), scale = `${key[1]}4:${key[2].toLowerCase()}`, echo = s.echo ?? .35, V = pick(VOICE, boss && !['lead', 'choir', 'bell'].includes(s.voice) ? 'brass' : s.voice, 'harp'), P = pick(PAD, s.pad, 'warm'), B = pick(BASS, boss ? 'drive' : s.bass, 'drone'), D = pick(DRUMS, boss && ['none', 'heart'].includes(s.drums) ? 'taiko' : s.drums, 'none');
  const tune = degree(lead).scale(scale), hall = (p) => p.roomsize(4).roomlp(5200), kit = (L) => stack(...L.map(([snd, r, g]) => sound(snd).struct(r).gain(g).humanize(.25).nudge(rand.range(0, .008))));
  const theme = voiceOf(tune, V).humanize(.3).room(.45).delay(echo * .5, 60 / bpm * .75, .4), T = { theme };
  if (P) T.pad = voiceOf(chord(C).voicing(), P).adsr(.9, .4, .8, 1.6).room(.5);
  const low = {}, mid = { arp: chord(C).voicing().anchor('e5').arp('0 1 2 3 2 1 2 3').sound('pluck').gain(.035).pan(sine.slow(4).range(.3, .7)).room(.4).delay(.2, 60 / bpm * .5, .35) }, high = { answer: voiceOf(tune.late(.5).transpose(-12), pick(VOICE, 'marimba'), .7).room(.3) };
  if (B) low.bass = chord(C).rootNotes(2).struct(B[0]).sound(B[1]).gain(B[2]).lpf(700); if (D[0].length) low.drums = kit(D[0]).room(.15); high.heavy = kit(D[1]).room(.2);
  high.swell = sound('cymbalSwell').gain(.16).during(`${bars - 1}-${bars}`);
  return song({ title: s.title || 'scene', bpm, bars, seed: 7, each: hall, master: { gain: 1, ceiling: -1, compressor: { threshold: -16, ratio: 3, knee: 8, attack: .01, release: .2, makeup: 1 } } }, { ...T, .25: low, .5: mid, .75: high });
}

// ---- effects. One bar lasts one second. Each is played once and recorded to a buffer.
const shot = (secs, tracks) => song({ bpm: 240, bars: secs, loop: false, tail: 1, seed: 3, master: { gain: 1, ceiling: -1 } }, tracks);
const air = (hz, oct, dur, g, q = 1.2) => sound('white').bpf(hz, q, oct).bpattack(dur * .25).bpdecay(dur * .7).bpsustain(0).adsr(dur * .2, dur * .8, 0, .03).gain(g);
const thud = (n, drop, dur, g) => note(n).sound('sine').penv(drop).pdecay(dur * .35).psustain(0).adsr(.002, dur, 0, .05).gain(g);
const chime = (n, dur, g, r = 2.76) => note(n).sound('sine').fm(1.6, r).fmdecay(dur * .4).fmsustain(.1).adsr(.002, dur, 0, .2).gain(g).room(.4, 3);
const grit = (hz, dur, g) => sound('brown').lpf(hz).adsr(.002, dur, 0, .04).gain(g);
export const SOUNDS = {
  slash: () => shot(1, { a: air(1100, 2.3, .17, .8), b: sound('swoosh').speed(2.2).gain(.25) }),
  heavy: () => shot(1, { a: air(500, 2.6, .32, 1), b: thud('e1', 14, .3, .5), c: sound('swoosh').speed(1.3).gain(.4) }),
  hit: () => shot(1, { a: thud('a1', 20, .16, .8), b: grit(2600, .09, 1), c: sound('snap').gain(.35), d: sound('tom').speed(.8).gain(.4) }),
  hurt: () => shot(1, { a: thud('d1', 16, .26, .9), b: grit(900, .2, 1), c: sound('bassDrum').speed(1.3).gain(.4) }),
  parry: () => shot(1, { a: chime('[c7,f#7,b7]', .9, .09, 3.37), b: sound('hat').speed(1.4).gain(.5), c: air(5200, .6, .07, .5) }),
  dodge: () => shot(1, { a: air(380, 1.5, .27, .7, .9), b: sound('swoosh').speed(1.7).gain(.16) }),
  cut: () => shot(1, { a: air(2600, 1.3, .1, .7, 2), b: sound('~ [rim ~] ~ ~').gain(.3), c: sound('[~ ~ ~ white]').lpf(900).adsr(.05, .5, 0, .1).gain(.12) }),
  kindle: () => shot(2, { a: note('<[a3 e4 a4 b4 e5 a5 ~ ~] ~>').sound('harp').gain(.5).room(.5, 4), b: sound('<white ~>').bpf(400, .8, 3).bpattack(.5).adsr(.3, .9, 0, .3).gain(.28), c: note('<[~ [a4,e5]] ~>').sound('voxAh').gain(.12).room(.5) }),
  pickup: () => shot(1, { a: note('[e5 b5 ~ ~]').sound('kalimba_tanzania').gain(.6).room(.4, 3), b: note('[~ e6 ~ ~]').sound('glass').gain(.3) }),
  step: () => shot(1, { a: grit(700, .05, .8), b: air(300, .8, .06, .25) }), stepStone: () => shot(1, { a: sound('rimclick').speed(.55).gain(.25), b: grit(1500, .04, .6) }), stepSnow: () => shot(1, { a: sound('white').bpf(1700, 1.2).adsr(.015, .1, 0, .03).gain(.3).crush(7) }), stepWater: () => shot(1, { a: air(700, 1.8, .2, .5, 1.6), b: note('a4').sound('sine').penv(9).pattack(.06).pdecay(.05).adsr(.01, .1, 0, .03).gain(.12) }),
  hoof: () => shot(1, { a: thud('c2', 9, .07, .7), b: grit(420, .05, .7) }), whistle: () => shot(1, { a: note('[e6 b6 b6 ~]').sound('sine').vib(6, .15).penv(-3).pdecay(.08).adsr(.02, .2, .5, .12).gain(.3).room(.5, 4) }),
  neigh: () => shot(2, { a: note('<[b4 a4 f4 ~] ~>').sound('sawtooth').vib(13, 1.1).penv(5).pdecay(.3).bpf(1500, 1.4).adsr(.04, .5, .3, .2).gain(.34).room(.4, 4), b: air(1900, 1.1, .5, .22) }),
  talk: () => shot(1, { a: note('g3').sound('triangle').adsr(.002, .035, 0, .01).lpf(1400).gain(.35) }), ui: () => shot(1, { a: note('c5').sound('marimba').gate(.2).gain(.3) }), ok: () => shot(1, { a: note('[a4 [e5,a5] ~ ~]').sound('vibraphone').gain(.35).room(.3) }), no: () => shot(1, { a: note('[c#3 c3 ~ ~]').sound('pulse').lpf(700).adsr(.005, .12, 0, .03).gain(.25) }),
  boom: () => shot(2, { a: thud('<c1 ~>', 22, 1.3, 1), b: sound('<brown ~>').lpf(600, 1, 2).lpdecay(.5).adsr(.004, 1.2, 0, .3).gain(1.2).room(.4, 4), c: sound('<bassDrum ~>').speed(.7).gain(.8) }),
  shot: () => shot(1, { a: air(1500, 1.5, .13, .7), b: note('d4').sound('triangle').penv(14).pdecay(.08).adsr(.002, .12, 0, .03).gain(.3) }),
  sight: () => shot(2, { a: note('<[e4,b4,f#5] ~>').sound('voxOo').attack(.2).release(.8).gain(.16).room(.6, 6), b: chime('<[e6 b6 ~ ~] ~>', 1.1, .05, 1.41) }),
  roar: () => shot(2, { a: note('<c1 ~>').sound('sawtooth').unison(4).detune(.5).vib(23, .6).penv(7).pdecay(.5).lpf(520, 3, 1).adsr(.06, .9, .3, .5).distort(.6, .4).gain(.34).room(.4, 4), b: sound('<brown ~>').vowel('a').adsr(.06, 1, 0, .3).gain(.8) }),
  heart: () => shot(1, { a: note('[c1 ~ c1 ~ ~ ~ ~ ~]').sound('sine').penv(12).pdecay(.04).adsr(.004, .16, 0, .05).gain('.9 .6') }),
  thunder: () => shot(4, { a: sound('<white ~ ~ ~>').lpf(1800).adsr(.003, .25, 0, .1).gain(.3), b: sound('brown').lpf('<700 380 240 150>').adsr(.1, 1.2, .5, .8).gain('<1.3 1 .7 .4>').room(.5, 6) }),
  klaxon: () => shot(2, { a: note('[a4@3 ~]*2').sound('pulse').unison(2).detune(.1).penv(-6).pdecay(.3).lpf(1900, 2).adsr(.02, .1, .8, .05).gain(.12).room(.35, 4), b: note('[a3@3 ~]*2').sound('sawtooth').lpf(900).adsr(.02, .1, .8, .05).gain(.1) }),
  launch: () => shot(3, { a: sound('<brown ~ ~>').lpf(200, 1, 3).lpattack(1).attack(.3).decay(2.2).sustain(0).gate(3).gain(1.3).room(.4, 5), b: note('<e1 ~ ~>').sound('sawtooth').accelerate(.5).lpf(300).adsr(.3, 2, 0, .4).gate(3).gain(.3) }),
  nuke: () => shot(4, { a: thud('<a0 ~ ~ ~>', 24, 3, 1).gate(4), b: sound('<brown ~ ~ ~>').lpf(380, 1, 3).lpdecay(1.4).adsr(.02, 3.4, 0, .5).gate(4).gain(1.5).room(.5, 7), c: sound('<gong ~ ~ ~>').speed(.5).gain(.5) }),
  tele: () => shot(1, { a: sound('rimclick').speed(1.6).gate(.1).gain(.16) }), news: () => shot(2, { a: note('[e4 ~ b4 ~] [a4 ~] ~ ~').sound('sawtooth').lpf(2200).adsr(.005, .16, .2, .2).gain(.14).room(.4, 3), b: note('[e2 ~ ~ e2] ~ ~ ~').sound('sine').adsr(.004, .3, 0, .1).gain(.3) }), ping: () => shot(2, { a: note('<b5 ~>').sound('sine').adsr(.004, 1.1, 0, .2).gain(.16).room(.5, 4).delay(.3, .28, .4) }), key: () => shot(1, { a: sound('rim').speed(.5).gain(.6), b: grit(1800, .05, .7) }),
};
// ---- places. Loops, recorded on their second pass so echoes wrap around the seam.
const bed = (bars, tracks) => song({ bpm: 120, bars, seed: 5, master: { gain: 1, ceiling: -3 } }, tracks), hold = (p) => p.adsr(1, .1, 1, 1.4);
export const BEDS = {
  wind: () => bed(8, { a: hold(sound('pink').bpf(perlin.range(220, 620), .8)).gain(perlin.seed(2).range(.25, .8)), b: hold(sound('white').bpf(perlin.seed(3).range(800, 1700), 5)).gain(perlin.seed(4).range(.02, .09)) }),
  rain: () => bed(4, { a: hold(sound('white').hpf(1400).lpf(7500)).gain(.13), b: sound('white*32').prob(.6).bpf(rand.range(1800, 6000), 3).adsr(.001, .018, 0, .01).gain(rand.seed(2).range(.1, .5)).pan(rand.seed(3)) }),
  fire: () => bed(4, { a: hold(sound('brown').lpf(420)).gain(.5), b: sound('white*24').prob(.22).bpf(rand.range(1200, 5200), 2).adsr(.001, .03, 0, .01).gain(rand.seed(2).range(.15, .9)) }),
  insects: () => bed(4, { a: note('[c#8 ~ c#8 ~ ~ ~ ~ ~]').sound('sine').tremolo(34, 1).adsr(.03, .05, .8, .06).gain(.05).pan(.25), b: note('[~ ~ ~ ~ a7 a7 ~ ~]').sound('sine').tremolo(27, 1).adsr(.03, .05, .8, .06).gain(.04).pan(.8), c: hold(sound('white').bpf(5200, 9)).gain(.03) }),
  birds: () => bed(8, { a: note('[c7 d7 a6 ~ ~ e7 ~ ~]').sound('sine').prob(.28).penv(rand.range(-7, 7)).pdecay(.07).vib(18, .4).adsr(.01, .09, 0, .04).gain(.1).pan(rand.seed(4)).room(.5, 4) }),
  water: () => bed(4, { a: hold(sound('pink').bpf(900, .8)).gain(.2), b: note('[a4 e5 c5 g4]*4').sound('sine').prob(.45).transpose(rand.range(-5, 9)).penv(8).pattack(.05).adsr(.01, .07, 0, .03).gain(.05).pan(rand.seed(2)) }),
  surf: () => bed(8, { a: hold(sound('pink').lpf(sine.slow(4).range(350, 2600))).gain(sine.slow(4).range(.08, .6)), b: hold(sound('brown').lpf(200)).gain(.4) }),
  drip: () => bed(8, { a: note('[e6 ~ ~ b5 ~ ~ g6 ~]').sound('sine').prob(.3).penv(10).pattack(.02).adsr(.002, .09, 0, .04).gain(.2).pan(rand).room(.8, 7), b: hold(sound('brown').lpf(160)).gain(.3) }),
  hum: () => bed(4, { a: hold(note('[a1,e2]').sound('sawtooth').lpf(260)).gain(.07), b: hold(note('a3').sound('sine').tremolo(.5, .4)).gain(.02) }),
  chimes: () => bed(8, { a: note('[e5 b5 f#6 a5 c#6 e6 b6 a6]').sound('glass').prob(.2).gain(.2).pan(rand).room(.7, 6) }),
};
