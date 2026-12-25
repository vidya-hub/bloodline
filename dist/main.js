// The host. Blood (game.wasm) owns the game, geometry, shaders and render graph;
// this file only creates GPU resources, replays Blood's command list and passes input in.
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const canvas = $('view');

function stop(message) {
  $('status').textContent = message;
  document.body.dataset.state = 'error';
  throw new Error(message);
}
const paint = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
const stage = async (text, part) => { $('status').textContent = text; $('bar').style.transform = `scaleX(${part})`; await paint(); };

async function bytes() {
  if (window.GAME_WASM) return Uint8Array.from(atob(window.GAME_WASM), (c) => c.charCodeAt(0));
  const r = await fetch('game.wasm?v=123e8e886f');
  if (!r.ok) stop('Could not download the game. Reload to try again.');
  return new Uint8Array(await r.arrayBuffer());
}

await stage('Loading', 0.05);
const code = await bytes();
const { instance } = await WebAssembly.instantiate(code, {});
const e = instance.exports;
e.__wasm_call_ctors?.();
const alloc = (n) => { const p = e.blood_alloc(n, 16) >>> 0; if (!p) stop('Not enough memory for the game.'); return p; };
const f32 = (p, n) => new Float32Array(e.memory.buffer, p, n);
const u32 = (p, n) => new Uint32Array(e.memory.buffer, p, n);

// Browsers refuse 3D for many reasons: ask twice, then say why and what to do.
async function graphics(keep) {
  const o = { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: keep }; let why = '';
  canvas.addEventListener('webglcontextcreationerror', (ev) => { why = ev.statusMessage || why; });
  let g = canvas.getContext('webgl2', { ...o, powerPreference: 'high-performance' });
  if (!g) { await new Promise((r) => setTimeout(r, 600)); g = canvas.getContext('webgl2', o); }
  if (!g) stop('This browser could not start 3D graphics.\n\n' + (/Android|iPhone|iPad|Mobile/.test(navigator.userAgent) ? 'Close other tabs and apps, reload, and check that the browser is up to date.' : 'In Chrome or Edge, open Settings, then System. Turn on graphics acceleration and relaunch the browser. If it is already on, quit the browser fully and open it again. If that does not help, update the graphics driver.') + (why ? '\n\nThe browser said: ' + why.slice(0, 700) : ''));
  return g;
}
const gl = await graphics(params.has('keep'));
if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) stop('This graphics chip cannot render HDR colour.');
gl.getExtension('OES_texture_float_linear');
canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); $('status').textContent = 'The graphics context was lost. Reload to continue.'; document.body.dataset.state = 'error'; });

// ── World ───────────────────────────────────────────────────────────────
await stage('Raising the coast', 0.15);
const worldN = e.g_world_size() >>> 0, world = alloc(worldN * 4);
e.g_world(world, worldN);
const stateN = e.g_state_size() >>> 0, state = alloc(stateN * 4);
e.g_init(state, stateN, world, worldN);

const tex = [];
function texture(id, target, setup) { const t = (tex[id] = { t: gl.createTexture(), target }); gl.bindTexture(target, t.t); setup(); return t; }
const filt = (t, min, mag, wrap) => { gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(t, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(t, gl.TEXTURE_WRAP_T, wrap); };

{
  const n = 512, p = alloc(n * n * 4);
  e.g_noise(p, n * n * 4, n);
  texture(20, gl.TEXTURE_2D, () => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(e.memory.buffer, p, n * n * 4));
    gl.generateMipmap(gl.TEXTURE_2D); filt(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  });
  e.blood_free(p, n * n * 4);
  texture(21, gl.TEXTURE_2D, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, 420, 420, 0, gl.RG, gl.FLOAT, f32(world + 16384 * 4, 420 * 420 * 2)); filt(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE); });
}

