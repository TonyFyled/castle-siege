import { ss } from '@enemies/mesh.js';
import { STRING_Z } from '@enemies/soldiers.js';
import { cloak } from '@enemies/anim.js';
import { key, lower, feet, lo, O, resetO, actAt, borrow, trunk, armOf, swingArm } from '@core/body.js';
import { XBOW } from './models.js';
// ============================================================================
// How the garrison moves. pose(rig, P, a, style) fills a pose from an animation state (see src/enemies/anim.js for the fields shared with the attackers):
//   style 'sword' | 'spear' | 'bow' | 'xbow' | 'tool' | 'ride'
//   a.wall 0..1 shields locked        a.brace 0..1 spears levelled       a.load 0..1 crossbow spanned        a.kneel 0..1 front rank on one knee
//   a.clip / a.ct one-shot action and its normalised time (CLIPS: [seconds, moment of effect])
// ============================================================================
const TAU = Math.PI * 2, { sin, cos, PI, min, max, sqrt, exp, abs } = Math, mix = (a, b, t) => a + (b - a) * t, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), fr = (x) => x - Math.floor(x);
export const CLIPS = { chop: [0.95, 0.5], slash: [0.95, 0.5], thrust: [0.85, 0.48], bash: [0.8, 0.46], jab: [0.95, 0.47], over: [1.0, 0.48], shoot: [1.9, 0.74], loose: [0.55, 0.12], span: [2.9, 0.92], hammer: [1.0, 0.55], smite: [1.05, 0.52], stagger: [0.55, 1], block: [0.42, 1], cheer: [1.4, 1], hail: [1.1, 1], mowL: [0.95, 0.5], mowR: [0.95, 0.5] };
// ---- action tracks: R = t, right wrist xyz (chest space), weapon direction xyz.  B = t, pitch, yaw, roll of the trunk, hips dy, dz.  L = t, left wrist xyz (only where the shield does something)
const G0 = [-0.28, -0.04, 0.27, 0.2, 0.9, 0.35], P0 = [-0.30, -0.20, 0.10, 0.08, 0.14, 1], T0 = [-0.24, -0.18, 0.26, 0.45, 0.7, 0.2];
const SW = {
  chop: { R: [[0, ...G0], [0.30, -0.24, 0.42, -0.06, -0.12, 0.45, -0.9], [0.40, -0.23, 0.44, 0.02, -0.05, 0.75, -0.6], [0.52, -0.06, 0.06, 0.50, 0.1, -0.18, 1], [0.64, 0.06, -0.24, 0.40, 0.4, -0.75, 0.55], [1, ...G0]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.34, -0.14, -0.42, 0.05, 0.01, -0.06], [0.52, 0.26, 0.30, -0.03, -0.05, 0.13], [0.66, 0.34, 0.40, -0.04, -0.06, 0.13], [1, 0.04, -0.1, 0, 0, 0]] },
  slash: { R: [[0, ...G0], [0.32, -0.50, 0.14, -0.10, -0.75, 0.35, -0.6], [0.41, -0.48, 0.12, 0.05, -0.95, 0.2, -0.1], [0.52, -0.10, 0.04, 0.52, 0.0, 0.05, 1], [0.64, 0.20, -0.06, 0.34, 0.95, -0.12, 0.2], [1, ...G0]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.36, 0, -0.62, 0, -0.02, -0.05], [0.52, 0.14, 0.34, 0.03, -0.04, 0.12], [0.66, 0.14, 0.56, 0.04, -0.04, 0.10], [1, 0.04, -0.1, 0, 0, 0]] },
  thrust: { R: [[0, ...G0], [0.30, -0.33, 0.02, -0.12, 0.06, 0.10, 1], [0.38, -0.33, 0.03, -0.14, 0.08, 0.06, 1], [0.49, -0.07, 0.10, 0.53, 0.10, -0.03, 1], [0.60, -0.08, 0.08, 0.50, 0.12, -0.05, 1], [1, ...G0]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.34, 0.05, -0.5, 0, -0.04, -0.09], [0.49, 0.20, 0.38, 0, -0.07, 0.17], [0.62, 0.20, 0.36, 0, -0.07, 0.16], [1, 0.04, -0.1, 0, 0, 0]] },
  bash: { R: [[0, ...G0], [0.46, -0.34, -0.12, -0.02, -0.1, 0.8, -0.2], [1, ...G0]], L: [[0, 0.12, -0.13, 0.36], [0.26, 0.20, -0.06, 0.16], [0.46, -0.02, 0.02, 0.50], [0.60, -0.02, 0.0, 0.48], [1, 0.12, -0.13, 0.36]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.28, -0.04, 0.42, 0, -0.05, -0.08], [0.46, 0.20, -0.46, 0.04, -0.07, 0.20], [0.62, 0.18, -0.42, 0.04, -0.07, 0.18], [1, 0.04, -0.1, 0, 0, 0]] },
  jab: { R: [[0, ...P0], [0.30, -0.36, -0.12, -0.18, 0.14, 0.10, 1], [0.37, -0.36, -0.10, -0.20, 0.14, 0.06, 1], [0.47, -0.10, -0.02, 0.50, 0.05, 0.02, 1], [0.58, -0.11, -0.03, 0.48, 0.05, 0.01, 1], [1, ...P0]], B: [[0, 0.06, -0.22, 0, 0, 0], [0.34, 0.04, -0.62, 0, -0.04, -0.10], [0.47, 0.22, 0.36, 0, -0.08, 0.18], [0.60, 0.22, 0.32, 0, -0.08, 0.17], [1, 0.06, -0.22, 0, 0, 0]] },
  over: { R: [[0, ...P0], [0.24, -0.34, 0.26, -0.02, 0.05, -0.02, 1], [0.38, -0.36, 0.30, -0.16, 0.06, 0.02, 1], [0.48, -0.12, 0.20, 0.44, 0.05, -0.24, 1], [0.58, -0.12, 0.17, 0.42, 0.05, -0.27, 1], [0.74, -0.34, 0.18, 0.02, 0.05, 0.0, 1], [1, ...P0]], B: [[0, 0.06, -0.22, 0, 0, 0], [0.36, -0.06, -0.50, 0.02, 0, -0.05], [0.48, 0.24, 0.30, 0, -0.05, 0.14], [0.60, 0.24, 0.28, 0, -0.05, 0.13], [1, 0.06, -0.22, 0, 0, 0]] },
  hammer: { R: [[0, ...T0], [0.28, -0.22, 0.12, 0.04, 0.05, 0.75, -0.7], [0.40, -0.18, 0.30, 0.06, 0.05, 0.6, -0.85], [0.55, -0.10, -0.04, 0.44, 0.05, -0.05, 1], [0.64, -0.12, -0.02, 0.40, 0.05, 0.12, 1], [1, ...T0]], B: [[0, 0.10, -0.05, 0, 0, 0], [0.38, -0.08, -0.26, 0.02, 0, -0.03], [0.55, 0.28, 0.14, 0, -0.05, 0.08], [0.66, 0.24, 0.12, 0, -0.04, 0.07], [1, 0.10, -0.05, 0, 0, 0]] },
  smite: { R: [[0, ...T0], [0.30, -0.42, 0.06, -0.06, -0.55, 0.4, -0.7], [0.40, -0.42, 0.10, 0.02, -0.8, 0.3, -0.4], [0.52, -0.10, -0.02, 0.46, 0.05, -0.02, 1], [0.66, 0.14, -0.12, 0.34, 0.9, -0.2, 0.3], [1, ...T0]], B: [[0, 0.10, -0.05, 0, 0, 0], [0.38, 0.0, -0.66, 0, -0.02, -0.05], [0.52, 0.20, 0.32, 0, -0.06, 0.12], [0.68, 0.22, 0.6, 0, -0.06, 0.10], [1, 0.10, -0.05, 0, 0, 0]] },
  // from the saddle: a long cut down to the right or across to the left
  mowR: { R: [[0, ...G0], [0.32, -0.34, 0.46, -0.10, -0.3, 0.7, -0.6], [0.50, -0.46, -0.06, 0.34, -0.45, -0.75, 0.5], [0.66, -0.44, -0.18, -0.06, -0.4, -0.5, -0.75], [1, ...G0]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.34, -0.06, -0.35, 0.10, 0, 0], [0.52, 0.22, -0.20, 0.30, 0, 0], [0.68, 0.16, -0.42, 0.22, 0, 0], [1, 0.04, -0.1, 0, 0, 0]] },
  mowL: { R: [[0, ...G0], [0.32, -0.30, 0.44, 0.0, -0.5, 0.7, -0.5], [0.50, 0.14, 0.02, 0.42, 0.5, -0.6, 0.6], [0.66, 0.24, -0.12, 0.20, 0.8, -0.4, -0.2], [1, ...G0]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.34, -0.05, -0.30, 0.05, 0, 0], [0.52, 0.26, 0.50, -0.20, 0, 0], [0.68, 0.20, 0.62, -0.18, 0, 0], [1, 0.04, -0.1, 0, 0, 0]] },
};
const R7 = new Float64Array(8), B5 = new Float64Array(8), L3 = new Float64Array(8), G2 = new Float64Array(3), D3 = new Float64Array(3), U3 = new Float64Array(3);
const env = (t, a, b) => ss(0, a, t) * (1 - ss(b, 1, t));

