import { CLIPS, strideFor, stanceFor, key, lower, feet, twoHand, SW, O, lo, resetO, fall as manFall } from '@enemies/anim.js';
import { ss } from '@enemies/mesh.js';
// ============================================================================
// HOW THE FOUR ARMIES MOVE. `biped` drives every two-legged body from a `hold` (how weapon, shield and hands are carried at rest, on the march
// and in the fight) and from action tracks. Tracks are written in the measures of a man and stretched to the arms and legs of the body that plays them.
//   hold: { R, L: {rest, walk, guard}: wrist x y z (chest space, metres of a man) + shaft direction, two: distance of the left hand along the shaft,
//           shd: {rest, walk, guard, wall, roof}: left wrist + facing + up, hunch, head, wide, crouch, sway, bounce, swing, breath, clips, extra(...) }
//   track: { R, L rows [t, x y z, dx dy dz], B rows [t, pitch, yaw, roll, dy, dz], two, jaw } — a row with one number more than its predecessor is struck, not eased
// `quad` drives four-legged beasts, `wings` anything that flies. a.air 0..1 lifts the legs off the ground.
// ============================================================================
const { sin, cos, PI, min, max, abs, sqrt, atan2, acos, hypot } = Math, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), fr = (x) => x - Math.floor(x), env = (t, a, b) => ss(0, a, t) * (1 - ss(b, 1, t));
// clip → [duration s, moment of effect]
Object.assign(CLIPS, {
  jab: [0.9, 0.46], flurry: [0.95, 0.36], claw: [0.95, 0.46], claw2: [0.95, 0.46], pound: [1.7, 0.55], leap: [1.35, 0.62], bellow: [2.2, 0.34], hurl: [1.9, 0.6], hook: [1.9, 0.5], xshoot: [3.0, 0.2], bolt: [1.7, 0.6], raise: [2.8, 0.6], plant: [2.4, 0.72],
  gore: [1.25, 0.5], bite: [0.85, 0.42], pounce: [1.1, 0.5], swoop: [1.2, 0.55], fling: [1.5, 0.56], gcleave: [1.5, 0.52], gchop: [1.6, 0.55], stab2: [1.25, 0.5], drum: [0.6, 0.4], rally: [2.4, 0.4], volley: [2.0, 0.45],
});
const REST_B = [0, 0.04, -0.1, 0, 0, 0];
export const TR = {
  ...SW,
  jab: SW.thrust,
  // both hands cut in turn, right then left
  flurry: { R: [[0, -0.32, 0.0, 0.24, 0.05, 0.9, 0.4], [0.2, -0.36, 0.36, -0.02, -0.1, 0.5, -0.8], [0.38, -0.05, 0.02, 0.46, 0.25, -0.35, 0.9, 1], [0.55, 0.02, -0.18, 0.36, 0.5, -0.6, 0.5], [1, -0.32, 0.0, 0.24, 0.05, 0.9, 0.4]], L: [[0, 0.32, 0.0, 0.24, -0.05, 0.9, 0.4], [0.42, 0.38, 0.38, 0.0, 0.1, 0.5, -0.8], [0.66, 0.03, 0.02, 0.47, -0.25, -0.35, 0.9, 1], [0.8, -0.04, -0.16, 0.36, -0.5, -0.6, 0.5], [1, 0.32, 0.0, 0.24, -0.05, 0.9, 0.4]], B: [[0, 0.08, 0, 0, 0, 0], [0.2, -0.08, -0.35, 0, 0.01, -0.04], [0.38, 0.28, 0.35, 0, -0.05, 0.12, 1], [0.5, 0.15, 0.4, 0, -0.03, 0.12], [0.66, 0.32, -0.35, 0, -0.06, 0.16, 1], [1, 0.08, 0, 0, 0, 0]] },
  claw: { R: [[0, -0.3, -0.12, 0.26, 0, 0, 1], [0.3, -0.52, 0.32, -0.06, -0.4, 0.8, 0.2], [0.48, -0.08, 0.05, 0.5, 0.4, -0.4, 0.8, 1], [0.64, 0.18, -0.26, 0.3, 0.8, -0.6, 0], [1, -0.3, -0.12, 0.26, 0, 0, 1]], L: [[0, 0.3, -0.12, 0.26, 0, 0, 1], [0.45, 0.4, -0.05, -0.1, 0, 0, 1], [1, 0.3, -0.12, 0.26, 0, 0, 1]], B: [[0, 0.1, 0, 0, 0, 0], [0.32, -0.02, -0.55, 0.08, 0, -0.05], [0.48, 0.3, 0.35, -0.05, -0.06, 0.14, 1], [0.66, 0.36, 0.55, -0.08, -0.07, 0.14], [1, 0.1, 0, 0, 0, 0]] },
  claw2: { L: [[0, 0.3, -0.12, 0.26, 0, 0, 1], [0.3, 0.52, 0.32, -0.06, 0.4, 0.8, 0.2], [0.48, 0.08, 0.05, 0.5, -0.4, -0.4, 0.8, 1], [0.64, -0.18, -0.26, 0.3, -0.8, -0.6, 0], [1, 0.3, -0.12, 0.26, 0, 0, 1]], R: [[0, -0.3, -0.12, 0.26, 0, 0, 1], [0.45, -0.4, -0.05, -0.1, 0, 0, 1], [1, -0.3, -0.12, 0.26, 0, 0, 1]], B: [[0, 0.1, 0, 0, 0, 0], [0.32, -0.02, 0.55, -0.08, 0, -0.05], [0.48, 0.3, -0.35, 0.05, -0.06, 0.14, 1], [0.66, 0.36, -0.55, 0.08, -0.07, 0.14], [1, 0.1, 0, 0, 0, 0]] },
  pound: { R: [[0, -0.3, -0.12, 0.26, 0, 0, 1], [0.34, -0.2, 0.62, 0.0, 0, 0.6, -0.6], [0.44, -0.18, 0.63, 0.06, 0, 0.8, -0.2], [0.55, -0.12, -0.1, 0.46, 0, -0.8, 0.5, 1], [0.72, -0.12, -0.18, 0.44, 0, -0.9, 0.4], [1, -0.3, -0.12, 0.26, 0, 0, 1]], L: [[0, 0.3, -0.12, 0.26, 0, 0, 1], [0.34, 0.2, 0.62, 0.0, 0, 0.6, -0.6], [0.44, 0.18, 0.63, 0.06, 0, 0.8, -0.2], [0.55, 0.12, -0.1, 0.46, 0, -0.8, 0.5, 1], [0.72, 0.12, -0.18, 0.44, 0, -0.9, 0.4], [1, 0.3, -0.12, 0.26, 0, 0, 1]], B: [[0, 0.1, 0, 0, 0, 0], [0.4, -0.34, 0, 0, 0.02, -0.08], [0.55, 0.62, 0, 0, -0.13, 0.12, 1], [0.74, 0.66, 0, 0, -0.14, 0.12], [1, 0.1, 0, 0, 0, 0]], jaw: 0.5 },
  leap: { R: [[0, -0.3, -0.05, 0.24, 0, 0.8, 0.5], [0.22, -0.34, -0.25, -0.12, 0, 0.3, -0.9], [0.45, -0.24, 0.6, -0.02, 0, 0.5, -0.8], [0.62, -0.08, -0.06, 0.48, 0.1, -0.5, 0.9, 1], [0.78, -0.08, -0.14, 0.44, 0.1, -0.6, 0.8], [1, -0.3, -0.05, 0.24, 0, 0.8, 0.5]], L: [[0, 0.3, -0.05, 0.24, 0, 0.8, 0.5], [0.22, 0.34, -0.25, -0.12, 0, 0.3, -0.9], [0.45, 0.24, 0.6, -0.02, 0, 0.5, -0.8], [0.62, 0.08, -0.06, 0.48, -0.1, -0.5, 0.9, 1], [0.78, 0.08, -0.14, 0.44, -0.1, -0.6, 0.8], [1, 0.3, -0.05, 0.24, 0, 0.8, 0.5]], B: [[0, 0.08, 0, 0, 0, 0], [0.2, 0.38, 0, 0, -0.22, -0.02], [0.45, -0.3, 0, 0, 0.02, 0], [0.62, 0.55, 0, 0, -0.18, 0.1, 1], [0.78, 0.5, 0, 0, -0.2, 0.1], [1, 0.08, 0, 0, 0, 0]], jaw: 0.4 },
  bellow: { R: [[0, -0.3, -0.12, 0.26, 0, 0.6, 0.6], [0.2, -0.24, -0.2, 0.3, 0.3, 0.6, 0.6], [0.4, -0.52, 0.18, 0.1, -0.5, 0.8, 0.2], [0.8, -0.54, 0.16, 0.08, -0.5, 0.8, 0.2], [1, -0.3, -0.12, 0.26, 0, 0.6, 0.6]], L: [[0, 0.3, -0.12, 0.26, 0, 0.6, 0.6], [0.2, 0.24, -0.2, 0.3, -0.3, 0.6, 0.6], [0.4, 0.52, 0.18, 0.1, 0.5, 0.8, 0.2], [0.8, 0.54, 0.16, 0.08, 0.5, 0.8, 0.2], [1, 0.3, -0.12, 0.26, 0, 0.6, 0.6]], B: [[0, 0.08, 0, 0, 0, 0], [0.2, 0.3, 0, 0, -0.07, 0], [0.4, -0.26, 0, 0, 0.0, 0.02], [0.8, -0.24, 0, 0, 0, 0.02], [1, 0.08, 0, 0, 0, 0]], jaw: 0.75, look: -0.4, one: true },
  hurl: { R: [[0, -0.26, -0.1, 0.24, 0.2, 0.9, 0.35], [0.4, -0.42, 0.36, -0.24, 0, 0.5, -0.85], [0.6, -0.06, 0.22, 0.5, 0.1, 0.2, 1, 1], [0.76, 0.1, -0.2, 0.36, 0.4, -0.7, 0.6], [1, -0.26, -0.1, 0.24, 0.2, 0.9, 0.35]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.4, -0.2, -0.65, 0.06, 0, -0.08], [0.6, 0.26, 0.4, -0.04, -0.05, 0.16, 1], [0.76, 0.36, 0.55, -0.05, -0.06, 0.16], [1, 0.04, -0.1, 0, 0, 0]] },
  fling: { R: [[0, -0.3, -0.12, 0.26, 0, 0, 1], [0.38, -0.46, 0.3, -0.16, 0, 0.8, -0.4], [0.56, -0.1, 0.2, 0.5, 0, 0.1, 1, 1], [0.74, 0.06, -0.12, 0.42, 0.3, -0.6, 0.6], [1, -0.3, -0.12, 0.26, 0, 0, 1]], L: [[0, 0.3, -0.12, 0.26, 0, 0, 1], [0.38, 0.3, 0.12, 0.4, 0, 0, 1], [0.6, 0.4, -0.1, -0.1, 0, 0, 1], [1, 0.3, -0.12, 0.26, 0, 0, 1]], B: [[0, 0.08, 0, 0, 0, 0], [0.4, -0.18, -0.55, 0.05, 0, -0.06], [0.57, 0.24, 0.38, 0, -0.05, 0.14, 1], [0.76, 0.28, 0.45, 0, -0.05, 0.14], [1, 0.08, 0, 0, 0, 0]] },
  hook: { R: [[0, -0.26, -0.1, 0.24, 0.2, 0.9, 0.35], [0.28, -0.44, 0.3, -0.2, 0, 0.5, -0.85], [0.42, -0.06, 0.16, 0.52, 0.0, 0.1, 1, 1], [0.6, -0.08, 0.12, 0.5, 0, 0.1, 1], [0.8, -0.34, -0.1, 0.05, 0, 0.2, 1], [1, -0.26, -0.1, 0.24, 0.2, 0.9, 0.35]], L: [[0, 0.3, -0.2, 0.2, 0, 0, 1], [0.6, 0.02, 0.0, 0.44, 0, 0, 1], [0.8, 0.12, -0.2, 0.16, 0, 0, 1], [1, 0.3, -0.2, 0.2, 0, 0, 1]], B: [[0, 0.1, 0, 0, 0, 0], [0.28, -0.1, -0.5, 0, 0, -0.05], [0.42, 0.26, 0.35, 0, -0.05, 0.14, 1], [0.62, 0.22, 0.25, 0, -0.05, 0.12], [0.8, -0.16, -0.35, 0, -0.04, -0.1], [1, 0.1, 0, 0, 0, 0]] },
  bolt: { R: null, L: [[0, 0.26, -0.2, 0.2, 0, 0, 1], [0.35, 0.2, 0.06, 0.22, 0, 0.5, 0.8], [0.52, 0.16, 0.12, 0.2, 0, 0.6, 0.7], [0.62, 0.1, 0.12, 0.52, 0, 0.1, 1, 1], [0.8, 0.1, 0.1, 0.5, 0, 0, 1], [1, 0.26, -0.2, 0.2, 0, 0, 1]], B: [[0, 0.04, 0, 0, 0, 0], [0.5, -0.1, 0.35, 0, 0, -0.04], [0.62, 0.2, -0.3, 0, -0.03, 0.1, 1], [0.8, 0.18, -0.28, 0, -0.03, 0.1], [1, 0.04, 0, 0, 0, 0]] },
  raise: { R: [[0, -0.31, -0.3, 0.25, 0, 1, 0.1], [0.24, -0.26, -0.3, 0.38, 0, 0.7, 0.7], [0.6, -0.42, 0.42, 0.12, 0, 1, 0.05], [0.86, -0.42, 0.44, 0.1, 0, 1, 0], [1, -0.31, -0.3, 0.25, 0, 1, 0.1]], L: [[0, 0.24, -0.3, 0.12, 0, 0, 1], [0.24, 0.2, -0.4, 0.36, 0, -0.8, 0.5], [0.6, 0.44, 0.36, 0.2, 0, 0.9, 0.3], [0.86, 0.45, 0.38, 0.18, 0, 0.9, 0.3], [1, 0.24, -0.3, 0.12, 0, 0, 1]], B: [[0, 0.04, 0, 0, 0, 0], [0.24, 0.42, 0, 0, -0.12, 0], [0.6, -0.22, 0, 0, 0, 0.02], [0.86, -0.22, 0, 0, 0, 0.02], [1, 0.04, 0, 0, 0, 0]], look: -0.25 },
  plant: { R: [[0, -0.2, -0.2, 0.3, 0, 0.3, 1], [0.3, -0.14, -0.35, 0.4, 0, -0.4, 0.9], [0.7, -0.12, -0.36, 0.42, 0, -0.6, 0.8], [1, -0.2, -0.2, 0.3, 0, 0.3, 1]], L: [[0, 0.2, -0.2, 0.3, 0, 0, 1], [0.3, 0.14, -0.35, 0.4, 0, -0.5, 0.9], [0.7, 0.16, -0.34, 0.42, 0, -0.6, 0.8], [1, 0.2, -0.2, 0.3, 0, 0, 1]], B: [[0, 0.1, 0, 0, 0, 0], [0.28, 0.75, 0, 0, -0.30, 0], [0.76, 0.78, 0.05, 0, -0.32, 0], [1, 0.1, 0, 0, 0, 0]] },
  gcleave: { ...SW.sweep }, gchop: { ...SW.smash },
  stab2: { R: [[0, -0.22, -0.18, 0.24, 0.3, 0.6, 0.7], [0.3, -0.34, 0.02, -0.12, 0.08, 0.12, 1], [0.5, -0.08, 0.02, 0.44, 0.06, -0.02, 1, 1], [0.66, -0.08, 0.02, 0.43, 0.06, -0.02, 1], [1, -0.22, -0.18, 0.24, 0.3, 0.6, 0.7]], B: [[0, 0.04, -0.1, 0, 0, 0], [0.32, 0.02, -0.55, 0, -0.03, -0.1], [0.5, 0.24, 0.32, 0, -0.08, 0.2, 1], [0.66, 0.24, 0.3, 0, -0.08, 0.2], [1, 0.04, -0.1, 0, 0, 0]] },
  rally: { R: [[0, -0.26, -0.1, 0.24, 0.1, 0.9, 0.3], [0.3, -0.36, 0.56, 0.06, -0.05, 1, 0.1], [0.8, -0.36, 0.57, 0.06, -0.05, 1, 0.1], [1, -0.26, -0.1, 0.24, 0.1, 0.9, 0.3]], B: [[0, 0.04, 0, 0, 0, 0], [0.3, -0.16, 0.1, 0, 0.0, 0.03], [0.8, -0.16, 0.1, 0, 0, 0.03], [1, 0.04, 0, 0, 0, 0]], look: -0.25, jaw: 0.6, one: true },
  volley: { R: [[0, -0.26, -0.1, 0.24, 0.1, 0.9, 0.3], [0.3, -0.34, 0.5, -0.05, 0, 1, -0.2], [0.45, -0.12, 0.2, 0.5, 0, 0.12, 1, 1], [0.8, -0.12, 0.2, 0.5, 0, 0.12, 1], [1, -0.26, -0.1, 0.24, 0.1, 0.9, 0.3]], B: [REST_B, [0.3, -0.12, -0.2, 0, 0, -0.03], [0.45, 0.14, 0.2, 0, -0.02, 0.1, 1], [0.8, 0.12, 0.2, 0, -0.02, 0.1], [1, 0.04, -0.1, 0, 0, 0]], one: true },
};
const NEUTRAL = { rest: [-0.27, -0.3, 0.06, 0, 0, 1] }, NEUTRAL_L = { rest: [0.27, -0.3, 0.06, 0, 0, 1] }, ER = [-0.75, -0.75, -0.35], EL = [0.8, -0.72, -0.3];
const R7 = new Float64Array(8), L7 = new Float64Array(10), B5 = new Float64Array(8);
function hold(H, m, g, out) { const r = H.rest, w = H.walk || r, q = H.guard || r, k = g * (1 - m * 0.45); for (let i = 0; i < r.length; i++) out[i] = mix(mix(r[i], w[i], m), q[i], k); return out; }
export function biped(rig, P, a, A, h) {
  rig.begin(P); const D = A.look.def.hold, B = rig.B, L = rig.L, l = A.look.l, k = (L.ua + L.fa) / 0.54, t = a.time, m = a.move, g = a.guard, clip = a.clip, ct = a.ct, tr = clip ? (D.clips && D.clips[clip]) || TR[clip] : null, air = a.air || 0; resetO();
  let sp = (D.hunch || 0) * (tr ? 0.5 : 1), cy = 0, cr = 0, jaw = 0.04 + 0.03 * sin(t * 1.7); const breathe = sin(t * (D.breath || 1.7)) * 0.012 * (D.chest || 1); O.fight = g * (1 - m) * (1 - air);
  if (tr) { key(tr.B, ct, B5); sp += B5[0]; cy = B5[1]; cr = B5[2]; O.hy = B5[3] * l; O.hz = B5[4] * l * (1 - m); O.ry = cy * 0.35; O.fight = 1 - air; if (tr.jaw) jaw += tr.jaw * env(ct, 0.35, 0.75); }
  if (clip === 'stagger' || clip === 'block') { const q = clip === 'block' ? env(ct, 0.2, 0.4) * 0.35 : ss(0, 0.16, ct) * (1 - ss(0.35, 1, ct)); sp += a.hz * 0.5 * q; cr += -a.hx * 0.42 * q; cy += a.hx * 0.4 * q; O.hx += a.hx * 0.1 * q * l; O.hz += a.hz * 0.12 * q * l; O.hy -= 0.07 * q * l; }
  if (clip === 'cheer') { sp -= 0.12 * env(ct, 0.2, 0.7); jaw += 0.4 * env(ct, 0.2, 0.7); }
  const sway = D.sway || 0, idle = (1 - m) * (1 - g); O.hy -= ((D.crouch || 0) + (D.crouchGuard || 0) * g) * l; O.rz += sway * 0.5 * sin(TAU * a.phase) * m + (D.shift || 0) * sin(t * 0.7) * idle; O.hx += (D.shift || 0) * 0.35 * sin(t * 0.7) * idle * l;
  if (air > 0.02) { const bob = sin(a.wing || 0); O.hy += bob * -0.05 * l * air; O.rx += air * (0.30 + 0.28 * min(2, a.v) * m); }
  lower(rig, a, l, L.hipX * (D.wide || 1.05), O);
  const lean = m * (0.03 + 0.055 * a.v + 0.05 * lo.run) * (D.lean ?? 1) + 0.03 * g, twist = m * (0.10 + 0.05 * a.v) * lo.c * (D.twist ?? 1);
  rig.body(O.X, O.Y, O.Z, O.RX, O.RY, O.RZ, (sp + lean) * 0.5 + breathe * 0.5, cy * 0.4 + twist * 0.7, cr * 0.5 - O.RZ * 0.6, (sp + lean) * 0.5 + breathe, cy * 0.6 + twist * 0.9, cr * 0.5 - O.RZ * 0.5 + sway * 0.4 * sin(TAU * a.phase + 0.5) * m);
  const lookY = idle * (sin(t * 0.37 + a.seed * 9) * 0.5 + sin(t * 0.83) * 0.12) * (D.gaze ?? 1); rig.look((D.head || 0) + 0.02 + sp * 0.22 + (tr && tr.look ? tr.look * env(ct, 0.3, 0.8) : 0) + m * 0.04 * sin(2 * TAU * a.phase + 0.6) - (D.aims ? a.aim * 0.5 * g : 0), lookY + (a.turnHead || 0), 0);
  if (air > 0.5) { for (let s = 0; s < 2; s++) { const q = sin((a.wing || 0) - 0.6 - s * 0.5) * 0.10, th = s ? B.thR : B.thL, sh = s ? B.shR : B.shL, ft = s ? B.ftR : B.ftL; rig.set(th, (s ? 0.12 : -0.28) + q - (tr ? 0.35 : 0), 0, s ? -0.07 : 0.07); rig.set(sh, (s ? 0.75 : 1.0) - q, 0, 0); rig.set(ft, 0.65, 0, 0); } }
  else feet(rig, a, l, D.toes ?? 0.16);
  const sw = m * lo.c * (D.swing ?? 1), sw2 = m * cos(2 * TAU * a.phase + 0.8), SR = rig.rest[B.uaR], SL = rig.rest[B.uaL];
  // ---- right hand (and the shaft both hands share) ----
  const rTrack = tr && tr.R, free = !D.R; if (rTrack) key(tr.R, ct, R7); else { hold(D.R || NEUTRAL, m, g, R7); R7[1] += sw2 * 0.012 + breathe; R7[2] += sw * (free ? 0.2 : 0.05); if (free) R7[1] += abs(sw) * 0.05; if (clip === 'cheer') { const q = env(ct, 0.2, 0.75); R7[0] = mix(R7[0], -0.34, q); R7[1] = mix(R7[1], 0.5 + 0.05 * sin(ct * 26), q); R7[2] = mix(R7[2], 0.1, q); R7[4] = mix(R7[4], 1, q); } }
  R7[0] = SR[0] + (R7[0] + 0.205) * k; R7[1] = SR[1] + (R7[1] - 0.165) * k; R7[2] = SR[2] + R7[2] * k;
  if (D.aims && (g > 0.05 || clip === 'xshoot')) aimShaft(rig, a, clip === 'xshoot' ? 1 - ss(0.3, 0.42, ct) * (1 - ss(0.82, 0.97, ct)) : g);
  const two = tr && tr.one ? 0 : D.two, eR = D.eR || ER; const q2 = D.free ? max(g, tr ? 1 : 0) : 1; if (two) { twoHand(rig, R7, two * k, eR[0], eR[1], eR[2], k); if (q2 < 1) offHand(rig, D, m, sw, breathe, k, SL, q2); } else { rig.arm(1, R7[0], R7[1], R7[2], eR[0], eR[1], eR[2]); if (free && !rTrack) { const f = rig.Rf[1]; rig.orient(B.haR, f, f[2], f[5], f[8], f[1], f[4], f[7], rig.Rhand[1]); } else rig.grip(1, R7[3], R7[4], R7[5]); }
  // ---- left hand ----
  if (!two) {
    if (D.shd) {
      hold(D.shd, m, max(g, tr ? 1 : 0), L7); const op = tr ? env(ct, 0.35, 0.62) : 0, bl = clip === 'block' ? env(ct, 0.15, 0.6) : 0; L7[0] += 0.12 * op; L7[2] -= 0.08 * op; L7[1] += 0.06 * bl + sw2 * 0.008; if (D.shd.wall && a.wall > 0.01) for (let i = 0; i < 9; i++) L7[i] = mix(L7[i], D.shd.wall[i], a.wall); if (D.shd.roof && a.roof > 0.01) for (let i = 0; i < 9; i++) L7[i] = mix(L7[i], D.shd.roof[i], a.roof);
      rig.arm(0, SL[0] + (L7[0] - 0.205) * k, SL[1] + (L7[1] - 0.165) * k, SL[2] + L7[2] * k, 0.9, -0.5, -0.2); rig.orient(B.shd, rig.Rf[0], L7[3] + 0.3 * op, L7[4], L7[5], L7[6], L7[7], L7[8]); const q = rig.Rf[0]; rig.orient(B.haL, q, q[0], q[3], q[6], q[1], q[4], q[7]);
    } else {
      const lt = tr && tr.L, f0 = !D.L; if (lt) key(tr.L, ct, L7); else { hold(D.L || NEUTRAL_L, m, g, L7); L7[1] += sw2 * 0.012 + breathe + (f0 ? abs(sw) * 0.05 : 0); L7[2] -= sw * (f0 ? 0.2 : 0.05); if (clip === 'cheer') { const q = env(ct, 0.25, 0.7); L7[1] = mix(L7[1], 0.42, q); } }
      const e = D.eL || EL; rig.arm(0, SL[0] + (L7[0] - 0.205) * k, SL[1] + (L7[1] - 0.165) * k, SL[2] + L7[2] * k, e[0], e[1], e[2]); if (f0 && !lt) { const f = rig.Rf[0]; rig.orient(B.haL, f, f[2], f[5], f[8], f[1], f[4], f[7], rig.Rhand[0]); } else rig.grip(0, L7[3], L7[4], L7[5]);
    }
  }
  if (B.jaw !== undefined) rig.set(B.jaw, jaw + (a.jaw || 0), 0, 0);
  if (B.belly !== undefined) rig.set(B.belly, 0.04 * sin(t * 1.7) + 0.06 * m * sin(2 * TAU * a.phase + 1), 0.05 * lo.c * m, 0);
  if (B.cl1 !== undefined) { const pit = sp + lean + O.RX, bnc = m * 0.05 * sin(2 * TAU * a.phase + 1.1); rig.set(B.cl1, max(-0.02, 0.05 + 0.10 * a.v * m - pit * 0.55 + bnc + a.cz * 0.5), -twist * 0.6, 0.02 * sin(t * 1.1) + a.cx * 0.5); rig.set(B.cl2, max(-0.02, 0.03 + 0.09 * a.v * m + bnc * 1.4 + 0.02 * sin(t * 1.9) + a.cz), 0, a.cx + m * 0.05 * lo.s); }
  if (B.wiL !== undefined) wings(rig, a, A, h); if (B.tl1 !== undefined) tail(rig, a);
  if (D.extra) D.extra(rig, P, a, A, h, k, l);
}
// a two-handed weapon carried in one hand: the left hand swings free and reaches for the shaft as the guard comes up
function offHand(rig, D, m, sw, br, k, SL, q) { const f = rig.Rf[0], H = rig.hand[0], gx = H[0], gy = H[1], gz = H[2], e = D.eL || EL; hold(D.L || NEUTRAL_L, m, 0, L7); const x = SL[0] + (L7[0] - 0.205) * k, y = SL[1] + (L7[1] - 0.165 + abs(sw) * 0.05 + br) * k, z = SL[2] + (L7[2] - sw * 0.2) * k, u = ss(0, 1, q); rig.arm(0, mix(x, gx, u), mix(y, gy, u), mix(z, gz, u), e[0], e[1], e[2]); rig.orient(rig.B.haL, f, mix(f[2], R7[3], u), mix(f[5], R7[4], u), mix(f[8], R7[5], u), f[1], f[4], f[7], rig.Rhand[0]); }
// turns the shaft in R7 toward the aim (pitch a.aim, straight ahead) whatever the chest is doing
function aimShaft(rig, a, q) { const R = rig.Rc, s = sin(a.aim * q), c = cos(a.aim * q); R7[3] = mix(R7[3], R[3] * s + R[6] * c, q); R7[4] = mix(R7[4], R[4] * s + R[7] * c, q); R7[5] = mix(R7[5], R[5] * s + R[8] * c, q); }
// a.air 0 folded on the back … 1 spread and beating; a.wing is the clock of the beat, a.glide holds them still
export function wings(rig, a, A, h) {
  const B = rig.B, o = a.air || 0, rate = mix(5.2, 8.5, sat(1 - a.v * 0.35)) * (1 - 0.8 * (a.glide || 0)); a.wing = (a.wing || 0) + h * rate * (A.ts ?? 1); const f = sin(a.wing), f2 = sin(a.wing - 0.95), gl = 1 - 0.75 * (a.glide || 0), show = a.clip === 'bellow' || a.clip === 'roar' ? env(a.ct, 0.3, 0.75) : 0, u = max(o, show * 0.85);
  for (let s = 0; s < 2; s++) { const g = s ? -1 : 1, i = s ? B.wiR : B.wiL, w = s ? B.woR : B.woL, rest = 0.03 * sin(a.time * 1.3 + s); rig.set(i, mix(0.12, -0.12 - 0.12 * f * o * gl, u), g * mix(0.95, 0.12 + 0.08 * f2 * o, u), g * mix(0.95 + rest, 0.22 + 0.62 * f * o * gl, u)); rig.set(w, 0, g * mix(0.3, 0.16, u), g * mix(-2.35 + rest, -0.12 + 0.55 * f2 * o * gl, u)); if (B.wtL !== undefined) rig.set(s ? B.wtR : B.wtL, 0, g * mix(-0.2, 0.1, u), g * mix(-0.5, -0.05 + 0.45 * sin(a.wing - 1.7) * o * gl, u)); }
}
function tail(rig, a) { const B = rig.B, t = a.time, w = 0.16 + 0.1 * a.move; for (let i = 1; i <= 4; i++) { const b = B['tl' + i]; if (b === undefined) break; rig.set(b, 0.05 * sin(t * 1.3 - i * 0.6) + (a.air || 0) * 0.12 * (i < 2 ? 1 : -0.6), w * sin(t * 1.9 - i * 0.8 + TAU * a.phase * 0.0) + a.cx * 0.6, 0); } }
export const bipedPose = { move: biped };

