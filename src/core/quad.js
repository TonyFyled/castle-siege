import { motion, sample } from './motion.js';
// ============================================================================
// HOW FOUR LEGS MOVE. Recorded walk, trot and gallop of a horse or a fox (CC0, see tools/motion/quad.mjs), blended by speed and stretched to the stride the
// ground asks for; a foot that stands stays where it is in the world.
//   gait4(a, set, H, S, h)  fills QF for a body with hips H above the ground, S metres per stride:
//     QF.hy cy    hips and withers up or down        QF.hp cp np dp    pitch of hips, chest, neck and head against the resting body (+ nose down)
//     QF.t1 t2    pitch of the tail                  QF.hr hw cr cw    roll and yaw of hips and chest
//     QF.leg[0..3]  fore left, fore right, hind left, hind right: z from where the foot rests, y, p pitch of the foot, c on the ground, can pitch of the cannon bone (both against the middle of the stance)
// ============================================================================
const { min, abs, exp, sin, cos } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SETS = { horse: ['horseWalk', 'horseTrot', 'horseRun'], fox: ['foxWalk', 'foxTrot', 'foxRun'] }, N = 32, V = new Float64Array(N);
// metres per stride at v metres a second for hips H above the ground
export const stride4 = (v, H = 1) => { const u = v / H; return H * (u < 1.4 ? 0.62 + 0.42 * u : u < 2.8 ? 1.208 + 0.36 * (u - 1.4) : 1.712 + 0.42 * (u - 2.8)); };
export const QF = { hy: 0, cy: 0, hp: 0, cp: 0, np: 0, dp: 0, t1: 0, t2: 0, hr: 0, hw: 0, cr: 0, cw: 0, run: 0, trot: 0, leg: [0, 1, 2, 3].map(() => ({ z: 0, y: 0, p: 0, c: 0, can: 0 })) }, KEYS = ['hy', 'cy', 'hp', 'cp', 'np', 'dp', 't1', 't2', 'hr', 'hw', 'cr', 'cw'];
function stats(c) { // middle of every channel; for the feet the middle of the time on the ground
  if (c.mid) return c; const m = (c.mid = new Float64Array(N)); for (let k = 0; k < N; k++) { let s = 0; for (let i = 0; i < c.n; i++) s += c.d[i * N + k]; m[k] = s / c.n; } for (let l = 0; l < 4; l++) { const k = 12 + l * 5; for (const e of [0, 2, 4]) { let s = 0, n = 0; for (let i = 0; i < c.n; i++) if (c.d[i * N + k + 3] > 0.5) { s += c.d[i * N + k + e]; n++; } if (n) m[k + e] = s / n; } } return c;
}
// last argument: speeds (hip heights a second) between which the trot, then the gallop, takes over
export function gait4(a, set, H, S, h, [t0, t1, r0, r1] = [1.25, 1.75, 2.7, 3.5]) {
  const names = SETS[set], v = a.v / H, m = a.move, run = ss(r0, r1, v), tro = ss(t0, t1, v), W = [1 - tro, tro * (1 - run), run * tro], Q = QF; for (const k of KEYS) Q[k] = 0; for (const l of Q.leg) l.z = l.y = l.p = l.c = l.can = 0; Q.run = run; Q.trot = tro;
  for (let j = 0; j < 3; j++) {
    const w = W[j]; if (w < 1e-3) continue; const c = stats(motion(names[j])), k = S / H / c.S, q = clamp(k, 0.35, 1.2); sample(c, a.phase, V);
    for (let i = 0; i < 12; i++) { const mid = c.mid[i], d = (V[i] - mid) * min(1, q); Q[KEYS[i]] += (i < 2 ? d * H : i === 4 || i === 5 ? mid + d : i > 5 && i < 8 ? mid * 0.5 + d : i < 4 ? mid * 0.4 + d : d) * w; }
    for (let l = 0; l < 4; l++) { const o = 12 + l * 5, L = Q.leg[l]; L.z += (V[o] - c.mid[o]) * k * H * w; L.y += V[o + 1] * q * H * w; L.p += (V[o + 2] - c.mid[o + 2]) * w; L.c += V[o + 3] * w; L.can += (V[o + 4] - c.mid[o + 4]) * w; }
  }
  for (const k of KEYS) Q[k] *= m; for (const L of Q.leg) { L.z *= m; L.y *= m; L.p *= m; L.can *= m; }
  // against the world: a foot on the ground does not slide, whatever the recording says
  const mem = a.mem; if (!mem || !(mem.s > 0) || Number.isNaN(mem.x)) return Q; const F = mem.four || (mem.four = [0, 1, 2, 3].map(() => ({ on: false, x: 0, z: 0, o: 0 }))), sy = sin(mem.wy), cy = cos(mem.wy), s = mem.s;
  for (let l = 0; l < 4; l++) {
    const f = F[l], L = Q.leg[l], down = L.c > 0.5 || m < 0.3; if (!(m > 0.02)) { f.on = false; f.o *= exp(-h * 6); L.z += f.o; continue; }
    if (down) { const lim = 0.22 * H; if (f.on) { const z = ((f.x - mem.wx) * sy + (f.z - mem.wz) * cy) / s; f.o = z - L.z; if (abs(f.o) > lim) { f.o = clamp(f.o, -lim, lim); f.on = false; } } if (!f.on) { const z = L.z + f.o; f.x = mem.wx + z * sy * s; f.z = mem.wz + z * cy * s; f.on = true; } } else { f.on = false; f.o *= exp(-h * 12); } L.z += f.o;
  }
  return Q;
}
