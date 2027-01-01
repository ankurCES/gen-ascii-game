// AsciiRenderer — WebGL2 instanced ASCII volumetric renderer with bloom, temporal
// motion blur, chromatic shimmer and film grain. Target: 2K (2560x1440) at 60 fps.

const ATLAS_COLS = 16, ATLAS_ROWS = 8, TILE_W = 64, TILE_H = 128;
export const EXTRA_CHARS = "·•≈≡░▒▓█▄▀│─┌┐└┘├┤┬┴┼→←↑↓▼▲◄►╱╲◇◆★☆✦✧※";
const CHARS = [];
for (let c = 32; c < 127; c++) CHARS.push(String.fromCharCode(c));
for (const ch of EXTRA_CHARS) CHARS.push(ch);
const CHAR_INDEX = new Map(CHARS.map((c, i) => [c, i]));

export function glyphIndex(ch) {
  const i = CHAR_INDEX.get(ch);
  return i === undefined ? 0 : i;
}

const VS_CELL = `#version 300 es
precision highp float;
layout(location=0) in vec4 aInst;
uniform vec2 uCells;
out vec2 vUV; out float vGlyph; out vec3 vFg; out vec3 vBg; out float vGlow; out vec2 vCell;
vec3 unpack(float f){
  f = floor(f + 0.5);
  float r = mod(f, 256.0); float g = mod(floor(f / 256.0), 256.0); float b = floor(f / 65536.0);
  return vec3(r, g, b) / 255.0 * 4.0;
}
void main(){
  float id = float(gl_InstanceID);
  float cx = mod(id, uCells.x); float cy = floor(id / uCells.x);
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  vec2 gridPos = vec2(cx + corner.x, cy + corner.y);
  vec2 ndc = vec2(gridPos.x / uCells.x * 2.0 - 1.0, 1.0 - gridPos.y / uCells.y * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  vUV = corner; vGlyph = aInst.x; vFg = unpack(aInst.y); vBg = unpack(aInst.z); vGlow = aInst.w; vCell = vec2(cx, cy);
}`;