// ── Meshes ──────────────────────────────────────────────────────────────
await stage('Shaping the car', 0.35);
const meshes = [], inst = gl.createBuffer();
{
  const V = 3200000, I = 1500000, pv = alloc(V * 4), pi = alloc(I * 4), ps = alloc(8);
  for (let m = 0; m < e.g_mesh_count(); m++) {
    if (!e.g_mesh(m, world, worldN, pv, V, pi, I, ps, 2)) stop(`Mesh ${m} is too large (${[...u32(ps, 2)]}).`);
    const [nv, ni] = u32(ps, 2);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, f32(pv, nv), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 4, 32]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 48, o); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, u32(pi, ni), gl.STATIC_DRAW);
    for (let l = 4; l < 8; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
    meshes.push({ vao, n: ni });
  }
  e.blood_free(pv, V * 4); e.blood_free(pi, I * 4); e.blood_free(ps, 8);
}

// ── Programs ────────────────────────────────────────────────────────────
await stage('Mixing the light', 0.6);
const programs = [];
{
  const N = 1 << 17, p = alloc(N), dec = new TextDecoder();
  const src = (id, half) => { const n = e.g_shader(id, half, p, N) >>> 0; return dec.decode(new Uint8Array(e.memory.buffer, p, n).slice()); };
  for (let id = 0; id < e.g_shader_count(); id++) {
    const prog = gl.createProgram();
    const parts = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((kind, half) => { const s = gl.createShader(kind); gl.shaderSource(s, src(id, half)); gl.compileShader(s); gl.attachShader(prog, s); return s; });
    gl.linkProgram(prog); programs.push({ prog, parts });
  }
  const units = { tNoise: 0, tLand: 1, tSh0: 2, tSh1: 3, tEnv: 4, tA: 5, tB: 6, tC: 7, tE: 8 };
  for (const [id, q] of programs.entries()) {
    if (!gl.getProgramParameter(q.prog, gl.LINK_STATUS)) { console.error(id, q.parts.map((s) => gl.getShaderInfoLog(s)).join('\n'), gl.getProgramInfoLog(q.prog)); stop(`Shader ${id} did not compile on this graphics driver.`); }
    gl.useProgram(q.prog);
    for (const [name, u] of Object.entries(units)) { const l = gl.getUniformLocation(q.prog, name); if (l) gl.uniform1i(l, u); }
    ['Frame', 'View'].forEach((n, i) => { const b = gl.getUniformBlockIndex(q.prog, n); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(q.prog, b, i); });
    q.D = gl.getUniformLocation(q.prog, 'D[0]') || gl.getUniformLocation(q.prog, 'D');
    if (id % 4 === 3) await stage('Mixing the light', 0.6 + 0.3 * id / programs.length);
  }
  e.blood_free(p, N);
}
const ubo = [640, 128].map((n, i) => { const b = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, n, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, i, b); return b; });

// ── Render targets ──────────────────────────────────────────────────────
const fbo = [];
const depthTex = (id, size) => {
  const t = texture(id, gl.TEXTURE_2D, () => {
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size); filt(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  });
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.t, 0); gl.drawBuffers([gl.NONE]);
  return f;
};
const shadowSize = [0, 0];
function shadowTarget(i, size) {
  if (shadowSize[i] === size) return;
  if (tex[22 + i]) { gl.deleteTexture(tex[22 + i].t); gl.deleteFramebuffer(fbo[2 + i]); }
  shadowSize[i] = size; gl.activeTexture(gl.TEXTURE0 + 15); fbo[2 + i] = depthTex(22 + i, size);
}
gl.activeTexture(gl.TEXTURE0 + 15);
const cube = (id, size, levels) => texture(id, gl.TEXTURE_CUBE_MAP, () => { gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, gl.RGBA16F, size, size); filt(gl.TEXTURE_CUBE_MAP, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE); });
cube(24, 256, 9); cube(36, 1, 1);
{
  const depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, 256, 256);
  fbo[4] = [0, 1, 2, 3, 4, 5].map((k) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + k, tex[24].t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); return f; });
}
let W = 0, H = 0, sized = [], resolved, small;
function resize(w, h, ow = w, oh = h) {
  if (canvas.width !== ow || canvas.height !== oh) { canvas.width = ow; canvas.height = oh; }
  if (w === W && h === H) return;
  W = w; H = h;
  sized.forEach((f) => f()); sized = [];
  gl.activeTexture(gl.TEXTURE0 + 15);
  const rb = (format, samples) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h); sized.push(() => gl.deleteRenderbuffer(r)); return r; };
  const most = Math.min(4, Math.max(...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES), 0));
  const frame = () => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); sized.push(() => gl.deleteFramebuffer(f)); return f; };
  const colour = (id, w, h, format, filter) => { const t = texture(id, gl.TEXTURE_2D, () => { gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h); filt(gl.TEXTURE_2D, filter, filter, gl.CLAMP_TO_EDGE); }); sized.push(() => gl.deleteTexture(t.t)); return t.t; };
  fbo[1] = frame();
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb(gl.RGBA16F, most));
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24, most));
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) stop('This graphics driver rejected the HDR frame buffer.');
  resolved = frame();
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colour(25, w, h, gl.RGBA16F, gl.LINEAR), 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, colour(26, w, h, gl.DEPTH_COMPONENT24, gl.NEAREST), 0);
  small = frame(); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colour(28, w, h, gl.RGBA8, gl.LINEAR), 0);
  let bw = w >> 1, bh = h >> 1;
  fbo[5] = frame(); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colour(27, bw, bh, gl.RGBA8, gl.LINEAR), 0);
  for (let i = 0; i < 6; i++) {
    fbo[6 + i] = frame(); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colour(30 + i, bw, bh, gl.RGBA16F, gl.LINEAR), 0);
    bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1);
  }
}

