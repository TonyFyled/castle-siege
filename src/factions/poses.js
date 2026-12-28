import { CLIPS, key, lower, feet, twoHand, shaftOf, cloak, ahead, AH, SW, O, lo, resetO, fall as manFall } from '@enemies/anim.js';
import { actAt, borrow, trunk, armOf, swingArm } from '@core/body.js';
import { gait4, stride4 } from '@core/quad.js';
import { ss } from '@enemies/mesh.js';
// ============================================================================
// HOW THE FOUR ARMIES MOVE. `biped` drives every two-legged body from a `hold` (how weapon, shield and hands are carried at rest, on the march
// and in the fight) and from action tracks. Tracks are written in the measures of a man and stretched to the arms and legs of the body that plays them.
//   hold: { R, L: {rest, walk, guard}: wrist x y z (chest space, metres of a man) + shaft direction, two: distance of the left hand along the shaft,
//           shd: {rest, walk, guard, wall, roof}: left wrist + facing + up, hunch, head, wide, crouch, sway, bounce, swing, breath, clips, extra(...) }
//   track: { R, L rows [t, x y z, dx dy dz], B rows [t, pitch, yaw, roll, dy, dz], two, jaw } — a row with one number more than its predecessor is struck, not eased
// `quad` drives four-legged beasts, `wings` anything that flies. a.air 0..1 lifts the legs off the ground.
// ============================================================================
const { sin, cos, PI, min, max, abs, sqrt, atan2, acos, hypot } = Math, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), env = (t, a, b) => ss(0, a, t) * (1 - ss(b, 1, t));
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
const AIMED = new Set(['thrust', 'jab', 'stab2']), TWO = new Set(['smash', 'sweep', 'gchop', 'gcleave', 'hammer', 'smite']);
const NEUTRAL = { rest: [-0.27, -0.3, 0.06, 0, 0, 1] }, NEUTRAL_L = { rest: [0.27, -0.3, 0.06, 0, 0, 1] }, ER = [-0.75, -0.75, -0.35], EL = [0.8, -0.72, -0.3];
const R7 = new Float64Array(8), L7 = new Float64Array(10), B5 = new Float64Array(8);
function hold(H, m, g, out) { const r = H.rest, w = H.walk || r, q = H.guard || r, k = g * (1 - m * 0.45); for (let i = 0; i < r.length; i++) out[i] = mix(mix(r[i], w[i], m), q[i], k); return out; }
export function biped(rig, P, a, A, h) {
  rig.begin(P); const D = A.look.def.hold, B = rig.B, L = rig.L, l = A.look.l, k = (L.ua + L.fa) / 0.54, t = a.time, m = a.move, g = a.guard, clip = a.clip, ct = a.ct, tr = clip ? (D.clips && D.clips[clip]) || TR[clip] : null, air = a.air || 0; resetO();
  const act = air > 0.3 || (D.clips && D.clips[clip]) ? null : actAt(clip, ct, CLIPS[clip] ? CLIPS[clip][1] : 0.5, a.vr), hands = act && act.hands && !D.two === !TWO.has(clip) && !D.aims; a.gait = D.gait || (l > 1.5 || (D.chest || 0) >= 2 ? 'big' : 'man');
  let sp = (D.hunch || 0) * (tr ? 0.5 : 1), cy = 0, cr = 0, jaw = 0.04 + 0.03 * sin(t * 1.7); const breathe = sin(t * (D.breath || 1.7)) * 0.012 * (D.chest || 1); O.fight = g * (1 - m) * (1 - air);
  if (act) { borrow(O, act, rig, l, m); if (tr && tr.jaw) jaw += tr.jaw * env(ct, 0.35, 0.75); }
  else if (tr) { key(tr.B, ct, B5); sp += B5[0]; cy = B5[1]; cr = B5[2]; O.hy = B5[3] * l; O.hz = B5[4] * l * (1 - m); O.ry = cy * 0.35; O.fight = 1 - air; if (tr.jaw) jaw += tr.jaw * env(ct, 0.35, 0.75); }
  if (clip === 'stagger' || clip === 'block') { const q = clip === 'block' ? env(ct, 0.2, 0.4) * 0.35 : ss(0, 0.16, ct) * (1 - ss(0.35, 1, ct)); sp += a.hz * 0.5 * q; cr += -a.hx * 0.42 * q; cy += a.hx * 0.4 * q; O.hx += a.hx * 0.1 * q * l; O.hz += a.hz * 0.12 * q * l; O.hy -= 0.07 * q * l; }
  if (clip === 'cheer') { sp -= 0.12 * env(ct, 0.2, 0.7); jaw += 0.4 * env(ct, 0.2, 0.7); }
  const sway = D.sway || 0, idle = (1 - m) * (1 - g); O.hy -= ((D.crouch || 0) + (D.crouchGuard || 0) * g) * l; O.rz += sway * 0.5 * sin(TAU * a.phase) * m + (D.shift || 0) * sin(t * 0.7) * idle; O.hx += (D.shift || 0) * 0.35 * sin(t * 0.7) * idle * l;
  if (air > 0.02) { const bob = sin(a.wing || 0); O.hy += bob * -0.05 * l * air; O.rx += air * (0.30 + 0.28 * min(2, a.v) * m); }
  lower(rig, a, l, L.hipX * (D.wide || 1.05), O, D.toes ?? 0.16); trunk(rig, O, act, m, sp + 0.03 * g, cy, cr + sway * 0.4 * sin(TAU * a.phase + 0.5) * m, breathe);
  const lookY = idle * (sin(t * 0.37 + a.seed * 9) * 0.5 + sin(t * 0.83) * 0.12) * (D.gaze ?? 1); rig.look((D.head || 0) + 0.02 + sp * 0.22 + lo.hd[0] + (act ? act[12] * 0.6 : 0) + (tr && tr.look ? tr.look * env(ct, 0.3, 0.8) : 0) - (D.aims ? a.aim * 0.5 * g : 0), lookY + lo.hd[1] + (act ? act[13] * 0.6 : 0) + (a.turnHead || 0), lo.hd[2]);
  if (air > 0.5) { for (let s = 0; s < 2; s++) { const q = sin((a.wing || 0) - 0.6 - s * 0.5) * 0.10, th = s ? B.thR : B.thL, sh = s ? B.shR : B.shL, ft = s ? B.ftR : B.ftL; rig.set(th, (s ? 0.12 : -0.28) + q - (tr ? 0.35 : 0), 0, s ? -0.07 : 0.07); rig.set(sh, (s ? 0.75 : 1.0) - q, 0, 0); rig.set(ft, 0.65, 0, 0); } }
  else feet(rig, a, l);
  const swing = D.swing ?? 1, dR = lo.aR, dL = lo.aL, kw = 0.5 * swing, SR = rig.S0[1], SL = rig.S0[0];
  // ---- right hand (and the shaft both hands share) ----
  const rTrack = hands || (tr && tr.R), free = !D.R; if (hands) { shaftOf(rig, act, R7); R7[0] = (R7[0] - SR[0]) / k - 0.205; R7[1] = (R7[1] - SR[1]) / k + 0.165; R7[2] = (R7[2] - SR[2]) / k; } else if (rTrack) { key(tr.R, ct, R7); if (act && AIMED.has(clip)) { ahead(rig, ct); for (let i = 0; i < 3; i++) R7[3 + i] = mix(R7[3 + i], AH[i], AH[3]); } } else { hold(D.R || NEUTRAL, m, g, R7); R7[0] += dR[0] * kw; R7[1] += dR[1] * kw + breathe; R7[2] += dR[2] * kw; R7[4] -= dR[1] * kw; R7[5] += dR[2] * kw; if (clip === 'cheer') { const q = env(ct, 0.2, 0.75); R7[0] = mix(R7[0], -0.34, q); R7[1] = mix(R7[1], 0.5 + 0.05 * sin(ct * 26), q); R7[2] = mix(R7[2], 0.1, q); R7[4] = mix(R7[4], 1, q); } }
  R7[0] = SR[0] + (R7[0] + 0.205) * k; R7[1] = SR[1] + (R7[1] - 0.165) * k; R7[2] = SR[2] + R7[2] * k;
  if (D.aims && (g > 0.05 || clip === 'xshoot')) aimShaft(rig, a, clip === 'xshoot' ? 1 - ss(0.3, 0.42, ct) * (1 - ss(0.82, 0.97, ct)) : g);
  const two = tr && tr.one ? 0 : D.two, eR = D.eR || ER; const q2 = D.free ? max(g, tr ? 1 : 0) : 1; if (two) { twoHand(rig, R7, two * k, eR[0], eR[1], eR[2], k); if (q2 < 1) offHand(rig, D, m, breathe, k, SL, q2); } else if (hands) armOf(rig, 1, act); else if ((free || D.loose === 1) && !rTrack && clip !== 'cheer') swingArm(rig, 1, m * (1 - g), (R7[0] - SR[0]) / k, (R7[1] - SR[1]) / k, (R7[2] - SR[2]) / k, eR[0], eR[1], eR[2], (D.wide || 1) > 1.2 ? 0.08 : 0); else { rig.arm(1, R7[0], R7[1], R7[2], eR[0], eR[1], eR[2]); rig.grip(1, R7[3], R7[4], R7[5]); }
  // ---- left hand ----
  if (!two) {
    if (D.shd) {
      hold(D.shd, m, max(g, tr ? 1 : 0), L7); for (let i = 0; i < 3; i++) L7[i] += dL[i] * kw; L7[3] += dL[0] * kw; const op = tr ? env(ct, 0.35, 0.62) : 0, bl = clip === 'block' ? env(ct, 0.15, 0.6) : 0; L7[0] += 0.12 * op; L7[2] -= 0.08 * op; L7[1] += 0.06 * bl; if (D.shd.wall && a.wall > 0.01) for (let i = 0; i < 9; i++) L7[i] = mix(L7[i], D.shd.wall[i], a.wall); if (D.shd.roof && a.roof > 0.01) for (let i = 0; i < 9; i++) L7[i] = mix(L7[i], D.shd.roof[i], a.roof);
      rig.arm(0, SL[0] + (L7[0] - 0.205) * k, SL[1] + (L7[1] - 0.165) * k, SL[2] + L7[2] * k, 0.9, -0.5, -0.2); rig.orient(B.shd, rig.Rf[0], L7[3] + 0.3 * op, L7[4], L7[5], L7[6], L7[7], L7[8]); const q = rig.Rf[0]; rig.orient(B.haL, q, q[0], q[3], q[6], q[1], q[4], q[7]);
    } else {
      const lt = tr && tr.L && !hands, f0 = !D.L || D.loose; if (lt) key(tr.L, ct, L7); else { hold(D.L || NEUTRAL_L, m, g, L7); L7[1] += breathe; if (!f0) { for (let i = 0; i < 3; i++) L7[i] += dL[i] * kw; L7[5] += dL[2] * kw; } if (clip === 'cheer') { const q = env(ct, 0.25, 0.7); L7[1] = mix(L7[1], 0.42, q); } }
      const e = D.eL || EL; if (f0 && !lt && clip !== 'cheer') swingArm(rig, 0, m * (1 - g), L7[0] - 0.205, L7[1] - 0.165, L7[2], e[0], e[1], e[2], (D.wide || 1) > 1.2 ? 0.08 : 0); else { rig.arm(0, SL[0] + (L7[0] - 0.205) * k, SL[1] + (L7[1] - 0.165) * k, SL[2] + L7[2] * k, e[0], e[1], e[2]); rig.grip(0, L7[3], L7[4], L7[5]); }
    }
  }
  if (B.jaw !== undefined) rig.set(B.jaw, jaw + (a.jaw || 0), 0, 0);
  if (B.belly !== undefined) rig.set(B.belly, 0.04 * sin(t * 1.7) + 0.06 * m * sin(2 * TAU * a.phase + 1), 0.05 * lo.c * m, 0);
  cloak(rig, a, lo.pit);
  if (B.wiL !== undefined) wings(rig, a, A, h); if (B.tl1 !== undefined) tail(rig, a);
  if (D.extra) D.extra(rig, P, a, A, h, k, l);
}
// a two-handed weapon carried in one hand: the left hand swings free and reaches for the shaft as the guard comes up
function offHand(rig, D, m, br, k, SL, q) { const f = rig.Rf[0], H = rig.hand[0], gx = H[0], gy = H[1], gz = H[2], e = D.eL || EL; hold(D.L || NEUTRAL_L, m, 0, L7); const x = SL[0] + (L7[0] - 0.205) * k, y = SL[1] + (L7[1] - 0.165 + lo.aL[1] + br) * k, z = SL[2] + (L7[2] + lo.aL[2]) * k, u = ss(0, 1, q); rig.arm(0, mix(x, gx, u), mix(y, gy, u), mix(z, gz, u), e[0], e[1], e[2]); rig.orient(rig.B.haL, f, mix(f[2], R7[3], u), mix(f[5], R7[4], u), mix(f[8], R7[5], u), f[1], f[4], f[7], rig.Rhand[0]); }
// turns the shaft in R7 toward the aim (pitch a.aim, straight ahead) whatever the chest is doing
function aimShaft(rig, a, q) { const R = rig.Rc, s = sin(a.aim * q), c = cos(a.aim * q); R7[3] = mix(R7[3], R[3] * s + R[6] * c, q); R7[4] = mix(R7[4], R[4] * s + R[7] * c, q); R7[5] = mix(R7[5], R[5] * s + R[8] * c, q); }
// a.air 0 folded on the back … 1 spread and beating; a.wing is the clock of the beat, a.glide holds them still
export function wings(rig, a, A, h) {
  const B = rig.B, o = a.air || 0, rate = mix(5.2, 8.5, sat(1 - a.v * 0.35)) * (1 - 0.8 * (a.glide || 0)); a.wing = (a.wing || 0) + h * rate * (A.ts ?? 1); const f = sin(a.wing), f2 = sin(a.wing - 0.95), gl = 1 - 0.75 * (a.glide || 0), show = a.clip === 'bellow' || a.clip === 'roar' ? env(a.ct, 0.3, 0.75) : 0, u = max(o, show * 0.85);
  for (let s = 0; s < 2; s++) { const g = s ? -1 : 1, i = s ? B.wiR : B.wiL, w = s ? B.woR : B.woL, rest = 0.03 * sin(a.time * 1.3 + s); rig.set(i, mix(0.1, -0.12 - 0.12 * f * o * gl, u), g * mix(1.12, 0.12 + 0.08 * f2 * o, u), g * mix(1.12 + rest, 0.22 + 0.62 * f * o * gl, u)); rig.set(w, 0, g * mix(-0.35, 0.16, u), g * mix(-1.85 + rest, -0.12 + 0.55 * f2 * o * gl, u)); if (B.wtL !== undefined) rig.set(s ? B.wtR : B.wtL, 0, g * mix(-0.3, 0.1, u), g * mix(-0.85, -0.05 + 0.45 * sin(a.wing - 1.7) * o * gl, u)); }
}
function tail(rig, a) { const B = rig.B, t = a.time, w = 0.16 + 0.1 * a.move; for (let i = 1; i <= 4; i++) { const b = B['tl' + i]; if (b === undefined) break; rig.set(b, 0.05 * sin(t * 1.3 - i * 0.6) + (a.air || 0) * 0.12 * (i < 2 ? 1 : -0.6), w * sin(t * 1.9 - i * 0.8) + a.cx * 0.6, 0); } }
export const bipedPose = { move: biped };

