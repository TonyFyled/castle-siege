import { ss } from '@enemies/mesh.js';
import { STRING_Z } from '@enemies/soldiers.js';
import { strideFor, stanceFor } from '@enemies/anim.js';
import { XBOW } from './models.js';
// ============================================================================
// How the garrison moves. pose(rig, P, a, style) fills a pose from an animation state (see src/enemies/anim.js for the fields shared with the attackers):
//   style 'sword' | 'spear' | 'bow' | 'xbow' | 'tool' | 'ride'
//   a.wall 0..1 shields locked        a.brace 0..1 spears levelled       a.load 0..1 crossbow spanned        a.kneel 0..1 front rank on one knee
//   a.clip / a.ct one-shot action and its normalised time (CLIPS: [seconds, moment of effect])
// ============================================================================
const TAU = Math.PI * 2, { sin, cos, PI, min, max, sqrt, exp, abs } = Math, mix = (a, b, t) => a + (b - a) * t, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), fr = (x) => x - Math.floor(x);
export const CLIPS = { chop: [0.95, 0.5], slash: [0.95, 0.5], thrust: [0.85, 0.48], bash: [0.8, 0.46], jab: [0.95, 0.47], over: [1.0, 0.48], shoot: [1.9, 0.74], loose: [0.55, 0.12], span: [2.9, 0.92], hammer: [1.0, 0.55], smite: [1.05, 0.52], stagger: [0.55, 1], block: [0.42, 1], cheer: [1.4, 1], hail: [1.1, 1], mowL: [0.95, 0.5], mowR: [0.95, 0.5] };
const K = new Float64Array(16);
function key(tr, t, out = K) { let i = 0; const n = tr.length; while (i < n - 2 && t >= tr[i + 1][0]) i++; const a = tr[i], b = tr[i + 1], q = sat((t - a[0]) / (b[0] - a[0])), e = q * q * (3 - 2 * q); for (let k = 1; k < a.length; k++) out[k - 1] = a[k] + (b[k] - a[k]) * e; return out; }

