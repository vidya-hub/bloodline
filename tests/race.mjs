// Drives a full race headlessly with keyboard-style input. Usage: bun tests/race.mjs [pace]
import fs from 'node:fs';
const pace = +(process.argv[2] ?? 0.95);
const { instance: { exports: e } } = await WebAssembly.instantiate(fs.readFileSync(new URL('../dist/game.wasm', import.meta.url)), {});
e.__wasm_call_ctors?.();
const f = (p, n) => new Float32Array(e.memory.buffer, p, n);
const wn = e.g_world_size() >>> 0, w = e.blood_alloc(wn * 4, 16) >>> 0; e.g_world(w, wn);
const sn = e.g_state_size() >>> 0, s = e.blood_alloc(sn * 4, 16) >>> 0; e.g_init(s, sn, w, wn);
const inp = e.blood_alloc(32, 16) >>> 0, hud = e.blood_alloc(160, 16) >>> 0;
const step = (a) => { f(inp, 8).set(a); e.g_step(s, sn, w, wn, inp, 8, 1 / 60); e.g_hud(s, sn, hud, 40); };
const T = f(w, 16384), tk = (i, k) => T[((i % 1024) + 1024) % 1024 * 16 + k];
console.log('lap length', tk(0, 13).toFixed(0), 'props', f(w + 369184 * 4, 1)[0]);
step([0, 0, 0, 0, 1, 0, 0, 0]);
let t = 0, top = 0, hits = 0, bad = 0, dirt = 0, seen = new Set();
while (t < 420) {
  const S = f(s, sn), c = 64, idx = S[c + 14], v = S[c + 4], a = idx + 3 + Math.floor(Math.max(v, 0) * .22), lat = tk(a, 12);
  const dx = tk(a, 0) + tk(a, 6) * lat - S[c], dz = tk(a, 2) + tk(a, 8) * lat - S[c + 2];
  let turn = Math.atan2(dx, dz) - S[c + 3]; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const goal = tk(idx + 3 + Math.floor(Math.max(v, 0) * .12), 11) * pace;
  step([v < goal ? 1 : 0, v > goal + 2 ? 1 : 0, turn > .012 ? -1 : turn < -.012 ? 1 : 0, 0, 0, 0, 0, 0]);
  t += 1 / 60; const h = f(hud, 40); top = Math.max(top, h[1]); if (h[17] > .3) hits++; if (h[16] > .5) dirt++;
  if (![...f(s, sn)].every(Number.isFinite)) bad++;
  if (h[0] === 2 && !seen.has(h[5])) { seen.add(h[5]); console.log(`lap ${h[5]} at ${h[6].toFixed(1)}s, place ${h[4]}, last ${h[9].toFixed(2)}`); }
  if (h[0] === 3) break;
}
const h = f(hud, 40), S = f(s, sn);
console.log({ finished: h[0] === 3, place: h[4], race: +h[12].toFixed(2), best: +h[8].toFixed(2), top: Math.round(top), hitFrames: hits, dirtFrames: dirt, nonFinite: bad });
for (let i = 1; i < 6; i++) console.log('rival', i, 'progress', Math.round(S[64 + i * 48 + 17]), 'best', S[64 + i * 48 + 19].toFixed(2), 'done', S[64 + i * 48 + 31].toFixed(1));
if (h[0] !== 3 || bad) process.exit(1);