const Rb = new Float64Array(8), NOHD = new Float64Array(3); // in the spear wall and on one knee the recorded lunges do not fit: feet stay, only the arms and the back work
export function pose(rig, P, a, style) {
  rig.begin(P); const B = rig.B, ride = style === 'ride', clip = a.clip, ct = a.ct, t = a.time, m = ride ? 0 : a.move, w = rig.L.hipX * 1.05, act = ride || (style === 'spear' && max(a.brace, a.kneel) > 0.5) ? null : actAt(clip, ct, CLIPS[clip] ? CLIPS[clip][1] : 0.5, a.vr), hands = act && act.hands, tr = hands ? null : SW[clip], g = a.guard, wall = a.wall, br = a.brace; resetO();
  let sp = 0, cy = 0, cr = 0; O.fight = max(g, wall, br) * (1 - m); const breathe = sin(t * 1.7) * 0.012;
  if (act) borrow(O, act, rig, 1, max(m, 0.6 * wall)); else if (tr) { key(tr.B, ct, B5); const k = 1 - 0.45 * wall; sp = B5[0]; cy = B5[1] * k; cr = B5[2]; O.hy = B5[3]; O.hz = B5[4] * (1 - m) * k; O.ry = cy * 0.35; O.fight = 1; }
  O.hy -= (0.055 * wall + 0.07 * br) * (1 - m * 0.5); sp += 0.07 * wall + 0.06 * br; if (style === 'spear' && !tr && !act) cy += -0.30 * max(br, g * 0.6) * (1 - m * 0.6); if (style === 'sword' && !tr && !act) cy += -0.16 * wall;
  let k = 0; if (clip === 'stagger' || clip === 'block') { k = clip === 'block' ? env(ct, 0.2, 0.4) * 0.35 : ss(0, 0.16, ct) * (1 - ss(0.35, 1, ct)); sp += a.hz * 0.55 * k; cr += -a.hx * 0.45 * k; cy += a.hx * 0.4 * k; O.hx += a.hx * 0.1 * k; O.hz += a.hz * 0.12 * k; O.hy -= 0.07 * k; }
  if (style === 'bow' && clip === 'shoot') { const q = a.keep || ss(0, 0.2, ct) * (1 - ss(0.88, 1, ct)); O.ry = -0.55 * q; cy = -0.72 * q; O.fight = q * (1 - a.kneel); sp = -0.02 * q; }
  const aimX = style === 'xbow' ? (clip === 'loose' ? 1 : clip === 'span' ? 0 : g) * (1 - m) : 0; if (aimX > 0) { cy -= 0.42 * aimX; O.ry -= 0.30 * aimX; if (clip === 'loose') sp -= 0.10 * env(ct, 0.14, 0.3); }
  let bend = 0; if (clip === 'span') { bend = ss(0.04, 0.2, ct) * (1 - ss(0.62, 0.8, ct)); const pull = ss(0.30, 0.46, ct) * (1 - ss(0.5, 0.6, ct)); sp += 0.95 * bend - 0.42 * pull; O.hy -= 0.16 * bend - 0.07 * pull; O.hz -= 0.12 * bend; }
  const hail = clip === 'cheer' || clip === 'hail' ? env(ct, 0.2, 0.72) : 0; sp -= 0.12 * hail; if (hail > 0 && !ride) O.hy += (0.035 * abs(sin(ct * 13)) - 0.02) * hail;
  if (ride) saddle(rig, a, sp, cy, cr, breathe); else {
    lower(rig, a, 1, w, O); trunk(rig, O, act, m, sp + 0.03 * g, cy, cr, breathe); feet(rig, a, 1); a.tw = lo.tw;
  }
  const idle = (1 - m) * (1 - max(g, wall, br)), lookY = idle * (sin(t * 0.37 + a.seed * 9) * 0.5 + sin(t * 0.83) * 0.12), al = max(aimX, style === 'bow' && clip === 'shoot' ? 1 : style === 'bow' ? g * 0.6 : 0); const hd = ride ? NOHD : lo.hd; rig.look(0.02 + sp * 0.25 + hd[0] + (act ? act[12] * 0.6 : 0) - a.aim * 0.45 * al + 0.5 * bend + 0.05 * wall - 0.25 * hail, lookY + hd[1] + (act ? act[13] * 0.6 : 0), 0.10 * aimX + hd[2] * 0.7);
  const dR = ride ? NOHD : lo.aR, dL = ride ? NOHD : lo.aL, u = act || tr ? 1 : 0;
  if (style === 'sword' || ride) {
    let px, py, pz, bx, by, bz; const cg = ride ? 0 : ss(1.9, 2.5, a.v) * m;
    if (tr) { key(tr.R, ct, R7); px = R7[0]; py = R7[1]; pz = R7[2]; bx = R7[3]; by = R7[4]; bz = R7[5]; if (clip === 'thrust') { const R = rig.Rc, q = ss(0.28, 0.44, ct) * (1 - ss(0.62, 0.85, ct)); bx = mix(bx, R[6], q); by = mix(by, R[7] - 0.03, q); bz = mix(bz, R[8], q); py += 0.12 * wall; } }
    else if (ride && a.lance) { px = mix(-0.29, -0.24, br); py = mix(-0.22, -0.10, br); pz = mix(0.12, 0.10, br); const R = rig.Rc, dy = -0.10 + a.gz * 0.6; /* the lance keeps its line however far the rider leans */ bx = mix(0, 0.06 * R[0] + dy * R[3] + R[6], br); by = mix(1, 0.06 * R[1] + dy * R[4] + R[7], br); bz = mix(0.12, 0.06 * R[2] + dy * R[5] + R[8], br); }
    else { const h = max(g, cg, wall), k = mix(0.9, 0.6, h); px = mix(-0.27, -0.31, h) + dR[0] * k; py = mix(-0.30, -0.05, h) + dR[1] * k + breathe * 0.6; pz = mix(0.10, 0.24, h) + dR[2] * k; bx = mix(0.04, 0.12, h) + dR[0]; by = mix(-0.62, 0.92, h) + dR[2] * mix(0.8, 0, h); bz = mix(0.62, 0.30, h) - dR[1] * 1.2 + dR[2] * 0.5; if (wall > 0.01) { px = mix(px, -0.30, wall); py = mix(py, 0.16, wall); pz = mix(pz, 0.10, wall); bx = mix(bx, 0.10, wall); by = mix(by, 0.14, wall); bz = mix(bz, 1, wall); } }
    if (hail > 0) { px = mix(px, -0.32, hail); py = mix(py, 0.52 + 0.05 * sin(ct * 26), hail); pz = mix(pz, 0.12, hail); bx = mix(bx, -0.1, hail); by = mix(by, 1, hail); bz = mix(bz, 0.15 + 0.25 * sin(ct * 26 - 0.9), hail); }
    if (hands) armOf(rig, 1, act); else { rig.arm(1, px, py, pz, -0.75, -0.75, -0.35); rig.grip(1, bx, by, bz); } if (ride) reins(rig, a, tr ? env(ct, 0.35, 0.62) : 0); else guardArm(rig, a, u, clip, ct, cg);
  } else if (style === 'spear') {
    const push = clip === 'thrust' ? ss(0.06, 0.30, ct) * (1 - ss(0.64, 0.94, ct)) : tr ? 1 : 0; // a thrust starts from the levelled spear and comes back to it
    if (push < 1) {
      const h = max(g, br), c = m * (1 - h); R7[0] = mix(-0.33, -0.25, c); R7[1] = mix(-0.25, -0.03, c) + breathe * 0.4 + dR[1] * 0.5; R7[2] = mix(0.19, 0.21, c) + dR[2] * 0.4; R7[0] += dR[0] * 0.5; R7[3] = mix(0.02, 0.06, c); R7[4] = mix(1, 0.86, c); R7[5] = mix(0.05, -0.55, c);
      if (h > 0.001) { const bx = -0.30, by = mix(-0.20, -0.17, br) + dR[1] * 0.5, bz = 0.06 + dR[2] * 0.5; R7[0] = mix(R7[0], bx, h); R7[1] = mix(R7[1], by + 0.12 * sin(h * PI), h); R7[2] = mix(R7[2], bz, h); R7[3] = mix(R7[3], 0.12, h); R7[4] = mix(R7[4], mix(0.16, 0.10, br), h); R7[5] = mix(R7[5], 1, h); }
    }
    if (push > 0) { for (let i = 0; i < 6; i++) Rb[i] = R7[i]; key(tr.R, ct, R7); R7[1] += 0.05 * br; if (push < 1) for (let i = 0; i < 6; i++) R7[i] = mix(Rb[i], R7[i], push); }
    if (hail > 0) { R7[0] = mix(R7[0], -0.34, hail); R7[1] = mix(R7[1], 0.22 + 0.08 * sin(ct * 26), hail); R7[2] = mix(R7[2], 0.16, hail); R7[3] = mix(R7[3], 0, hail); R7[4] = mix(R7[4], 1, hail); R7[5] = mix(R7[5], 0.05, hail); }
    rig.arm(1, R7[0], R7[1], R7[2], -0.8, -0.55, -0.45); const l = sqrt(R7[3] ** 2 + R7[4] ** 2 + R7[5] ** 2); // the shaft keeps its line in the world while the trunk turns under it
    const cyaw = Math.atan2(rig.Rc[2], rig.Rc[8]) * max(g, br, u), c = cos(-cyaw), s = sin(-cyaw), zx = R7[3] * c + R7[5] * s, zz = -R7[3] * s + R7[5] * c; rig.grip(1, zx / l, R7[4] / l + (act ? lo.pit : sp * 0.8) * (zz / l), zz / l); guardArm(rig, a, u, clip, ct, 0);
  } else if (style === 'bow') bowArms(rig, a, clip === 'shoot' ? ct : -1, breathe, hail, ct); else if (style === 'xbow') xbowArms(rig, a, clip, ct, dR, breathe, aimX, bend, hail); else toolArms(rig, a, act, tr, clip, ct, breathe, hail);
  // loose cloth and the apron
  if (ride) { rig.set(B.cl1, max(-0.02, 0.10 + 0.13 * min(4, a.v) - sp * 0.5 + 0.06 * sin(TAU * a.phase * 2)), 0, 0.02 * sin(t * 1.1) + a.cx * 0.5); rig.set(B.cl2, 0.10 + 0.17 * min(4, a.v) + 0.10 * sin(TAU * a.phase * 2 - 0.8), 0, a.cx); }
  else cloak(rig, a, lo.pit);
  if (B.apr !== undefined) { const l = P[B.thL * 6], r = P[B.thR * 6], f = min(0, l, r); rig.set(B.apr, f * 0.22 - 0.02 - O.RX * 0.5, 0, 0); rig.set(B.ap2, f * 0.62 + 0.03 * sin(t * 2.1) * m, 0, 0.06 * (l - r)); }
}
// the shield arm: carried at the side, ready, locked in the wall, or driven into somebody's face
function guardArm(rig, a, act, clip, ct, cg) { const dL = lo.aL;
  const B = rig.B, h = max(a.guard, 0.55 * cg, act, a.brace), wl = a.wall, bl = clip === 'block' ? env(ct, 0.15, 0.6) : 0, op = act * env(ct, 0.35, 0.62) * (1 - 0.8 * max(wl, a.brace)); let x = mix(0.20, 0.12, h) + 0.16 * op + dL[0] * 0.55, y = mix(-0.235, -0.13, h) + dL[1] * 0.55 + 0.12 * bl, z = mix(0.22, 0.36, h) + dL[2] * 0.55 + 0.05 * bl - 0.12 * op, nx = mix(0.8, 0.22, h) + 0.5 * op + dL[0], ny = 0.06 - 0.05 * bl + dL[1], nz = mix(0.55, 1, h);
  if (wl > 0.001) { x = mix(x, 0.10, wl); y = mix(y, 0.06 * bl, wl); z = mix(z, 0.42, wl); nx = mix(nx, 0.22, wl); ny = mix(ny, 0.05, wl); }
  if (clip === 'bash') { key(SW.bash.L, ct, L3); x = L3[0]; y = L3[1]; z = L3[2]; nx = 0.25 * (1 - env(ct, 0.4, 0.6)) + 0.45 * env(ct, 0.4, 0.6); ny = 0; nz = 1; }
  rig.arm(0, x, y, z, 0.9, -0.5, -0.2); rig.orient(B.shd, rig.Rf[0], nx, ny, nz, mix(0.1, 0, h) - dL[0] * 0.8 * (1 - wl), 1, -0.08); const q = rig.Rf[0]; rig.orient(B.haL, q, q[0], q[3], q[6], q[1], q[4], q[7]);
}
export function twoHand(rig, r, s, ex, ey, ez) { // r = right wrist and shaft direction, s = where the left hand holds, measured along the shaft
  rig.arm(1, r[0], r[1], r[2], ex, ey, ez); rig.grip(1, r[3], r[4], r[5]); const H = rig.Rhand[1], h = rig.hand[1], n = Math.hypot(r[3], r[4], r[5]) || 1, S = rig.S0[0];
  for (let i = 0; i < 3; i++) G2[i] = h[i] - H[1 + i * 3] * 0.08 + (r[3 + i] / n) * s; const dx = G2[0] - S[0], dy = G2[1] - S[1], dz = G2[2] - S[2], q = 0.075 / (Math.hypot(dx, dy, dz) || 1); rig.arm(0, G2[0] - dx * q, G2[1] - dy * q, G2[2] - dz * q, -ex, ey, ez); rig.grip(0, r[3], r[4], r[5]);
}
function toolArms(rig, a, act, tr, clip, ct, br, hail) { // sledge: over the shoulder on the march, head down beside the boot at rest
  const h = a.guard, m = a.move, dR = lo.aR; if (act) { armOf(rig, 1, act); const T = rig.Rhand[1], w = rig.hand[1], q = 0.2 * env(ct, 0.12, 0.85) + 0.03, S = rig.S0[0]; for (let i = 0; i < 3; i++) G2[i] = w[i] - T[1 + i * 3] * 0.08 + T[2 + i * 3] * q; const x = G2[0] - S[0], y = G2[1] - S[1], z = G2[2] - S[2], d = 0.075 / (Math.hypot(x, y, z) || 1); rig.arm(0, G2[0] - x * d, G2[1] - y * d, G2[2] - z * d, 0.7, -0.8, -0.2); rig.grip(0, T[2], T[5], T[8]); return; } if (tr) { key(tr.R, ct, R7); twoHand(rig, R7, 0.2 * env(ct, 0.12, 0.85) + 0.03, -0.7, -0.8, -0.2); return; }
  R7[0] = mix(mix(-0.29, -0.24, m), T0[0], h) + dR[0] * 0.5; R7[1] = mix(mix(-0.36, -0.03, m), T0[1], h) + dR[1] * 0.5 + br * 0.5; R7[2] = mix(mix(0.06, 0.21, m), T0[2], h) + dR[2] * 0.5; R7[3] = mix(mix(-0.05, 0.02, m), T0[3], h); R7[4] = mix(mix(-0.75, 0.62, m), T0[4], h); R7[5] = mix(mix(0.60, -0.72, m), T0[5], h);
  if (hail > 0) { R7[0] = mix(R7[0], -0.32, hail); R7[1] = mix(R7[1], 0.48 + 0.05 * sin(ct * 26), hail); R7[2] = mix(R7[2], 0.1, hail); R7[3] = mix(R7[3], 0, hail); R7[4] = mix(R7[4], 1, hail); R7[5] = mix(R7[5], 0.1, hail); }
  if (h > 0.5) { twoHand(rig, R7, 0.24, -0.7, -0.8, -0.2); return; }
  rig.arm(1, R7[0], R7[1], R7[2], -0.75, -0.75, -0.35); rig.grip(1, R7[3], R7[4], R7[5]); const S = rig.S0[0]; swingArm(rig, 0, m, 0.255 - S[0], -0.335 + br * 0.5 - S[1], 0.07 - S[2], 0.75, -0.7, -0.6);
}
// crossbow. The butt rests in the shoulder when aiming; to span it he puts a foot in the stirrup, bends down and stands up with the string
function xbowArms(rig, a, clip, ct, dR, br, aim, bend, hail) {
  const B = rig.B, R = rig.Rc, span = clip === 'span', e = a.aim * aim, sy = sin(e), c = cos(e);
  D3[0] = R[3] * sy + R[6] * c; D3[1] = R[4] * sy + R[7] * c; D3[2] = R[5] * sy + R[8] * c; U3[0] = R[3] * c - R[6] * sy; U3[1] = R[4] * c - R[7] * sy; U3[2] = R[5] * c - R[8] * sy;
  const rec = clip === 'loose' ? env(ct, 0.16, 0.3) * 0.05 : 0, lay = span ? env(sat((ct - 0.6) / 0.36), 0.3, 0.75) : 0; let px = mix(-0.15, -0.13 - D3[0] * rec, aim), py = mix(-0.23 + br * 0.5 + dR[1] * 0.6, 0.075 + 0.02 * rec, aim), pz = mix(0.23 + dR[2] * 0.4, 0.30 - rec, aim); px += dR[0] * 0.5 * (1 - aim);
  let dx = mix(0.62, D3[0], aim), dy = mix(0.18 + dR[1] * 0.6, D3[1], aim), dz = mix(0.72, D3[2], aim), ux = mix(-0.25, U3[0], aim), uy = mix(0.95, U3[1], aim), uz = mix(-0.05, U3[2], aim);
  if (bend > 0) { px = mix(px, -0.07, bend); py = mix(py, -0.10, bend); pz = mix(pz, 0.42, bend); dx = mix(dx, R[6] * 0.12 - R[3], bend); dy = mix(dy, R[7] * 0.12 - R[4], bend); dz = mix(dz, R[8] * 0.12 - R[5], bend); ux = mix(ux, R[6], bend); uy = mix(uy, R[7], bend); uz = mix(uz, R[8], bend); }
  if (hail > 0) { px = mix(px, -0.26, hail); py = mix(py, 0.40 + 0.05 * sin(ct * 26), hail); pz = mix(pz, 0.18, hail); dx = mix(dx, 0.7, hail); dy = mix(dy, 0.6, hail); dz = mix(dz, 0.2, hail); }
  rig.arm(1, px, py, pz, -0.85, -0.7, -0.35); rig.grip(1, dx, dy, dz); rig.orient(B.wpn, rig.Rhand[1], dx, dy, dz, ux, uy, uz, rig.t);
  const H = rig.Rhand[1], h = rig.hand[1], n = Math.hypot(dx, dy, dz) || 1, T = rig.t, S = rig.S0[0], pull = span ? ss(0.30, 0.46, ct) : 0; let s = 0.27, off = 0; if (bend > 0.02) { s = mix(s, mix(XBOW.prod - 0.1, XBOW.nut, pull), bend); off = 0.07 * bend; } // left hand: under the stock, on the string, or at the bolt case
  G2[0] = h[0] - H[1] * 0.08 + (dx / n) * s + T[1] * off; G2[1] = h[1] - H[4] * 0.08 + (dy / n) * s + T[4] * off; G2[2] = h[2] - H[7] * 0.08 + (dz / n) * s + T[7] * off; const ex = G2[0] - S[0], ey = G2[1] - S[1], ez = G2[2] - S[2], q = 0.07 / (Math.hypot(ex, ey, ez) || 1);
  rig.arm(0, mix(mix(G2[0] - ex * q, 0.26, hail), 0.23, lay), mix(mix(G2[1] - ey * q, -0.30, hail), -0.30, lay), mix(mix(G2[2] - ez * q, 0.1, hail), 0.10, lay), 0.75, -0.85, -0.1); const f = rig.Rf[0]; rig.orient(B.haL, f, dx / n, dy / n, dz / n, f[1], f[4], f[7]);
  const cocked = clip === 'loose' ? (ct < 0.12 ? 1 : 0) : span ? pull : a.load, bolt = clip === 'loose' ? ct < 0.12 : span ? ct > 0.84 : a.load > 0.5, vib = clip === 'loose' && ct > 0.12 ? sin((ct - 0.12) * 160) * exp(-(ct - 0.12) * 18) * 0.02 : 0;
  rig.set(B.xL, 0, 0.30 * cocked + vib, 0); rig.set(B.xR, 0, -0.30 * cocked - vib, 0); rig.off(B.xs, 0, 0, -(XBOW.prod - 0.105 - XBOW.nut) * cocked); rig.off(B.bolt, 0, bolt ? 0 : -60, 0);
}
function bowArms(rig, a, ct, br, hail, hc) {
  const B = rig.B, R = rig.Rc, q = ct < 0 ? 0 : a.keep || ss(0.02, 0.24, ct) * (1 - ss(0.9, 1, ct)), e = a.aim * q, sy = sin(e), c = cos(e); // a.keep: the bow stays up between shots
  D3[0] = R[3] * sy + R[6] * c; D3[1] = R[4] * sy + R[7] * c; D3[2] = R[5] * sy + R[8] * c; U3[0] = R[3] * c - R[6] * sy - 0.16 * R[0]; U3[1] = R[4] * c - R[7] * sy - 0.16 * R[1]; U3[2] = R[5] * c - R[8] * sy - 0.16 * R[2];
  const draw = ct < 0 ? 0 : ss(0.4, 0.62, ct) * (ct < 0.74 ? 1 : max(0, 1 - (ct - 0.74) * 34)), vib = ct > 0.74 && ct < 0.95 ? sin((ct - 0.74) * 190) * exp(-(ct - 0.74) * 26) * 0.05 : 0, S = rig.S0[0], ext = 0.515;
  const wx = mix(0.27, S[0] + D3[0] * ext, q), wy = mix(mix(-0.27, 0.40, hail) + br, S[1] + D3[1] * ext, q), wz = mix(0.12 + lo.aL[2] * 0.6, S[2] + D3[2] * ext, q); rig.arm(0, wx, wy, wz, mix(0.8, 0.6, q), mix(-0.4, -0.5, q), mix(-0.6, -0.1, q));
  const f = rig.Rf[0], h1 = 1 - hail, ux = mix(0.10 * h1, U3[0], q), uy = mix(mix(0.55, 1, hail), U3[1], q), uz = mix(0.85 * h1, U3[2], q), fx = mix(-0.12, D3[0], q), fy = mix(-0.80 * h1, D3[1], q), fz = mix(0.55 + 0.4 * hail, D3[2], q); rig.orient(B.haL, f, ux, uy, uz, f[1], f[4], f[7], rig.Rhand[0]); rig.orient(B.shd, rig.Rhand[0], fx, fy, fz, ux, uy, uz, rig.t);
  const st = 0.47 * draw + vib; rig.off(B.str, 0, 0, -st); rig.set(B.bwU, -0.30 * draw - vib, 0, 0); rig.set(B.bwD, 0.30 * draw + vib, 0, 0); const shown = ct > 0.27 && ct < 0.742; rig.off(B.arw, 0, shown ? 0 : -60, -st);
  const h = rig.hand[0], H = rig.Rhand[0], nk = STRING_Z - st, nx = h[0] - H[1] * 0.08 + D3[0] * (nk - 0.06), ny = h[1] - H[4] * 0.08 + D3[1] * (nk - 0.06), nz = h[2] - H[7] * 0.08 + D3[2] * (nk - 0.06);
  if (ct < 0 && hail <= 0) { const T = rig.S0[1]; swingArm(rig, 1, a.move, -0.26 - T[0], -0.31 + br - T[1], 0.08 - T[2], -0.85, -0.7, -0.6); return; }
  let px = -0.26, py = -0.31 + br, pz = 0.08; if (hail > 0) { px = mix(px, -0.30, hail); py = mix(py, 0.50 + 0.05 * sin(hc * 26), hail); pz = mix(pz, 0.1, hail); }
  if (ct >= 0) { const q1 = ss(0, 0.14, ct), q2 = ss(0.2, 0.34, ct), q3 = ss(0.76, 0.98, ct), rl = ct > 0.74 ? ss(0.74, 0.78, ct) : 0; px = mix(px, -0.17, q1); py = mix(py, 0.36, q1); pz = mix(pz, -0.12, q1); px = mix(px, nx - D3[0] * 0.05 * rl, q2); py = mix(py, ny + 0.02 * rl, q2); pz = mix(pz, nz - D3[2] * 0.05 * rl, q2); px = mix(px, -0.26, q3); py = mix(py, -0.31, q3); pz = mix(pz, 0.08, q3); }
  rig.arm(1, px, py, pz, -0.85, ct > 0.3 && ct < 0.85 ? 0.1 : -0.7, -0.6); const g = rig.Rf[1]; rig.grip(1, g[2], g[5], g[8]);
}
// ---- in the saddle: hips sit where the caller puts the root, legs hug the barrel, the trunk absorbs the gait
function saddle(rig, a, sp, cy, cr, br) {
  const v = a.v, p = TAU * a.phase, gal = sat((v - 2.4) / 1.6), tro = sat((v - 1.0) / 0.6) * (1 - gal), bob = tro * 0.035 * abs(sin(p)) + gal * 0.05 * (0.5 + 0.5 * sin(p + 0.6)), nod = gal * 0.10 * sin(p - 0.6) + 0.012 * sin(p * 2) * sat(v), lean = 0.04 + 0.10 * gal + 0.12 * a.brace;
  rig.body(0, bob, gal * 0.03, 0.02 + lean * 0.3, 0, 0.02 * sin(p) * sat(v) * (1 - gal), (sp + lean) * 0.5 + br * 0.5 - nod * 0.5, cy * 0.4, cr * 0.5, (sp + lean) * 0.5 + br - nod * 0.4, cy * 0.6, cr * 0.5);
  for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; rig.leg(s, 0.355 * g, 0.20 + bob * 0.2, 0.12 + 0.03 * gal, -0.12, 0.30 * g); } a.tw = 0;
}
function reins(rig, a, op) { const B = rig.B, up = 0.02 * sin(TAU * a.phase) * sat(a.v); rig.arm(0, 0.13 + 0.05 * op, -0.17 + up, 0.33 - 0.04 * op, 0.9, -0.6, -0.2); rig.orient(B.shd, rig.Rf[0], 0.92, 0.10, 0.42, 0.05, 1, -0.1); const q = rig.Rf[0]; rig.orient(B.haL, q, q[0], q[3], q[6], q[1], q[4], q[7]); }