// ---- legs ----------------------------------------------------------------------------------------------------------
const foot = { x: 0, y: 0, z: 0, p: 0 }, F = [{ x: 0, y: 0, z: 0, p: 0 }, { x: 0, y: 0, z: 0, p: 0 }], lo = { run: 0, c: 1, s: 0 };
function gaitFoot(f, v, S, beta) {
  const run = sat((v - 1.5) / 1.3), sb = S * beta, front = sb * mix(0.44, 0.5, run), rear = front - sb; let z, p, y = 0;
  if (f < beta) { const q = f / beta; z = front - sb * q; p = q < 0.14 ? -0.3 * (1 - q / 0.14) * mix(1, 0.3, run) : q > 0.6 ? 0.8 * ss(0.6, 1, q) : 0; }
  else { const q = (f - beta) / (1 - beta), e = q - sin(TAU * q) * 0.1; z = mix(rear, front, e); p = q < 0.45 ? mix(0.8, 0.55, q / 0.45) : mix(0.55, -0.3 * mix(1, 0.3, run), ss(0.45, 1, q)); y = (0.055 + 0.075 * min(v, 3)) * sin(PI * q) * (1 - 0.25 * q); }
  foot.z = z; foot.p = p; foot.y = y;
}
function ankle(rig, s, x, z, y, p, yaw, a) {
  const A = rig.L.ankle, B = 0.125, H = 0.06; let ay, az; if (p >= 0) { ay = A * cos(p) + B * sin(p); az = z + B + A * sin(p) - B * cos(p); } else { ay = A * cos(p) - H * sin(p); az = z - H + A * sin(p) + H * cos(p); }
  const g = max(-0.35, min(0.35, a.gx * x + a.gz * z)); rig.leg(s, x, ay + y + g, az, p - Math.atan(a.gz) * (p === 0 ? 1 : 0.5), yaw);
}
const O = { hx: 0, hy: 0, hz: 0, rx: 0, ry: 0, rz: 0, fight: 0, X: 0, Y: 0, Z: 0, RX: 0, RY: 0, RZ: 0 };
const resetO = () => { O.hx = O.hy = O.hz = O.rx = O.ry = O.rz = O.fight = 0; };
function lower(rig, a, w, o) { // w = half stance width. Fills o.X..RZ (pelvis) and F (soles); marching backwards simply runs the phase backwards
  const v = a.v, m = a.move, S = strideFor(v), beta = stanceFor(v), run = sat((v - 1.5) / 1.3), ph = a.phase, t = a.time, kn = a.kneel * (1 - m); lo.run = run; lo.c = cos(TAU * ph); lo.s = sin(TAU * ph);
  const A = 0.014 + 0.012 * v, shift = mix(0, beta * 0.5, run); let hy = mix(sin(t * 1.35) * 0.005 - 0.012 - 0.035 * o.fight, -0.016 - 0.024 * v - A * cos(2 * TAU * (ph - shift)), m) + o.hy - 0.40 * kn;
  const hx = mix(sin(t * 0.41 + a.seed * 7) * 0.018 * (1 - o.fight), 0.026 * cos(TAU * (ph - 0.3)) * (1 - 0.5 * run), m) + o.hx, hz = mix(0, 0.015 * v, m) + o.hz;
  const ry = mix(o.ry, -0.13 * lo.c * min(1, v) + o.ry * 0.3, m), rz = mix(o.rz - hx * 0.8, 0.05 * sin(TAU * (ph - 0.05)) + o.rz, m), rx = mix(o.rx, 0.05 + 0.05 * v + o.rx * 0.4, m);
  for (let s = 0; s < 2; s++) { const f = F[s], sg = s ? -1 : 1; gaitFoot(fr(ph + s * 0.5), v, S, beta); const ix = sg * (w + 0.035 * o.fight), iz = (s ? -0.17 : 0.17) * o.fight + (s ? -0.02 - 0.32 * kn : 0.03 + 0.18 * kn); f.x = mix(ix, sg * w * mix(0.92, 0.62, run), m); f.z = mix(iz, foot.z, m); f.y = foot.y * m; f.p = mix(s ? 1.05 * kn : 0, foot.p, m); }
  const mx = (rig.L.th + rig.L.sh) * 0.985, H0 = rig.L.hip + rig.L.hipDY; for (let s = 0; s < 2; s++) { const f = F[s]; if (f.y > 0.02) continue; const p = f.p, az = p > 0 ? f.z + 0.125 * (1 - cos(p)) + rig.L.ankle * sin(p) : f.z, ay = p > 0 ? rig.L.ankle * cos(p) + 0.125 * sin(p) : rig.L.ankle, dz = az - hz, g = a.gx * f.x + a.gz * f.z, r2 = mx * mx - dz * dz; if (r2 > 0) hy = min(hy, ay + g + sqrt(r2) - H0); }
  o.X = hx; o.Y = hy; o.Z = hz; o.RX = rx; o.RY = ry; o.RZ = rz;
}
const feet = (rig, a, yaw = 0.16) => { for (let s = 0; s < 2; s++) { const f = F[s]; ankle(rig, s, f.x, f.z, f.y, f.p, (s ? -yaw : yaw) * (1 - a.move * 0.7), a); } };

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

