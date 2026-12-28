import { ss } from './mesh.js';
import { STRING_Z } from './soldiers.js';
import { strideFor, key, lower, feet, lo, F, O, resetO, actAt, borrow, trunk, armOf, swingArm, G as GAIT } from '@core/body.js';
import { CH, motion, sampleBones } from '@core/motion.js';
import { eul, mul } from '@core/rot.js';
// ============================================================================
// How soldiers move: recorded motion (see src/core/body.js) for legs, trunk and blows, designed poses for what the hands carry. Every function fills a pose through a Rig from an animation state `a`:
//   a.phase  gait cycle 0..1 (advanced by DISTANCE / stride, so planted feet stay planted)     a.v  body-lengths-per-second speed (world speed / root scale)
//   a.move   0..1 weight of locomotion   a.time  running clock with a per-unit offset          a.clip/a.ct/a.vr  one-shot action, its normalised time and variant
//   a.guard  0..1 combat readiness       a.gx,a.gz  ground slope in the unit's own frame        a.hx,a.hz  last hit direction in the unit's frame
//   a.aim    pitch of the aim (rad)      a.seed 0..1
// ============================================================================
const TAU = Math.PI * 2, { sin, cos, PI, min, max, abs, sqrt, exp } = Math, mix = (a, b, t) => a + (b - a) * t, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), fr = (x) => x - Math.floor(x);
export { strideFor };
export const stanceFor = (v) => mix(0.62, 0.40, sat((v - 1.5) / 1.3));
// clip name -> [duration s, moment of effect 0..1]
export const CLIPS = { chop: [0.95, 0.5], slash: [0.95, 0.5], thrust: [0.85, 0.48], smash: [1.55, 0.56], sweep: [1.45, 0.52], shoot: [2.3, 0.74], cast: [2.0, 0.72], summon: [2.6, 0.62], ward: [1.6, 0.5], stagger: [0.55, 1], block: [0.45, 1], roar: [2.4, 0.3], cheer: [1.4, 1], rise: [2.1, 1], strike: [2.5, 0.56], slam: [2.8, 0.6], throw: [3.4, 0.7], reel: [1.9, 1], kick: [1.9, 0.5] };

// ---- action tracks (chest space, metres from the chest bone; right shoulder at -.205,.165,0) ----
// weapon hand: t, wrist x y z, blade x y z      body: t, spine+chest pitch, chest yaw, chest roll, hips dy, hips dz
const SW = {
  chop: { R: [[0, -0.28, -0.04, 0.27, 0.2, 0.9, 0.35], [0.30, -0.24, 0.42, -0.06, -0.12, 0.45, -0.9], [0.40, -0.23, 0.44, 0.02, -0.05, 0.75, -0.6], [0.52, -0.06, 0.06, 0.50, 0.1, -0.18, 1], [0.64, 0.06, -0.24, 0.40, 0.4, -0.75, 0.55], [1, -0.28, -0.04, 0.27, 0.2, 0.9, 0.35]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.34, -0.14, -0.42, 0.05, 0.01, -0.06], [0.52, 0.26, 0.30, -0.03, -0.05, 0.13], [0.66, 0.34, 0.40, -0.04, -0.06, 0.13], [1, 0.04, -0.1, 0, 0, 0]] },
  slash: { R: [[0, -0.28, -0.04, 0.27, 0.2, 0.9, 0.35], [0.32, -0.50, 0.14, -0.10, -0.75, 0.35, -0.6], [0.41, -0.48, 0.12, 0.05, -0.95, 0.2, -0.1], [0.52, -0.10, 0.04, 0.52, 0.0, 0.05, 1], [0.64, 0.20, -0.06, 0.34, 0.95, -0.12, 0.2], [1, -0.28, -0.04, 0.27, 0.2, 0.9, 0.35]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.36, 0.0, -0.62, 0, -0.02, -0.05], [0.52, 0.14, 0.34, 0.03, -0.04, 0.12], [0.66, 0.14, 0.56, 0.04, -0.04, 0.10], [1, 0.04, -0.1, 0, 0, 0]] },
  thrust: { R: [[0, -0.28, -0.04, 0.27, 0.2, 0.9, 0.35], [0.30, -0.33, 0.02, -0.12, 0.06, 0.10, 1], [0.38, -0.33, 0.03, -0.14, 0.08, 0.06, 1], [0.49, -0.07, 0.08, 0.53, 0.10, -0.03, 1], [0.60, -0.08, 0.06, 0.50, 0.12, -0.05, 1], [1, -0.28, -0.04, 0.27, 0.2, 0.9, 0.35]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.34, 0.05, -0.5, 0, -0.04, -0.09], [0.49, 0.20, 0.38, 0, -0.07, 0.17], [0.62, 0.20, 0.36, 0, -0.07, 0.16], [1, 0.04, -0.1, 0, 0, 0]] },
  smash: { R: [[0, -0.20, -0.20, 0.26, 0.75, 0.55, 0.3], [0.26, -0.22, 0.10, -0.02, 0.05, 0.6, -0.8], [0.40, -0.12, 0.48, 0.02, 0.05, 0.35, -0.95], [0.47, -0.10, 0.44, 0.16, 0.05, 0.95, -0.2], [0.57, -0.08, -0.05, 0.44, 0.03, -0.35, 1], [0.70, -0.08, -0.14, 0.42, 0.03, -0.45, 1], [1, -0.20, -0.20, 0.26, 0.75, 0.55, 0.3]], B: [[0, 0.08, -0.1, 0, 0, 0], [0.40, -0.22, -0.16, 0, 0.02, -0.08], [0.57, 0.50, 0.12, 0, -0.10, 0.12], [0.72, 0.54, 0.12, 0, -0.11, 0.12], [1, 0.08, -0.1, 0, 0, 0]] },
  sweep: { R: [[0, -0.20, -0.20, 0.26, 0.75, 0.55, 0.3], [0.32, -0.44, -0.02, -0.06, -0.6, 0.35, -0.75], [0.42, -0.42, -0.02, 0.06, -0.95, 0.1, -0.2], [0.53, -0.12, -0.08, 0.46, 0.05, 0, 1], [0.66, 0.16, -0.10, 0.34, 0.95, 0.1, 0.25], [1, -0.20, -0.20, 0.26, 0.75, 0.55, 0.3]], B: [[0, 0.08, -0.1, 0, 0, 0], [0.38, 0.04, -0.72, 0, -0.03, -0.04], [0.53, 0.20, 0.30, 0, -0.06, 0.10], [0.68, 0.20, 0.72, 0, -0.06, 0.08], [1, 0.08, -0.1, 0, 0, 0]] },
};
const R7 = new Float64Array(8), B5 = new Float64Array(8), L7 = new Float64Array(8);
const env = (t, a, b) => ss(0, a, t) * (1 - ss(b, 1, t));