const FS_CELL = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform float uTime;
in vec2 vUV; in float vGlyph; in vec3 vFg; in vec3 vBg; in float vGlow; in vec2 vCell;
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  float gx = mod(vGlyph, 16.0); float gy = floor(vGlyph / 16.0);
  vec2 auv = (vec2(gx, gy) + vUV) / vec2(16.0, 8.0);
  float a = texture(uAtlas, auv).a;
  // glyph shimmer: rare per-cell sparkle that breathes over time
  float sp = hash(vCell + floor(uTime * 9.0) * 0.013);
  float shimmer = step(0.985, sp) * (0.5 + 0.5 * sin(uTime * 22.0 + sp * 40.0));
  vec3 col = mix(vBg, vFg, a) + vFg * a * vGlow * 1.5 + vBg * vGlow * 0.30 + vFg * shimmer * a * 0.8;
  o = vec4(col, 1.0);
}`;

const VS_FULL = `#version 300 es
precision highp float;
out vec2 vUV;
void main(){
  vec2 p = vec2(float((gl_VertexID & 1) << 2) - 1.0, float((gl_VertexID & 2) << 1) - 1.0);
  vUV = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FS_BRIGHT = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uTexel;
in vec2 vUV; out vec4 o;
void main(){
  vec3 c = vec3(0.0);
  c += texture(uTex, vUV + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture(uTex, vUV + uTexel * vec2( 1.0, -1.0)).rgb;
  c += texture(uTex, vUV + uTexel * vec2(-1.0,  1.0)).rgb;
  c += texture(uTex, vUV + uTexel * vec2( 1.0,  1.0)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  float k = smoothstep(0.55, 1.35, l);
  o = vec4(c * k, 1.0);
}`;

const FS_BLUR = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uDir;
in vec2 vUV; out vec4 o;
void main(){
  vec3 c = texture(uTex, vUV).rgb * 0.227027;
  c += (texture(uTex, vUV + uDir * 1.384615).rgb + texture(uTex, vUV - uDir * 1.384615).rgb) * 0.316216;
  c += (texture(uTex, vUV + uDir * 3.230769).rgb + texture(uTex, vUV - uDir * 3.230769).rgb) * 0.070270;
  o = vec4(c, 1.0);
}`;

// Temporal accumulation = motion blur. Blends the new frame with the previous
// accumulated one; the previous frame is re-projected along the camera delta so
// motion smears in the direction of travel.
const FS_ACCUM = `#version 300 es
precision highp float;
uniform sampler2D uScene; uniform sampler2D uHist; uniform sampler2D uBloomA; uniform sampler2D uBloomB;
uniform vec2 uCamDelta; uniform float uBlend; uniform float uTime;
in vec2 vUV; out vec4 o;
void main(){
  vec3 cur = texture(uScene, vUV).rgb + texture(uBloomA, vUV).rgb * 0.42 + texture(uBloomB, vUV).rgb * 0.62;
  vec2 puv = clamp(vUV - uCamDelta, vec2(0.001), vec2(0.999));
  vec3 prev = texture(uHist, puv).rgb * 0.55 + texture(uHist, clamp(puv - uCamDelta * 0.6, vec2(0.001), vec2(0.999))).rgb * 0.25 + texture(uHist, clamp(vUV, vec2(0.001), vec2(0.999))).rgb * 0.20;
  o = vec4(mix(prev, cur, uBlend), 1.0);
}`;

const FS_FINAL = `#version 300 es
precision highp float;
uniform sampler2D uAccum; uniform float uTime; uniform float uShimmer;
in vec2 vUV; out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
  vec2 c = vUV - 0.5;
  float r2 = dot(c, c);
  float ca = 0.0016 + 0.0012 * uShimmer * sin(uTime * 1.7);
  vec3 col;
  col.r = texture(uAccum, vUV + c * ca * r2 * 4.0).r;
  col.g = texture(uAccum, vUV).g;
  col.b = texture(uAccum, vUV - c * ca * r2 * 4.0).b;
  col *= 1.0 - r2 * 0.78;                       // vignette
  col = aces(col * 3.3);
  // Ghost of Tsushima grade: saturated, teal-indigo shadows, warm gold highlights
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, 1.26);                                   // saturation
  col += vec3(-0.012, 0.030, 0.070) * (1.0 - smoothstep(0.0, 0.32, l)); // cool shadow lift
  col *= mix(vec3(0.92, 0.98, 1.06), vec3(1.10, 1.03, 0.90), smoothstep(0.15, 0.85, l)); // split tone
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);              // gentle S-curve
  float gr = hash(vUV * vec2(1920.0, 1080.0) + fract(uTime) * 311.0) - 0.5;
  col += gr * 0.020;                             // film grain
  col = pow(max(col, 0.0), vec3(0.94));
  o = vec4(col, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + "\n" + src);
  return s;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

function buildAtlas() {
  const cv = document.createElement("canvas");
  cv.width = ATLAS_COLS * TILE_W; cv.height = ATLAS_ROWS * TILE_H;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const font = "600 78px 'SF Mono', Menlo, 'DejaVu Sans Mono', 'Noto Sans Symbols2', monospace";
  for (let i = 0; i < CHARS.length; i++) {
    const gx = i % ATLAS_COLS, gy = Math.floor(i / ATLAS_COLS);
    ctx.font = font;
    ctx.fillText(CHARS[i], gx * TILE_W + TILE_W / 2, gy * TILE_H + TILE_H / 2 + 6);
  }
  return cv;
}

export class AsciiRenderer {
  constructor(canvas, cols, rows) {
    this.canvas = canvas; this.cols = cols; this.rows = rows;
    const qp = new URLSearchParams(location.search);
    canvas.width = Math.max(640, +(qp.get("w") || 2560)); canvas.height = Math.max(360, +(qp.get("h") || 1440));
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 not available");
    this.gl = gl;
    this.floatOK = !!gl.getExtension("EXT_color_buffer_float");
    gl.getExtension("OES_texture_float_linear");
    const W = canvas.width, H = canvas.height;

    this.progCell = program(gl, VS_CELL, FS_CELL);
    this.progBright = program(gl, VS_FULL, FS_BRIGHT);
    this.progBlur = program(gl, VS_FULL, FS_BLUR);
    this.progAccum = program(gl, VS_FULL, FS_ACCUM);
    this.progFinal = program(gl, VS_FULL, FS_FINAL);

    // atlas texture
    this.atlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buildAtlas());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);

    // instance buffer
    this.inst = new Float32Array(cols * rows * 4);
    this.instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW);
    this.cellVAO = gl.createVertexArray();
    gl.bindVertexArray(this.cellVAO);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
    gl.vertexAttribDivisor(0, 1);
    this.fullVAO = gl.createVertexArray();

    const makeTarget = (w, h) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      const ifmt = this.floatOK ? gl.RGBA16F : gl.RGBA8;
      const type = this.floatOK ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, gl.RGBA, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fbo, w, h };
    };
    this.scene = makeTarget(W, H);
    this.hist = [makeTarget(W, H), makeTarget(W, H)];
    const bw = W >> 2, bh = H >> 2;
    this.bloomA = makeTarget(bw, bh); this.bloomT = makeTarget(bw, bh);
    this.bloomB = makeTarget(bw >> 1, bh >> 1); this.bloomU = makeTarget(bw >> 1, bh >> 1);
    this.flip = 0; this.camDelta = [0, 0]; this.frames = 0;
  }

  // Write one cell (packed colours are r + g*256 + b*65536)
  setCell(i, glyph, fg, bg, glow) {
    const o = i * 4, d = this.inst;
    d[o] = glyph; d[o + 1] = fg; d[o + 2] = bg; d[o + 3] = glow;
  }
  setCamDelta(dx, dy) { this.camDelta[0] = dx; this.camDelta[1] = dy; }

  _pass(prog, target, setUniforms) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, target ? target.w : this.canvas.width, target ? target.h : this.canvas.height);
    gl.useProgram(prog); setUniforms(prog);
    gl.bindVertexArray(this.fullVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  _bind(prog, name, tex, unit) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(prog, name), unit);
  }

  render(time, opts = {}) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height;
    // 1. cells
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    const pc = this.progCell;
    gl.useProgram(pc);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.inst);
    gl.bindVertexArray(this.cellVAO);
    gl.uniform2f(gl.getUniformLocation(pc, "uCells"), this.cols, this.rows);
    gl.uniform1f(gl.getUniformLocation(pc, "uTime"), time);
    this._bind(pc, "uAtlas", this.atlas, 0);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.cols * this.rows);

    // 2. bloom bright + blur
    this._pass(this.progBright, this.bloomA, (p) => {
      this._bind(p, "uTex", this.scene.tex, 0);
      gl.uniform2f(gl.getUniformLocation(p, "uTexel"), 1 / W, 1 / H);
    });
    const blur = (src, dst, dx, dy) => this._pass(this.progBlur, dst, (p) => {
      this._bind(p, "uTex", src.tex, 0);
      gl.uniform2f(gl.getUniformLocation(p, "uDir"), dx / src.w, dy / src.h);
    });
    blur(this.bloomA, this.bloomT, 1.6, 0); blur(this.bloomT, this.bloomA, 0, 1.6);
    blur(this.bloomA, this.bloomU, 2.2, 0); blur(this.bloomU, this.bloomB, 0, 2.2);

    // 3. temporal accumulation (motion blur) — ping-pong history
    const prev = this.hist[this.flip], next = this.hist[1 - this.flip];
    this._pass(this.progAccum, next, (p) => {
      this._bind(p, "uScene", this.scene.tex, 0);
      this._bind(p, "uHist", prev.tex, 1);
      this._bind(p, "uBloomA", this.bloomA.tex, 2);
      this._bind(p, "uBloomB", this.bloomB.tex, 3);
      gl.uniform2f(gl.getUniformLocation(p, "uCamDelta"), this.camDelta[0], this.camDelta[1]);
      gl.uniform1f(gl.getUniformLocation(p, "uBlend"), opts.blend ?? 0.62);
      gl.uniform1f(gl.getUniformLocation(p, "uTime"), time);
    });
    this.flip = 1 - this.flip;

    // 4. final composite to screen
    this._pass(this.progFinal, null, (p) => {
      this._bind(p, "uAccum", next.tex, 0);
      gl.uniform1f(gl.getUniformLocation(p, "uTime"), time);
      gl.uniform1f(gl.getUniformLocation(p, "uShimmer"), opts.shimmer ?? 1.0);
    });
    this.frames++;
  }
}