// ---- four legs ------------------------------------------------------------------------------------------------------
// bones: hips spine chest neck head jaw tl1.. + legs f/h (upper) e (lower) k (foot) with side L/R: ffL feL fkL (fore) hfL heL hkL (hind)
export class BeastRig {
  constructor(sk) {
    this.B = {}; sk.forEach((b, i) => (this.B[b.name] = i)); this.rest = sk.map((b) => b.pos); this.abs = sk.map((b) => b.abs); this.p = null; const B = this.B; this.L = { hip: sk[B.hips].abs[1] }; this.legs = [];
    for (const [u, lw, f, par, knee] of [['ffL', 'feL', 'fkL', 'chest', -1], ['ffR', 'feR', 'fkR', 'chest', -1], ['hfL', 'heL', 'hkL', 'hips', 1], ['hfR', 'heR', 'hkR', 'hips', 1]]) { const U = sk[B[u]], W = sk[B[lw]], F = sk[B[f]]; this.legs.push({ u: B[u], l: B[lw], f: B[f], par, knee, off: U.pos, a: hypot(W.pos[1], W.pos[2]), b: hypot(F.pos[1], F.pos[2]), au: atan2(W.pos[2], -W.pos[1]), al: atan2(F.pos[2], -F.pos[1]), ankle: F.abs[1], z0: F.abs[2] }); }
    this.hipsZ = sk[B.hips].abs[2]; this.t = {};
  }
  begin(p) { this.p = p; p.fill(0); return this; }
  set(b, x, y, z) { const k = b * 6; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; }
  off(b, x, y, z) { const k = b * 6; this.p[k + 3] = x; this.p[k + 4] = y; this.p[k + 5] = z; }
}
const rotY = (y, z, t) => y * cos(t) - z * sin(t), rotZ = (y, z, t) => y * sin(t) + z * cos(t);
const BT = { gore: [[0, 0, 0, 0, 0, 0, 0], [0.3, 0.55, 0.5, 0.16, -0.10, -0.12, 0.1], [0.5, -0.45, -0.35, -0.16, 0.03, 0.22, 0.35, 1], [0.66, -0.4, -0.3, -0.1, 0.02, 0.18, 0.3], [1, 0, 0, 0, 0, 0, 0]], bite: [[0, 0, 0, 0, 0, 0, 0], [0.24, -0.25, -0.15, -0.05, -0.05, -0.08, 0.6], [0.42, 0.25, 0.25, 0.08, -0.02, 0.2, 0.7, 1], [0.52, 0.2, 0.3, 0.06, -0.02, 0.18, 0.0], [1, 0, 0, 0, 0, 0, 0]], pounce: [[0, 0, 0, 0, 0, 0, 0], [0.25, 0.1, -0.1, 0.14, -0.2, -0.12, 0.2], [0.5, -0.3, 0.1, -0.35, 0.05, 0.25, 0.8, 1], [0.7, 0.2, 0.2, 0.1, -0.12, 0.1, 0.3], [1, 0, 0, 0, 0, 0, 0]], bellow: [[0, 0, 0, 0, 0, 0, 0], [0.25, 0.4, 0.35, 0.1, -0.06, 0, 0.1], [0.42, -0.75, -0.55, -0.2, 0.02, 0, 0.75], [0.8, -0.7, -0.5, -0.18, 0.02, 0, 0.7], [1, 0, 0, 0, 0, 0, 0]] };
const B7 = new Float64Array(8);
export function quad(rig, P, a, A, h) {
  rig.begin(P); const B = rig.B, D = A.look.def.hold || {}, l = A.look.l, v = a.v, m = a.move, t = a.time, run = sat((v - 1.5) / 1.2), S = strideFor(v), beta = mix(stanceFor(v), 0.34, run), H = rig.L.hip, ph = a.phase, tr = a.clip && BT[a.clip]; B7.fill(0); if (tr) key(tr, a.ct, B7);
  const br = 0.010 * sin(t * 1.8), flex = run * m * 0.20 * sin(TAU * ph + 0.4), bob = m * (0.012 + 0.03 * v * run) * cos((1 + (1 - run)) * TAU * ph), st = a.clip === 'stagger' ? env(a.ct, 0.2, 0.4) : 0;
  const hy = (bob - 0.02 * m + B7[3] - 0.05 * st + br) * l * 0.9, hz = B7[4] * l + a.hz * 0.1 * st * l, pit = -a.gz * 0.75 + run * m * 0.09 * sin(TAU * ph - 0.6) + B7[2] + (a.rush || 0) * 0.10;
  rig.off(B.hips, 0, hy, hz); rig.set(B.hips, pit - flex, 0.05 * m * lo2(ph) * (1 - run), a.hx * -0.16 * st + a.cx * 0.3); rig.set(B.spine, flex, a.cx * 0.35, 0); rig.set(B.chest, flex * 0.8, a.cx * 0.35, 0);
  const nod = m * 0.06 * sin((2 - run) * TAU * ph + 0.8); rig.set(B.neck, B7[1] + nod - pit * 0.4 - flex * 0.6 + (a.rush || 0) * 0.35, (1 - m) * (1 - a.guard) * 0.35 * sin(t * 0.5 + a.seed * 9) + a.cx, 0); rig.set(B.head, B7[0] - nod * 1.2 - pit * 0.4 + (a.rush || 0) * 0.25, (1 - m) * 0.15 * sin(t * 0.9), 0); if (B.jaw !== undefined) rig.set(B.jaw, 0.05 + 0.05 * sin(t * 3.1) + B7[5] + run * m * 0.12, 0, 0);
  for (let i = 1; i <= 3; i++) if (B['tl' + i] !== undefined) rig.set(B['tl' + i], 0.1 * sin(t * 2.2 - i) - run * m * 0.35 + (D.tail || 0), 0.28 * sin(t * 2.6 - i * 0.8), 0);
  // trunk in the sagittal plane, then four feet
  const aH = pit - flex, aS = aH + flex, aC = aS + flex * 0.8, Hp = [H + hy, rig.hipsZ + hz], rs = rig.rest[B.spine], rc = rig.rest[B.chest], Sy = Hp[0] + rotY(rs[1], rs[2], aH), Sz = Hp[1] + rotZ(rs[1], rs[2], aH), Cy = Sy + rotY(rc[1], rc[2], aS), Cz = Sz + rotZ(rc[1], rc[2], aS);
  for (let i = 0; i < 4; i++) {
    const G = rig.legs[i], fore = i < 2, off = fore ? mix(i ? 0.75 : 0.25, i ? 0.10 : 0, run) : mix(i === 3 ? 0.5 : 0, i === 3 ? 0.60 : 0.5, run), f = fr(ph + off), sb = S * beta * l; let fz, fy = 0, roll = 0;
    if (f < beta) { const q = f / beta; fz = sb * (0.5 - q); roll = q > 0.7 ? (q - 0.7) * 1.8 : 0; } else { const q = (f - beta) / (1 - beta), e = q - sin(TAU * q) * 0.1; fz = sb * (-0.5 + e); fy = sin(PI * q) * (0.07 + 0.07 * min(3, v)) * l; roll = 0.54 * (1 - q) + sin(PI * q) * 0.5; }
    fz = fz * m + G.z0; fy *= m; roll *= m; if (a.clip === 'pounce') { const q = env(a.ct, 0.45, 0.62); fz += (fore ? 0.35 : -0.3) * q * l; fy += 0.25 * q * l; }
    const py = fore ? Cy : Hp[0], pz = fore ? Cz : Hp[1], pa = fore ? aC : aH, ry = py + rotY(G.off[1], G.off[2], pa), rz = pz + rotZ(G.off[1], G.off[2], pa), g = max(-0.4 * l, min(0.4 * l, a.gz * fz)); let dy = fy + g + G.ankle - ry, dz = fz - rz, d = hypot(dy, dz); const mx = (G.a + G.b) * 0.995, mn = abs(G.a - G.b) * 1.05 + 0.02; const c = min(mx, max(mn, d)); dy *= c / d; dz *= c / d; d = c;
    const al = atan2(dz, -dy), be = acos(max(-1, min(1, (G.a * G.a + d * d - G.b * G.b) / (2 * G.a * d)))), u = al + G.knee * be, ky = -cos(u) * G.a, kz = sin(u) * G.a, w = atan2(dz - kz, -(dy - ky)), tu = -(u - G.au), tl = -(w - G.al); rig.set(G.u, tu - pa, 0, 0); rig.set(G.l, tl - tu, 0, 0); rig.set(G.f, -tl + roll, 0, 0);
  }
}
const lo2 = (p) => cos(TAU * p);
// sinks to the knees, rolls on its side
export function quadFall(rig, P, a, A, t) {
  rig.begin(P); const B = rig.B, H = rig.L.hip, k = ss(0, 0.35, t), r = ss(0.22, 0.72, t), s = A.kind === 'side' ? -1 : 1, st = ss(0.7, 1, t); rig.off(B.hips, s * 0.25 * r * H, -H * (0.42 * k + 0.24 * r), 0); rig.set(B.hips, 0.12 * k * (1 - r), 0, s * 1.5 * r); rig.set(B.spine, 0.1 * r, 0.1 * s * r, 0); rig.set(B.chest, 0.05, 0.12 * s * r, 0); rig.set(B.neck, 0.35 * k - 0.2 * st, 0.2 * s * r, 0); rig.set(B.head, 0.3 * k, 0, 0); if (B.jaw !== undefined) rig.set(B.jaw, 0.35 * st, 0, 0);
  for (let i = 0; i < 4; i++) { const G = rig.legs[i], q = k * (1 - 0.45 * st), v = i & 1 ? 0.12 : -0.1; rig.set(G.u, -(G.knee) * 0.75 * q + v * r, 0, 0); rig.set(G.l, G.knee * 1.35 * q, 0, 0); rig.set(G.f, 0.5 * q, 0, 0); }
  for (let i = 1; i <= 3; i++) if (B['tl' + i] !== undefined) rig.set(B['tl' + i], -0.2 * r, 0.1, 0);
}
export const quadPose = { move: quad, fall: quadFall };
// a winged body that dies keeps its wings half open
export const flyPose = { move: biped, fall(rig, P, a, A, t) { manFall(rig, P, A.kind, t, A.look.l); const B = rig.B, q = ss(0.2, 0.9, t); for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; rig.set(s ? B.wiR : B.wiL, 0, g * (0.2 + 0.5 * q), g * (0.7 - 0.75 * q)); rig.set(s ? B.woR : B.woL, 0, g * 0.2, g * (0.1 - 0.7 * q)); } } };