// style: 'blade' (weapon + shield), 'maul' (two hands), 'staff', 'bow', 'crew'
export function human(rig, pose, a, style) {
  rig.begin(pose); const B = rig.B, l = 1, clip = a.clip, ct = a.ct, t = a.time, m = a.move, w = rig.L.hipX * (style === 'maul' ? 1.15 : 1.05), g = a.guard, act = SW[clip] ? actAt(clip, ct, CLIPS[clip][1], a.vr) : null, tr = act && act.hands ? null : SW[clip]; resetO();
  let sp = 0, cy = 0, cr = 0; O.fight = g * (1 - m);
  const breathe = sin(t * 1.7) * 0.012;
  if (act) borrow(O, act, rig, l, m);
  if (clip === 'stagger' || clip === 'block') { const k = clip === 'block' ? env(ct, 0.2, 0.4) * 0.35 : ss(0, 0.16, ct) * (1 - ss(0.35, 1, ct)); sp += a.hz * 0.55 * k; cr += -a.hx * 0.45 * k; cy += a.hx * 0.4 * k; O.hx += a.hx * 0.10 * k; O.hz += a.hz * 0.12 * k; O.hy -= 0.07 * k; }
  if (style === 'bow' && clip === 'shoot') { const q = ss(0, 0.2, ct) * (1 - ss(0.88, 1, ct)); O.ry = -0.55 * q; cy = -0.72 * q; O.fight = q; sp = -0.02 * q; }
  if (clip === 'cast') { const q = ss(0, 0.55, ct) * (1 - ss(0.68, 0.76, ct)), r = ss(0.68, 0.76, ct) * (1 - ss(0.86, 1, ct)); sp += -0.16 * q + 0.26 * r; cy += -0.30 * q + 0.35 * r; O.hz += 0.09 * r - 0.05 * q; }
  if (clip === 'summon') { const q = ss(0, 0.22, ct) * (1 - ss(0.3, 0.6, ct)), r = ss(0.35, 0.64, ct) * (1 - ss(0.85, 1, ct)); sp += 0.42 * q - 0.24 * r; O.hy -= 0.13 * q; }
  if (clip === 'ward') { const q = env(ct, 0.45, 0.8); sp += -0.10 * q; }
  if (clip === 'cheer') { const q = env(ct, 0.2, 0.7); sp -= 0.12 * q; O.hy += 0.035 * q * abs(sin(ct * 13)) - 0.02 * q; }
  lower(rig, a, l, w, O); trunk(rig, O, act, m, sp + 0.03 * g + (style === 'crew' ? m * 0.10 : 0), cy, cr, breathe);
  const lookY = (1 - m) * (1 - g) * (sin(t * 0.37 + a.seed * 9) * 0.5 + sin(t * 0.83) * 0.12); rig.look(0.02 + sp * 0.25 + lo.hd[0] + (style === 'bow' ? -a.aim * 0.4 * g : 0) + (act ? act[12] * 0.6 : 0), lookY + lo.hd[1] + (act ? act[13] * 0.6 : 0), lo.hd[2] * 0.7);
  feet(rig, a, l);
  const dR = lo.aR, dL = lo.aL, sw = dL[2] * 5;
  // ---- arms ----
  if (style === 'blade') {
    const cg = ss(1.9, 2.5, a.v) * m; // jogging lifts the weapon off the shoulder
    if (act && act.hands) armOf(rig, 1, act); else {
      let px, py, pz, bx, by, bz; if (tr) { key(tr.R, ct, R7); px = R7[0]; py = R7[1]; pz = R7[2]; bx = R7[3]; by = R7[4]; bz = R7[5]; ahead(rig, ct); bx = mix(bx, AH[0], AH[3]); by = mix(by, AH[1], AH[3]); bz = mix(bz, AH[2], AH[3]); }
      else { const h = max(g, cg), k = 0.55 + 0.35 * cg; px = mix(-0.255, -0.31, h) + dR[0] * k; py = mix(-0.12, -0.05, h) + dR[1] * k + breathe * 0.6; pz = mix(0.235, 0.24, h) + dR[2] * k; bx = mix(0.02, 0.12, h) + dR[0]; by = mix(0.80, 0.92, h); bz = mix(-0.60, 0.30, h) - dR[1] * 1.2 + dR[2] * 0.5; if (clip === 'cheer') { const q = env(ct, 0.2, 0.75); px = mix(px, -0.34, q); py = mix(py, 0.52 + 0.05 * sin(ct * 26), q); pz = mix(pz, 0.10, q); bx = mix(bx, -0.1, q); by = mix(by, 1, q); bz = mix(bz, 0.1 + 0.25 * sin(ct * 26 - 0.9), q); } }
      rig.arm(1, px, py, pz, -0.75, -0.75, -0.35); rig.grip(1, bx, by, bz);
    }
    const u = act ? 1 : 0, h = max(g, 0.55 * cg, u), bl = clip === 'block' ? env(ct, 0.15, 0.6) : 0, op = u * env(ct, 0.35, 0.62), k = 0.55;
    rig.arm(0, mix(0.20, 0.12, h) + 0.16 * op + dL[0] * k, mix(-0.235, -0.13, h) + dL[1] * k + 0.12 * bl, mix(0.22, 0.36, h) + dL[2] * k + 0.05 * bl - 0.12 * op, 0.9, -0.5, -0.2); rig.orient(B.shd, rig.Rf[0], mix(0.80, 0.22, h) + 0.5 * op + dL[0], 0.06 - 0.05 * bl + dL[1], mix(0.55, 1, h), mix(0.10, 0.0, h) - dL[0] * 0.8, 1, -0.08 - dL[2] * 0.4);
    const q = rig.Rf[0]; rig.orient(B.haL, q, q[0], q[3], q[6], q[1], q[4], q[7]);
  } else if (style === 'maul') {
    if (act && act.hands) shaftOf(rig, act, R7); else if (tr) key(tr.R, ct, R7); else { const h = g; R7[0] = mix(-0.27, -0.20, h) + dR[0] * 0.6; R7[1] = mix(-0.22, -0.20, h) + dR[1] * 0.6 + breathe; R7[2] = mix(0.24, 0.26, h) + dR[2] * 0.6; R7[3] = mix(0.52, 0.75, h); R7[4] = mix(0.72, 0.55, h); R7[5] = mix(-0.18, 0.3, h); if (clip === 'cheer') { const q = env(ct, 0.2, 0.75); R7[1] = mix(R7[1], 0.42, q); R7[4] = mix(R7[4], 0.3, q); R7[3] = mix(R7[3], 1, q); R7[5] = mix(R7[5], 0, q); } }
    twoHand(rig, R7, mix(0.40, 0.36, g), -0.7, -0.8, -0.2);
  } else if (style === 'staff') {
    const c = clip === 'cast' ? 1 : clip === 'summon' ? 2 : clip === 'ward' ? 3 : 0, st = sin(TAU * a.phase * 1 + 0.4) * m; let q = 0, r = 0;
    let px = -0.31, py = -0.36 + breathe + abs(st) * 0.02, pz = 0.25 + st * 0.10, bx = -0.03, by = 1, bz = 0.10 - st * 0.22, lx = 0.24, ly = -0.30, lz = 0.12;
    if (c === 1) { q = ss(0, 0.45, ct) * (1 - ss(0.69, 0.76, ct)); r = ss(0.69, 0.75, ct) * (1 - ss(0.86, 1, ct)); const z = max(q, r); px = mix(px, -0.36 * q - 0.12 * r, z); py = mix(py, 0.12 * q + 0.08 * r, z); pz = mix(pz, -0.02 * q + 0.50 * r, z); bx = mix(bx, 0, z); by = mix(by, 0.92 * q + 0.42 * r, z); bz = mix(bz, -0.25 * q + 1 * r, z); const w2 = sin(t * 13) * 0.012 * q; lx = mix(lx, 0.16 * q + 0.10 * r, z) + w2; ly = mix(ly, 0.16 * q + 0.10 * r, z); lz = mix(lz, 0.36 * q + 0.50 * r, z); }
    if (c === 2) { q = ss(0, 0.2, ct) * (1 - ss(0.32, 0.6, ct)); r = ss(0.34, 0.62, ct) * (1 - ss(0.86, 1, ct)); const z = max(q, r), s = sin(t * 11) * 0.015 * r; px = mix(px, -0.26 * q - 0.40 * r, z); py = mix(py, -0.30 * q + 0.42 * r, z) + s; pz = mix(pz, 0.38 * q + 0.10 * r, z); bz = mix(bz, 0.75 * q + 0.05 * r, z); by = mix(by, 0.6 * q + 1 * r, z); lx = mix(lx, 0.22 * q + 0.42 * r, z); ly = mix(ly, -0.36 * q + 0.42 * r, z) - s; lz = mix(lz, 0.40 * q + 0.12 * r, z); }
    if (c === 3) { q = env(ct, 0.4, 0.8); px = mix(px, -0.34, q); py = mix(py, -0.02, q); pz = mix(pz, 0.34, q); lx = mix(lx, 0.46, q); ly = mix(ly, 0.16, q); lz = mix(lz, 0.28, q); }
    rig.arm(1, px, py, pz, -0.8, -0.8, -0.3); rig.grip(1, bx, by, bz); const S = rig.S0[0]; swingArm(rig, 0, m * (1 - max(q, r)), lx - S[0], ly - S[1], lz - S[2], 0.8, -0.9, -0.3);
  } else if (style === 'bow') bowArms(rig, a, clip === 'shoot' ? ct : -1, sw, breathe);
  else crewArms(rig, a, breathe);
  // ---- loose cloth ----
  cloak(rig, a, lo.pit);
}
// where a thrust points: straight ahead of the man, whatever his chest does. AH = direction in chest space, weight
export const AH = new Float64Array(4); export function ahead(rig, ct) { const R = rig.Rc; AH[0] = R[6]; AH[1] = R[7] - 0.03; AH[2] = R[8]; AH[3] = ss(0.28, 0.44, ct) * (1 - ss(0.62, 0.85, ct)); }
// the shaft of a recorded two-handed blow: right wrist and direction
export function shaftOf(rig, M, r) { const k = CH.arm + CH.ARM, S = rig.S0[1], ka = (rig.L.ua + rig.L.fa) / 0.54; for (let i = 0; i < 3; i++) { r[i] = S[i] + M[k + i] * ka; r[3 + i] = M[k + 8 + i]; } return r; }
// a cloak hangs from the shoulders, streams with speed and swings after the turns
export function cloak(rig, a, pit) { const B = rig.B, m = a.move, t = a.time; if (B.cl1 === undefined) return; const bnc = m * 0.05 * sin(2 * TAU * a.phase + 1.1); rig.set(B.cl1, max(-0.02, 0.05 + 0.10 * a.v * m - pit * 0.55 + bnc + a.cz * 0.5), -lo.tw * 0.5, 0.02 * sin(t * 1.1) + a.cx * 0.5); rig.set(B.cl2, max(-0.02, 0.03 + 0.09 * a.v * m + bnc * 1.4 + 0.02 * sin(t * 1.9) + a.cz), 0, a.cx + m * 0.05 * lo.s); }
const G2 = new Float64Array(3);
// both hands on one shaft: R7 = wrist, shaft direction. s = distance of the left hand along the shaft
function twoHand(rig, r, s, ex, ey, ez, l = 1) {
  rig.arm(1, r[0], r[1], r[2], ex, ey, ez); rig.grip(1, r[3], r[4], r[5]); const H = rig.Rhand[1], h = rig.hand[1], n = Math.hypot(r[3], r[4], r[5]) || 1, S = rig.S0[0];
  for (let i = 0; i < 3; i++) G2[i] = h[i] - H[1 + i * 3] * 0.08 * l + (r[3 + i] / n) * s; let dx = G2[0] - S[0], dy = G2[1] - S[1], dz = G2[2] - S[2]; const d = Math.hypot(dx, dy, dz) || 1, q = (0.075 * l) / d; rig.arm(0, G2[0] - dx * q, G2[1] - dy * q, G2[2] - dz * q, -ex, ey, ez); rig.grip(0, r[3], r[4], r[5]);
}
// bow: ct<0 = carried
const D3 = new Float64Array(3), U3 = new Float64Array(3);
function bowArms(rig, a, ct, sw, br) {
  const B = rig.B, R = rig.Rc; const q = ct < 0 ? 0 : ss(0.02, 0.24, ct) * (1 - ss(0.90, 1, ct)), e = a.aim * q, sy = sin(e), c = cos(e); // aim direction and bow "up" from character to chest space
  D3[0] = R[3] * sy + R[6] * c; D3[1] = R[4] * sy + R[7] * c; D3[2] = R[5] * sy + R[8] * c; U3[0] = R[3] * c - R[6] * sy - 0.16 * R[0]; U3[1] = R[4] * c - R[7] * sy - 0.16 * R[1]; U3[2] = R[5] * c - R[8] * sy - 0.16 * R[2];
  const draw = ct < 0 ? 0 : ss(0.40, 0.62, ct) * (ct < 0.74 ? 1 : max(0, 1 - (ct - 0.74) * 34)), vib = ct > 0.74 && ct < 0.95 ? sin((ct - 0.74) * 190) * exp(-(ct - 0.74) * 26) * 0.05 : 0, S = rig.S0[0], ext = 0.515;
  const wx = mix(0.27, S[0] + D3[0] * ext, q), wy = mix(-0.27 + br, S[1] + D3[1] * ext, q), wz = mix(0.12 + lo.aL[2] * 0.6, S[2] + D3[2] * ext, q); rig.arm(0, wx, wy, wz, mix(0.8, 0.6, q), mix(-0.4, -0.5, q), mix(-0.6, -0.1, q));
  const f = rig.Rf[0], ux = mix(0.10, U3[0], q), uy = mix(0.55, U3[1], q), uz = mix(0.85, U3[2], q), fx = mix(-0.12, D3[0], q), fy = mix(-0.80, D3[1], q), fz = mix(0.55, D3[2], q); rig.orient(B.haL, f, ux, uy, uz, f[1], f[4], f[7], rig.Rhand[0]); rig.orient(B.shd, rig.Rhand[0], fx, fy, fz, ux, uy, uz, rig.t);
  const st = 0.47 * draw + vib; rig.off(B.str, 0, 0, -st); rig.set(B.bwU, -0.30 * draw - vib, 0, 0); rig.set(B.bwD, 0.30 * draw + vib, 0, 0); const shown = ct > 0.27 && ct < 0.742; rig.off(B.arw, 0, shown ? 0 : -60, -st);
  // right hand: swing -> quiver -> string -> draw to the cheek -> loose
  const h = rig.hand[0], H = rig.Rhand[0], nk = STRING_Z - st, gx = h[0] - H[1] * 0.08, gy = h[1] - H[4] * 0.08, gz = h[2] - H[7] * 0.08, nx = gx + D3[0] * (nk - 0.06), ny = gy + D3[1] * (nk - 0.06), nz = gz + D3[2] * (nk - 0.06);
  if (ct < 0) { const T = rig.S0[1]; swingArm(rig, 1, a.move, -0.26 - T[0], -0.31 + br - T[1], 0.08 - T[2], -0.85, -0.7, -0.6); return; }
  let px = -0.26, py = -0.31 + br, pz = 0.08; { const q1 = ss(0.0, 0.14, ct), q2 = ss(0.20, 0.34, ct), q3 = ss(0.76, 0.98, ct), rl = ct > 0.74 ? ss(0.74, 0.78, ct) : 0; px = mix(px, -0.17, q1); py = mix(py, 0.36, q1); pz = mix(pz, -0.12, q1); px = mix(px, nx - D3[0] * 0.05 * rl, q2); py = mix(py, ny + 0.02 * rl, q2); pz = mix(pz, nz - D3[2] * 0.05 * rl, q2); px = mix(px, -0.26, q3); py = mix(py, -0.31, q3); pz = mix(pz, 0.08, q3); }
  rig.arm(1, px, py, pz, -0.85, ct > 0.3 && ct < 0.85 ? 0.1 : -0.7, -0.6); const g = rig.Rf[1]; rig.grip(1, g[2], g[5], g[8]);
}
const V3a = new Float64Array(3);
// engine crew: a.hands = 'push' | 'winch' | 'load' | undefined
function crewArms(rig, a, br) {
  const B = rig.B, H = a.hands; for (let s = 0; s < 2; s++) {
    const sg = s ? -1 : 1; let x, y, z; if (!H) { const S = rig.S0[s]; swingArm(rig, s, a.move, 0.25 * sg - S[0], -0.32 + br - S[1], 0.05 - S[2], 0.7 * sg, -0.9, -0.35); continue; }
    { if (H === 'push') { V3a[0] = 0.17 * sg; V3a[1] = 1.14 + a.gz * 0.5; V3a[2] = 0.60; } else if (H === 'winch') { const p = a.wa + (s ? 0 : PI * 0.9); V3a[0] = 0.17 * sg; V3a[1] = 1.02 + sin(p) * 0.22; V3a[2] = 0.46 + cos(p) * 0.20; } else { const q = 0.5 - 0.5 * cos(a.wa); V3a[0] = 0.16 * sg; V3a[1] = mix(0.55, 1.45, q); V3a[2] = mix(0.45, 0.42, q); } rig.chestFrom(V3a, V3a); x = V3a[0]; y = V3a[1]; z = V3a[2]; }
    rig.arm(s, x, y, z, 0.7 * sg, -0.9, -0.35); const f = rig.Rf[s]; if (H === 'push') rig.orient(s ? B.haR : B.haL, f, 0, 1, 0.2, f[1], f[4], f[7]); else rig.orient(s ? B.haR : B.haL, f, f[2], f[5], f[8], f[1], f[4], f[7]);
  }
}
// Ladder climbing: a.phase advances by height / rung cycle (0.62 body metres per cycle). Ladder plane at z = .42 leaning by a.lean
export const CLIMB_CYCLE = 0.62;
export function climb(rig, pose, a, style) {
  rig.begin(pose); const B = rig.B, ph = a.phase; O.X = 0.025 * cos(TAU * ph); rig.body(O.X, -0.10 + 0.012 * cos(2 * TAU * ph), 0, 0.10, 0, 0.07 * sin(TAU * ph), 0.06, 0, -0.05 * sin(TAU * ph), 0.10, 0.10 * sin(TAU * ph), -0.04 * sin(TAU * ph)); rig.look(-0.45, 0.15 * sin(TAU * ph), 0);
  const lz = (y) => 0.40 + (y - 1) * Math.tan(a.lean || 0);
  for (let s = 0; s < 2; s++) { const sg = s ? -1 : 1, f = fr(ph + s * 0.5), hold = 0.66, q = f < hold ? f / hold : 1 - (f - hold) / (1 - hold), up = f < hold ? 0 : sin(((f - hold) / (1 - hold)) * PI); const e = f < hold ? q : q * q * (3 - 2 * q), y = 0.52 - e * CLIMB_CYCLE * hold; rig.leg(s, 0.10 * sg, y, lz(y) - 0.13 - up * 0.14, -0.05, 0.12 * sg * -1);
    const f2 = fr(ph + s * 0.5 + 0.5), q2 = f2 < hold ? f2 / hold : 1 - (f2 - hold) / (1 - hold), u2 = f2 < hold ? 0 : sin(((f2 - hold) / (1 - hold)) * PI), e2 = f2 < hold ? q2 : q2 * q2 * (3 - 2 * q2), hy = 1.78 - e2 * CLIMB_CYCLE * hold; V3a[0] = 0.17 * sg; V3a[1] = hy; V3a[2] = lz(hy) - 0.05 - u2 * 0.10; rig.chestFrom(V3a, V3a); rig.arm(s, V3a[0], V3a[1], V3a[2], 0.8 * sg, -0.8, -0.2); const g = rig.Rf[s]; rig.orient(s ? B.haR : B.haL, g, g[2], g[5], g[8], g[1], g[4], g[7]); }
  // shield slung on the back, blade hanging from the wrist
  if (style === 'blade') { rig.off(B.shd, 0, 0, 0); rig.orient(B.shd, rig.Rf[0], 0.5, 0.1, -1, 0, 1, 0); rig.set(B.wpn, 1.25, 0, 0); }
  if (B.cl1 !== undefined) { rig.set(B.cl1, -0.02, 0, a.cx * 0.5); rig.set(B.cl2, 0.02, 0, a.cx); }
}
// ---- falling: whole-body recordings; kind says which way the blow threw him, seed picks among them. [recording, share of it that is played]
const FALLS = { back: ['fallSit', 'fallSpin', 'fallSit'], blast: ['fallFlat', 'fallBlown', 'fallFlat'], front: ['fallKnees', 'fallBlown'], side: ['fallSpin', 'fallKnees'] };
const fallOf = (kind, seed) => { const L = FALLS[kind] || FALLS.back; return motion(L[Math.floor(seed * 97) % L.length]); };
// seconds a man takes to go down: a little quicker than recorded
export const fallTime = (kind, seed = 0) => max(1.25, min(1.95, fallOf(kind, seed).dur / 1.35));
export function fall(rig, pose, kind, t, l = 1, seed = 0) {
  rig.begin(pose); const B = rig.B, c = fallOf(kind, seed), hs = rig.L.hip / 0.96; sampleBones(c, t * (2 - t) * 0.35 + t * 0.65, rig, pose, hs);
  if (B.arw !== undefined) rig.off(B.arw, 0, -60, 0); const lie = ss(0.55, 0.9, t); layFlat(rig, pose, 1, B.wpn, lie); if (B.bwU === undefined) layFlat(rig, pose, 0, B.shd, lie); if (B.cl1 !== undefined) { const R = bones(pose, rig.B, CLOTH), z = R[5], q = abs(z) > 0.15 ? max(-0.6, min(1.3, Math.atan(-R[4] / z) - 0.30)) : 0.1; rig.set(B.cl1, mix(0.12, q, lie), 0, 0); rig.set(B.cl2, 0.05 * (1 - lie), 0, 0); }
}
// what a dead hand holds comes to rest flat on the ground: weapon along it, shield with its face up or down
const W1 = new Float64Array(9), W2 = new Float64Array(9), W3 = new Float64Array(9), CLOTH = ['hips', 'spine', 'chest'], CHAIN = [['hips', 'spine', 'chest', 'cvL', 'uaL', 'faL'], ['hips', 'spine', 'chest', 'cvR', 'uaR', 'faR', 'haR']];
function bones(P, B, list) { let A = W1, C = W2, first = true; for (const n of list) { const i = B[n]; if (i === undefined) continue; if (first) { eul(A, P[i * 6], P[i * 6 + 1], P[i * 6 + 2]); first = false; } else { mul(C, A, eul(W3, P[i * 6], P[i * 6 + 1], P[i * 6 + 2])); const q = A; A = C; C = q; } } return A; }
function layFlat(rig, P, s, b, k) {
  if (b === undefined || k < 0.01) return; const A = bones(P, rig.B, CHAIN[s]);
  const x = A[2], y = A[5], z = A[8]; if (s) { const h = Math.hypot(x, z); if (h < 0.05) return; const ty = mix(y, 0.03, k), g = sqrt(1 - ty * ty) / h; rig.orient(b, A, x * g, ty, z * g, A[1], A[4], A[7]); } else { const up = y < 0 ? -1 : 1; rig.orient(b, A, x * (1 - k), mix(y, up, k), z * (1 - k), A[1], A[4], A[7]); }
}
// The dead come out of the ground (recorded): on the back, sitting up, on all fours, standing. sunk = how deep the root still is, in metres of the body
export const sunk = (t) => 0.85 * (1 - ss(0.02, 0.40, t));
export function rise(rig, pose, a, t) {
  rig.begin(pose); const B = rig.B; a.move = 0; sampleBones(motion('rise'), min(0.999, t), rig, pose, rig.L.hip / 0.96); const lie = 1 - ss(0.12, 0.42, t);
  if (B.arw !== undefined) rig.off(B.arw, 0, -60, 0); layFlat(rig, pose, 1, B.wpn, lie); if (B.bwU === undefined) layFlat(rig, pose, 0, B.shd, lie);
}
// ---- the ogre --------------------------------------------------------------------------------------------------------------
// rig built from a table in OGRE METRES / OGRE_UNIT so the same chest-space numbers scale; club in the right hand
const OG = {
  strike: { R: [[0, -0.52, -0.42, 0.34, 0.25, 0.02, 0.9], [0.20, -0.50, 0.05, 0.05, -0.1, 0.8, -0.4], [0.42, -0.22, 0.62, -0.10, 0.05, 0.40, -0.92], [0.49, -0.20, 0.62, 0.02, 0.05, 0.95, -0.3], [0.57, -0.10, 0.02, 0.62, 0.05, 0.42, 1], [0.70, -0.10, -0.16, 0.58, 0.05, 0.20, 1], [0.80, -0.14, -0.2, 0.54, 0.05, 0.22, 1], [1, -0.52, -0.42, 0.34, 0.25, 0.02, 0.9]], B: [[0, 0.14, 0, 0, 0, 0], [0.42, -0.34, -0.25, 0.05, 0.04, -0.12], [0.49, -0.30, -0.2, 0.04, 0.04, -0.06], [0.57, 0.48, 0.18, -0.03, -0.12, 0.20], [0.76, 0.58, 0.20, -0.03, -0.14, 0.20], [1, 0.14, 0, 0, 0, 0]] },
  slam: { R: [[0, -0.52, -0.42, 0.34, 0.25, 0.02, 0.9], [0.30, -0.38, 0.40, 0.05, 0.1, 0.8, -0.4], [0.46, -0.20, 0.66, -0.04, 0.1, 0.45, -0.9], [0.52, -0.18, 0.64, 0.08, 0.08, 0.95, -0.3], [0.61, -0.12, -0.28, 0.60, 0.05, 0.36, 1], [0.78, -0.12, -0.34, 0.58, 0.05, 0.40, 1], [1, -0.52, -0.42, 0.34, 0.25, 0.02, 0.9]], B: [[0, 0.14, 0, 0, 0, 0], [0.46, -0.36, 0, 0, 0.05, -0.10], [0.61, 0.76, 0, 0, -0.24, 0.16], [0.80, 0.80, 0, 0, -0.26, 0.16], [1, 0.14, 0, 0, 0, 0]] },
};
export function ogre(rig, pose, a) {
  rig.begin(pose); const B = rig.B, clip = a.clip, ct = a.ct, t = a.time, m = a.move, l = rig.L.hip / 0.96, tr = OG[clip]; resetO(); const br = sin(t * 1.25) * 0.02; let sp = 0.14, cy = 0, cr = 0, jaw = 0.06 + 0.04 * sin(t * 1.25); O.fight = 0.6 * (1 - m);
  if (tr) { key(tr.B, ct, B5); sp = B5[0]; cy = B5[1]; cr = B5[2]; O.hy = B5[3] * l; O.hz = B5[4] * l * (1 - m); jaw = 0.1 + 0.4 * env(ct, 0.4, 0.6); }
  let ro = 0; if (clip === 'roar') { ro = env(ct, 0.22, 0.78); sp = mix(sp, -0.30, ro); jaw = 0.75 * ro; O.hy -= 0.05 * ro * l; cy += 0.12 * sin(t * 5) * ro; }
  let re = 0; if (clip === 'reel') { re = ss(0, 0.18, ct) * (1 - ss(0.55, 1, ct)); sp += (-0.30 + 0.75 * ss(0.2, 0.5, ct)) * re; cr += 0.16 * sin(ct * 9) * re; O.hy -= 0.16 * re * l; O.hz -= 0.10 * re * l; jaw = 0.5 * re; }
  let th = 0; if (clip === 'throw') { const q = ss(0, 0.2, ct) * (1 - ss(0.28, 0.46, ct)); th = ss(0.05, 0.3, ct) * (1 - ss(0.86, 1, ct)); sp += 0.85 * q - 0.30 * ss(0.46, 0.62, ct) * (1 - ss(0.66, 0.72, ct)) + 0.35 * ss(0.67, 0.73, ct) * (1 - ss(0.82, 1, ct)); O.hy -= 0.30 * q * l; cy += 0.6 * ss(0.46, 0.62, ct) * (1 - ss(0.66, 0.72, ct)) - 0.5 * ss(0.67, 0.73, ct) * (1 - ss(0.84, 1, ct)); }
  if (a.duck > 0) { sp += 0.55 * a.duck; O.hy -= 0.22 * a.duck * l; }
  a.gait = 'big'; lower(rig, a, l, rig.L.hipX * 1.12, O, 0.30); trunk(rig, O, null, m, sp + m * 0.06, cy, cr + lo.sp[2] * 0.5, br);
  rig.look(-0.02 + 0.10 * a.duck - 0.45 * ro + 0.3 * re + (tr ? sp * 0.3 : 0) + lo.hd[0], sin(t * 0.5) * 0.22 * (1 - m) * (tr ? 0 : 1) + cy * 0.4 + lo.hd[1], sin(t * 0.8) * 0.05 + lo.hd[2]);
  feet(rig, a, l); const heavy = O.RZ; if (B.jaw !== undefined) rig.set(B.jaw, jaw, 0, 0); if (B.belly !== undefined) { const j = m * 0.055 * sin(2 * TAU * a.phase + 1.2) + br * 0.8; rig.set(B.belly, j, 0, heavy * -0.7); rig.off(B.belly, 0, j * 0.35 * l, 0); }
  const dL = lo.aL, dR = lo.aR; if (tr) { key(tr.R, ct, R7); for (let i = 0; i < 3; i++) R7[i] *= l; twoHand(rig, R7, 0.52 * l * (clip === 'strike' || clip === 'slam' ? 1 : 0), -0.8, -0.6, -0.3, l); }
  else {
    // the club rests on the shoulder while walking or lifting a rock, hangs forward at rest
    const c = max(m, th) * (1 - ro), px = mix(mix(-0.50, -0.50, c), -0.62, ro), py = mix(mix(-0.40, -0.06, c) + br, -0.05, ro), pz = mix(mix(0.30, 0.36, c), 0.02, ro); rig.arm(1, (px + dR[0] * 0.5) * l, (py + dR[1] * 0.5) * l, (pz + dR[2] * 0.5) * l, -0.8, -0.6, -0.4); rig.grip(1, mix(mix(0.12, -0.12, c), -0.5, ro), mix(mix(0.0, 0.62, c), 0.5, ro) + dR[2] * 0.3, mix(mix(0.95, -0.78, c), 0.5, ro));
    let lx = mix(0.52, 0.66, ro) + dL[0] * 1.2, ly = mix(-0.42 + br, 0.0, ro) + dL[1] * 1.2, lz = mix(0.14, 0.05, ro) + dL[2] * 1.3, py2 = -0.5; if (re) { lx = mix(lx, 0.24, re); ly = mix(ly, 0.25, re); lz = mix(lz, 0.42, re); }
    if (th) { const lift = ss(0.26, 0.50, ct), thr = ss(0.66, 0.74, ct); lx = mix(lx, mix(mix(0.30, 0.52, lift), 0.10, thr), th); ly = mix(ly, mix(mix(-0.72, 0.52, lift), 0.18, thr), th); lz = mix(lz, mix(mix(0.42, -0.18, lift), 0.66, thr), th); }
    rig.arm(0, lx * l, ly * l, lz * l, 0.9, py2, -0.4); const f = rig.Rf[0]; rig.orient(B.haL, f, f[2], f[5], f[8], f[1], f[4], f[7]);
  }
}
export { key, lower, feet, twoHand, bowArms, SW, O, lo, F, resetO, env, mix, sat, fr };