export function pose(rig, P, a, style) {
  rig.begin(P); const B = rig.B, ride = style === 'ride', clip = a.clip, ct = a.ct, t = a.time, m = ride ? 0 : a.move, w = rig.L.hipX * 1.05, tr = SW[clip], g = a.guard, wall = a.wall, br = a.brace; resetO();
  let sp = 0, cy = 0, cr = 0; O.fight = max(g, wall, br) * (1 - m); const breathe = sin(t * 1.7) * 0.012;
  if (tr) { key(tr.B, ct, B5); const k = 1 - 0.45 * wall; sp = B5[0]; cy = B5[1] * k; cr = B5[2]; O.hy = B5[3]; O.hz = B5[4] * (1 - m) * k; O.ry = cy * 0.35; O.fight = 1; }
  O.hy -= (0.055 * wall + 0.07 * br) * (1 - m * 0.5); sp += 0.07 * wall + 0.06 * br; if (style === 'spear' && !tr) cy += -0.30 * max(br, g * 0.6) * (1 - m * 0.6); if (style === 'sword' && !tr) cy += -0.16 * wall;
  let k = 0; if (clip === 'stagger' || clip === 'block') { k = clip === 'block' ? env(ct, 0.2, 0.4) * 0.35 : ss(0, 0.16, ct) * (1 - ss(0.35, 1, ct)); sp += a.hz * 0.55 * k; cr += -a.hx * 0.45 * k; cy += a.hx * 0.4 * k; O.hx += a.hx * 0.1 * k; O.hz += a.hz * 0.12 * k; O.hy -= 0.07 * k; }
  if (style === 'bow' && clip === 'shoot') { const q = ss(0, 0.2, ct) * (1 - ss(0.88, 1, ct)); O.ry = -0.55 * q; cy = -0.72 * q; O.fight = q * (1 - a.kneel); sp = -0.02 * q; }
  const aimX = style === 'xbow' ? (clip === 'loose' ? 1 : clip === 'span' ? 0 : g) * (1 - m) : 0; if (aimX > 0) { cy -= 0.42 * aimX; O.ry -= 0.30 * aimX; if (clip === 'loose') sp -= 0.10 * env(ct, 0.14, 0.3); }
  let bend = 0; if (clip === 'span') { bend = ss(0.04, 0.2, ct) * (1 - ss(0.62, 0.8, ct)); const pull = ss(0.30, 0.46, ct) * (1 - ss(0.5, 0.6, ct)); sp += 0.95 * bend - 0.42 * pull; O.hy -= 0.16 * bend - 0.07 * pull; O.hz -= 0.12 * bend; }
  const hail = clip === 'cheer' || clip === 'hail' ? env(ct, 0.2, 0.72) : 0; sp -= 0.12 * hail;
  if (ride) saddle(rig, a, sp, cy, cr, breathe); else {
    lower(rig, a, w, O);
    const lean = m * (0.03 + 0.055 * a.v + 0.05 * lo.run) + 0.03 * g, twist = m * (0.1 + 0.05 * a.v) * lo.c * (style === 'xbow' || style === 'tool' ? 0.7 : 1);
    rig.body(O.X, O.Y, O.Z, O.RX, O.RY, O.RZ, (sp + lean) * 0.5 + breathe * 0.5, cy * 0.4 + twist * 0.7, cr * 0.5 - O.RZ * 0.6, (sp + lean) * 0.5 + breathe, cy * 0.6 + twist * 0.9, cr * 0.5 - O.RZ * 0.5);
    feet(rig, a); a.tw = twist;
  }
  const idle = (1 - m) * (1 - max(g, wall, br)), lookY = idle * (sin(t * 0.37 + a.seed * 9) * 0.5 + sin(t * 0.83) * 0.12), al = max(aimX, style === 'bow' && clip === 'shoot' ? 1 : style === 'bow' ? g * 0.6 : 0); rig.look(0.02 + sp * 0.25 - a.aim * 0.45 * al + 0.5 * bend + 0.05 * wall - 0.25 * hail, lookY, 0.10 * aimX);
  const sw = m * lo.c, sw2 = m * cos(2 * TAU * a.phase + 0.8);
  if (style === 'sword' || ride) {
    let px, py, pz, bx, by, bz; const cg = ride ? 0 : ss(1.9, 2.5, a.v) * m;
    if (tr) { key(tr.R, ct, R7); px = R7[0]; py = R7[1]; pz = R7[2]; bx = R7[3]; by = R7[4]; bz = R7[5]; if (wall > 0.01 && clip === 'thrust') py += 0.12 * wall; }
    else if (ride && a.lance) { px = mix(-0.29, -0.24, br); py = mix(-0.22, -0.10, br); pz = mix(0.12, 0.10, br); bx = 0.06 * br; by = mix(1, 0.05, br); bz = mix(0.12, 1, br); }
    else { const h = max(g, cg, wall); px = mix(-0.27, -0.31, h); py = mix(-0.30, -0.05, h) + sw2 * 0.012 + breathe * 0.6; pz = mix(0.10, 0.24, h) + sw * 0.07 * (1 + cg); bx = mix(0.04, 0.12, h); by = mix(-0.62, 0.92, h); bz = mix(0.62, 0.30, h) - sw * 0.1; if (wall > 0.01) { px = mix(px, -0.30, wall); py = mix(py, 0.16, wall); pz = mix(pz, 0.10, wall); bx = mix(bx, 0.10, wall); by = mix(by, 0.14, wall); bz = mix(bz, 1, wall); } }
    if (hail > 0) { px = mix(px, -0.32, hail); py = mix(py, 0.52 + 0.05 * sin(ct * 26), hail); pz = mix(pz, 0.12, hail); bx = mix(bx, -0.1, hail); by = mix(by, 1, hail); bz = mix(bz, 0.15, hail); }
    rig.arm(1, px, py, pz, -0.75, -0.75, -0.35); rig.grip(1, bx, by, bz); if (ride) reins(rig, a, tr ? env(ct, 0.35, 0.62) : 0); else guardArm(rig, a, tr, clip, ct, sw, sw2, cg);
  } else if (style === 'spear') {
    if (tr) key(tr.R, ct, R7); else {
      const h = max(g, br), c = m * (1 - h); R7[0] = mix(-0.33, -0.25, c); R7[1] = mix(-0.25, -0.03, c) + breathe * 0.4 + sw2 * 0.012; R7[2] = mix(0.19, 0.21, c) + sw * 0.02; R7[3] = mix(0.02, 0.06, c); R7[4] = mix(1, 0.86, c); R7[5] = mix(0.05, -0.55, c);
      if (h > 0.001) { const bx = -0.30, by = mix(-0.20, -0.17, br) + sw2 * 0.01, bz = 0.06 + sw * 0.03; R7[0] = mix(R7[0], bx, h); R7[1] = mix(R7[1], by + 0.12 * sin(h * PI), h); R7[2] = mix(R7[2], bz, h); R7[3] = mix(R7[3], 0.12, h); R7[4] = mix(R7[4], mix(0.16, 0.10, br), h); R7[5] = mix(R7[5], 1, h); }
    }
    if (tr && br > 0.01) R7[1] += 0.05 * br;
    if (hail > 0) { R7[0] = mix(R7[0], -0.34, hail); R7[1] = mix(R7[1], 0.22 + 0.08 * sin(ct * 26), hail); R7[2] = mix(R7[2], 0.16, hail); R7[3] = mix(R7[3], 0, hail); R7[4] = mix(R7[4], 1, hail); R7[5] = mix(R7[5], 0.05, hail); }
    rig.arm(1, R7[0], R7[1], R7[2], -0.8, -0.55, -0.45); const l = sqrt(R7[3] ** 2 + R7[4] ** 2 + R7[5] ** 2); // the shaft keeps its line in the world while the trunk turns under it
    const cyaw = (cy + (a.tw || 0)) * max(g, br, tr ? 1 : 0), c = cos(-cyaw), s = sin(-cyaw), zx = R7[3] * c + R7[5] * s, zz = -R7[3] * s + R7[5] * c; rig.grip(1, zx / l, R7[4] / l + sp * 0.8 * (zz / l), zz / l); guardArm(rig, a, tr, clip, ct, sw, sw2, 0);
  } else if (style === 'bow') bowArms(rig, a, clip === 'shoot' ? ct : -1, sw, breathe, hail, ct); else if (style === 'xbow') xbowArms(rig, a, clip, ct, sw, breathe, aimX, bend, hail); else toolArms(rig, a, tr, clip, ct, sw, sw2, breathe, hail);
  // loose cloth and the apron
  const pit = sp + O.RX + m * 0.05 * a.v; if (ride) { rig.set(B.cl1, max(-0.02, 0.10 + 0.13 * min(4, a.v) - sp * 0.5 + 0.06 * sin(TAU * a.phase * 2)), 0, 0.02 * sin(t * 1.1) + a.cx * 0.5); rig.set(B.cl2, 0.10 + 0.17 * min(4, a.v) + 0.10 * sin(TAU * a.phase * 2 - 0.8), 0, a.cx); }
  else { const bnc = m * 0.05 * sin(2 * TAU * a.phase + 1.1); rig.set(B.cl1, max(-0.02, 0.05 + 0.10 * a.v * m - pit * 0.55 + bnc + a.cz * 0.5), -(a.tw || 0) * 0.6, 0.02 * sin(t * 1.1) + a.cx * 0.5); rig.set(B.cl2, max(-0.02, 0.03 + 0.09 * a.v * m + bnc * 1.4 + 0.02 * sin(t * 1.9) + a.cz), 0, a.cx + m * 0.05 * lo.s); }
  if (B.apr !== undefined) { const l = P[B.thL * 6], r = P[B.thR * 6], f = min(0, l, r); rig.set(B.apr, f * 0.22 - 0.02 - O.RX * 0.5, 0, 0); rig.set(B.ap2, f * 0.62 + 0.03 * sin(t * 2.1) * m, 0, 0.06 * (l - r)); }
}
// the shield arm: carried at the side, ready, locked in the wall, or driven into somebody's face
function guardArm(rig, a, tr, clip, ct, sw, sw2, cg) {
  const B = rig.B, h = max(a.guard, 0.55 * cg, tr ? 1 : 0, a.brace), wl = a.wall, bl = clip === 'block' ? env(ct, 0.15, 0.6) : 0, op = tr ? env(ct, 0.35, 0.62) * (1 - 0.8 * max(wl, a.brace)) : 0; let x = mix(0.20, 0.12, h) + 0.16 * op, y = mix(-0.235, -0.13, h) + sw2 * 0.01 + 0.12 * bl, z = mix(0.22, 0.36, h) - sw * 0.05 + 0.05 * bl - 0.12 * op, nx = mix(0.8, 0.22, h) + 0.5 * op, ny = 0.06 - 0.05 * bl, nz = mix(0.55, 1, h);
  if (wl > 0.001) { x = mix(x, 0.10, wl); y = mix(y, 0.06 * bl, wl); z = mix(z, 0.42, wl); nx = mix(nx, 0.22, wl); ny = mix(ny, 0.05, wl); }
  if (clip === 'bash') { key(SW.bash.L, ct, L3); x = L3[0]; y = L3[1]; z = L3[2]; nx = 0.25 * (1 - env(ct, 0.4, 0.6)) + 0.45 * env(ct, 0.4, 0.6); ny = 0; nz = 1; }
  rig.arm(0, x, y, z, 0.9, -0.5, -0.2); rig.orient(B.shd, rig.Rf[0], nx, ny, nz, mix(0.1, 0, h), 1, -0.08); const q = rig.Rf[0]; rig.orient(B.haL, q, q[0], q[3], q[6], q[1], q[4], q[7]);
}
function twoHand(rig, r, s, ex, ey, ez) { // r = right wrist and shaft direction, s = where the left hand holds, measured along the shaft
  rig.arm(1, r[0], r[1], r[2], ex, ey, ez); rig.grip(1, r[3], r[4], r[5]); const H = rig.Rhand[1], h = rig.hand[1], n = Math.hypot(r[3], r[4], r[5]) || 1, S = rig.rest[rig.B.uaL];
  for (let i = 0; i < 3; i++) G2[i] = h[i] - H[1 + i * 3] * 0.08 + (r[3 + i] / n) * s; const dx = G2[0] - S[0], dy = G2[1] - S[1], dz = G2[2] - S[2], q = 0.075 / (Math.hypot(dx, dy, dz) || 1); rig.arm(0, G2[0] - dx * q, G2[1] - dy * q, G2[2] - dz * q, -ex, ey, ez); rig.grip(0, r[3], r[4], r[5]);
}
function toolArms(rig, a, tr, clip, ct, sw, sw2, br, hail) { // sledge: over the shoulder on the march, head down beside the boot at rest
  const h = a.guard, m = a.move; if (tr) { key(tr.R, ct, R7); twoHand(rig, R7, 0.2 * env(ct, 0.12, 0.85) + 0.03, -0.7, -0.8, -0.2); return; }
  R7[0] = mix(mix(-0.29, -0.24, m), T0[0], h); R7[1] = mix(mix(-0.36, -0.03, m), T0[1], h) + sw2 * 0.012 + br * 0.5; R7[2] = mix(mix(0.06, 0.21, m), T0[2], h); R7[3] = mix(mix(-0.05, 0.02, m), T0[3], h); R7[4] = mix(mix(-0.75, 0.62, m), T0[4], h); R7[5] = mix(mix(0.60, -0.72, m), T0[5], h);
  if (hail > 0) { R7[0] = mix(R7[0], -0.32, hail); R7[1] = mix(R7[1], 0.48 + 0.05 * sin(ct * 26), hail); R7[2] = mix(R7[2], 0.1, hail); R7[3] = mix(R7[3], 0, hail); R7[4] = mix(R7[4], 1, hail); R7[5] = mix(R7[5], 0.1, hail); }
  if (h > 0.5) { twoHand(rig, R7, 0.24, -0.7, -0.8, -0.2); return; }
  rig.arm(1, R7[0], R7[1], R7[2], -0.75, -0.75, -0.35); rig.grip(1, R7[3], R7[4], R7[5]); const B = rig.B; rig.arm(0, 0.255, -0.335 + br * 0.5, 0.07 - sw * 0.17, 0.75, -0.7, -0.6); const f = rig.Rf[0]; rig.orient(B.haL, f, f[2], f[5], f[8], f[1], f[4], f[7]);
}
// crossbow. The butt rests in the shoulder when aiming; to span it he puts a foot in the stirrup, bends down and stands up with the string
function xbowArms(rig, a, clip, ct, sw, br, aim, bend, hail) {
  const B = rig.B, R = rig.Rc, span = clip === 'span', e = a.aim * aim, sy = sin(e), c = cos(e);
  D3[0] = R[3] * sy + R[6] * c; D3[1] = R[4] * sy + R[7] * c; D3[2] = R[5] * sy + R[8] * c; U3[0] = R[3] * c - R[6] * sy; U3[1] = R[4] * c - R[7] * sy; U3[2] = R[5] * c - R[8] * sy;
  const rec = clip === 'loose' ? env(ct, 0.16, 0.3) * 0.05 : 0, lay = span ? env(sat((ct - 0.6) / 0.36), 0.3, 0.75) : 0; let px = mix(-0.15, -0.13 - D3[0] * rec, aim), py = mix(-0.23 + br * 0.5, 0.075 + 0.02 * rec, aim), pz = mix(0.23 + sw * 0.02, 0.30 - rec, aim);
  let dx = mix(0.62, D3[0], aim), dy = mix(0.18 + sw * 0.03, D3[1], aim), dz = mix(0.72, D3[2], aim), ux = mix(-0.25, U3[0], aim), uy = mix(0.95, U3[1], aim), uz = mix(-0.05, U3[2], aim);
  if (bend > 0) { px = mix(px, -0.07, bend); py = mix(py, -0.10, bend); pz = mix(pz, 0.42, bend); dx = mix(dx, R[6] * 0.12 - R[3], bend); dy = mix(dy, R[7] * 0.12 - R[4], bend); dz = mix(dz, R[8] * 0.12 - R[5], bend); ux = mix(ux, R[6], bend); uy = mix(uy, R[7], bend); uz = mix(uz, R[8], bend); }
  if (hail > 0) { px = mix(px, -0.26, hail); py = mix(py, 0.40 + 0.05 * sin(ct * 26), hail); pz = mix(pz, 0.18, hail); dx = mix(dx, 0.7, hail); dy = mix(dy, 0.6, hail); dz = mix(dz, 0.2, hail); }
  rig.arm(1, px, py, pz, -0.85, -0.7, -0.35); rig.grip(1, dx, dy, dz); rig.orient(B.wpn, rig.Rhand[1], dx, dy, dz, ux, uy, uz, rig.t);
  const H = rig.Rhand[1], h = rig.hand[1], n = Math.hypot(dx, dy, dz) || 1, T = rig.t, S = rig.rest[B.uaL], pull = span ? ss(0.30, 0.46, ct) : 0; let s = 0.27, off = 0; if (bend > 0.02) { s = mix(s, mix(XBOW.prod - 0.1, XBOW.nut, pull), bend); off = 0.07 * bend; } // left hand: under the stock, on the string, or at the bolt case
  G2[0] = h[0] - H[1] * 0.08 + (dx / n) * s + T[1] * off; G2[1] = h[1] - H[4] * 0.08 + (dy / n) * s + T[4] * off; G2[2] = h[2] - H[7] * 0.08 + (dz / n) * s + T[7] * off; const ex = G2[0] - S[0], ey = G2[1] - S[1], ez = G2[2] - S[2], q = 0.07 / (Math.hypot(ex, ey, ez) || 1);
  rig.arm(0, mix(mix(G2[0] - ex * q, 0.26, hail), 0.23, lay), mix(mix(G2[1] - ey * q, -0.30, hail), -0.30, lay), mix(mix(G2[2] - ez * q, 0.1, hail), 0.10, lay), 0.75, -0.85, -0.1); const f = rig.Rf[0]; rig.orient(B.haL, f, dx / n, dy / n, dz / n, f[1], f[4], f[7]);
  const cocked = clip === 'loose' ? (ct < 0.12 ? 1 : 0) : span ? pull : a.load, bolt = clip === 'loose' ? ct < 0.12 : span ? ct > 0.84 : a.load > 0.5, vib = clip === 'loose' && ct > 0.12 ? sin((ct - 0.12) * 160) * exp(-(ct - 0.12) * 18) * 0.02 : 0;
  rig.set(B.xL, 0, 0.30 * cocked + vib, 0); rig.set(B.xR, 0, -0.30 * cocked - vib, 0); rig.off(B.xs, 0, 0, -(XBOW.prod - 0.105 - XBOW.nut) * cocked); rig.off(B.bolt, 0, bolt ? 0 : -60, 0);
}
function bowArms(rig, a, ct, sw, br, hail, hc) {
  const B = rig.B, R = rig.Rc, q = ct < 0 ? 0 : ss(0.02, 0.24, ct) * (1 - ss(0.9, 1, ct)), e = a.aim * q, sy = sin(e), c = cos(e);
  D3[0] = R[3] * sy + R[6] * c; D3[1] = R[4] * sy + R[7] * c; D3[2] = R[5] * sy + R[8] * c; U3[0] = R[3] * c - R[6] * sy - 0.16 * R[0]; U3[1] = R[4] * c - R[7] * sy - 0.16 * R[1]; U3[2] = R[5] * c - R[8] * sy - 0.16 * R[2];
  const draw = ct < 0 ? 0 : ss(0.4, 0.62, ct) * (ct < 0.74 ? 1 : max(0, 1 - (ct - 0.74) * 34)), vib = ct > 0.74 && ct < 0.95 ? sin((ct - 0.74) * 190) * exp(-(ct - 0.74) * 26) * 0.05 : 0, S = rig.rest[B.uaL], ext = 0.515;
  const wx = mix(0.27, S[0] + D3[0] * ext, q), wy = mix(mix(-0.27, 0.40, hail) + br, S[1] + D3[1] * ext, q), wz = mix(0.12 - sw * 0.10, S[2] + D3[2] * ext, q); rig.arm(0, wx, wy, wz, mix(0.8, 0.6, q), mix(-0.4, -0.5, q), mix(-0.6, -0.1, q));
  const f = rig.Rf[0], h1 = 1 - hail, ux = mix(0.10 * h1, U3[0], q), uy = mix(mix(0.55, 1, hail), U3[1], q), uz = mix(0.85 * h1, U3[2], q), fx = mix(-0.12, D3[0], q), fy = mix(-0.80 * h1, D3[1], q), fz = mix(0.55 + 0.4 * hail, D3[2], q); rig.orient(B.haL, f, ux, uy, uz, f[1], f[4], f[7], rig.Rhand[0]); rig.orient(B.shd, rig.Rhand[0], fx, fy, fz, ux, uy, uz, rig.t);
  const st = 0.47 * draw + vib; rig.off(B.str, 0, 0, -st); rig.set(B.bwU, -0.30 * draw - vib, 0, 0); rig.set(B.bwD, 0.30 * draw + vib, 0, 0); const shown = ct > 0.27 && ct < 0.742; rig.off(B.arw, 0, shown ? 0 : -60, -st);
  const h = rig.hand[0], H = rig.Rhand[0], nk = STRING_Z - st, nx = h[0] - H[1] * 0.08 + D3[0] * (nk - 0.06), ny = h[1] - H[4] * 0.08 + D3[1] * (nk - 0.06), nz = h[2] - H[7] * 0.08 + D3[2] * (nk - 0.06);
  let px = -0.26, py = -0.31 + br, pz = 0.08 + sw * 0.17; if (hail > 0) { px = mix(px, -0.30, hail); py = mix(py, 0.50 + 0.05 * sin(hc * 26), hail); pz = mix(pz, 0.1, hail); }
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
