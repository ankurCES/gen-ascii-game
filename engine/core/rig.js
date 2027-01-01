// Characters: jointed rigs built from parts, posed by keyframes and blended. No model files needed, so an
// LLM can describe a new character in one line. Everyone faces +z; the right hand is on -x.
import { THREE, surfaceMaterial } from './render.js';
import { build } from './geo.js';
import { Ribbon } from './fx.js';

const J = (parent, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
const H = Math.PI / 2;

const WEAPON = { // parts (along +z from the grip), tip distance
  sword: [[['cyl', 'cloth', '#2a2430', [0, 0, -.06], [.06, .32, .06], [H, 0, 0]], ['cyl', 'metal', '#c8a04a', [0, 0, .12], [.16, .03, .16], [H, 0, 0]], ['box', 'metal', '#e8f0ff', [0, .01, .68], [.035, .075, 1.1]], ['blade', 'metal', '#e8f0ff', [0, .01, 1.28], [.06, .14, .05], [H, 0, 0]]], 1.35],
  spear: [[['cyl', 'wood', '#5c4028', [0, 0, .35], [.06, 2.5, .06], [H, 0, 0]], ['cone', 'metal', '#dfe8f4', [0, 0, 1.78], [.13, .42, .06], [H, 0, 0]], ['ball', 'cloth', '#b83020', [0, 0, 1.54], [.15, .15, .15]]], 1.95],
  club: [[['taper', 'wood', '#4a3628', [0, 0, .6], [.34, 1.5, .34], [-H, 0, 0]], ...[.7, .95, 1.2].map((z) => ['ring', 'metal', '#8a8f9a', [0, 0, z], [.36, .36, .6]])], 1.4],
  axe: [[['cyl', 'wood', '#5a4028', [0, 0, .45], [.07, 1.5, .07], [H, 0, 0]], ['box', 'metal', '#c8d0dc', [0, .2, 1.05], [.05, .5, .36]], ['box', 'metal', '#c8d0dc', [0, .44, 1.05], [.04, .08, .5]]], 1.25],
  bow: [[...[-1, 1].flatMap((s) => [['cyl', 'wood', '#7a5434', [0, s * .3, .1], [.05, .62, .05], [s * .35, 0, 0]], ['cyl', 'wood', '#7a5434', [0, s * .78, -.08], [.04, .5, .04], [-s * .5, 0, 0]]]), ['cyl', 'plain', '#d8d8d0', [0, 0, -.2], [.015, 1.95, .015]]], .6],
  staff: [[['cyl', 'wood', '#4c3a30', [0, 0, .2], [.06, 1.9, .06], [H, 0, 0]], ['crystal', 'glow', null, [0, 0, 1.3], [.22, .22, .4]]], 1.4],
  gun: [[['box', 'metal', '#454b58', [0, .05, .25], [.09, .14, .7]], ['box', 'metal', '#2c303a', [0, -.08, .05], [.07, .2, .1]], ['box', 'glow', null, [0, .1, .3], [.03, .03, .4]]], .7],
  claws: [[...[-1, 0, 1].map((i) => ['cone', 'metal', '#e0dcd0', [i * .05, 0, .2], [.05, .4, .05], [H, 0, 0]])], .45],
};

function humanoid(L) {
  const r = new THREE.Group(), j = {}, { main: M, trim: T, accent: A, skin: S, glow: G } = L, B = [], g = L.body === 'giant' ? 1.28 : 1;
  const on = (joint, parts) => B.push([joint, parts]);
  j.hip = J(r, 0, .95, 0); j.sp = J(j.hip, 0, .06, 0); j.hd = J(j.sp, 0, .56, 0);
  on(j.hip, [['cyl', 'cloth', A, [0, .05, 0], [.38 * g, .14, .3 * g]], ['box', 'cloth', A, [.1, -.16, .17 * g], [.1, .4, .03]], ['box', 'cloth', T, [0, -.2, -.15 * g], [.34 * g, .46, .05], [.1, 0, 0]]]);
  on(j.sp, [['taper', 'cloth', M, [0, .26, 0], [.56 * g, .58, .36 * g], [Math.PI, 0, 0]], ['box', 'cloth', T, [0, .32, .145 * g], [.1, .44, .05], [0, 0, .32]], ['ball', 'cloth', M, [-.25 * g, .46, 0], [.25 * g, .2, .26 * g]], ['ball', 'cloth', M, [.25 * g, .46, 0], [.25 * g, .2, .26 * g]], ['cyl', 'skin', S, [0, .55, 0], [.13, .14, .13]]]);
  const hd = [['ball', 'skin', S, [0, .15, 0], [.27, .32, .29]]], eye = (c, k = 1) => [-1, 1].map((s) => ['box', k ? 'glow' : 'plain', c, [s * .06, .16, .14], [.055, .025, .03]]);
  ({
    bare: () => hd.push(['ball', 'cloth', '#1c1a20', [0, .2, -.03], [.3, .28, .3]], ...eye('#101010', 0)),
    mask: () => hd.push(['ball', 'plain', '#eef2f6', [0, .14, .05], [.25, .31, .24]], ...[-1, 1].map((s) => ['box', 'glow', G, [s * .06, .17, .165], [.07, .03, .02], [0, 0, s * -.3]]), ['ball', 'cloth', '#d8dde6', [0, .2, -.05], [.31, .31, .29]], ['taper', 'cloth', '#d8dde6', [0, .37, -.13], [.1, .2, .1], [-.7, 0, 0]], ['box', 'cloth', '#d8dde6', [0, -.05, -.17], [.15, .5, .07], [.12, 0, 0]]),
    hood: () => hd.push(['ball', 'cloth', T, [0, .17, -.03], [.38, .42, .38]], ['cone', 'cloth', T, [0, .36, -.1], [.25, .26, .25], [-.6, 0, 0]], ['ball', 'plain', '#08080c', [0, .14, .1], [.25, .28, .2]], ...eye(G).map((e) => (e[3][2] = .2, e))),
    helm: () => hd.push(['dome', 'metal', T, [0, .17, 0], [.4, .4, .42]], ['cyl', 'metal', T, [0, .17, 0], [.5, .05, .52]], ['box', 'metal', A, [0, .36, .17], [.34, .07, .03], [0, 0, .0]], ['box', 'metal', A, [.14, .43, .17], [.05, .18, .03], [0, 0, -.4]], ['box', 'metal', A, [-.14, .43, .17], [.05, .18, .03], [0, 0, .4]], ['box', 'metal', T, [0, .05, .12], [.2, .12, .06]], ...eye('#ffb060')),
    horns: () => hd.push(['ball', 'skin', S, [0, .12, .03], [.34, .36, .34]], ...[-1, 1].map((s) => ['cone', 'skin', '#e8dcc0', [s * .13, .4, .04], [.1, .34, .1], [.3, 0, s * -.35]]), ...[-1, 1].map((s) => ['cone', 'skin', '#f0e8d0', [s * .07, .02, .17], [.04, .12, .04]]), ['ball', 'cloth', '#201820', [0, .2, -.09], [.4, .36, .3]], ...eye(G).map((e) => (e[3][2] = .18, e))),
    hair: () => hd.push(['ball', 'cloth', T, [0, .2, -.04], [.31, .3, .32]], ['box', 'cloth', T, [0, -.06, -.13], [.25, .62, .08], [.08, 0, 0]], ['ball', 'cloth', A, [0, .1, -.19], [.13, .07, .06]], ...eye('#181018', 0)),
    topknot: () => hd.push(['ball', 'cloth', '#16141a', [0, .2, -.04], [.3, .28, .3]], ['capsule', 'cloth', '#16141a', [0, .37, -.08], [.09, .16, .09], [-.8, 0, 0]], ...eye('#101010', 0)),
    visor: () => hd.push(['ball', 'metal', T, [0, .17, 0], [.34, .36, .35]], ['box', 'glow', G, [0, .17, .15], [.25, .07, .05]]),
    widehat: () => hd.push(['cone', 'wood', T, [0, .36, 0], [.95, .26, .95]], ...eye(G)),
  }[L.head] || (() => {}))();
  on(j.hd, hd);
  for (const [s, n] of [[-1, 'R'], [1, 'L']]) {
    const sh = (j['s' + n] = J(j.sp, s * .27 * g, .46, 0)), el = (j['e' + n] = J(sh, 0, -.27, 0)), h = (j['h' + n] = J(el, 0, -.27, 0));
    on(sh, [['capsule', 'cloth', M, [0, -.13, 0], [.16 * g, .34, .17 * g]], ...(L.body === 'giant' || L.head === 'helm' ? [['box', 'metal', T, [s * .05, -.03, 0], [.25, .22, .27], [0, 0, s * .25]]] : [])]); on(el, [['taper', 'cloth', M, [0, -.13, 0], [.24 * g, .28, .24 * g]], ['cyl', 'skin', S, [0, -.24, 0], [.085, .12, .085]]]); on(h, [['ball', 'skin', S, [0, -.02, .01], [.11, .12, .12]]]);
    const l = (j['l' + n] = J(j.hip, s * .115 * g, -.02, 0)), k = (j['k' + n] = J(l, 0, -.44, 0));
    on(l, [['taper', 'cloth', T, [0, -.22, 0], [.27 * g, .5, .29 * g]]]); on(k, [['taper', 'cloth', T, [0, -.17, 0], [.25 * g, .36, .27 * g]], ['cyl', 'skin', S, [0, -.37, 0], [.09, .14, .09]], ['box', 'plain', '#26201c', [0, -.455, .05], [.12, .06, .26]]]);
  }
  if (L.cape) { j.cape = J(j.sp, 0, .5, -.15); on(j.cape, [['box', 'cloth', A, [0, -.5, -.02], [.62, 1.05, .04]], ['box', 'cloth', A, [0, -.02, .03], [.5, .1, .16]]]); }
  const w = WEAPON[L.weapon]; if (w) { const hand = L.weapon === 'bow' ? j.hL : j.hR; j.wp = J(hand, 0, -.03, .03); on(j.wp, w[0].map((p) => (p[2] ? p : Object.assign([...p], { 2: G })))); if (L.weapon === 'claws') { j.wl = J(j.hL, 0, -.03, .03); on(j.wl, w[0]); } j.base = J(j.wp, 0, 0, .35); j.tip = J(j.wp, 0, 0, w[1]); }
  return { r, j, B };
}
function beast(L) {
  const r = new THREE.Group(), j = {}, B = [], { main: M, trim: T, accent: A, glow: G } = L, on = (a, p) => B.push([a, p]);
  j.hip = J(r, 0, .78, 0); j.sp = J(j.hip, 0, 0, .1); j.hd = J(j.sp, 0, .2, .62);
  on(j.hip, [['capsule', 'cloth', M, [0, .02, -.1], [.46, 1.25, .5], [H, 0, 0]], ['ball', 'cloth', T, [0, .15, .28], [.56, .6, .62]], ...[0, 1, 2, 3].map((i) => ['cone', 'cloth', A, [0, .36, .35 - i * .26], [.1, .3, .16], [-.5, 0, 0]])]);
  on(j.hd, [['ball', 'cloth', M, [0, .05, .1], [.36, .34, .44]], ['box', 'cloth', M, [0, -.03, .38], [.2, .15, .34]], ['box', 'skin', '#f0e8d8', [0, -.12, .42], [.16, .04, .24]], ...[-1, 1].flatMap((s) => [['cone', 'cloth', T, [s * .13, .28, 0], [.12, .26, .08]], ['box', 'glow', G, [s * .1, .1, .29], [.06, .04, .04]]])]);
  for (const [n, x, z] of [['FL', .2, .42], ['FR', -.2, .42], ['BL', .2, -.52], ['BR', -.2, -.52]]) { const l = (j[n] = J(j.hip, x, -.05, z)), k = (j[n + 'k'] = J(l, 0, -.36, 0)); on(l, [['taper', 'cloth', M, [0, -.17, 0], [.2, .42, .22], [Math.PI, 0, 0]]]); on(k, [['cyl', 'cloth', T, [0, -.16, 0], [.1, .36, .1]], ['ball', 'cloth', T, [0, -.34, .04], [.15, .1, .2]]]); }
  j.tail = J(j.hip, 0, .15, -.7); on(j.tail, [['taper', 'cloth', T, [0, .05, -.3], [.16, .7, .16], [-H - .3, 0, 0]]]); j.base = J(j.hd, -.2, 0, .5); j.tip = J(j.hd, .2, 0, .6); return { r, j, B };
}
function floater(L) {
  const r = new THREE.Group(), j = {}, B = [], { main: M, trim: T, glow: G } = L, on = (a, p) => B.push([a, p]);
  j.hip = J(r, 0, 1.45, 0); j.sp = J(j.hip, 0, 0, 0); j.hd = J(j.hip, 0, 0, 0); on(j.hip, [['ball', 'glow', G, [0, 0, 0], [.34, .34, .34]], ['ball', 'cloth', M, [0, .1, -.06], [.72, .66, .6]], ['box', 'glow', G, [-.13, .07, .25], [.1, .06, .04]], ['box', 'glow', G, [.13, .07, .25], [.1, .06, .04]]]);
  j.orb = J(j.hip, 0, 0, 0); on(j.orb, [0, 1, 2, 3].map((i) => ['crystal', 'metal', T, [Math.cos(i * H) * .68, 0, Math.sin(i * H) * .68], [.14, .4, .14]])); for (let i = 0; i < 5; i++) { const t = (j['t' + i] = J(j.hip, Math.cos(i * 1.256) * .2, -.2, Math.sin(i * 1.256) * .2)); on(t, [['taper', 'cloth', T, [0, -.35, 0], [.11, .8, .11], [Math.PI, 0, 0]]]); }
  j.base = J(j.hip, 0, 0, .2); j.tip = J(j.hip, 0, 0, .5); return { r, j, B };
}

// Poses: joint -> [rx, ry, rz]; hip may also have .y offset via 'dy'. Arm raise = negative rx.
const GUARD = { sR: [-.55, 0, -.1], eR: [-.95, 0, 0], hR: [.55, 0, 0], sL: [-.5, 0, -.35], eL: [-1.15, 0, 0], lR: [.18, 0, -.06], kR: [.15, 0, 0], lL: [-.25, 0, .06], kL: [.25, 0, 0], dy: -.05, sp: [.08, -.12, 0] };
export const CLIPS = {
  slash1: [[0, { sp: [.05, -.95, 0], sR: [-1.35, -.5, -.5], eR: [-.7, 0, 0], hR: [1.2, 0, 0], sL: [-.4, 0, .2], eL: [-.9, 0, 0], lL: [-.5, 0, 0], kL: [.4, 0, 0], lR: [.5, 0, 0], dy: -.1 }], [.36, { sp: [.2, .95, 0], sR: [-1.45, .7, .2], eR: [-.1, 0, 0], hR: [1.5, .5, 0], sL: [.3, 0, .6], eL: [-.5, 0, 0], lL: [-.75, 0, 0], kL: [.6, 0, 0], lR: [.7, 0, 0], kR: [.1, 0, 0], dy: -.2 }], [1, GUARD]],
  slash2: [[0, { sp: [.1, .95, 0], sR: [-1.2, .9, .2], eR: [-.9, 0, 0], hR: [1.4, .6, 0], sL: [-.4, 0, .2], eL: [-.6, 0, 0], lR: [-.4, 0, 0], kR: [.4, 0, 0], lL: [.5, 0, 0], dy: -.12 }], [.36, { sp: [-.1, -1.05, 0], sR: [-1.75, -.9, -.6], eR: [-.1, 0, 0], hR: [1.5, -.4, 0], sL: [.5, 0, .7], eL: [-.3, 0, 0], lR: [-.7, 0, 0], kR: [.6, 0, 0], lL: [.7, 0, 0], dy: -.16 }], [1, GUARD]],
  slash3: [[0, { sp: [-.35, -.1, 0], sR: [-2.9, 0, -.1], eR: [-.7, 0, 0], hR: [.5, 0, 0], sL: [-2.7, 0, -.25], eL: [-.9, 0, 0], lL: [-.5, 0, 0], kL: [.7, 0, 0], dy: .06 }], [.38, { sp: [.6, .1, 0], sR: [-.85, 0, -.05], eR: [-.1, 0, 0], hR: [1.1, 0, 0], sL: [-.8, 0, -.3], eL: [-.25, 0, 0], lL: [-1, 0, 0], kL: [.9, 0, 0], lR: [.75, 0, 0], kR: [.3, 0, 0], dy: -.3 }], [1, GUARD]],
  heavy: [[0, { sp: [-.3, -1.1, 0], sR: [-2.4, -.5, -.7], eR: [-.6, 0, 0], hR: [.9, 0, 0], sL: [-1.6, 0, -.6], eL: [-1, 0, 0], lL: [-.3, 0, 0], kL: [.6, 0, 0], lR: [.4, 0, 0], dy: -.22 }], [.42, { sp: [-.3, -1.25, 0], sR: [-2.7, -.5, -.7], eR: [-.6, 0, 0], hR: [.8, 0, 0], sL: [-1.7, 0, -.6], eL: [-1, 0, 0], dy: -.26, lL: [-.3, 0, 0], kL: [.7, 0, 0], lR: [.5, 0, 0] }], [.62, { sp: [.55, 1.15, 0], sR: [-1, .5, .2], eR: [0, 0, 0], hR: [1.3, .3, 0], sL: [.2, 0, .5], eL: [-.4, 0, 0], lL: [-1.1, 0, 0], kL: [1, 0, 0], lR: [.9, 0, 0], kR: [.2, 0, 0], dy: -.36 }], [1, GUARD]],
  windup: [[0, GUARD], [.5, { sp: [-.28, -.3, 0], sR: [-2.8, 0, -.15], eR: [-.8, 0, 0], hR: [.4, 0, 0], sL: [-1.2, 0, 0], eL: [-1.1, 0, 0], lL: [-.2, 0, 0], kL: [.5, 0, 0], lR: [.3, 0, 0], dy: -.1 }], [1, { sp: [-.32, -.35, 0], sR: [-3, 0, -.15], eR: [-.9, 0, 0], hR: [.3, 0, 0], sL: [-1.2, 0, 0], eL: [-1.1, 0, 0], lL: [-.2, 0, 0], kL: [.5, 0, 0], lR: [.3, 0, 0], dy: -.12 }]],
  strike: [[0, { sp: [.5, .25, 0], sR: [-.8, 0, 0], eR: [0, 0, 0], hR: [1.1, 0, 0], sL: [.3, 0, .4], eL: [-.4, 0, 0], lL: [-.9, 0, 0], kL: [.8, 0, 0], lR: [.7, 0, 0], dy: -.25 }], [1, GUARD]],
  thrust: [[0, { sp: [.25, .6, 0], sR: [-1.5, .3, .1], eR: [-.05, 0, 0], hR: [1.5, 0, 0], sL: [-.8, 0, .1], eL: [-.8, 0, 0], lL: [-.9, 0, 0], kL: [.7, 0, 0], lR: [.8, 0, 0], dy: -.2 }], [1, GUARD]],
  shoot: [[0, { sp: [0, -.9, 0], sL: [-1.5, .8, .2], eL: [0, 0, 0], hL: [1.5, 0, 0], sR: [-1.4, -.4, -.6], eR: [-1.9, 0, 0], lL: [-.3, 0, 0], lR: [.3, 0, 0] }], [1, { sp: [0, -.9, 0], sL: [-1.5, .8, .2], eL: [0, 0, 0], hL: [1.5, 0, 0], sR: [-1.2, -.9, -.9], eR: [-1.5, 0, 0], lL: [-.3, 0, 0], lR: [.3, 0, 0] }]],
  cast: [[0, { sp: [-.2, 0, 0], sL: [-2.5, 0, .4], eL: [-.4, 0, 0], sR: [-2.5, 0, -.4], eR: [-.4, 0, 0], hd: [-.3, 0, 0] }], [1, { sp: [.15, 0, 0], sL: [-1.5, 0, .2], eL: [-.1, 0, 0], sR: [-1.5, 0, -.2], eR: [-.1, 0, 0] }]],
  guard: [[0, { sp: [.1, .35, 0], sR: [-1.15, 0, .35], eR: [-.9, 0, 0], hR: [.35, 1.2, 0], sL: [-1.1, 0, -.3], eL: [-1, 0, 0], lL: [-.45, 0, .05], kL: [.5, 0, 0], lR: [.4, 0, -.05], kR: [.3, 0, 0], dy: -.16 }]],
  dodge: [[0, { sp: [.9, 0, 0], hd: [-.5, 0, 0], sR: [.7, 0, -.3], eR: [-.6, 0, 0], sL: [.6, 0, .3], eL: [-.6, 0, 0], lL: [-1.3, 0, 0], kL: [1.5, 0, 0], lR: [.3, 0, 0], kR: [1.1, 0, 0], dy: -.42 }], [1, GUARD]],
  hit: [[0, { sp: [-.5, .3, .1], hd: [-.35, 0, .2], sR: [-.3, 0, -.8], eR: [-.5, 0, 0], sL: [-.3, 0, .8], eL: [-.5, 0, 0], lL: [.3, 0, 0], lR: [-.4, 0, 0], kR: [.5, 0, 0], dy: -.1 }], [1, GUARD]],
  kneel: [[0, { sp: [.35, 0, 0], hd: [.35, 0, 0], sR: [-.3, 0, -.1], eR: [-.4, 0, 0], sL: [-.3, 0, .1], eL: [-.5, 0, 0], lL: [-1.5, 0, 0], kL: [1.55, 0, 0], lR: [.1, 0, 0], kR: [1.5, 0, 0], dy: -.47 }]],
  die: [[0, { sp: [-.4, .4, .1], dy: -.1, lL: [-.5, 0, 0], kL: [.9, 0, 0], lR: [.1, 0, 0], kR: [.8, 0, 0] }], [.4, { sp: [.5, .2, 0], hd: [.5, 0, 0], lL: [-1.1, 0, 0], kL: [1.8, 0, 0], lR: [-.1, 0, 0], kR: [1.7, 0, 0], sR: [-.2, 0, -.3], sL: [-.2, 0, .3], dy: -.5 }], [1, { hip: [1.45, .2, 0], sp: [.05, 0, 0], sR: [-2.6, 0, -.6], sL: [-2.2, 0, .7], eR: [-.4, 0, 0], eL: [-.5, 0, 0], lL: [.1, 0, .1], lR: [-.05, 0, -.15], kR: [.3, 0, 0], dy: -.8 }]],
  talk: [[0, { sR: [-.5, 0, -.15], eR: [-1.1, 0, 0], hd: [-.05, .1, 0], sL: [-.1, 0, .12], eL: [-.3, 0, 0] }], [.5, { sR: [-.8, 0, -.35], eR: [-.8, 0, 0], hd: [.06, -.08, 0], sL: [-.1, 0, .12], eL: [-.3, 0, 0] }], [1, { sR: [-.5, 0, -.15], eR: [-1.1, 0, 0], sL: [-.1, 0, .12], eL: [-.3, 0, 0] }]],
  sit: [[0, { lL: [-1.5, 0, .1], kL: [1.45, 0, 0], lR: [-1.5, 0, -.1], kR: [1.45, 0, 0], sL: [-.8, 0, .05], eL: [-.7, 0, 0], sR: [-.8, 0, -.05], eR: [-.7, 0, 0], sp: [.12, 0, 0], dy: -.42 }]],
};
const JN = ['hip', 'sp', 'hd', 'sR', 'eR', 'hR', 'sL', 'eL', 'hL', 'lR', 'kR', 'lL', 'kL'], Z = [0, 0, 0];

export class Rig {
  constructor(scene, look) {
    this.look = { body: 'humanoid', main: '#8899aa', trim: '#333944', accent: '#d0503a', skin: '#d8b594', glow: '#7fd8e8', head: 'bare', weapon: 'none', scale: 1, ...look }; this.scene = scene;
    const { r, j, B } = { beast, floater }[this.look.body]?.(this.look) || humanoid(this.look); this.root = r; this.j = j; this.m = surfaceMaterial('hero'); this.scale = this.look.scale * (this.look.body === 'giant' ? 1.45 : 1); r.scale.setScalar(this.scale);
    for (const [o, p] of B) { const m = new THREE.Mesh(build(p), this.m); m.frustumCulled = false; o.add(m); }
    this.cur = {}; for (const n of JN) this.cur[n] = [0, 0, 0]; this.dy = 0; this.clip = null; this.t = 0; this.gait = 0; this.speed = 0; this.armed = !['none', 'bow', 'gun'].includes(this.look.weapon); this.flash = 0; this.fade = 1;
    this.trail = new Ribbon(scene, this.look.glow, 12, .75); this.trailOn = false; if (this.look.wisp) { this.wisps = [0, 1].map(() => ({ r: new Ribbon(scene, this.look.glow, 10, 1.1), p: null })); } scene.add(r);
  }
  /** Play a clip over dur seconds. hold keeps the last key. */
  play(name, dur = .5, { hold = false, rate = 26 } = {}) { this.clip = CLIPS[name]; this.name = name; this.t = 0; this.dur = dur; this.hold = hold; this.rate = rate; }
  stop() { this.clip = null; this.name = ''; }
  update(dt, time = 0) {
    const { j, look } = this, mv = this.speed; this.gait += dt * (look.body === 'beast' ? 3.2 : 2.5) * Math.sqrt(mv) * 1.75 / Math.sqrt(this.scale); const s = Math.sin(this.gait), c = Math.cos(this.gait), run = Math.min(1, mv / 5), m = Math.min(1, mv / 1.2), br = Math.sin(time * 1.9 + this.root.id) * .03;
    let P = {}, dy = 0;
    if (look.body === 'beast') { const a = .55 * m + run * .35; for (const [n, ph] of [['FL', 0], ['BR', .6], ['FR', 3.14], ['BL', 3.74]]) { j[n].rotation.x = Math.sin(this.gait + ph) * a; j[n + 'k'].rotation.x = Math.max(0, Math.cos(this.gait + ph)) * a * 1.2; } j.tail.rotation.set(.2 + s * .2, Math.sin(time * 3) * .4, 0); j.hip.position.y = .78 + Math.abs(c) * .1 * run + br; }
    if (look.body === 'floater') { j.hip.position.y = 1.45 + Math.sin(time * 1.7 + this.root.id) * .14; j.orb.rotation.y = time * 1.5; for (let i = 0; i < 5; i++) j['t' + i].rotation.set(Math.sin(time * 2 + i) * .3 + mv * .1, 0, Math.cos(time * 1.7 + i) * .3); }
    const base = this.armed ? GUARD : { sR: [-.08, 0, -.12], eR: [-.25, 0, 0], sL: [-.08, 0, .12], eL: [-.25, 0, 0] };
    for (const n of JN) { const b = base[n] || Z, q = [b[0], b[1], b[2]]; P[n] = q; } dy = (base.dy || 0) + br * .4;
    if (m > 0) { const a = (.42 + run * .5) * m; P.lR = [s * a - .1 * run, 0, 0]; P.lL = [-s * a - .1 * run, 0, 0]; P.kR = [Math.max(0, c) * a * 1.5 + .12, 0, 0]; P.kL = [Math.max(0, -c) * a * 1.5 + .12, 0, 0]; P.sp = [.08 + run * .24, s * .12 * m, 0]; P.sL = [s * a * .8 - .1, 0, .14]; P.eL = [-.5 - run * .5, 0, 0]; if (!this.armed) { P.sR = [-s * a * .8 - .1, 0, -.14]; P.eR = [-.5 - run * .5, 0, 0]; } else { P.sR = [.15 - s * a * .3, 0, -.35]; P.eR = [-.5, 0, 0]; P.hR = [.9 + run * .5, 0, 0]; } dy = Math.abs(c) * .06 * (m + run) - .05; }
    P.hd[0] += br; P.sp[0] += br * .6; let rate = 13;
    if (this.clip) {
      this.t += dt; const u = Math.min(1, this.t / this.dur), K = this.clip; let i = 0; while (i < K.length - 1 && K[i + 1][0] <= u) i++; const A = K[i], B = K[i + 1] || A, f0 = B === A ? 0 : (u - A[0]) / (B[0] - A[0]), f = f0 * f0 * (3 - 2 * f0), low = m > .5 && ['talk', 'shoot', 'guard'].includes(this.name);
      for (const n of JN) { if (low && (n[0] === 'l' || n[0] === 'k')) continue; const a = A[1][n] || Z, b = B[1][n] || Z; P[n] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; } if (!low) dy = (A[1].dy || 0) + ((B[1].dy || 0) - (A[1].dy || 0)) * f; rate = this.rate;
      if (u >= 1 && !this.hold) this.stop();
    }
    const k = 1 - Math.exp(-dt * rate); this.dy += (dy - this.dy) * k;
    if (look.body === 'beast' || look.body === 'floater') { const c = this.cur, f = (n) => { for (let i = 0; i < 3; i++) c[n][i] += (P[n][i] - c[n][i]) * k; j[n].rotation.set(...c[n]); }; f('hd'); if (this.clip) { const a = this.name === 'windup' ? -.35 : this.name === 'strike' ? .4 : this.name === 'die' ? 1.4 * Math.min(1, this.t / this.dur) : 0; j.hip.rotation.x += (a - j.hip.rotation.x) * k; if (this.name === 'die') j.hip.position.y *= 1 - .7 * Math.min(1, this.t / this.dur); } else j.hip.rotation.x *= 1 - k; }
    else { for (const n of JN) { const q = this.cur[n]; for (let i = 0; i < 3; i++) q[i] += (P[n][i] - q[i]) * k; j[n].rotation.set(q[0], q[1], q[2]); } j.hip.position.y = .95 + this.dy; if (j.cape) j.cape.rotation.x = .12 + Math.min(1, mv / 5) * .75 + Math.sin(time * 5) * .05 * (1 + mv * .4); }
    const u = this.m.uniforms; this.flash = Math.max(0, this.flash - dt * 5); u.uFlashC.value.set(1, .92, .8, this.flash * .85); u.uFade.value = this.fade;
    this.root.updateMatrixWorld(true);
    if (j.tip) { if (this.trailOn) this.trail.push(j.base.getWorldPosition(new THREE.Vector3()), j.tip.getWorldPosition(new THREE.Vector3())); else if (this.trail.pts.length) this.trail.fade(); }
    if (this.wisps) this.wisps.forEach((w, i) => { const a = (i ? j.hip : j.hd).localToWorld(new THREE.Vector3(i ? .1 : 0, i ? 0 : .2, -.16)); w.p ||= Array.from({ length: 10 }, () => a.clone()); w.p[0].copy(a); for (let q = 1; q < 10; q++) { const p = w.p[q], o = w.p[q - 1]; p.y += dt * (.1 - q * .03); p.x += Math.sin(time * 3 + q * .7 + i * 2) * dt * .35 + dt * .5; p.z += Math.cos(time * 2.3 + q * .6) * dt * .3; const d = p.clone().sub(o), l = d.length(), mx = .13; if (l > mx) p.copy(o).addScaledVector(d, mx / l); } w.r.line(w.p, .05 * this.fade); });
  }
  dispose() { this.scene.remove(this.root); this.trail.dispose(); this.wisps?.forEach((w) => w.r.dispose()); this.root.traverse((o) => o.geometry?.dispose()); this.m.dispose(); }
}