// ---- four legs ------------------------------------------------------------------------------------------------------
// bones: hips spine chest neck head jaw tl1.. + legs f/h (upper) e (lower) k (foot) with side L/R: ffL feL fkL (fore) hfL heL hkL (hind)
export class BeastRig {
  constructor(sk) {
    this.B = {}; sk.forEach((b, i) => (this.B[b.name] = i)); this.rest = sk.map((b) => b.pos); this.abs = sk.map((b) => b.abs); this.p = null; const B = this.B; this.L = { hip: sk[B.hips].abs[1] }; this.legs = [];
    for (const [u, lw, f, par, knee] of [['ffL', 'feL', 'fkL', 'chest', -1], ['ffR', 'feR', 'fkR', 'chest', -1], ['hfL', 'heL', 'hkL', 'hips', 1], ['hfR', 'heR', 'hkR', 'hips', 1]]) { const U = sk[B[u]], W = sk[B[lw]], F = sk[B[f]]; this.legs.push({ u: B[u], l: B[lw], f: B[f], par, knee, off: U.pos, a: hypot(W.pos[1], W.pos[2]), b: hypot(F.pos[1], F.pos[2]), au: atan2(W.pos[2], -W.pos[1]), al: atan2(F.pos[2], -F.pos[1]), ankle: F.abs[1], z0: F.abs[2] }); }
    this.hipsZ = sk[B.hips].abs[2]; this.t = {}; const H = this.L.hip; this.stride = (v) => stride4(v, H);
  }
  begin(p) { this.p = p; p.fill(0); return this; }
  set(b, x, y, z) { const k = b * 6; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; }
  off(b, x, y, z) { const k = b * 6; this.p[k + 3] = x; this.p[k + 4] = y; this.p[k + 5] = z; }
}
const rotY = (y, z, t) => y * cos(t) - z * sin(t), rotZ = (y, z, t) => y * sin(t) + z * cos(t);
const BT = { gore: [[0, 0, 0, 0, 0, 0, 0], [0.3, 0.55, 0.5, 0.16, -0.10, -0.12, 0.1], [0.5, -0.45, -0.35, -0.16, 0.03, 0.22, 0.35, 1], [0.66, -0.4, -0.3, -0.1, 0.02, 0.18, 0.3], [1, 0, 0, 0, 0, 0, 0]], bite: [[0, 0, 0, 0, 0, 0, 0], [0.24, -0.25, -0.15, -0.05, -0.05, -0.08, 0.6], [0.42, 0.25, 0.25, 0.08, -0.02, 0.2, 0.7, 1], [0.52, 0.2, 0.3, 0.06, -0.02, 0.18, 0.0], [1, 0, 0, 0, 0, 0, 0]], pounce: [[0, 0, 0, 0, 0, 0, 0], [0.25, 0.1, -0.1, 0.14, -0.2, -0.12, 0.2], [0.5, -0.3, 0.1, -0.35, 0.05, 0.25, 0.8, 1], [0.7, 0.2, 0.2, 0.1, -0.12, 0.1, 0.3], [1, 0, 0, 0, 0, 0, 0]], bellow: [[0, 0, 0, 0, 0, 0, 0], [0.25, 0.4, 0.35, 0.1, -0.06, 0, 0.1], [0.42, -0.75, -0.55, -0.2, 0.02, 0, 0.75], [0.8, -0.7, -0.5, -0.18, 0.02, 0, 0.7], [1, 0, 0, 0, 0, 0, 0]] };
const B7 = new Float64Array(8);
// def.gait: 'horse' for heavy beasts, 'fox' for hounds. The recorded gait gives trunk, neck and feet; blows are laid over it
export function quad(rig, P, a, A, h) {
  rig.begin(P); const B = rig.B, D = A.look.def.hold || {}, l = A.look.l, m = a.move, t = a.time, H = rig.L.hip, tr = a.clip && BT[a.clip], fox = A.look.def.gait === 'fox', Q = gait4(a, fox ? 'fox' : 'horse', H, stride4(a.v, H), h); B7.fill(0); if (tr) key(tr, a.ct, B7);
  const br = 0.010 * sin(t * 1.8), st = a.clip === 'stagger' ? env(a.ct, 0.2, 0.4) : 0, still = 1 - m, shift = still * (1 - (a.guard || 0)) * Math.tanh(2.2 * sin(t * 0.31 + a.seed * 9)), bk = fox ? 0.62 : 1;
  // hips and withers as recorded, the back bends between them
  let hy = (B7[3] - 0.05 * st + br - 0.015 * m) * l * 0.9 + Q.hy * bk; const hz = B7[4] * l + a.hz * 0.1 * st * l, slope = -Math.atan(a.gz) * 0.85, rise = clampA((Q.hy - Q.cy) * bk / 0.85, 0.5), pit = slope + rise + B7[2] + (a.rush || 0) * 0.10, hipP = pit + Q.hp * 0.7, chP = pit + Q.cp * 0.6;
  // the hips never rise higher than the standing hind legs reach
  for (let i = 2; i < 4; i++) if (m < 0.3 || Q.leg[i].c > 0.5) { const G = rig.legs[i], fz = G.z0 + Q.leg[i].z, dz = fz - (rig.hipsZ + hz + rotZ(G.off[1], G.off[2], hipP)), R = (G.a + G.b) * 0.985; hy = min(hy, a.gz * fz + G.ankle + sqrt(max(0.05, R * R - dz * dz)) - rotY(G.off[1], G.off[2], hipP) - H); }
  rig.off(B.hips, 0.02 * shift * l, hy, hz); rig.set(B.hips, hipP, (Q.hw * 0.7) + 0.04 * shift, a.hx * -0.16 * st + a.cx * 0.3 + Q.hr + 0.02 * shift); const mid = (pit - hipP); rig.set(B.spine, mid, a.cx * 0.35 + (Q.cw - Q.hw) * 0.35, -0.02 * shift); rig.set(B.chest, chP - pit, a.cx * 0.35 + (Q.cw - Q.hw) * 0.35, 0);
  const nk = Q.np * 0.8 - chP * 0.75 + slope * 0.4; rig.set(B.neck, B7[1] + nk + (a.rush || 0) * 0.35 + 0.02 * sin(t * 1.8 + 0.6), still * (1 - a.guard) * 0.35 * sin(t * 0.5 + a.seed * 9) + a.cx, 0); rig.set(B.head, B7[0] + clampA((Q.dp - Q.np) * 0.7 - (nk + chP) * 0.35, 0.5) + (a.rush || 0) * 0.25, still * 0.15 * sin(t * 0.9), 0); if (B.jaw !== undefined) rig.set(B.jaw, 0.05 + 0.05 * sin(t * 3.1) + B7[5] + Q.run * m * 0.12 * (1 + sin(TAU * a.phase)), 0, 0);
  for (let i = 1; i <= 3; i++) if (B['tl' + i] !== undefined) rig.set(B['tl' + i], 0.1 * sin(t * 2.2 - i) - Q.run * m * 0.30 + (Q.t2 * 0.10 * m) + 0.10 * m * sin(TAU * a.phase - i * 0.8) + (D.tail || 0), 0.28 * sin(t * 2.6 - i * 0.8) * (1 - 0.5 * m) + a.cx * 0.5, 0);
  // trunk in the sagittal plane, then four feet
  const aH = hipP, aS = pit, aC = chP, Hp0 = H + hy, Hp1 = rig.hipsZ + hz, rs = rig.rest[B.spine], rc = rig.rest[B.chest], Sy = Hp0 + rotY(rs[1], rs[2], aH), Sz = Hp1 + rotZ(rs[1], rs[2], aH), Cy = Sy + rotY(rc[1], rc[2], aS), Cz = Sz + rotZ(rc[1], rc[2], aS);
  for (let i = 0; i < 4; i++) {
    const G = rig.legs[i], fore = i < 2, L = Q.leg[i]; let roll = max(-0.5, min(1.3, L.p)), fz = G.z0 + L.z - 0.10 * (1 - cos(roll)) * l, fy = L.y + 0.10 * max(0, sin(roll)) * l; if (a.clip === 'pounce') { const q = ss(0.34, 0.47, a.ct) * (1 - ss(0.55, 0.68, a.ct)); fz += (fore ? 0.35 : -0.3) * q * l; fy += 0.25 * q * l; }
    const py = fore ? Cy : Hp0, pz = fore ? Cz : Hp1, pa = fore ? aC : aH, ry = py + rotY(G.off[1], G.off[2], pa), rz = pz + rotZ(G.off[1], G.off[2], pa), g = max(-0.4 * l, min(0.4 * l, a.gz * fz)); let dy = fy + g + G.ankle - ry, dz = fz - rz, d = hypot(dy, dz); const mx = (G.a + G.b) * 0.995, mn = abs(G.a - G.b) * 1.05 + 0.02 + 0.30 * min(G.a, G.b); const c = min(mx, max(mn, d)); dy *= c / d; dz *= c / d; d = c;
    const al = atan2(dz, -dy), be = acos(max(-1, min(1, (G.a * G.a + d * d - G.b * G.b) / (2 * G.a * d)))), u = al + G.knee * be, ky = -cos(u) * G.a, kz = sin(u) * G.a, w = atan2(dz - kz, -(dy - ky)), tu = -(u - G.au), tl = -(w - G.al); rig.set(G.u, tu - pa, 0, 0); rig.set(G.l, tl - tu, 0, 0); rig.set(G.f, -tl + roll, 0, 0);
  }
}
const clampA = (x, k) => (x < -k ? -k : x > k ? k : x);
// sinks to the knees, rolls on its side
export function quadFall(rig, P, a, A, t) {
  rig.begin(P); const B = rig.B, H = rig.L.hip, k = ss(0, 0.35, t), r = ss(0.22, 0.72, t), s = A.kind === 'side' ? -1 : 1, st = ss(0.7, 1, t); rig.off(B.hips, s * 0.25 * r * H, -H * (0.42 * k + 0.24 * r), 0); rig.set(B.hips, 0.12 * k * (1 - r), 0, s * 1.5 * r); rig.set(B.spine, 0.1 * r, 0.1 * s * r, 0); rig.set(B.chest, 0.05, 0.12 * s * r, 0); rig.set(B.neck, 0.35 * k - 0.2 * st, 0.2 * s * r, 0); rig.set(B.head, 0.3 * k, 0, 0); if (B.jaw !== undefined) rig.set(B.jaw, 0.35 * st, 0, 0);
  for (let i = 0; i < 4; i++) { const G = rig.legs[i], q = k * (1 - 0.45 * st), v = i & 1 ? 0.12 : -0.1; rig.set(G.u, -(G.knee) * 0.75 * q + v * r, 0, 0); rig.set(G.l, G.knee * 1.35 * q, 0, 0); rig.set(G.f, 0.5 * q, 0, 0); }
  for (let i = 1; i <= 3; i++) if (B['tl' + i] !== undefined) rig.set(B['tl' + i], -0.2 * r, 0.1, 0);
}
export const quadPose = { move: quad, fall: quadFall };
// a winged body that dies keeps its wings half open
export const flyPose = { move: biped, fall(rig, P, a, A, t) { manFall(rig, P, A.kind, t, A.look.l, a.seed); const B = rig.B, q = ss(0.2, 0.9, t); for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; rig.set(s ? B.wiR : B.wiL, 0, g * (0.2 + 0.5 * q), g * (0.7 - 0.75 * q)); rig.set(s ? B.woR : B.woL, 0, g * 0.2, g * (0.1 - 0.7 * q)); } } };
