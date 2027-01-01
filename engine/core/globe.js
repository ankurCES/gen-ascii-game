// A planet painted from maps and lit by its own sun, drawn by the same glyph renderer as everything else.
// Generic: give it canvases or image URLs; it does day and night, clouds, sea glint, arcs, detonations and scorched ground.
import { THREE, surfaceMaterial } from './render.js';
import { build, rgb } from './geo.js';
import { Ribbon } from './fx.js';

const D = Math.PI / 180;
const VS = 'out vec3 vP,vN;void main(){vP=position;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const FS = `precision highp float;layout(location=0) out vec4 a;layout(location=1) out vec4 b;in vec3 vP,vN;uniform sampler2D tDay,tNight,tSky,tMark,tBurn;uniform vec3 uSunL,uCamL;uniform float uCloud,uSoot,uHot,uTime;
float cl(vec2 u,float l){vec3 s=textureLod(tSky,u,l).rgb;return smoothstep(.5,1.,min(s.r,min(s.g,s.b)));}
void main(){vec3 n=normalize(vP),v=normalize(uCamL-vP);vec2 uv=vec2(atan(n.x,n.z)/6.283185+.5,asin(clamp(n.y,-1.,1.))/3.141593+.5);
  float lod=log2(max(max(length(dFdx(n)),length(dFdy(n)))*326.,1.));vec3 m=textureLod(tDay,uv,lod).rgb,day=pow(m,vec3(1.7))*1.12;
  float land=smoothstep(-.03,.05,m.r-m.b*.86),nd=dot(n,uSunL),lit=smoothstep(-.12,.3,nd),nv=max(dot(n,v),0.);
  float c=cl(uv,lod)*uCloud*smoothstep(1.45,1.3,abs(n.y)*1.5),sh=cl(uv+vec2(.004,-.004),lod)*uCloud;
  day=mix(day*vec3(.75,1.,1.15)+vec3(.0,.012,.03),day,land); // the sea a touch brighter than the map has it
  vec4 k=texture(tMark,uv);day=mix(day,k.rgb*(.25+1.1*dot(day,vec3(.33))),k.a*land*.55);
  vec3 col=day*mix(.27,1.,lit)*(1.-.4*sh*lit);col+=vec3(1.,.9,.7)*pow(max(dot(n,normalize(uSunL+v)),0.),70.)*(1.-land)*(1.-c)*lit*.7;
  float bn=texture(tBurn,uv).r;vec3 nt=textureLod(tNight,uv,max(lod-.6,0.)).rgb;col+=vec3(1.,.66,.28)*smoothstep(.3,.75,nt.r)*(1.-lit)*(1.-c*.5)*(1.-bn)*1.5;
  col=mix(col,vec3(.86,.93,1.)*mix(.07,.62,lit),c*.42);
  col=mix(col,vec3(.02,.015,.012),bn*.93)+vec3(1.,.24,.04)*bn*uHot*(.6+.4*sin(uTime*7.+n.x*60.+n.y*47.));
  col=mix(col,vec3(dot(col,vec3(.3,.5,.2)))*vec3(.62,.5,.42)+vec3(.02,.012,.008),uSoot*.8);
  col+=vec3(.16,.42,1.)*pow(1.-nv,3.2)*(.1+lit)*(1.-uSoot*.7); // air, seen edge on
  a=vec4(col,.92);b=vec4(normalize(vN),.37);}`;
export class Globe {
  /** day, night: canvas to start from. maps({day, night, sky}) swaps in image URLs when they arrive. */
  constructor(app, { day, night, radius = 4.2, center = [0, 6, 0] }) {
    this.app = app; this.R = radius; this.g = new THREE.Group(); this.g.position.set(...center); app.r.scene.add(this.g); this.spin = 0; this.arcs = []; this.soot = 0; this.hot = 0; this.cloud = 0;
    const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }; this.markC = cv(512, 256); this.burnC = cv(1024, 512);
    this.u = { tDay: { value: this.tex(day) }, tNight: { value: this.tex(night) }, tSky: { value: this.tex(cv(2, 2)) }, tMark: { value: this.tex(this.markC) }, tBurn: { value: this.tex(this.burnC) }, uSunL: { value: new THREE.Vector3(1, 0, 0) }, uCamL: { value: new THREE.Vector3() }, uCloud: { value: 0 }, uSoot: { value: 0 }, uHot: { value: 0 }, uTime: { value: 0 } };
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 128, 80), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: VS, fragmentShader: FS })); m.frustumCulled = false; m.layers.set(1); this.g.add(m);
  }
  tex(src) { const t = new THREE.Texture(src); t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }
  /** Load real maps; whatever fails keeps the drawing that is already there. Resolves to the names that arrived. */
  async maps(list) { const got = await Promise.all(Object.entries(list).map(async ([k, url]) => { try { const i = new Image(); i.src = url; await i.decode(); const u = this.u['t' + k[0].toUpperCase() + k.slice(1)], old = u.value; u.value = this.tex(i); old.dispose(); if (k === 'sky') this.cloud = 1; return k; } catch { return null; } })); return got.filter(Boolean); }
  /** Tint ground: paint(ctx, w, h) draws on a plate-carree canvas (lon -180..180 left to right, lat 90..-90 top down). */
  mark(paint) { const c = this.markC.getContext('2d'); c.clearRect(0, 0, 512, 256); paint(c, 512, 256); this.u.tMark.value.needsUpdate = true; }
  /** Local position of lat/lon at altitude h (fraction of radius). */
  pos(lat, lon, h = 0) { const r = this.R * (1 + h), c = Math.cos(lat * D); return new THREE.Vector3(c * Math.sin(lon * D) * r, Math.sin(lat * D) * r, c * Math.cos(lon * D) * r); }
  world(lat, lon, h = 0) { return this.g.localToWorld(this.pos(lat, lon, h)); }
  /** Direction of the real sun at this moment, in the planet's own space. */
  sun(date = new Date()) { const h = date.getUTCHours() + date.getUTCMinutes() / 60, doy = (date - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5; return this.pos(-23.4 * Math.cos((doy + 10) / 365 * 6.283), (12 - h) * 15).normalize(); }
  scorch(lat, lon, deg = 4) { const c = this.burnC.getContext('2d'), k = 1024 / 360, r = deg * k; for (const o of [-360, 0, 360]) { c.save(); c.translate((lon + 180 + o) * k, (90 - lat) * k); c.scale(1 / Math.max(.15, Math.cos(lat * D)), 1); const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, 'rgba(255,0,0,1)'); g.addColorStop(.5, 'rgba(255,0,0,.75)'); g.addColorStop(1, 'rgba(255,0,0,0)'); c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2); c.restore(); } this.u.tBurn.value.needsUpdate = true; this.hot = 1; }
  /** Ballistic arc. cb runs on arrival. stopAt < 1 = intercepted there. */
  arc(from, to, { color = '#ff7040', time = 5, height = .5, stopAt = 1, onEnd = null, glow = 2 } = {}) { const a = this.pos(from.lat, from.lon), b = this.pos(to.lat, to.lon), ang = a.angleTo(b), ax = a.clone().cross(b); if (ax.lengthSq() < 1e-6) ax.set(0, 1, 0); ax.normalize(); const r = new Ribbon(this.app.r.scene, color, 26, glow), L = { x: 0, y: 0, z: 0, color: rgb(color), power: 1.6, r: 5, shadow: false }; this.app.r.lights.push(L); this.arcs.push({ a, ax, ang, r, L, t: 0, time, h: height * Math.min(1, .25 + ang / 2.2), stopAt, onEnd, tail: [] }); }
  at(A, u) { const p = A.a.clone().applyAxisAngle(A.ax, A.ang * u); return this.g.localToWorld(p.multiplyScalar(1 + A.h * Math.sin(Math.PI * u) + .012)); }
  blast(lat, lon, { size = 1, color = '#ffd8a0' } = {}) {
    const p = this.world(lat, lon, .02), n = p.clone().sub(this.g.position).normalize(), fx = this.app.fx; fx.light(p.x + n.x * .5, p.y + n.y * .5, p.z + n.z * .5, { color, power: 26 * size, r: 12, life: 1.6 });
    const m = new THREE.Mesh(build([['ball', 'glow', '#fff0d0', [0, 0, 0], [1, 1, 1]]]), surfaceMaterial('hero')); m.frustumCulled = false; this.app.r.scene.add(m); fx.add((t) => { const k = t / 1.5; m.position.copy(p).addScaledVector(n, k * .22 * size); m.scale.setScalar(.5 * size * Math.min(1, k * 7) * (1 - k * .55)); m.material.uniforms.uGlow.value = 2.4 * (1 - k) + .2; m.material.uniforms.uTintC.value.setRGB(1, 1 - k * .7, 1 - k * .95); m.material.uniforms.uFade.value = 1 - k * k; return k < 1; }, () => { this.app.r.scene.remove(m); m.geometry.dispose(); });
    const ring = new THREE.Mesh(build([['ring', 'glow', '#ffc080', [0, 0, 0], [1, 1, .5], [Math.PI / 2, 0, 0]]]), surfaceMaterial('hero')); ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); ring.position.copy(p).addScaledVector(n, .04); ring.frustumCulled = false; ring.layers.set(1); this.app.r.scene.add(ring); fx.add((t) => { const k = t / 1.9; ring.scale.setScalar(.1 + 1.9 * size * (1 - (1 - k) ** 2)); ring.material.uniforms.uFade.value = 1 - k; ring.material.uniforms.uGlow.value = 1.8 * (1 - k); return k < 1; }, () => { this.app.r.scene.remove(ring); ring.geometry.dispose(); });
    fx.sparks.emit(p.x, p.y, p.z, { n: 46, color: '#ffb060', speed: 1, life: 1.2, size: .05, gravity: 0, drag: 2.4, dir: [n.x * 1.3, n.y * 1.3, n.z * 1.3] }); let e = 0; fx.add((t, dt) => { e += dt; if (e > .05) { e = 0; fx.sparks.emit(p.x, p.y, p.z, { n: 2, color: t < 1.4 ? '#ff7a30' : '#6a5a54', speed: .16, up: 0, life: 2.6, size: .07, gravity: 0, drag: .9, glow: t < 1.4 ? 1 : .2, dir: [n.x * .55, n.y * .55, n.z * .55] }); } return t < 3.4; }); this.scorch(lat, lon, 3.4 * size); this.soot = Math.min(1, this.soot + .022 * size);
  }
  update(dt) {
    this.g.rotation.y = this.spin; this.g.updateMatrixWorld(true);
    for (let i = this.arcs.length - 1; i >= 0; i--) { const A = this.arcs[i]; A.t += dt / A.time; const u = Math.min(A.t, A.stopAt), list = []; for (let k = 0; k < 26; k++) { const q = u - k * .016; if (q < 0) break; list.push(this.at(A, q)); } if (A.t < A.stopAt) { A.r.line(list, .045); const h = list[0]; A.L.x = h.x; A.L.y = h.y; A.L.z = h.z; } else { if (!A.done) { A.done = true; A.onEnd?.(list[0]); A.L.power = 0; } A.r.fade(); A.r.fade(); if (!A.r.pts.length) { A.r.dispose(); const k = this.app.r.lights.indexOf(A.L); if (k >= 0) this.app.r.lights.splice(k, 1); this.arcs.splice(i, 1); } } }
    const u = this.u; u.uTime.value += dt; u.uSoot.value = this.soot; this.hot = Math.max(0, this.hot - dt / 6); u.uHot.value = .12 * (this.soot > 0) + this.hot; u.uCloud.value += (this.cloud - u.uCloud.value) * Math.min(1, dt); u.uSunL.value.copy(this.sun()); u.uCamL.value.copy(this.g.worldToLocal(this.app.r.camera.position.clone()));
  }
}