// ── Command list ────────────────────────────────────────────────────────
const CMD = 1 << 20, cmd = alloc(CMD * 4), bare = gl.createVertexArray();
let draws = 0, tris = 0;
const enlarging = () => canvas.width !== W || canvas.height !== H;
function enlarge() { // the last step: from the drawn size to the screen's own
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(programs[16].prog); gl.activeTexture(gl.TEXTURE0 + 5); gl.bindTexture(gl.TEXTURE_2D, tex[28].t); gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function replay(n) {
  const c = f32(cmd, CMD);
  gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, c.subarray(0, n), gl.STREAM_DRAW);
  let i = 0, base = 0, D = null; draws = tris = 0;
  while (i < n) {
    const op = c[i], len = c[i + 1]; i += 2;
    switch (op) {
      case 1: {
        const t = c[i], clear = c[i + 1];
        if (t === 2 || t === 3) shadowTarget(t - 2, c[i + 2]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, t === 0 ? (enlarging() ? small : null) : t === 4 ? fbo[4][c[i + 4]] : fbo[t]);
        gl.viewport(0, 0, c[i + 2], c[i + 3]);
        if (clear) { gl.depthMask(true); gl.clear(clear === 2 ? gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
        if (t === 2 || t === 3) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 2.5); } else gl.disable(gl.POLYGON_OFFSET_FILL);
        break;
      }
      case 2: { const p = programs[c[i]]; gl.useProgram(p.prog); D = p.D; break; }
      case 3: gl.bindBuffer(gl.UNIFORM_BUFFER, ubo[1]); gl.bufferData(gl.UNIFORM_BUFFER, c.subarray(i, i + len), gl.DYNAMIC_DRAW); break;
      case 4: gl.bindBuffer(gl.UNIFORM_BUFFER, ubo[0]); gl.bufferData(gl.UNIFORM_BUFFER, c.subarray(i, i + len), gl.DYNAMIC_DRAW); break;
      case 5: if (D) gl.uniform4fv(D, c.subarray(i, i + len)); break;
      case 6: { const t = tex[c[i + 1]]; gl.activeTexture(gl.TEXTURE0 + c[i]); gl.bindTexture(t.target, t.t); break; }
      case 7: base = i * 4; break;
      case 8: {
        const m = meshes[c[i]]; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
        for (let l = 0; l < 4; l++) gl.vertexAttribPointer(4 + l, 4, gl.FLOAT, false, 64, c[i] === 19 ? 0 : base + l * 16);
        // Grass places itself from gl_InstanceID, so it reads no instance data.
        if (c[i] === 19) for (let l = 4; l < 8; l++) gl.disableVertexAttribArray(l);
        gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, c[i + 1]); draws++; tris += m.n / 3 * c[i + 1]; break;
      }
      case 9:
        if (c[i]) { gl.enable(gl.BLEND); c[i] === 1 ? gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE) : gl.blendFunc(gl.ONE, gl.ONE); } else gl.disable(gl.BLEND);
        if (c[i + 1]) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); } else gl.disable(gl.DEPTH_TEST);
        gl.depthMask(!!c[i + 2]);
        if (c[i + 3]) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); } else gl.disable(gl.CULL_FACE);
        break;
      case 10:
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo[1]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolved);
        gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); break;
      case 11: gl.activeTexture(gl.TEXTURE0 + 15); gl.bindTexture(tex[c[i]].target, tex[c[i]].t); gl.generateMipmap(tex[c[i]].target); break;
      case 12: gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLES, 0, 3); draws++; break;
      default: throw new Error(`Unknown command ${op} at ${i}`);
    }
    i += len;
  }
}
[20, 21].forEach((t, u) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, tex[t].t); });

