import fs from 'node:fs'; import { pilot } from './pilot.mjs';
const { instance: { exports: e } } = await WebAssembly.instantiate(fs.readFileSync(new URL('../dist/game.wasm', import.meta.url)), {});
e.__wasm_call_ctors?.(); const f = (p, n) => new Float32Array(e.memory.buffer, p, n);
const wn = e.g_world_size() >>> 0, w = e.blood_alloc(wn * 4, 16) >>> 0; e.g_world(w, wn);
const sn = e.g_state_size() >>> 0, inp = e.blood_alloc(32, 16) >>> 0, hp = e.blood_alloc(160, 16) >>> 0;
for (const pace of [.98, 1, 1.02, 1.04, 1.06]) {
  const s = e.blood_alloc(sn * 4, 16) >>> 0; e.g_init(s, sn, w, wn); const p = pilot({ pace }), k0 = [0,0,0,0,1,0,0,0]; f(inp, 8).set(k0);
  for (let i = 0; i < 180; i++) { f(inp, 8).fill(0); e.g_step(s, sn, w, wn, inp, 8, 1 / 60); }
  f(inp, 8).set(k0); let n = 0, hits = 0, dirt = 0, log = [], pl = 6, h, turns = 0, prev = 0;
  do { e.g_step(s, sn, w, wn, inp, 8, 1 / 60); e.g_hud(s, sn, hp, 40); h = f(hp, 40);
    if (h[17] > .3) hits++; if (h[16] > .5) dirt++; if (h[4] !== pl && h[0] === 2) { log.push(`P${h[4]}@${h[6].toFixed(0)}`); pl = h[4]; }
    const k = h[0] === 2 ? p(f(s, sn), f(w, 16384)) : { ArrowUp: false }; const st = (k.ArrowRight | 0) - (k.ArrowLeft | 0); if (st !== prev) turns++; prev = st;
    f(inp, 8).set([+!!k.ArrowUp, +!!k.ArrowDown, st, 0, 0, 0, 0, 0]); } while (h[0] !== 3 && n++ < 16000);
  console.log(pace, 'P' + h[4], h[12].toFixed(1), 'best', h[8].toFixed(2), { hits, dirt, turns }, log.join(' '));
}
