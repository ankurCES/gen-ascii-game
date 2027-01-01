// Ghost Ronin 3D — three.js world rendered from an elevated POV, then converted cell-by-cell
// into a 2K ASCII overlay (glyph by luminance + edge direction, colour from the lit scene).
import * as THREE from "three";
import { GLTFLoader } from "./vendor/jsm/loaders/GLTFLoader.js";
import { clone as skinnedClone } from "./vendor/jsm/utils/SkeletonUtils.js";
import { buildLevel, LEVELS, KINDS, BOSS_NAMES } from "../web/data.js";

const Q = new URLSearchParams(location.search);
const W = Math.max(640, +(Q.get("w") || 2560)), H = Math.max(360, +(Q.get("h") || 1440));
const COLS = Math.round(W / 8), ROWS = Math.round(H / 16);

const canvas = document.getElementById("c");
const hudEl = document.getElementById("hud");
const msgEl = document.getElementById("msg");
const fpsEl = document.getElementById("fps");
canvas.width = W; canvas.height = H;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.5, 240);
const CAM_OFF = new THREE.Vector3(0, 15.5, 9.5);   // elevated three-quarter POV looking down at the samurai

// ---------------------------------------------------------------- ASCII post pass
const RAMP = " .:-=+*#%@", EDGE = "|/-\\", GLYPHS = RAMP + EDGE + "~'^o*";
const AT_COLS = 8, AT_ROWS = 4, TILE_W = 48, TILE_H = 96;
function buildAtlas() {
  const cv = document.createElement("canvas");
  cv.width = AT_COLS * TILE_W; cv.height = AT_ROWS * TILE_H;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = "600 62px 'SF Mono', Menlo, 'DejaVu Sans Mono', monospace";
  for (let i = 0; i < GLYPHS.length; i++) {
    const gx = i % AT_COLS, gy = Math.floor(i / AT_COLS);
    ctx.fillText(GLYPHS[i], gx * TILE_W + TILE_W / 2, gy * TILE_H + TILE_H / 2 + 4);
  }
  const t = new THREE.CanvasTexture(cv);
  t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
const sceneRT = new THREE.WebGLRenderTarget(COLS, ROWS, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, depthBuffer: true });
const asciiMat = new THREE.ShaderMaterial({
  uniforms: { uScene: { value: sceneRT.texture }, uAtlas: { value: buildAtlas() }, uCells: { value: new THREE.Vector2(COLS, ROWS) }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    precision highp float;
    uniform sampler2D uScene; uniform sampler2D uAtlas; uniform vec2 uCells; uniform float uTime;
    varying vec2 vUv;
    float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec2 g = vUv * uCells; vec2 cell = floor(g); vec2 f = fract(g);
      ivec2 ic = ivec2(clamp(cell, vec2(0.0), uCells - 1.0));
      ivec2 mx = ivec2(uCells) - 1;
      vec3 c = texelFetch(uScene, ic, 0).rgb;
      float l  = luma(c);
      float lr = luma(texelFetch(uScene, ivec2(min(ic.x + 1, mx.x), ic.y), 0).rgb);
      float ll = luma(texelFetch(uScene, ivec2(max(ic.x - 1, 0), ic.y), 0).rgb);
      float ld = luma(texelFetch(uScene, ivec2(ic.x, max(ic.y - 1, 0)), 0).rgb);
      float lu = luma(texelFetch(uScene, ivec2(ic.x, min(ic.y + 1, mx.y)), 0).rgb);
      float gx = lr - ll, gy = lu - ld;
      float edge = abs(gx) + abs(gy);
      // tone + grade
      vec3 col = aces(c * 9.0);
      float lc = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lc), col, 1.38);
      col += vec3(-0.010, 0.022, 0.055) * (1.0 - smoothstep(0.0, 0.30, lc));
      float expo = pow(lc, 0.85);
      int gi = 0;
      if (expo > 0.035) {
        if (edge > 0.045) {
          if (abs(gy) > abs(gx)) gi = 10;                              // |
          else gi = (gx * gy > 0.0) ? 11 : 12;                        // / or \
        } else {
          gi = 1 + int(clamp(expo * 8.4, 0.0, 8.0));
        }
        // shimmer: rare cell sparkle
        float h = hash(cell + floor(uTime * 7.0) * 0.017);
        if (h > 0.992) gi = 14;                                       // '~'
        else if (h < 0.010) gi = 15;                                  // '\''
      }
      vec2 tile = vec2(float(gi % 8), float(gi / 8));
      vec2 auv = (tile + vec2(f.x, 1.0 - f.y)) / vec2(8.0, 4.0);
      float a = texture2D(uAtlas, auv).a;
      vec3 bg = col * 0.13;
      vec3 fg = col * (0.55 + expo * 1.25) + col * expo * 0.25;
      vec3 outc = mix(bg, fg, a) + fg * a * 0.22;
      // vignette + grain
      float r2 = dot(vUv - 0.5, vUv - 0.5);
      outc *= 1.0 - r2 * 0.55;
      outc += (hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 31.0) - 0.5) * 0.018;
      gl_FragColor = vec4(pow(max(outc, 0.0), vec3(0.94)), 1.0);
    }`,
  depthTest: false, depthWrite: false,
});
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), asciiMat);
postScene.add(postQuad);

// ---------------------------------------------------------------- lights
const hemi = new THREE.HemisphereLight(0x9fb6e8, 0x2a3a24, 1.6);
scene.add(hemi);
const moonLight = new THREE.DirectionalLight(0xcfdcff, 1.8);
moonLight.position.set(-12, 26, 8);
scene.add(moonLight);

// ---------------------------------------------------------------- assets
const loader = new GLTFLoader();
const assets = {};
const assetPromises = [
  new Promise((res) => loader.load("./assets/samurai.glb", (g) => { assets.samurai = g; res(); })),
  new Promise((res) => loader.load("./assets/katana.glb", (g) => { assets.katana = g; res(); })),
  new Promise((res) => loader.load("./assets/stone_lamp.glb", (g) => { assets.lamp = g; res(); })),
];

// ---------------------------------------------------------------- materials (shared)
const M = {
  ground: new THREE.MeshStandardMaterial({ color: 0x35503a, roughness: 1 }),
  grass: new THREE.MeshStandardMaterial({ color: 0x4a7a3a, roughness: 1 }),
  path: new THREE.MeshStandardMaterial({ color: 0x7a6244, roughness: 1 }),
  ash: new THREE.MeshStandardMaterial({ color: 0x565048, roughness: 1 }),
  blood: new THREE.MeshStandardMaterial({ color: 0x7a1c1a, roughness: 1 }),
  water: new THREE.MeshStandardMaterial({ color: 0x1a8a9a, emissive: 0x16808f, emissiveIntensity: 1.4, roughness: 0.25, metalness: 0.1 }),
  wall: new THREE.MeshStandardMaterial({ color: 0x7a6a58, roughness: 0.9 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x8a4a26, roughness: 0.85 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9a6e3a, roughness: 0.9 }),
  torii: new THREE.MeshStandardMaterial({ color: 0xd8301e, roughness: 0.7, emissive: 0x4a100a, emissiveIntensity: 1 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x8a8e96, roughness: 1 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x5a4026, roughness: 1 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x3a7a32, roughness: 1, flatShading: true }),
  ember: new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff6a20, emissiveIntensity: 3.2, roughness: 0.5 }),
  lampGlow: new THREE.MeshBasicMaterial({ color: 0xffc060 }),
};
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.11, 0.14, 1, 6),
  cone: new THREE.ConeGeometry(0.55, 1.5, 7),
  rock: new THREE.DodecahedronGeometry(0.5, 0),
  ball: new THREE.SphereGeometry(0.26, 8, 6),
  ring: new THREE.RingGeometry(0.2, 0.32, 16),
};

// ---------------------------------------------------------------- state
const S = {
  mode: "title", level: 0, time: 0, honor: 50, mercy: 50,
  actors: [], lamps: [], particles: [], rings: [], lanternLights: [],
  world: null, levelRoot: null, levelName: "", exit: new THREE.Vector3(), exitOpen: false,
  camTarget: new THREE.Vector3(), shake: 0, fps: 60, fpsAcc: 0, fpsN: 0,
  key: {}, hits: {}, fade: 0, message: "",
};
const keys = S.key, hits = S.hits;
addEventListener("keydown", (e) => { const k = e.key.toLowerCase(); if (!keys[k]) hits[k] = true; keys[k] = true; if (k === " ") hits["j"] = true; if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault(); });
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; });

function press(...ks) { const v = ks.some((k) => hits[k]); ks.forEach((k) => (hits[k] = false)); return v; }
function down(...ks) { return ks.some((k) => keys[k]); }

// ---------------------------------------------------------------- level building
function disposeLevel() {
  if (!S.levelRoot) return;
  S.levelRoot.traverse((o) => { if (o.isMesh && o.geometry && !Object.values(G).includes(o.geometry)) { /* shared geos kept */ } });
  scene.remove(S.levelRoot);
  S.levelRoot = null;
  for (const L of S.lanternLights) scene.remove(L);
  S.lanternLights = [];
}
function mat3(hex, emis = 0x000000, ei = 0) { return new THREE.MeshStandardMaterial({ color: hex, emissive: emis, emissiveIntensity: ei, roughness: 0.85 }); }

function build3DLevel(idx) {
  disposeLevel();
  const lv = buildLevel(idx);
  const g = lv.grid, root = new THREE.Group();
  S.levelRoot = root; S.world = g; S.levelName = LEVELS[idx].title;
  S.exit.set(lv.exit[0] + 0.5, 0.05, lv.exit[1] + 0.5);

  const tint = [0x35503a, 0x2a4a30, 0x1c3a44, 0x3a2a24, 0x30243a][idx];
  M.ground.color.setHex(tint);
  M.grass.color.setHex([0x4a7a3a, 0x3a6e34, 0x27584a, 0x4a4a3a, 0x3a2e40][idx]);

  // ground slab
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(g.w, g.h), M.ground);
  ground.rotation.x = -Math.PI / 2; ground.position.set(g.w / 2, 0, g.h / 2);
  root.add(ground);

  const put = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry; root.add(m); return m; };
  const inst = { water: [], wall: [], roof: [], tree: [], rock: [], toriiPost: [], toriiBeam: [], bridge: [], path: [], ash: [], blood: [], ember: [], lamp: [] };
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const t = g.tiles[y * g.w + x];
    const cx = x + 0.5, cz = y + 0.5;
    switch (t.kind) {
      case "F": inst.path.push([cx, cz]); break;
      case "R": inst.roof.push([cx, cz]); break;
      case "K": inst.rock.push([cx, cz]); break;
      case "T": (inst.toriiPost.length % 2 === 0 ? inst.toriiPost : inst.toriiBeam).push([cx, cz]); break;
      default:
        if (t === undefined) break;
    }
    if (t.solid && t.kind === "F") inst.wall.push([cx, cz]);
    else if (t.anim === 1) inst.grass = (inst.grass || 0) + 1;
    else if (t.anim === 2) inst.water.push([cx, cz]);
    else if (t.anim === 3) inst.tree.push([cx, cz]);
    else if (t.bounce === 0.5 && !t.solid) inst.bridge.push([cx, cz]);
    else if (t.kind === "K") { /* rocks handled above */ }
    else if (t.kind === "L") inst.lamp.push([cx, cz]);
    else if (t.kind === "E") inst.ember.push([cx, cz]);
  }
  // helper to batch simple boxes as InstancedMesh
  function batch(geo, mat, list, sx, sy, sz, y) {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const m4 = new THREE.Matrix4();
    list.forEach(([x, z], i) => { m4.makeScale(sx, sy, sz); m4.setPosition(x, y, z); im.setMatrixAt(i, m4); });
    im.instanceMatrix.needsUpdate = true; root.add(im); return im;
  }
  batch(G.box, M.wall, inst.wall, 1, 2.1, 1, 1.05);
  batch(G.box, M.roof, inst.roof, 1.08, 0.45, 1.08, 2.35);
  batch(G.box, M.wood, inst.toriiBeam, 1, 0.35, 1, 2.9);
  batch(G.box, M.torii, inst.toriiPost, 0.45, 2.8, 0.45, 1.4);
  batch(G.box, M.water, inst.water, 1, 0.06, 1, -0.02);
  batch(G.box, M.wood, inst.bridge, 1, 0.1, 1, 0.03);
  batch(G.box, M.path, inst.path, 1, 0.05, 1, 0.012);
  batch(G.box, M.ash, inst.ash, 1, 0.04, 1, 0.01);
  batch(G.box, M.blood, inst.blood, 1, 0.05, 1, 0.012);
  batch(G.box, M.ember, inst.ember, 0.3, 0.14, 0.3, 0.08);
  batch(G.rock, M.stone, inst.rock, 1.0, 0.8, 1.0, 0.38);
  // trees: trunk + canopy
  if (inst.tree.length) {
    const trunkIM = new THREE.InstancedMesh(G.cyl, M.trunk, inst.tree.length);
    const leafIM = new THREE.InstancedMesh(G.cone, M.leaf, inst.tree.length);
    const m4 = new THREE.Matrix4();
    inst.tree.forEach(([x, z], i) => {
      const s = 0.85 + ((i * 37) % 10) * 0.04;
      m4.makeScale(1.1, 2.0 * s, 1.1); m4.setPosition(x, s, z); trunkIM.setMatrixAt(i, m4);
      m4.makeScale(1.15 * s, 1.5 * s, 1.15 * s); m4.setPosition(x, 1.5 * s + 0.9, z); leafIM.setMatrixAt(i, m4);
    });
    trunkIM.instanceMatrix.needsUpdate = true; leafIM.instanceMatrix.needsUpdate = true;
    root.add(trunkIM); root.add(leafIM);
  }
  // lanterns: stone-lamp model (if loaded) + glowing orb + real point lights (capped)
  const lampSrc = assets.lamp ? assets.lamp.scene : null;
  const lampsSorted = lv.lamps.slice();
  let lightCount = 0;
  for (const [lx, ly, c, r, inten] of lampsSorted) {
    const px = lx + 0.5, pz = ly + 0.5;
    if (lampSrc) { const lm = lampSrc.clone(true); lm.scale.setScalar(0.022); lm.position.set(px, 0, pz); root.add(lm); }
    else put(G.box, M.stone, px, 0.45, pz, 0.42, 0.9, 0.42);
    const orb = new THREE.Mesh(G.ball, new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0], c[1], c[2]).multiplyScalar(1.6) }));
    orb.position.set(px, 0.98, pz); root.add(orb); orb.userData.lamp = true;
    if (lightCount < 16) {
      const pl = new THREE.PointLight(new THREE.Color(c[0], c[1], c[2]), 26 * inten, r * 1.5, 1.9);
      pl.position.set(px, 1.4, pz); scene.add(pl); S.lanternLights.push(pl); lightCount++;
    }
  }
  // water animation register
  S.waterMat = M.water;
  scene.fog = new THREE.FogExp2(new THREE.Color(tint).multiplyScalar(1.1).getHex(), 0.014 + lv.fog * 0.012);
  hemi.color.set(new THREE.Color(lv.moon[0] * 1.6, lv.moon[1] * 1.6, lv.moon[2] * 1.6).getHex());
  hemi.intensity = 1.3 + lv.fog * 0.4;
  moonLight.color.set(new THREE.Color(lv.moon[0] * 2.2, lv.moon[1] * 2.2, lv.moon[2] * 2.2).getHex());
  scene.add(root);
  return lv;
}

// ---------------------------------------------------------------- actors
const ACTOR_CLIPS = { idle: "CharacterArmature|Idle", walk: "CharacterArmature|Walk", run: "CharacterArmature|Run", attack: "CharacterArmature|Punch", heavy: "CharacterArmature|Weapon", dodge: "CharacterArmature|Duck", hit: "CharacterArmature|HitReact", dead: "CharacterArmature|Death", talk: "CharacterArmature|Wave" };
function makeModel(tintHex, scale = 0.62) {
  const src = assets.samurai.scene;
  const root = skinnedClone(src);
  root.scale.setScalar(scale);
  const tint = new THREE.Color(tintHex);
  root.traverse((o) => {
    if (o.isMesh || o.isSkinnedMesh) {
      o.frustumCulled = false;
      o.material = o.material.clone();
      if (o.material.color) o.material.color.lerp(tint, 0.55);
      if (o.material.emissive !== undefined) { o.material.emissive = new THREE.Color(tintHex).multiplyScalar(0.12); }
    }
  });
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const [k, name] of Object.entries(ACTOR_CLIPS)) {
    const clip = assets.samurai.animations.find((c) => c.name === name);
    if (clip) { const a = mixer.clipAction(clip); a.clampWhenFinished = true; actions[k] = a; }
  }
  // katana in the right hand (attach to lower arm bone)
  let katana = null;
  if (assets.katana) {
    katana = assets.katana.scene.clone(true);
    const bb = new THREE.Box3().setFromObject(katana); const sz = bb.getSize(new THREE.Vector3());
    const k = 0.55 / Math.max(sz.x, sz.y, sz.z, 0.0001);
    katana.scale.setScalar(k);
    katana.position.set(0, 0.42, 0);       // along the blade axis, held at the grip
    const hand = root.getObjectByName("LowerArm.R") || root.getObjectByName("LowerArm_R") || root.getObjectByName("Hand.R");
    if (hand) { katana.position.set(0, 0.38, 0.02); katana.rotation.set(Math.PI * 0.5, 0, 0.2); hand.add(katana); }
  }
  return { root, mixer, actions, katana };
}

function playClip(actor, name, once = false, timeScale = 1) {
  const a = actor.actions[name] || actor.actions.idle;
  if (!a) return;
  if (actor.current === a && !once) return;
  if (actor.current && actor.current !== a) actor.current.fadeOut(0.12);
  a.reset(); a.timeScale = timeScale; a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); a.fadeIn(0.12).play();
  actor.current = a;
}

function spawnActor(kind, x, z, isPlayer) {
  const K = KINDS[kind];
  const tint = { Player: 0xdfe8f2, Bandit: 0xb5502e, Looter: 0xb99066, Spearman: 0x4e6e9e, Archer: 0x5e7a3a, Oni: 0xc03030, Duelist: 0xe8e4da, Maiden: 0xf0d8d8 }[kind] || 0xffffff;
  const m = makeModel(tint, kind === "Oni" ? 0.86 : kind === "Duelist" ? 0.7 : 0.62);
  m.root.position.set(x, 0, z);
  scene.add(m.root);
  const ring = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; scene.add(ring);
  const a = { kind, name: K.name, x, z, yaw: 0, hp: K.hp, maxHp: K.hp, team: K.team, speed: K.speed, range: K.range, dmg: K.dmg, aggro: K.aggro,
    state: "idle", stateT: 0, atkCd: 0, hitDone: false, alive: true, boss: !!K.boss, home: [x, z], model: m, ring, flash: 0, isPlayer, mixT: 0, rng: (x * 131 + z * 17) | 1 };
  S.actors.push(a);
  return a;
}
function setActorPos(a, x, z) { a.x = x; a.z = z; a.model.root.position.set(x, 0, z); a.ring.position.set(x, 0.06, z); }

// ---------------------------------------------------------------- fx
function fxRing(x, z, color = 0xffe0a0, size = 1) { const m = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.08, z); m.userData = { t: 0, size }; scene.add(m); S.rings.push(m); }
function fxSpark(x, z, color = 0xffcf80, n = 14) {
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(G.ball, new THREE.MeshBasicMaterial({ color, transparent: true }));
    const sz = 0.08 + Math.random() * 0.1; p.scale.setScalar(sz);
    p.position.set(x, 0.8 + Math.random() * 0.5, z);
    p.userData = { vx: (Math.random() - 0.5) * 4, vy: 1.5 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, t: 0 };
    scene.add(p); S.particles.push(p);
  }
}

// ---------------------------------------------------------------- game logic
let P = null;
function startLevel(idx) {
  S.level = idx;
  const lv = build3DLevel(idx);
  S.actors = []; S.particles = []; S.rings = [];
  for (const m of S.rings) scene.remove(m);
  P = spawnActor("Player", lv.spawn[0], lv.spawn[1], true);
  let rng = 0x1234567 + idx * 77;
  for (const [kind, x, y] of lv.enemies) {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    const a = spawnActor(kind, x + 0.5, y + 0.5, false);
    if (kind === "Duelist") a.name = BOSS_NAMES[idx];
    a.rng = rng;
  }
  S.exit.set(lv.exit[0] + 0.5, 0.05, lv.exit[1] + 0.5);
  S.exitOpen = false;
  S.camTarget.set(P.x, 0.9, P.z);
  camera.position.set(P.x + CAM_OFF.x, CAM_OFF.y, P.z + CAM_OFF.z);
  S.mode = "play";
  flashMsg(LEVELS[idx].title + "\n" + LEVELS[idx].subtitle, 2.6);
}
let msgT = 0;
function flashMsg(text, secs = 2.2) { msgEl.textContent = text; msgEl.style.opacity = 1; msgT = secs; }

function pressRand(a) { a.rng = (Math.imul(a.rng, 1664525) + 1013904223) >>> 0; return ((a.rng >>> 8) & 0xffff) / 65535; }
function solidAt(x, z) { const g = S.world; const ix = Math.floor(x), iz = Math.floor(z); return ix < 0 || iz < 0 || ix >= g.w || iz >= g.h || g.solid(ix, iz); }
function moveActor(a, nx, nz, r = 0.35) {
  const g = S.world;
  if (!solidAt(nx + Math.sign(nx - a.x) * r, a.z) && !solidAt(nx, a.z + r) && !solidAt(nx, a.z - r)) a.x = nx;
  if (!solidAt(a.x, nz + Math.sign(nz - a.z) * r) && !solidAt(a.x + r, nz) && !solidAt(a.x - r, nz)) a.z = nz;
  a.model.root.position.set(a.x, 0, a.z); a.ring.position.set(a.x, 0.06, a.z);
}

function hurtEnemy(a, dmg, dirX, heavy) {
  if (!a.alive) return;
  a.hp -= dmg; a.flash = 0.18; a.state = "stagger"; a.stateT = 0; a.stunT = heavy ? 0.65 : 0.3;
  playClip(a.model, "hit", true, 1.4);
  fxSpark(a.x, a.z, 0xffa060, heavy ? 18 : 10); fxRing(a.x, a.z, 0xffc080, heavy ? 1.4 : 1);
  a.x += dirX * (heavy ? 0.6 : 0.25);
  if (a.hp <= 0) {
    a.hp = 0; a.alive = false; a.state = "dead"; playClip(a.model, "dead", true, 1.0);
    S.shake = a.boss ? 0.6 : 0.3; fxSpark(a.x, a.z, 0xd04030, 22);
    if (a.kind === "Looter") S.mercy = Math.max(0, S.mercy - 15);
  }
}
function hurtPlayer(dmg, dirX) {
  if (P.iframe > 0 || !P.alive) return;
  if (P.state === "guard" && P.stateT < 0.3) { fxRing(P.x, P.z, 0xfff0b0, 1.3); P.iframe = 0.3; flashMsg("PARRY", 0.5); return; }
  P.hp -= dmg; P.flash = 0.2; P.iframe = 0.25; S.shake = 0.3; fxSpark(P.x, P.z, 0xff5040, 8); P.x += dirX * 0.2;
  if (P.hp <= 0) { P.hp = 0; P.alive = false; P.state = "dead"; playClip(P.model, "dead", true, 1); S.mode = "dead"; flashMsg("THE RIVER CLAIMS YOU AGAIN\n\npress E to rise", 99); }
}

function tickPlayer(dt) {
  if (!P.alive) { if (press("e", "enter")) startLevel(S.level); return; }
  P.stateT += dt; P.iframe = Math.max(0, (P.iframe || 0) - dt); P.flash = Math.max(0, P.flash - dt);
  let ix = (down("d", "arrowright") ? 1 : 0) - (down("a", "arrowleft") ? 1 : 0);
  let iz = (down("s", "arrowdown") ? 1 : 0) - (down("w", "arrowup") ? 1 : 0);
  const busy = P.state === "attack" || P.state === "heavy" || P.state === "dodge" || P.state === "stagger";
  if (P.state === "attack" || P.state === "heavy") { if (P.stateT > P.stateDur) { P.state = "idle"; P.stateT = 0; } }
  else if (P.state === "dodge") { if (P.stateT > 0.3) { P.state = "idle"; P.stateT = 0; } }
  else if (P.state === "stagger") { if (P.stateT > (P.stunT || 0.3)) { P.state = "idle"; P.stateT = 0; } }
  if (!busy) {
    if (press("j", " ")) {
      P.state = "attack"; P.stateT = 0; P.stateDur = 0.34; P.hitDone = false; P.comboN = (P.comboN || 0) + 1; P.comboT = 1.1;
      playClip(P.model, "attack", true, 2.0);
    } else if (press("k")) {
      P.state = "heavy"; P.stateT = 0; P.stateDur = 0.52; P.hitDone = false; playClip(P.model, "heavy", true, 1.7);
    } else if (press("l", "x")) {
      P.state = "dodge"; P.stateT = 0; P.iframe = 0.3; playClip(P.model, "dodge", true, 2.4);
      const l = Math.hypot(ix, iz) || 1; P.dx = (ix || 0) / l; P.dz = (iz || 1) / l;
    } else if (down("g", "h")) { if (P.state !== "guard") { P.state = "guard"; P.stateT = 0; } playClip(P.model, "idle"); }
    else if (P.state === "guard") { P.state = "idle"; P.stateT = 0; }
  }
  if (P.state === "idle") {
    if (ix || iz) {
      const l = Math.hypot(ix, iz);
      moveActor(P, P.x + (ix / l) * P.speed * dt, P.z + (iz / l) * P.speed * dt, 0.34);
      P.yaw = Math.atan2(ix, iz); playClip(P.model, "run", false, 1.25);
    } else playClip(P.model, "idle");
  } else if (P.state === "dodge") {
    moveActor(P, P.x + (P.dx || 0) * 11 * dt, P.z + (P.dz || 1) * 11 * dt, 0.34);
  }
  if (P.state === "attack" || P.state === "heavy") {
    if (P.stateT > P.stateDur * 0.35 && !P.hitDone) {
      P.hitDone = true;
      const heavy = P.state === "heavy", range = heavy ? 2.6 : 2.1, dmg = heavy ? 30 : 14 + Math.min(6, P.comboN || 0);
      const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
      let hit = 0;
      for (const a of S.actors) { if (a === P || !a.alive || a.team === "P" || a.kind === "Maiden") continue;
        const dx = a.x - P.x, dz = a.z - P.z, d = Math.hypot(dx, dz);
        if (d > range) continue;
        const dot = (dx * fx + dz * fz) / (d || 1);
        if (dot < 0.15) continue;
        hit++; hurtEnemy(a, dmg, fx, heavy);
      }
      if (hit) { S.shake = 0.25; fxRing(P.x + fx * 1.2, P.z + fz * 1.2, 0xffffff, heavy ? 1.6 : 1.0); }
    }
  }
  P.comboT = Math.max(0, (P.comboT || 0) - dt); if (!P.comboT) P.comboN = 0;
  // face movement / attack direction
  if (P.yaw !== undefined) { const t = P.model.root.rotation.y; let d = P.yaw - t; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; P.model.root.rotation.y = t + d * Math.min(1, dt * 14); }
}

function tickEnemies(dt) {
  for (const a of S.actors) {
    if (a === P) continue;
    if (!a.alive) { continue; }
    a.stateT += dt; a.atkCd = Math.max(0, a.atkCd - dt); a.flash = Math.max(0, a.flash - dt);
    a.model.root.rotation.y = Math.atan2(P.x - a.x, P.z - a.z);
    if (a.team === "N") {
      if (a.kind === "Looter") { const d = Math.hypot(P.x - a.x, P.z - a.z); if (d < 3.2) { moveActor(a, a.x - (P.x - a.x) / d * 1.1 * dt, a.z - (P.z - a.z) / d * 1.1 * dt); playClip(a.model, "walk"); } else playClip(a.model, "idle"); }
      else playClip(a.model, "idle");
      continue;
    }
    const dx = P.x - a.x, dz = P.z - a.z, dist = Math.hypot(dx, dz);
    switch (a.state) {
      case "idle":
        if (dist < a.aggro && P.alive) { a.state = "chase"; a.stateT = 0; }
        else playClip(a.model, "idle");
        break;
      case "chase":
        if (dist > a.aggro * 1.9) { a.state = "idle"; a.stateT = 0; break; }
        if (dist > a.range * 0.8) { moveActor(a, a.x + dx / dist * a.speed * dt, a.z + dz / dist * a.speed * dt, 0.34); playClip(a.model, "run", false, 1.1); }
        else { playClip(a.model, "idle"); if (a.atkCd <= 0) { a.state = "windup"; a.stateT = 0; a.hitDone = false; playClip(a.model, "attack", true, 1.3); } }
        break;
      case "windup": {
        const wu = a.kind === "Oni" ? 0.8 : a.kind === "Duelist" ? 0.5 : 0.55;
        if (a.stateT >= wu) { a.state = "strike"; a.stateT = 0; }
        break; }
      case "strike":
        if (!a.hitDone) { a.hitDone = true; if (dist < a.range + 0.5) hurtPlayer(a.dmg, dx / (dist || 1)); fxRing(a.x + dx / (dist || 1) * 0.8, a.z + dz / (dist || 1) * 0.8, 0xff6040, 0.9); }
        if (a.stateT > 0.2) { a.state = "recover"; a.stateT = 0; a.atkCd = 0.9 + pressRand(a) * 0.5; }
        break;
      case "recover": playClip(a.model, "idle"); if (a.stateT > 0.4) { a.state = "chase"; a.stateT = 0; } break;
      case "stagger": if (a.stateT > (a.stunT || 0.3)) { a.state = "chase"; a.stateT = 0; } break;
    }
  }
}

function checkExit(dt) {
  const aliveEnemy = S.actors.some((a) => a.alive && a.team === "E");
  const bossExists = S.actors.some((a) => a.boss), bossAlive = S.actors.some((a) => a.boss && a.alive);
  S.exitOpen = S.level === 4 ? !bossAlive && bossExists : S.level === 0 ? !aliveEnemy : bossExists && !bossAlive;
  if (!S.exitOpen) return;
  if (Math.hypot(P.x - S.exit.x, P.z - S.exit.z) < 2.0 || S.level === 4) {
    if (S.level + 1 < 5) { startLevel(S.level + 1); }
    else { S.mode = "ending"; flashMsg("CROWN OF ASH\n\n" + LEVELS[4].choices[0].text + "\n\n— the ghost's road is walked —\npress E to return to the start", 99); }
  }
}

// ---------------------------------------------------------------- HUD
let hudT = 0;
function renderHUD() {
  if (!P) return;
  const boss = S.actors.find((a) => a.boss && a.alive);
  const bossTxt = boss ? `<span class="boss">${boss.name} ${"█".repeat(Math.round(20 * boss.hp / boss.maxHp))}${"░".repeat(20 - Math.round(20 * boss.hp / boss.maxHp))}</span>` : "";
  hudEl.innerHTML = `<b>${S.levelName || "—"}</b><span class="hp">HP ${"█".repeat(Math.round(16 * P.hp / P.maxHp))}${"░".repeat(16 - Math.round(16 * P.hp / P.maxHp))} ${P.hp}/${P.maxHp}</span>` +
    `<span>COMBO x${P.comboN || 0}</span><span class="comp">HONOR ${S.honor} · MERCY ${S.mercy}</span>${bossTxt}` +
    `<span style="margin-left:auto;color:#566">WASD move · J strike · K heavy · L dodge · G guard · P pause</span>`;
}

// ---------------------------------------------------------------- main loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  S.time += dt; S.fpsAcc += dt; S.fpsN++;
  if (S.fpsAcc > 0.5) { S.fps = S.fpsN / S.fpsAcc; S.fpsAcc = 0; S.fpsN = 0; fpsEl.textContent = S.fps.toFixed(0) + " fps · " + COLS + "×" + ROWS + " ascii cells · " + W + "×" + H; }

  if (S.mode === "title") {
    if (!S.titleScene) { S.titleScene = true; startLevel(+(Q.get("level") || 0)); S.mode = "paused-title"; flashMsg("GHOST RONIN\n\n3D WORLD · ASCII OVERLAY\n\npress E to walk", 99); }
    if (press("e", "enter")) { S.mode = "play"; flashMsg(LEVELS[S.level].title + "\n" + LEVELS[S.level].subtitle, 2.4); }
  } else if (S.mode === "paused-title") {
    if (press("e", "enter")) { S.mode = "play"; flashMsg(LEVELS[S.level].title + "\n" + LEVELS[S.level].subtitle, 2.2); }
  } else if (S.mode === "play") {
    tickPlayer(dt); tickEnemies(dt); checkExit(dt);
    if (press("p")) { S.mode = "paused"; flashMsg("PAUSED\n\npress P to resume", 99); }
  } else if (S.mode === "paused") {
    if (press("p", "escape")) { S.mode = "play"; msgEl.style.opacity = 0; msgT = 0; }
  } else if (S.mode === "ending") {
    if (press("e", "enter")) { S.mode = "title"; }
  }

  // mixers + flashing
  for (const a of S.actors) {
    a.model.mixer.update(dt);
    const em = a.flash > 0 ? 1 : 0;
    if (a.model.root.children.length) { /* emissive flash handled via material color quick pulse */ }
  }
  // fx
  for (let i = S.rings.length - 1; i >= 0; i--) { const r = S.rings[i]; r.userData.t += dt; r.scale.setScalar(1 + r.userData.t * (5 * r.userData.size)); r.material.opacity = Math.max(0, 0.9 - r.userData.t * 3.2); if (r.userData.t > 0.3) { scene.remove(r); S.rings.splice(i, 1); } }
  for (let i = S.particles.length - 1; i >= 0; i--) { const p = S.particles[i], u = p.userData; u.t += dt; u.vy -= 9 * dt; p.position.x += u.vx * dt; p.position.y += u.vy * dt; p.position.z += u.vz * dt; p.material.opacity = Math.max(0, 1 - u.t * 2.2); if (u.t > 0.5) { scene.remove(p); S.particles.splice(i, 1); } }

  // lantern flicker
  for (let i = 0; i < S.lanternLights.length; i++) { const L = S.lanternLights[i]; L.intensity = (26 + 0.0) * (0.82 + 0.18 * Math.sin(S.time * (6 + i * 0.37) + i)); }
  if (S.waterMat) S.waterMat.emissiveIntensity = 1.25 + 0.25 * Math.sin(S.time * 1.7);

  // camera follow + shake
  if (P) {
    S.camTarget.lerp(new THREE.Vector3(P.x, 0.9, P.z), Math.min(1, dt * 6));
    const sx = S.shake > 0 ? (Math.random() - 0.5) * S.shake : 0, sy = S.shake > 0 ? (Math.random() - 0.5) * S.shake : 0;
    camera.position.set(S.camTarget.x + CAM_OFF.x + sx, CAM_OFF.y + sy, S.camTarget.z + CAM_OFF.z);
    camera.lookAt(S.camTarget.x, 0.9, S.camTarget.z - 0.6);
  }
  S.shake = Math.max(0, S.shake - dt * 1.8);

  // message fade
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) msgEl.style.opacity = 0; }
  hudT += dt; if (hudT > 0.1) { hudT = 0; renderHUD(); }

  // render: scene → cell-res RT → ASCII fullscreen pass
  asciiMat.uniforms.uTime.value = S.time;
  renderer.setRenderTarget(sceneRT);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
  requestAnimationFrame(frame);
}

window.__dbg = { S, assets, get P() { return P; } };
Promise.all(assetPromises).then(() => {
  if (Q.get("debug")) { startLevel(+(Q.get("level") || 0)); S.mode = "play"; S.titleScene = true; }
  requestAnimationFrame(frame);
}).catch((e) => { msgEl.textContent = "load error: " + e.message; });
