// CPU cost of Blood per frame (simulation and command building).
import fs from 'node:fs';
const { instance: { exports: e } } = await WebAssembly.instantiate(fs.readFileSync(new URL('../dist/game.wasm', import.meta.url)), {});
e.__wasm_call_ctors?.();
const f = (p, n) => new Float32Array(e.memory.buffer, p, n);
const wn = e.g_world_size() >>> 0, w = e.blood_alloc(wn * 4, 16) >>> 0; let t = performance.now(); e.g_world(w, wn); console.log('world', (performance.now() - t).toFixed(0), 'ms');
const sn = e.g_state_size() >>> 0, s = e.blood_alloc(sn * 4, 16) >>> 0; e.g_init(s, sn, w, wn);
const inp = e.blood_alloc(32, 16) >>> 0, N = 1 << 20, c = e.blood_alloc(N * 4, 16) >>> 0; let words = 0;
f(inp, 8).set([1, 0, 0, 0, 1, 0, 0, 0]); let a = 0, b = 0;
for (let i = 0; i < 600; i++) { t = performance.now(); e.g_step(s, sn, w, wn, inp, 8, 1 / 60); a += performance.now() - t; f(inp, 8)[4] = 0; t = performance.now(); words = e.g_frame(s, sn, w, wn, 1920, 1080, 1, c, N); b += performance.now() - t; }
console.log('step', (a / 600).toFixed(3), 'ms  frame', (b / 600).toFixed(3), 'ms  words', words);
{ const v = e.blood_alloc(12800000, 16) >>> 0, x = e.blood_alloc(6000000, 16) >>> 0, z = e.blood_alloc(8, 16) >>> 0; for (let m = 0; m < e.g_mesh_count(); m++) { e.g_mesh(m, w, wn, v, 3200000, x, 1500000, z, 2); console.log('mesh', m, 'tris', new Uint32Array(e.memory.buffer, z, 2)[1] / 3); } }
