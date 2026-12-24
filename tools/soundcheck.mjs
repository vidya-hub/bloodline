// Drives a race without a screen and writes what it sounds like: bun tools/soundcheck.mjs [seconds] [raw file]
import fs from 'node:fs'; import { pilot } from './pilot.mjs';
const secs = +(process.argv[2] ?? 60), out = process.argv[3] ?? '/tmp/race.raw';
const { instance: { exports: e } } = await WebAssembly.instantiate(fs.readFileSync(new URL('../dist/game.wasm', import.meta.url)), {}); e.__wasm_call_ctors?.();
const f = (p, n) => new Float32Array(e.memory.buffer, p, n), al = (k) => e.blood_alloc(k * 4, 16) >>> 0;
const wn = e.g_world_size() >>> 0, w = al(wn); e.g_world(w, wn); const sn = e.g_state_size() >>> 0, s = al(sn); e.g_init(s, sn, w, wn);
const inp = al(8), hp = al(40), p = al(44), N = e.g_sound_size(), a = al(N), l = al(128), r = al(128), drive = pilot({ pace: 1.02 }); f(a, N).fill(0); f(p, 44).fill(0);
const pcm = new Int16Array(secs * 96000); let z = 0, bad = 0, peak = 0; f(inp, 8).set([0, 0, 0, 0, 1, 0, 0, 0]);
for (let i = 0; i < secs * 60; i++) {
  e.g_step(s, sn, w, wn, inp, 8, 1 / 60); e.g_hud(s, sn, hp, 40); e.g_sound(s, sn, w, wn, p, 44);
  const k = f(hp, 40)[0] === 2 ? drive(f(s, sn), f(w, 16384)) : { ArrowUp: i % 70 < 30 }; f(inp, 8).set([+!!k.ArrowUp, +!!k.ArrowDown, (k.ArrowRight | 0) - (k.ArrowLeft | 0), 0, 0, 0, 0, 0]);
  for (let b = 0; b < 8; b++) { e.g_audio(a, N, p, 44, l, 100, r, 100, 48000); const L = f(l, 100), R = f(r, 100); for (let j = 0; j < 100; j++) for (const v of [L[j], R[j]]) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); pcm[z++] = v * 32767 * .95; } }
}
fs.writeFileSync(out, new Uint8Array(pcm.buffer)); console.log({ secs, bad, peak: +peak.toFixed(3) }); process.exit(bad || peak > 1 ? 1 : 0);