// ── Input ───────────────────────────────────────────────────────────────
const keys = new Set(), once = { start: 0, cam: 0, reset: 0 }, touch = { thr: 0, brk: 0, steer: 0, hand: 0 };
const game = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
addEventListener('keydown', (ev) => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const onButton = ev.target.closest?.('button'); // leave Enter and Space alone there, they press it
  if (game.includes(ev.code) && !onButton) ev.preventDefault();
  if (ev.repeat) return;
  keys.add(ev.code);
  if (ev.code === 'Enter' && !onButton) { ev.preventDefault(); begin(); }
  if (ev.code === 'KeyH') info();
  if (ev.code === 'KeyC') once.cam = 1;
  if (ev.code === 'KeyR' && document.body.dataset.state === 'race') once.reset = 1;
  if (ev.code === 'KeyM') mute();
  if (ev.code === 'KeyN') tune();
  if ((ev.code === 'KeyP' || ev.code === 'Escape') && document.body.dataset.state === 'race') pause(!paused);
});
addEventListener('keyup', (ev) => keys.delete(ev.code));
addEventListener('blur', () => { keys.clear(); if (document.body.dataset.state === 'race') pause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && document.body.dataset.state === 'race') pause(true); });
// A thumb stick. Reports x and y from -1 to 1, right and up positive, and springs back when let go.
function stick(el, move) {
  const knob = el.firstElementChild, ease = (v) => Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - 0.1) * 1.35); let held = null;
  const at = (ev) => { const b = el.getBoundingClientRect(), r = b.width * 0.34; let x = (ev.clientX - b.left - b.width / 2) / r, y = (ev.clientY - b.top - b.height / 2) / r; const d = Math.max(1, Math.hypot(x, y)); x /= d; y /= d; knob.style.transform = `translate(${x * r}px,${y * r}px)`; move(ease(x), ease(-y)); };
  const free = (ev) => { if (ev && ev.pointerId !== held) return; held = null; knob.style.transform = ''; el.classList.remove('on'); move(0, 0); };
  el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); if (held !== null) return; held = ev.pointerId; el.setPointerCapture(held); el.classList.add('on'); at(ev); });
  el.addEventListener('pointermove', (ev) => { if (ev.pointerId === held) at(ev); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, free);
  return () => free();
}
const frees = [stick($('stick'), (x) => { touch.steer = x; })];
for (const b of document.querySelectorAll('[data-touch]')) {
  const [k, v] = b.dataset.touch.split(':'), set = (on) => { touch[k] = on ? +v : 0; b.classList.toggle('on', on); };
  b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); b.setPointerCapture(ev.pointerId); set(true); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(false));
  frees.push(() => set(false));
}
const fingers = () => document.body.classList.add('touch');
if (matchMedia('(pointer: coarse)').matches) fingers(); addEventListener('pointerdown', (ev) => ev.pointerType === 'touch' && fingers());
const input = alloc(32); let padHeld = 0;
function readInput() {
  const k = (...c) => (c.some((x) => keys.has(x)) ? 1 : 0);
  let thr = Math.max(k('ArrowUp', 'KeyW'), touch.thr), brk = Math.max(k('ArrowDown', 'KeyS'), touch.brk);
  let steer = k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA') || touch.steer, hand = Math.max(k('Space'), touch.hand);
  const pad = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected && p.mapping === 'standard');
  if (pad) {
    thr = Math.max(thr, pad.buttons[7].value); brk = Math.max(brk, pad.buttons[6].value); hand = Math.max(hand, pad.buttons[0].value);
    const x = pad.axes[0]; if (Math.abs(x) > 0.12) steer = Math.sign(x) * ((Math.abs(x) - 0.12) / 0.88) ** 1.5;
    const held = (pad.buttons[9].pressed ? 1 : 0) | (pad.buttons[3].pressed ? 2 : 0);
    if (held & 1 && !(padHeld & 1)) document.body.dataset.state === 'race' ? pause(!paused) : begin();
    if (held & 2 && !(padHeld & 2)) once.cam = 1;
    padHeld = held;
  }
  f32(input, 8).set([thr, brk, steer, hand, once.start, once.cam, once.reset, 0]);
  once.start = once.cam = once.reset = 0;
}

