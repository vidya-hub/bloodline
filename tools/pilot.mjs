// Drives with the same on/off keys a player has: follows the racing line and goes round slower cars.
export function pilot(opt = {}) {
  const pace = opt.pace ?? 1.02, held = { left: false, right: false }; let shift = 0;
  return (S, T) => {
    const c = 64, v = Math.max(S[c + 4], 0), idx = S[c + 14], yaw = S[c + 3], t = (i, k) => T[(((i | 0) % 1024) + 1024) % 1024 * 16 + k];
    const a = idx + 3 + Math.floor(v * .22), line = t(a, 12);
    let want = 0, block = false;
    for (let i = 1; i < 6; i++) {
      const r = 64 + i * 48, dx = S[r] - S[c], dz = S[r + 2] - S[c + 2], f = dx * Math.sin(yaw) + dz * Math.cos(yaw);
      if (f < -3 || f > 8 + v * .45) continue;
      const rl = S[r + 15], path = line + shift;
      if (Math.abs(rl - path) > 2.7) continue;
      const l = rl + 3, rr = rl - 3, ok = (x) => Math.abs(x) < 5.6;
      const pick = !ok(l) ? rr : !ok(rr) ? l : Math.abs(l - S[c + 15]) < Math.abs(rr - S[c + 15]) ? l : rr;
      want = pick - line; if (f > 3 && f < 7 && Math.abs(rl - S[c + 15]) < 1.7 && v > S[r + 4]) block = true;
    }
    shift += Math.max(-.07, Math.min(.07, want - shift));
    const lat = Math.max(-5.8, Math.min(5.8, line + shift));
    let e = Math.atan2(t(a, 0) + t(a, 6) * lat - S[c], t(a, 2) + t(a, 8) * lat - S[c + 2]) - yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    held.left = e > (held.left ? .006 : .02); held.right = e < (held.right ? -.006 : -.02);
    const goal = t(idx + 3 + Math.floor(v * .12), 11) * pace;
    return { ArrowUp: v < goal && !block, ArrowDown: v > goal + 2, ArrowLeft: held.left, ArrowRight: held.right };
  };
}
