// Living points: any shape drawn as a cloud of points that holds together at its foot, loosens with height and streams away on
// the wind, and parts when someone walks through it. All the motion is in the vertex shader, so it costs the CPU nothing.
import { THREE, U, NOISE } from '../core/render.js';
import { rgb, rng, sample } from '../core/geo.js';
import { pmat } from '../core/fx.js';

const FORMS = {
  // arching strands from one root, each ending in a hanging lantern-seed: [points per strand, maker]
  willow: (R) => { const a = R() * 6.283, reach = .06 + R() ** 2 * .62, top = 1 - reach * .75 - R() ** 2 * .4, seed = R() < .35, curl = (R() - .5) * 1.4; return (t) => { const out = reach * (.06 + t ** 1.35), y = top * (t < .68 ? Math.sin(t / .68 * 1.571) : 1 - ((t - .68) / .32) ** 2 * .3), w = seed && t > .95 ? .03 : .005; return [Math.cos(a + t * curl) * out, y, Math.sin(a + t * curl) * out, w]; }; },
  // a slow turning column, like smoke that remembers being a pillar
  plume: (R) => { const a = Math.floor(R() * 5) * 1.2566 + R() * .5, r = .09 + R() * .05; return (t) => { const q = r * (1.1 - .75 * Math.sin(t * 2.6) + t * t * 1.3), b = a + t * 6.5; return [Math.cos(b) * q, t, Math.sin(b) * q, .008 + t * t * .05]; }; },
  // a low field of blades
  meadow: (R) => { const a = R() * 6.283, d = Math.sqrt(R()), h = .12 + R() * .2, b = R() * 6.283; return (t) => [Math.cos(a) * d + Math.cos(b) * t * t * .1, h * t, Math.sin(a) * d + Math.sin(b) * t * t * .1, .004]; },
};

/** Points for a built-in form (an unknown form falls back to plume), or for the surface of any prefab. Height runs 0..1 in aH. */
export function cloud(form, parts, n, seed) {
  const R = rng(seed), P = new Float32Array(n * 3), H = new Float32Array(n), C = new Float32Array(n * 3).fill(-1); let top = 0;
  if (parts) { const g = sample(parts, n, R).geo; P.set(g.attributes.position.array); C.set(g.attributes.aCol.array); }
  else { const per = form === 'meadow' ? 26 : 240, make = FORMS[form] || FORMS.plume; let f = null; for (let i = 0; i < n; i++) { if (i % per === 0) f = make(R); const t = (i % per + R()) / per, [x, y, z, w] = f(t), b = () => (R() + R() + R() - 1.5) * w; P.set([x + b(), Math.max(0, y + b()), z + b()], i * 3); } }
  for (let i = 0; i < n; i++) top = Math.max(top, P[i * 3 + 1]); for (let i = 0; i < n; i++) H[i] = Math.max(0, P[i * 3 + 1]) / (top || 1); return { P, H, C, top };
}