// ── Sound: Blood runs again inside the audio thread ─────────────────────
let audio, node, muted = false, tunes = true, gain;
const worklet = `registerProcessor('blood',class extends AudioWorkletProcessor{
constructor(o){super();const m=new WebAssembly.Module(o.processorOptions.code);this.e=new WebAssembly.Instance(m,{}).exports;this.e.__wasm_call_ctors&&this.e.__wasm_call_ctors();
const f=(n)=>this.e.blood_alloc(n*4,16)>>>0;this.n=this.e.g_sound_size();this.a=f(this.n);this.p=f(44);this.l=f(1024);this.r=f(1024);
const v=(p,n)=>new Float32Array(this.e.memory.buffer,p,n);this.v=v;v(this.a,this.n).fill(0);v(this.p,44).fill(0);
this.port.onmessage=(m)=>v(this.p,44).set(m.data)}
process(i,o){const c=o[0],n=c[0].length;this.e.g_audio(this.a,this.n,this.p,44,this.l,n,this.r,n,sampleRate);c[0].set(this.v(this.l,n));c[1]&&c[1].set(this.v(this.r,n));return true}})`;
async function sound() {
  if (audio) return audio.resume();
  try {
    audio = new AudioContext({ latencyHint: 'interactive' });
    await audio.audioWorklet.addModule(URL.createObjectURL(new Blob([worklet], { type: 'text/javascript' })));
    node = new AudioWorkletNode(audio, 'blood', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { code } });
    gain = audio.createGain(); gain.gain.value = muted ? 0 : 0.8; node.connect(gain).connect(audio.destination);
    node.onprocessorerror = () => { $('mute').textContent = 'Sound failed: reload the page'; };
    audio.resume();
  } catch (err) { console.warn('Sound is off:', err); node = null; }
}
// Browsers can suspend sound (a sleeping laptop, a switched headset): any key or click wakes it.
for (const n of ['keydown', 'pointerdown', 'pointerup']) addEventListener(n, () => { if (audio && audio.state !== 'running') audio.resume(); });
function tune() { tunes = !tunes; say('music', tunes ? 'Music on' : 'Music off'); }
const say = (what, text) => { $(what).textContent = text; document.querySelector(`[data-do=${what}]`).textContent = text; };
function mute() { muted = !muted; if (gain) gain.gain.setTargetAtTime(muted ? 0 : 0.8, audio.currentTime, 0.03); say('mute', muted ? 'Sound off' : 'Sound on'); }
function info() { $('info').textContent = document.body.classList.toggle('clean') ? 'Show race info' : 'Hide race info'; }
// ── Page ────────────────────────────────────────────────────────────────
let paused = false;
function begin() {
  if (!['menu', 'finish'].includes(document.body.dataset.state)) return;
  sound(); once.start = 1; paused = false; document.body.dataset.state = 'race'; document.activeElement?.blur();
}
function pause(on) { paused = on; for (const free of frees) free(); document.body.classList.toggle('paused', on); if (on) $('resume').focus({ preventScroll: true }); else document.activeElement?.blur(); }
$('start').onclick = begin; $('again').onclick = begin; $('mute').onclick = mute; $('music').onclick = tune; $('resume').onclick = () => pause(false);
$('open').onclick = () => pause(true); $('info').onclick = info; $('camera').onclick = () => { once.cam = 1; pause(false); };
document.querySelector('[data-do=mute]').onclick = mute; document.querySelector('[data-do=music]').onclick = tune;
$('restart').onclick = () => { pause(false); once.reset = 1; };
const clock = (t) => (t > 0 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : '–:––.––');
const suffix = (n) => ['', 'st', 'nd', 'rd', 'th', 'th', 'th'][n];
const hudN = 40, hud = alloc(hudN * 4), mix = alloc(44 * 4);

