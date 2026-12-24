// Checks the synthesiser stays finite, audible, unclipped and stereo. Pass a folder to also write WAV files.
import fs from 'node:fs';
const { instance: { exports: e } } = await WebAssembly.instantiate(fs.readFileSync(new URL('../dist/game.wasm', import.meta.url)), {});
e.__wasm_call_ctors?.(); const dir = process.argv[2], R = 48000;
const f = (p, n) => new Float32Array(e.memory.buffer, p, n), al = (k) => e.blood_alloc(k * 4, 16) >>> 0, N = e.g_sound_size(), a = al(N), p = al(44), l = al(128), r = al(128); let ok = true;
const base = { 6: 1, 0: .14 }, scenes = { idle: () => ({}), accelerate: (t) => { const g = Math.floor(t / 1.1), u = t % 1.1; return { 0: Math.min(.98, .55 + .4 * u), 1: 1, 2: Math.min(.8, .1 + .17 * t), 8: +(u < .11 && g > 0), 13: 10 + 15 * t }; },
  liftOff: (t) => ({ 0: Math.max(.4, .95 - .15 * t), 1: 0, 2: .6, 13: 55, 9: 1 }), drift: () => ({ 0: .7, 1: .8, 2: .4, 3: 1, 13: 37 }), gravel: () => ({ 0: .6, 1: .5, 2: .35, 4: 1, 13: 32 }), kerb: () => ({ 0: .7, 1: .7, 2: .45, 7: 1, 13: 41 }),
  crash: (t) => ({ 0: .5, 2: .5, 13: 45, 5: t % 2 > 1 ? Math.exp(-5 * (t % 2 - 1)) : 0 }), rivalPass: (t) => ({ 0: .7, 1: 1, 2: .6, 13: 55, 16: .85, 17: 1, 18: 1 / (1 + (t - 2) ** 2 * 6), 19: Math.max(-1, Math.min(1, t - 2)), 20: t < 2 ? 1.04 : .96 }),
  grid: (t) => ({ 0: .14 + .5 * (t % 1), 1: t % 1, 10: .62, 11: .7, 12: t < 3 ? Math.floor(t / .6) + 1 : 6, 18: .3, 16: .4, 17: .4, 20: 1, 19: -.5 }), music: (t) => ({ 0: .14, 6: 1, 12: 6 * (t > .05), 14: 1, 15: 1, 2: .7 }),
  raceMix: (t) => { const u = t % 1.1; return { 0: Math.min(.98, .6 + .35 * u), 1: 1, 2: .55, 8: +(u < .11 && t > 1), 13: 50, 14: 1, 15: 1, 12: 6 * (t > .05) }; },
  silent: () => ({ 6: 0, 0: .5, 1: 1 }) };
for (const [name, fn] of Object.entries(scenes)) {
  f(a, N).fill(0); let sum = 0, side = 0, peak = 0, n = 0, dc = 0, bad = 0; const T = 4.4, B = 100, pcm = new Int16Array(T * R * 2), t0 = performance.now();
  for (let b = 0; b < T * R / B; b++) { const q = f(p, 44); q.fill(0); for (const [k, v] of Object.entries({ ...base, ...fn(b * B / R) })) q[k] = v;
    e.g_audio(a, N, p, 44, l, B, r, B, R); const L = f(l, B), S = f(r, B);
    for (let i = 0; i < B; i++) { const x = L[i], y = S[i]; if (!Number.isFinite(x + y)) bad++; if (b > 100) { sum += x * x + y * y; side += (x - y) ** 2; dc += x; n++; peak = Math.max(peak, Math.abs(x), Math.abs(y)); } const w = (b * B + i) * 2; pcm[w] = Math.max(-1, Math.min(1, x)) * 32767; pcm[w + 1] = Math.max(-1, Math.min(1, y)) * 32767; } }
  const cpu = (performance.now() - t0) / T / 10, rms = Math.sqrt(sum / n / 2), good = !bad && peak < 1 && Math.abs(dc / n) < .02 && (name === 'silent' ? rms < .01 : rms > .015); ok &&= good;
  console.log(good ? 'ok  ' : 'BAD ', name.padEnd(11), 'rms', rms.toFixed(3), 'peak', peak.toFixed(3), 'side', Math.sqrt(side / n).toFixed(3), 'cpu', cpu.toFixed(1) + '%');
  if (dir) { const h = Buffer.alloc(44), z = pcm.length * 2; h.write('RIFF'); h.writeUInt32LE(36 + z, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(R, 24); h.writeUInt32LE(R * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(z, 40); fs.writeFileSync(`${dir}/${name}.wav`, Buffer.concat([h, Buffer.from(pcm.buffer)])); }
}
console.log(ok ? 'ok' : 'FAILED'); process.exit(ok ? 0 : 1);