const VERT = `${NOISE}attribute float aH;attribute vec3 aCol;uniform float uTime,uWind,uPt,uLoose,uS,uTop,uDim,uGlow,uSize,uAge;uniform vec3 uFocus,uA,uB,uAt;varying vec4 vK;varying vec3 vC;
// a flow with no sinks: each part ignores its own axis, so points swirl without bunching up
vec3 flow(vec3 p,float t){return vec3(sin(p.y*1.3+t)+.6*sin(p.z*2.1-t*.7),sin(p.z*1.1+t*.8)+.5*sin(p.x*1.9+t*.6),sin(p.x*1.4-t*.9)+.6*sin(p.y*2.3+t*.5));}
void main(){vec3 q=position*uS;float a=h13(position*97.+.3),b=h13(position*53.+7.),t=uTime,L=uLoose*smoothstep(.12,1.,aH);
  vec3 w=uAt+(modelMatrix*vec4(q,0.)).xyz;
  w+=flow(w*.55,t*.6)*L*(.1+.16*aH)*(1.+uTop*.07);                                  // the whole shape breathes
  float go=step(a,L*.75),k=fract(t*(.07+.08*b)+b*7.)*go;                             // some points let go, travel, and start again at home
  vec3 dir=normalize(vec3(.8,.55,.35))*(.6+uWind*.4);w+=(dir*k*(.35+k*1.5)+flow(w*.5+vec3(0.,k*1.6,0.),t*.4)*k*.75)*(.5+uTop*.22);
  vec2 d=w.xz-uFocus.xz;float r=length(d)+.001,near=(1.-smoothstep(.3,2.4,r))*(1.-smoothstep(1.5,3.4,abs(w.y-uFocus.y)));w.xz+=d/r*near*1.1;w.y+=near*.35*a; // someone walks through
  float born=smoothstep(aH*1.6+a*.5,aH*1.6+a*.5+.6,uAge),fade=go>0.?smoothstep(0.,.08,k)*(1.-smoothstep(.55,1.,k)):1.;
  w+=(1.-born)*(vec3(a-.5,b,h13(position*31.)-.5)*3.+flow(w,t));
  vC=mix(aCol.r<0.?uA:mix(min(aCol,vec3(.6)),uA,.5),uB,smoothstep(.25,1.,aH+(a-.5)*.35))*(.55+.9*b);vK=vec4(normalize(cameraPosition-w),uGlow*uDim*born*fade*(.35+a*a*1.5)*(1.+near*1.5));
  vec4 v=viewMatrix*vec4(w,1.);gl_Position=born*fade<.02?vec4(2.,2.,2.,1.):projectionMatrix*v;gl_PointSize=clamp(uSize*(.5+a)*fade*uPt*60./max(-v.z,.5),1.,14.);}`;

export default {
  name: 'drift',
  statements: { drift: {
    doc: 'Something made of thousands of glowing points that gathers from the air, loosens towards the top, streams away on the wind and parts around the player: a memory, a spirit, a dream of a thing. form: willow (arching strands), plume (turning column), meadow (a field of light), or set kind to any prefab id, yours included, to draw that as points. 1 to 5 in a scene, at places that matter.',
    f: { form: 'e:willow|plume|meadow:willow', kind: 's:24', x: 'n:-65:65:0', z: 'n:-65:65:0', rot: 'n:-360:360:0', size: 'n:0.5:16:5', color: 'c:#3fb6a8', tip: 'c:#ffb454', loose: 'n:0:1:0.7', glow: 'n:0.2:4:1' },
    apply(world, s) {
      const own = s.kind && world.prefab(s.kind); if (s.kind && !own) return;
      // ponytail: one draw call per cloud and no distance levels; share geometry if a scene ever wants dozens
      const n = own ? 26000 : s.form === 'meadow' ? 30000 : 36000, { P, H, C, top } = cloud(s.form, own?.g, n, Math.round(s.x * 31 + s.z * 17) + 4099), g = new THREE.BufferGeometry(), c = (h) => new THREE.Vector3(...rgb(h)), A = (a, k) => new THREE.BufferAttribute(a, k);
      g.setAttribute('position', A(P, 3)); g.setAttribute('aH', A(H, 1)); g.setAttribute('aCol', A(C, 3)); const S = own ? s.size / (top || 1) : s.size, y = world.terrain(s.x, s.z), u = { uTime: U.uTime, uWind: U.uWind, uPt: U.uPt, uFocus: U.uFocus, uLoose: { value: s.loose }, uS: { value: S }, uTop: { value: s.size }, uGlow: { value: s.glow }, uDim: { value: .8 / (world.e.env.exposure || 1.9) * (own ? .7 : 1) }, uSize: { value: .05 }, uAge: { value: 0 }, uA: { value: c(s.color) }, uB: { value: c(s.tip) }, uAt: { value: new THREE.Vector3(s.x, y, s.z) } };
      const o = new THREE.Points(g, pmat(VERT, u)); o.rotation.y = s.rot * Math.PI / 180; o.frustumCulled = false; o.layers.set(1); world.root.add(o); // moved in the shader, so its own bounds mean nothing
      world.lights.push({ x: s.x, y: y + top * S * .6, z: s.z, color: rgb(s.tip), power: .7 * s.glow, r: 5 + s.size * 1.6, shadow: false });
      world.onUpdate((dt) => { const f = U.uFocus.value, near = Math.hypot(f.x - s.x, f.z - s.z) < 42; o.visible = near || u.uAge.value > 0; if (near && u.uAge.value < 9) u.uAge.value += dt * .7; }); // it gathers when someone first comes near
    },
  } },
};