const map = $('map'), mc = map.getContext('2d'); let route, fit;
{
  const t = f32(world, 16384), pts = []; for (let i = 0; i < 1024; i += 4) pts.push([-t[i * 16], -t[i * 16 + 2]]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = 2 * Math.min(148 / (x1 - x0), 128 / (y1 - y0)); map.width = 340; map.height = 300;
  fit = (x, z) => [170 + (-x - (x0 + x1) / 2) * s, 150 + (-z - (y0 + y1) / 2) * s];
  route = new Path2D(); pts.forEach((p, i) => { const q = fit(-p[0], -p[1]); i ? route.lineTo(...q) : route.moveTo(...q); }); route.closePath();
}
const dots = ['#e3202c', '#5b8ee0', '#efe9dd', '#f2a51d', '#8b8f96', '#2fae85'];
function drawMap(o) {
  mc.clearRect(0, 0, 340, 300); mc.lineJoin = 'round';
  mc.strokeStyle = 'rgba(8,10,14,.55)'; mc.lineWidth = 13; mc.stroke(route); mc.strokeStyle = '#f4eee3'; mc.lineWidth = 5; mc.stroke(route);
  for (let i = 5; i >= 0; i--) { const [x, y] = fit(o[20 + i * 3], o[21 + i * 3]); mc.beginPath(); mc.arc(x, y, i ? 8 : 12, 0, 7); mc.fillStyle = dots[i]; mc.fill(); mc.lineWidth = 3; mc.strokeStyle = '#0b0d11'; mc.stroke(); }
}
const last = {}; const put = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } };
let lights = -1, went = false, doneAt = 0;
function page(o) {
  put('speed', Math.round(o[1])); put('gear', o[2] < 0 ? 'R' : o[2]);
  $('revs').style.setProperty('--r', Math.min(1, o[3]).toFixed(3)); $('revs').classList.toggle('hot', o[3] > 0.93);
  put('place', o[4]); put('nth', suffix(o[4])); put('lap', o[5]); put('laps', o[13]);
  put('time', clock(o[7])); put('best', clock(o[8])); $('wrong').hidden = !o[11];
  const mode = o[0];
  if (mode === 1) {
    const n = Math.max(0, Math.min(5, Math.floor((3.6 - o[10]) / 0.6) + 1)); went = false;
    if (n !== lights) lights = n;
    put('call', o[10] > 3.6 ? 'Get ready' : ''); 
  } else if (mode === 2 && !went) { went = true; lights = -1; put('call', 'Go'); setTimeout(() => put('call', ''), 1100); }
  if (mode === 3 && document.body.dataset.state === 'race') {
    doneAt ||= performance.now();
    if (performance.now() - doneAt > 1400) {
      document.body.dataset.state = 'finish'; $('result').textContent = o[4] === 1 ? 'You won' : `You finished ${o[4]}${suffix(o[4])}`;
      $('r-time').textContent = clock(o[12]); $('r-best').textContent = clock(o[8]); $('again').focus({ preventScroll: true });
    }
  } else if (mode !== 3) doneAt = 0;
}

