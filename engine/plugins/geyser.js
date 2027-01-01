// Example plugin: one new statement, one new prop, one sound, one event handler. Copy this file to start your own.
export default {
  name: 'geyser',
  prefabs: { vent: (R) => ({ r: 1, parts: Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 6.28; return ['rock', 'stone', '#4a4a50', [Math.cos(a) * .95, .15, Math.sin(a) * .95], [.7 + R() * .3, .5 + R() * .5, .7], [0, a, 0]]; }) }) },
  sounds: { geyser: ({ song, sound }) => song({ bpm: 120, bars: 1, loop: false, tail: 1 }, { jet: sound('white').bpf(500, .7, 2.4).bpattack(.4).bpdecay(1.2).adsr(.25, 1.4, 0, .3).gain(.7), low: sound('brown').lpf(260).adsr(.2, 1.3, 0, .3).gain(1) }) },
  statements: { geyser: {
    doc: 'A vent that erupts in a tall glowing column every few seconds and lights the land around it. 1 to 4 make a strong landmark.', f: { x: 'n:-65:65:0', z: 'n:-65:65:0', color: 'c:#7fd8ff', height: 'n:2:14:7', every: 'n:2:20:6' },
    apply(world, s, app) {
      const y = world.terrain(s.x, s.z), L = { x: s.x, y: y + 2, z: s.z, color: s.color.match(/\w\w/g).map((h) => (parseInt(h, 16) / 255) ** 2.2), power: 0, r: 20, shadow: false }; world.place('vent', [{ x: s.x, z: s.z }]); world.lights.push(L); let t = Math.abs(s.x * 7 + s.z * 3) % s.every;
      world.onUpdate((dt) => { const was = t; t = (t + dt) % s.every; if (t < was) app?.audio.sfx('geyser', { x: s.x, z: s.z }); const on = t < 1.8 ? Math.sin(t / 1.8 * Math.PI) : 0; L.power = on * 16; L.y = y + 1 + on * s.height * .5; if (on > .1 && app) app.fx.sparks.emit(s.x, y + .3, s.z, { n: 5, color: s.color, speed: 1.1, up: 0, life: 1.5, size: .11, gravity: 7, drag: .3, spread: .6, dir: [0, Math.sqrt(14 * s.height) * (.7 + on * .4), 0] }); });
    },
  } },
  setup(api) { api.on('kindle', ({ x, z }) => api.app.fx.ring(x, api.play.world.terrain(x, z) + .3, z, { color: '#bfe8ff', to: 6, life: 1 })); },
};