// ── Loop: resolution adapts to hold the frame rate ──────────────────────
// Picks how much to draw. It steps down until the frame rate holds, two at a time when far off. Screens
// only show whole frames, so one step may change nothing: judge the whole way down, not each step. If even
// the last level is no faster, something else sets the pace (such as a battery saver), so go back up.
function pacer(levels, at, slow) {
  let sum = 0, n = 0, skip = 40, calm = 0, need = 3, up = false, stuck = false, from = null;
  const go = (to) => { at = to; skip = 12; calm = 0; };
  return { levels, get at() { return at; }, get now() { return levels[at]; }, feed(ms) {
    if (skip > 0) return void skip--; sum += ms; if (++n < 12 || sum < 600) return; const avg = sum / n; sum = n = 0;
    if (up) { up = false; if (avg > slow) { need *= 4; return go(at + 1); } }
    if (avg > slow) { calm = 0; if (stuck) return; from ??= { at, avg };
      if (at < levels.length - 1) go(Math.min(levels.length - 1, at + (avg > slow * 1.6 ? 2 : 1))); else if (avg > from.avg * 0.9) { stuck = true; go(from.at); }
    } else { from = null; if (avg < 17.6 && at > 0 && ++calm >= need) { up = true; go(at - 1); } }
  } };
}
// The screen's true pixel size. Anything else gets stretched by the browser, and looks soft.
let trueSize = null; try { new ResizeObserver(([r]) => { const b = r.devicePixelContentBoxSize?.[0]; trueSize = b ? [b.inlineSize, b.blockSize] : null; }).observe(canvas, { box: 'device-pixel-content-box' }); } catch { /* Safari: worked out from the page size below */ }
const phone = matchMedia('(pointer: coarse)').matches;
// Only believed when it agrees with the page size, give or take rounding.
const screenSize = (cw, ch) => { const r = devicePixelRatio || 1, k = dpr() / r, ok = trueSize && Math.abs(trueSize[0] - cw * r) < 2 && Math.abs(trueSize[1] - ch * r) < 2; return (ok ? trueSize : [cw * r, ch * r]).map((x) => Math.max(2, Math.round(x * k))); };
const dpr = () => Math.min(devicePixelRatio || 1, 4), wantQ = params.get('q'), wantS = +(params.get('scale') ?? 0), auto = !wantS; let then = 0, frames = 0, avg = 16, quality = 1, scale = 1;
// Each level: pixels per page unit, then effects. Effects go first, sharpness last.
const base = Math.min(1, 1600 / (innerWidth * Math.min(dpr(), 2)) + 0.25) * Math.min(dpr(), 2);
const pace = phone ? pacer([[2.5, 0.5], [2, 0.5], [2, 0.1], [1.7, 0.1], [1.5, 0.1], [1.25, 0.1]], 1, 20) : pacer([[base, 1], [base, 0.5], [base * 0.85, 0.5], [base * 0.72, 0.5], [base * 0.72, 0.1], [base * 0.6, 0.1]], 0, 20.5);
function frame(now) {
  requestAnimationFrame(frame);
  tick(Math.min(0.1, (now - (then || now)) / 1000)); then = now;
}
function tick(dt, w, h) {
  const full = dpr(), box = canvas.getBoundingClientRect(), [level, fx] = pace.now;
  const [OW, OH] = w ? [w, h] : screenSize(box.width, box.height);
  scale = w ? 1 : Math.min(1, (wantS ? wantS * Math.min(full, 2) : level) / full); quality = wantQ === null ? fx : +wantQ;
  resize(Math.max(320, Math.round(OW * scale)), Math.max(200, Math.round(OH * scale)), Math.max(320, OW), Math.max(200, OH));
  readInput();
  e.g_step(state, stateN, world, worldN, input, 8, paused ? 0 : dt);
  const n = e.g_frame(state, stateN, world, worldN, W, H, quality, cmd, CMD) >>> 0;
  if (!n) stop('The frame was too large to draw.');
  replay(n); if (enlarging()) enlarge();
  e.g_hud(state, stateN, hud, hudN);
  const o = f32(hud, hudN); page(o); if (frames++ % 2 === 0) drawMap(o);
  e.g_sound(state, stateN, world, worldN, mix, 44);
  if (node) { const m = f32(mix, 44).slice(); if (paused) m[6] = 0; if (!tunes) m[14] = 0; node.port.postMessage(m); }
  if (!w && dt > 0 && frames > 40 && !paused && !document.hidden) { avg += (dt * 1000 - avg) * 0.05; if (auto && wantQ === null) pace.feed(Math.min(dt * 1000, 100)); }
}
await stage('Ready', 1);
resize(320, 200);
document.body.dataset.state = 'menu';
window.game = { e, state: () => f32(state, stateN), world: () => f32(world, 16384), hud: () => f32(hud, hudN), mix: () => f32(mix, 44), tick, keys, begin, stats: () => ({ draws, tris: Math.round(tris), W, H, shown: [canvas.width, canvas.height], quality, scale, avg: +avg.toFixed(1), err: gl.getError() }), gl };
if (params.has('manual')) tick(0.016); else requestAnimationFrame(frame);
