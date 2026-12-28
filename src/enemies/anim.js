import { ss } from './mesh.js';
import { STRING_Z } from './soldiers.js';
// ============================================================================
// Procedural animation. Every function fills a pose through a Rig from an animation state `a`:
//   a.phase  gait cycle 0..1 (advanced by DISTANCE / stride, so planted feet stay planted)     a.v  body-lengths-per-second speed (world speed / root scale)
//   a.move   0..1 weight of locomotion   a.time  running clock with a per-unit offset          a.clip/a.ct/a.vr  one-shot action, its normalised time and variant
//   a.guard  0..1 combat readiness       a.gx,a.gz  ground slope in the unit's own frame        a.hx,a.hz  last hit direction in the unit's frame
//   a.aim    pitch of the aim (rad)      a.seed 0..1
// ============================================================================
const TAU = Math.PI * 2, { sin, cos, PI, min, max, abs, sqrt, exp } = Math, mix = (a, b, t) => a + (b - a) * t, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), fr = (x) => x - Math.floor(x);
export const strideFor = (v) => (v < 1 ? 0.35 + 0.83 * v : 1.18 + 0.44 * (v - 1));           // body metres per full cycle
export const stanceFor = (v) => mix(0.62, 0.40, sat((v - 1.5) / 1.3));
// clip name -> [duration s, moment of effect 0..1]
export const CLIPS = { chop: [0.95, 0.5], slash: [0.95, 0.5], thrust: [0.85, 0.48], smash: [1.55, 0.56], sweep: [1.45, 0.52], shoot: [2.3, 0.74], cast: [2.0, 0.72], summon: [2.6, 0.62], ward: [1.6, 0.5], stagger: [0.55, 1], block: [0.45, 1], roar: [2.4, 0.3], cheer: [1.4, 1], rise: [2.1, 1], strike: [2.5, 0.56], slam: [2.8, 0.6], throw: [3.4, 0.7], reel: [1.9, 1], kick: [1.9, 0.5] };

// keyed track: rows [t, ...values]; eased interpolation. e<0 row flag not used: speed comes from key spacing
const K = new Float64Array(16);
function key(tr, t, out = K) { let i = 0; const n = tr.length; while (i < n - 2 && t >= tr[i + 1][0]) i++; const a = tr[i], b = tr[i + 1], q = sat((t - a[0]) / (b[0] - a[0])), e = b.length > a.length ? q * q : q * q * (3 - 2 * q); for (let k = 1; k < a.length; k++) out[k - 1] = a[k] + (b[k] - a[k]) * e; return out; }

const foot = { x: 0, y: 0, z: 0, p: 0, plant: false };
// one leg of the gait at leg-phase f. l = leg length scale (1 = human)
function gaitFoot(f, v, S, beta, l) {
  const run = sat((v - 1.5) / 1.3), sb = S * beta, front = sb * mix(0.44, 0.50, run), rear = front - sb; let z, p, y = 0;
  if (f < beta) { const q = f / beta; z = front - sb * q; p = q < 0.14 ? -0.30 * (1 - q / 0.14) * mix(1, 0.3, run) : q > 0.60 ? 0.80 * ss(0.60, 1, q) : 0; foot.plant = true; }
  else { const q = (f - beta) / (1 - beta), e = q - sin(TAU * q) * 0.10; z = mix(rear, front, e); p = q < 0.45 ? mix(0.80, 0.55, q / 0.45) : mix(0.55, -0.30 * mix(1, 0.3, run), ss(0.45, 1, q)); y = (0.055 + 0.075 * min(v, 3)) * sin(PI * q) * (1 - 0.25 * q); foot.plant = false; }
  foot.z = z * l; foot.p = p; foot.y = y * l;
}
// places an ankle for a foot planted at ground point (x,z) with sole pitch p, pivoting on the ball or the heel
function ankle(rig, s, x, z, y, p, yaw, a, l) {
  const A = rig.L.ankle, B = 0.125 * l, H = 0.06 * l; let ay, az; if (p >= 0) { ay = A * cos(p) + B * sin(p); az = z + B + A * sin(p) - B * cos(p); } else { ay = A * cos(p) - H * sin(p); az = z - H + A * sin(p) + H * cos(p); }
  const g = max(-0.35 * l, min(0.35 * l, a.gx * x + a.gz * z)); rig.leg(s, x, ay + y + g, az, p - Math.atan(a.gz) * (p === 0 ? 1 : 0.5), yaw);
}
const F = [{ x: 0, y: 0, z: 0, p: 0 }, { x: 0, y: 0, z: 0, p: 0 }];
// Locomotion + stance for the lower body. Returns via module state: bob, sway. Upper offsets are passed in.
const lo = { hy: 0, sx: 0, yaw: 0, roll: 0, run: 0, c: 1, s: 0 };
function lower(rig, a, l, w, o) { // w = half stance width, o = {hy,hz,hx, rx,ry,rz, fight}
  const v = a.v, m = a.move, S = strideFor(v), beta = stanceFor(v), run = sat((v - 1.5) / 1.3), ph = a.phase, t = a.time; lo.run = run; lo.c = cos(TAU * ph); lo.s = sin(TAU * ph);
  const A = 0.014 + 0.012 * v, shift = mix(0, beta * 0.5, run); const idleB = sin(t * 1.35) * 0.005; let hy = mix(idleB - 0.012 - 0.035 * o.fight, -0.016 - 0.024 * v - A * cos(2 * TAU * (ph - shift)), m) * l + o.hy;
  const hx = mix(sin(t * 0.41) * 0.018 * (1 - o.fight), 0.026 * cos(TAU * (ph - 0.3)) * (1 - 0.5 * run), m) * l + o.hx, hz = mix(0, 0.015 * v, m) * l + o.hz;
  const ry = mix(o.ry, -0.13 * lo.c * min(1, v) + o.ry * 0.3, m), rz = mix(o.rz - hx * 0.8, 0.05 * sin(TAU * (ph - 0.05)) + o.rz, m), rx = mix(o.rx, 0.05 + 0.05 * v + o.rx * 0.4, m);
  for (let s = 0; s < 2; s++) { const f = F[s], sg = s ? -1 : 1; gaitFoot(fr(ph + s * 0.5), v, S, beta, l); const ix = sg * (w + 0.035 * o.fight * l), iz = (s ? -0.17 : 0.17) * o.fight * l + (s ? -0.02 : 0.03) * l; f.x = mix(ix, sg * w * mix(0.92, 0.62, run), m); f.z = mix(iz, foot.z, m); f.y = foot.y * m; f.p = foot.p * m; }
  // drop the pelvis just enough for the planted feet to reach
  const mx = (rig.L.th + rig.L.sh) * 0.985, H0 = rig.L.hip + rig.L.hipDY; for (let s = 0; s < 2; s++) { const f = F[s]; if (f.y > 0.02 * l) continue; const p = f.p, az = p > 0 ? f.z + 0.125 * l * (1 - cos(p)) + rig.L.ankle * sin(p) : f.z, ay = p > 0 ? rig.L.ankle * cos(p) + 0.125 * l * sin(p) : rig.L.ankle, dz = az - hz, g = a.gx * f.x + a.gz * f.z, r2 = mx * mx - dz * dz; if (r2 > 0) hy = min(hy, ay + g + sqrt(r2) - H0); }
  lo.hy = hy; lo.sx = hx; lo.yaw = ry; lo.roll = rz; o.X = hx; o.Y = hy; o.Z = hz; o.RX = rx; o.RY = ry; o.RZ = rz;
}
function feet(rig, a, l, yaw = 0.16) { for (let s = 0; s < 2; s++) { const f = F[s]; ankle(rig, s, f.x, f.z, f.y, f.p, (s ? -yaw : yaw) * (1 - a.move * 0.7), a, l); } }
const O = { hx: 0, hy: 0, hz: 0, rx: 0, ry: 0, rz: 0, fight: 0, X: 0, Y: 0, Z: 0, RX: 0, RY: 0, RZ: 0 };
const resetO = () => { O.hx = O.hy = O.hz = O.rx = O.ry = O.rz = O.fight = 0; };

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
  rig.begin(pose); const B = rig.B, l = 1, clip = a.clip, ct = a.ct, t = a.time, m = a.move, w = rig.L.hipX * (style === 'maul' ? 1.15 : 1.05), tr = SW[clip], g = a.guard; resetO();
  let sp = 0, cy = 0, cr = 0; O.fight = g * (1 - m);
  const breathe = sin(t * 1.7) * 0.012;
  if (tr) { key(tr.B, ct, B5); sp = B5[0]; cy = B5[1]; cr = B5[2]; O.hy = B5[3]; O.hz = B5[4] * (1 - m); O.ry = cy * 0.35; O.fight = 1; }
  let k = 0;
  if (clip === 'stagger' || clip === 'block') { k = clip === 'block' ? env(ct, 0.2, 0.4) * 0.35 : ss(0, 0.16, ct) * (1 - ss(0.35, 1, ct)); sp += a.hz * 0.55 * k; cr += -a.hx * 0.45 * k; cy += a.hx * 0.4 * k; O.hx += a.hx * 0.10 * k; O.hz += a.hz * 0.12 * k; O.hy -= 0.07 * k; }
  if (style === 'bow' && clip === 'shoot') { const q = ss(0, 0.2, ct) * (1 - ss(0.88, 1, ct)); O.ry = -0.55 * q; cy = -0.72 * q; O.fight = q; sp = -0.02 * q; }
  if (clip === 'cast') { const q = ss(0, 0.55, ct) * (1 - ss(0.68, 0.76, ct)), r = ss(0.68, 0.76, ct) * (1 - ss(0.86, 1, ct)); sp += -0.16 * q + 0.26 * r; cy += -0.30 * q + 0.35 * r; O.hz += 0.09 * r - 0.05 * q; }
  if (clip === 'summon') { const q = ss(0, 0.22, ct) * (1 - ss(0.3, 0.6, ct)), r = ss(0.35, 0.64, ct) * (1 - ss(0.85, 1, ct)); sp += 0.42 * q - 0.24 * r; O.hy -= 0.13 * q; }
  if (clip === 'ward') { const q = env(ct, 0.45, 0.8); sp += -0.10 * q; }
  if (clip === 'cheer') { sp -= 0.12 * env(ct, 0.2, 0.7); }
  lower(rig, a, l, w, O);
  const lean = m * (0.03 + 0.055 * a.v + 0.05 * lo.run) * (style === 'crew' ? 1.6 : 1) + 0.03 * g, twist = m * (0.10 + 0.05 * a.v) * lo.c, shy = (style === 'maul' ? 0.6 : 1);
  rig.body(O.X, O.Y, O.Z, O.RX, O.RY, O.RZ, (sp + lean) * 0.5 + breathe * 0.5, cy * 0.4 + twist * 0.7 * shy, cr * 0.5 - O.RZ * 0.6, (sp + lean) * 0.5 + breathe, cy * 0.6 + twist * 0.9 * shy, cr * 0.5 - O.RZ * 0.5);
  const lookY = (1 - m) * (1 - g) * (sin(t * 0.37 + a.seed * 9) * 0.5 + sin(t * 0.83) * 0.12); rig.look(0.02 + sp * 0.25 + (style === 'bow' ? -a.aim * 0.4 * g : 0) + m * 0.04 * sin(2 * TAU * a.phase + 0.6), lookY, 0);
  feet(rig, a, l);
  const sw = m * lo.c, sw2 = m * cos(2 * TAU * a.phase + 0.8);
  // ---- arms ----
  if (style === 'blade') {
    let px, py, pz, bx, by, bz; const cg = ss(1.9, 2.5, a.v) * m; // jogging lifts the weapon off the shoulder
    if (tr) { key(tr.R, ct, R7); px = R7[0]; py = R7[1]; pz = R7[2]; bx = R7[3]; by = R7[4]; bz = R7[5]; }
    else { const h = max(g, cg); px = mix(-0.255, -0.31, h); py = mix(-0.12, -0.05, h) + sw2 * 0.012 + breathe * 0.6; pz = mix(0.235, 0.24, h) + sw * 0.05 * (1 + 2 * cg); bx = mix(0.02, 0.12, h); by = mix(0.80, 0.92, h); bz = mix(-0.60, 0.30, h) - sw * 0.10; if (clip === 'cheer') { const q = env(ct, 0.2, 0.75); px = mix(px, -0.34, q); py = mix(py, 0.52 + 0.05 * sin(ct * 26), q); pz = mix(pz, 0.10, q); bx = mix(bx, -0.1, q); by = mix(by, 1, q); bz = mix(bz, 0.1, q); } }
    rig.arm(1, px, py, pz, -0.75, -0.75, -0.35); rig.grip(1, bx, by, bz);
    const h = max(g, 0.55 * cg, tr ? 1 : 0), bl = clip === 'block' ? env(ct, 0.15, 0.6) : 0, op = tr ? env(ct, 0.35, 0.62) : 0;
    rig.arm(0, mix(0.20, 0.12, h) + 0.16 * op, mix(-0.235, -0.13, h) + sw2 * 0.01 + 0.12 * bl, mix(0.22, 0.36, h) - sw * 0.05 + 0.05 * bl - 0.12 * op, 0.9, -0.5, -0.2); rig.orient(B.shd, rig.Rf[0], mix(0.80, 0.22, h) + 0.5 * op, 0.06 - 0.05 * bl, mix(0.55, 1, h), mix(0.10, 0.0, h), 1, -0.08);
    const q = rig.Rf[0]; rig.orient(B.haL, q, q[0], q[3], q[6], q[1], q[4], q[7]);
  } else if (style === 'maul') {
    if (tr) key(tr.R, ct, R7); else { const h = g; R7[0] = mix(-0.27, -0.20, h); R7[1] = mix(-0.22, -0.20, h) + sw2 * 0.015 + breathe; R7[2] = mix(0.24, 0.26, h) + sw * 0.03; R7[3] = mix(0.52, 0.75, h); R7[4] = mix(0.72, 0.55, h); R7[5] = mix(-0.18, 0.3, h); if (clip === 'cheer') { const q = env(ct, 0.2, 0.75); R7[1] = mix(R7[1], 0.42, q); R7[4] = mix(R7[4], 0.3, q); R7[3] = mix(R7[3], 1, q); R7[5] = mix(R7[5], 0, q); } }
    twoHand(rig, R7, mix(0.40, 0.36, g), -0.7, -0.8, -0.2);
  } else if (style === 'staff') {
    const c = clip === 'cast' ? 1 : clip === 'summon' ? 2 : clip === 'ward' ? 3 : 0, st = sin(TAU * a.phase * 1 + 0.4) * m; let q = 0, r = 0;
    let px = -0.31, py = -0.36 + breathe + abs(st) * 0.02, pz = 0.25 + st * 0.10, bx = -0.03, by = 1, bz = 0.10 - st * 0.22, lx = 0.24, ly = -0.30, lz = 0.12 - sw * 0.12;
    if (c === 1) { q = ss(0, 0.45, ct) * (1 - ss(0.69, 0.76, ct)); r = ss(0.69, 0.75, ct) * (1 - ss(0.86, 1, ct)); const z = max(q, r); px = mix(px, -0.36 * q - 0.12 * r, z); py = mix(py, 0.12 * q + 0.08 * r, z); pz = mix(pz, -0.02 * q + 0.50 * r, z); bx = mix(bx, 0, z); by = mix(by, 0.92 * q + 0.42 * r, z); bz = mix(bz, -0.25 * q + 1 * r, z); const w2 = sin(t * 13) * 0.012 * q; lx = mix(lx, 0.16 * q + 0.10 * r, z) + w2; ly = mix(ly, 0.16 * q + 0.10 * r, z); lz = mix(lz, 0.36 * q + 0.50 * r, z); }
    if (c === 2) { q = ss(0, 0.2, ct) * (1 - ss(0.32, 0.6, ct)); r = ss(0.34, 0.62, ct) * (1 - ss(0.86, 1, ct)); const z = max(q, r), s = sin(t * 11) * 0.015 * r; px = mix(px, -0.26 * q - 0.40 * r, z); py = mix(py, -0.30 * q + 0.42 * r, z) + s; pz = mix(pz, 0.38 * q + 0.10 * r, z); bz = mix(bz, 0.75 * q + 0.05 * r, z); by = mix(by, 0.6 * q + 1 * r, z); lx = mix(lx, 0.22 * q + 0.42 * r, z); ly = mix(ly, -0.36 * q + 0.42 * r, z) - s; lz = mix(lz, 0.40 * q + 0.12 * r, z); }
    if (c === 3) { q = env(ct, 0.4, 0.8); px = mix(px, -0.34, q); py = mix(py, -0.02, q); pz = mix(pz, 0.34, q); lx = mix(lx, 0.46, q); ly = mix(ly, 0.16, q); lz = mix(lz, 0.28, q); }
    rig.arm(1, px, py, pz, -0.8, -0.8, -0.3); rig.grip(1, bx, by, bz); rig.arm(0, lx, ly, lz, 0.8, -0.9, -0.3); const f = rig.Rf[0]; rig.orient(B.haL, f, f[2], f[5], f[8], f[1], f[4] - 0.3 * max(q, r), f[7]);
  } else if (style === 'bow') bowArms(rig, a, clip === 'shoot' ? ct : -1, sw, breathe);
  else crewArms(rig, a, clip, ct, sw, breathe);
  // ---- loose cloth ----
  if (B.cl1 !== undefined) { const pit = sp + lean + O.RX, bnc = m * 0.05 * sin(2 * TAU * a.phase + 1.1); rig.set(B.cl1, max(-0.02, 0.05 + 0.10 * a.v * m - pit * 0.55 + bnc + a.cz * 0.5), -twist * 0.6, 0.02 * sin(t * 1.1) + a.cx * 0.5); rig.set(B.cl2, max(-0.02, 0.03 + 0.09 * a.v * m + bnc * 1.4 + 0.02 * sin(t * 1.9) + a.cz), 0, a.cx + m * 0.05 * lo.s); }
}
const G2 = new Float64Array(3);
// both hands on one shaft: R7 = wrist, shaft direction. s = distance of the left hand along the shaft
function twoHand(rig, r, s, ex, ey, ez, l = 1) {
  rig.arm(1, r[0], r[1], r[2], ex, ey, ez); rig.grip(1, r[3], r[4], r[5]); const H = rig.Rhand[1], h = rig.hand[1], n = Math.hypot(r[3], r[4], r[5]) || 1, S = rig.rest[rig.B.uaL];
  for (let i = 0; i < 3; i++) G2[i] = h[i] - H[1 + i * 3] * 0.08 * l + (r[3 + i] / n) * s; let dx = G2[0] - S[0], dy = G2[1] - S[1], dz = G2[2] - S[2]; const d = Math.hypot(dx, dy, dz) || 1, q = (0.075 * l) / d; rig.arm(0, G2[0] - dx * q, G2[1] - dy * q, G2[2] - dz * q, -ex, ey, ez); rig.grip(0, r[3], r[4], r[5]);
}
// bow: ct<0 = carried
const D3 = new Float64Array(3), U3 = new Float64Array(3);
function bowArms(rig, a, ct, sw, br) {
  const B = rig.B, R = rig.Rc; const q = ct < 0 ? 0 : ss(0.02, 0.24, ct) * (1 - ss(0.90, 1, ct)), e = a.aim * q, sy = sin(e), c = cos(e); // aim direction and bow "up" from character to chest space
  D3[0] = R[3] * sy + R[6] * c; D3[1] = R[4] * sy + R[7] * c; D3[2] = R[5] * sy + R[8] * c; U3[0] = R[3] * c - R[6] * sy - 0.16 * R[0]; U3[1] = R[4] * c - R[7] * sy - 0.16 * R[1]; U3[2] = R[5] * c - R[8] * sy - 0.16 * R[2];
  const draw = ct < 0 ? 0 : ss(0.40, 0.62, ct) * (ct < 0.74 ? 1 : max(0, 1 - (ct - 0.74) * 34)), vib = ct > 0.74 && ct < 0.95 ? sin((ct - 0.74) * 190) * exp(-(ct - 0.74) * 26) * 0.05 : 0, S = rig.rest[B.uaL], ext = 0.515;
  const wx = mix(0.27, S[0] + D3[0] * ext, q), wy = mix(-0.27 + br, S[1] + D3[1] * ext, q), wz = mix(0.12 - sw * 0.10, S[2] + D3[2] * ext, q); rig.arm(0, wx, wy, wz, mix(0.8, 0.6, q), mix(-0.4, -0.5, q), mix(-0.6, -0.1, q));
  const f = rig.Rf[0], ux = mix(0.10, U3[0], q), uy = mix(0.55, U3[1], q), uz = mix(0.85, U3[2], q), fx = mix(-0.12, D3[0], q), fy = mix(-0.80, D3[1], q), fz = mix(0.55, D3[2], q); rig.orient(B.haL, f, ux, uy, uz, f[1], f[4], f[7], rig.Rhand[0]); rig.orient(B.shd, rig.Rhand[0], fx, fy, fz, ux, uy, uz, rig.t);
  const st = 0.47 * draw + vib; rig.off(B.str, 0, 0, -st); rig.set(B.bwU, -0.30 * draw - vib, 0, 0); rig.set(B.bwD, 0.30 * draw + vib, 0, 0); const shown = ct > 0.27 && ct < 0.742; rig.off(B.arw, 0, shown ? 0 : -60, -st);
  // right hand: swing -> quiver -> string -> draw to the cheek -> loose
  const h = rig.hand[0], H = rig.Rhand[0], nk = STRING_Z - st, gx = h[0] - H[1] * 0.08, gy = h[1] - H[4] * 0.08, gz = h[2] - H[7] * 0.08, nx = gx + D3[0] * (nk - 0.06), ny = gy + D3[1] * (nk - 0.06), nz = gz + D3[2] * (nk - 0.06);
  let px = -0.26, py = -0.31 + br, pz = 0.08 + sw * 0.17; if (ct >= 0) { const q1 = ss(0.0, 0.14, ct), q2 = ss(0.20, 0.34, ct), q3 = ss(0.76, 0.98, ct), rl = ct > 0.74 ? ss(0.74, 0.78, ct) : 0; px = mix(px, -0.17, q1); py = mix(py, 0.36, q1); pz = mix(pz, -0.12, q1); px = mix(px, nx - D3[0] * 0.05 * rl, q2); py = mix(py, ny + 0.02 * rl, q2); pz = mix(pz, nz - D3[2] * 0.05 * rl, q2); px = mix(px, -0.26, q3); py = mix(py, -0.31, q3); pz = mix(pz, 0.08, q3); }
  rig.arm(1, px, py, pz, -0.85, ct > 0.3 && ct < 0.85 ? 0.1 : -0.7, -0.6); const g = rig.Rf[1]; rig.grip(1, g[2], g[5], g[8]);
}
const V3a = new Float64Array(3);
// engine crew: a.hands = 'push' | 'winch' | 'load' | undefined
function crewArms(rig, a, clip, ct, sw, br) {
  const B = rig.B, H = a.hands; for (let s = 0; s < 2; s++) {
    const sg = s ? -1 : 1; let x = 0.25 * sg, y = -0.32 + br, z = 0.05 - sg * sw * 0.18;
    if (H) { if (H === 'push') { V3a[0] = 0.17 * sg; V3a[1] = 1.14 + a.gz * 0.5; V3a[2] = 0.60; } else if (H === 'winch') { const p = a.wa + (s ? 0 : PI * 0.9); V3a[0] = 0.17 * sg; V3a[1] = 1.02 + sin(p) * 0.22; V3a[2] = 0.46 + cos(p) * 0.20; } else { const q = 0.5 - 0.5 * cos(a.wa); V3a[0] = 0.16 * sg; V3a[1] = mix(0.55, 1.45, q); V3a[2] = mix(0.45, 0.42, q); } rig.chestFrom(V3a, V3a); x = V3a[0]; y = V3a[1]; z = V3a[2]; }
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
// ---- falling ----  hips x y z, rx ry rz | spine rx, chest rx rz, head rx | thL rx rz knee | thR rx rz knee | uaL rx rz fa | uaR rx rz fa
const FALL = {
  back: [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -0.2, 0.1, -0.5, -0.2, -0.1, -0.5], [0.16, 0, -0.04, -0.06, -0.22, 0.1, 0.02, -0.12, -0.10, 0.04, 0.3, -0.10, 0.05, 0.25, -0.35, -0.06, 0.5, -0.9, 0.5, -0.6, -1.1, -0.6, -0.6], [0.42, 0.02, -0.42, -0.34, -0.85, 0.2, 0.06, -0.10, -0.12, 0.05, 0.45, -0.75, 0.10, 0.8, -1.05, -0.12, 0.7, -1.7, 0.7, -0.5, -1.9, -0.8, -0.4], [0.62, 0.03, -0.83, -0.60, -1.50, 0.26, 0.05, 0.04, 0.02, 0.03, -0.05, -0.42, 0.16, 0.5, -0.85, -0.18, 1.1, -0.5, 1.15, -0.35, -0.9, -1.2, -0.3], [0.70, 0.03, -0.79, -0.62, -1.46, 0.27, 0.05, -0.05, -0.05, 0.03, 0.10, -0.30, 0.18, 0.40, -0.75, -0.2, 1.15, -0.35, 1.2, -0.3, -0.7, -1.25, -0.3], [0.80, 0.03, -0.83, -0.62, -1.53, 0.27, 0.05, 0.02, 0, 0.03, 0.02, -0.04, 0.2, 0.08, -0.55, -0.22, 1.05, -0.2, 1.2, -0.3, -0.5, -1.3, -0.25], [1, 0.03, -0.83, -0.62, -1.53, 0.27, 0.05, 0.02, 0, 0.03, 0.05, 0.0, 0.2, 0.05, -0.50, -0.24, 0.98, -0.15, 1.15, -0.25, -0.45, -1.3, -0.2]],
  front: [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -0.2, 0.1, -0.5, -0.2, -0.1, -0.5], [0.26, 0, -0.30, 0.02, 0.10, -0.1, 0.0, 0.12, 0.15, 0, 0.30, -0.85, 0.06, 1.75, -0.55, -0.06, 1.70, -0.3, 0.3, -0.8, -0.2, -0.3, -0.7], [0.40, 0.0, -0.46, 0.08, 0.16, -0.1, 0.02, 0.20, 0.22, 0, 0.35, -0.22, 0.08, 1.72, -0.15, -0.08, 1.75, -0.4, 0.35, -0.7, -0.3, -0.35, -0.8], [0.66, 0.02, -0.79, 0.30, 1.36, -0.16, 0.05, 0.10, 0.10, 0, -0.35, -0.05, 0.10, 0.85, 0.05, -0.1, 0.75, -1.9, 0.5, -0.6, -1.6, -0.6, -0.7], [0.76, 0.02, -0.83, 0.34, 1.52, -0.18, 0.05, -0.04, -0.03, 0, -0.10, 0.02, 0.12, 0.20, 0.05, -0.12, 0.30, -2.7, 0.6, -0.5, -0.4, -0.7, -0.4], [1, 0.02, -0.83, 0.34, 1.53, -0.18, 0.05, 0.02, 0.0, 0, 0.05, 0.03, 0.14, 0.10, 0.03, -0.14, 0.22, -2.85, 0.65, -0.4, -0.05, -0.75, -0.15]],
  side: [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -0.2, 0.1, -0.5, -0.2, -0.1, -0.5], [0.22, 0.05, -0.16, 0.0, 0.12, 0.2, 0.18, 0.12, 0.10, 0.12, 0.3, -0.55, 0.02, 1.05, -0.30, -0.10, 0.85, -0.6, 0.2, -1.2, -0.3, -0.4, -0.6], [0.46, 0.26, -0.55, 0.04, 0.20, 0.35, 0.85, 0.12, 0.10, 0.10, 0.25, -0.75, 0.05, 1.35, -0.45, -0.12, 1.1, -0.8, 0.4, -1.3, -0.8, -0.7, -0.6], [0.66, 0.50, -0.80, 0.06, 0.10, 0.42, 1.46, 0.08, 0.06, -0.10, -0.2, -0.75, 0.0, 1.2, -0.35, 0.02, 0.8, -1.4, 0.2, -0.9, -0.9, -0.2, -0.7], [0.78, 0.50, -0.81, 0.06, 0.08, 0.42, 1.52, 0.04, 0.0, 0.03, 0.10, -0.80, 0.0, 1.3, -0.40, 0.0, 0.9, -1.3, 0.15, -0.9, -0.8, 0.0, -0.8], [1, 0.50, -0.81, 0.06, 0.08, 0.42, 1.53, 0.06, 0.02, 0.02, 0.12, -0.85, 0.0, 1.35, -0.45, 0.0, 1.0, -1.25, 0.12, -0.95, -0.7, 0.02, -0.85]],
};
const D = new Float64Array(24);
export function fall(rig, pose, kind, t, l = 1) {
  rig.begin(pose); key(FALL[kind], t, D); const B = rig.B, hs = rig.L.hip / 0.96;
  rig.body(D[0] * l, D[1] * hs, D[2] * l, D[3], D[4], D[5], D[6], 0, 0, D[7], 0, D[8]); rig.set(B.neck, D[9] * 0.4, 0, 0); rig.set(B.head, D[9] * 0.6, 0.25 * t, 0);
  rig.set(B.thL, D[10], 0, D[11]); rig.set(B.shL, D[12], 0, 0); rig.set(B.ftL, 0.5 * t, 0, 0); rig.set(B.thR, D[13], 0, D[14]); rig.set(B.shR, D[15], 0, 0); rig.set(B.ftR, 0.4 * t, 0, 0);
  rig.set(B.uaL, D[16], 0, D[17]); rig.set(B.faL, D[18], 0, 0); rig.set(B.uaR, D[19], 0, D[20]); rig.set(B.faR, D[21], 0, 0); if (B.arw !== undefined) rig.off(B.arw, 0, -60, 0);
  const lie = ss(0.45, 0.8, t); if (B.wpn !== undefined) rig.set(B.wpn, lie * 1.45, 0, 0); if (kind === 'front' && B.bwU === undefined && B.shd !== undefined) rig.off(B.shd, 0, 0, -0.10 * lie); if (B.cl1 !== undefined) { rig.set(B.cl1, 0.02 + (kind === 'back' ? 0 : 0.10 * (1 - t)), 0, 0); rig.set(B.cl2, 0.05, 0, 0); }
}
// Skeleton clawing out of the ground: root is lowered by the caller
export function rise(rig, pose, a, t) {
  rig.begin(pose); const B = rig.B, q = ss(0.25, 0.95, t), s = sin(a.time * 7) * (1 - q) * 0.12; resetO(); a.move = 0; O.fight = 0.6; O.hy = -0.16 * (1 - q); lower(rig, a, 1, rig.L.hipX * 1.1, O); rig.body(O.X, O.Y, O.Z, 0.15 * (1 - q), 0, 0, 0.28 * (1 - q), s, 0, 0.35 * (1 - q), s, 0); rig.look(-0.35 * (1 - q), s * 3, 0); feet(rig, a, 1);
  const r = ss(0, 0.3, t) * (1 - q); rig.arm(1, mix(-0.30, -0.24, r), mix(-0.06, 0.56, r) + s, mix(0.25, 0.10, r), -0.8, -0.6, -0.2); rig.grip(1, 0.1, 1, 0.2); rig.arm(0, mix(0.10, 0.30, r), mix(-0.14, 0.45, r) - s, mix(0.34, 0.18, r), 0.9, -0.5, -0.2); rig.orient(B.shd, rig.Rf[0], 0.4, 0.1, 1, 0, 1, 0);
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
  lower(rig, a, l, rig.L.hipX * 1.12, O);
  const heavy = m * 0.10 * sin(TAU * a.phase), lean = m * 0.08; rig.body(O.X * 2.2, O.Y, O.Z, O.RX * 0.7, O.RY * 1.2, O.RZ * 1.6 + heavy * 0.25, (sp + lean) * 0.5 + br, cy * 0.45 + m * 0.16 * lo.c, cr * 0.5 - heavy * 0.5, (sp + lean) * 0.5 + br * 0.6, cy * 0.55 + m * 0.14 * lo.c, cr * 0.5 - heavy * 0.35); rig.look(-0.02 + 0.10 * a.duck - 0.45 * ro + 0.3 * re + (tr ? sp * 0.3 : 0), sin(t * 0.5) * 0.22 * (1 - m) * (tr ? 0 : 1) + cy * 0.4, sin(t * 0.8) * 0.05);
  feet(rig, a, l, 0.30); if (B.jaw !== undefined) rig.set(B.jaw, jaw, 0, 0); if (B.belly !== undefined) { const j = m * 0.055 * sin(2 * TAU * a.phase + 1.2) + br * 0.8; rig.set(B.belly, j, 0, heavy * 0.35); rig.off(B.belly, 0, j * 0.35 * l, 0); }
  const sw = m * lo.c; if (tr) { key(tr.R, ct, R7); for (let i = 0; i < 3; i++) R7[i] *= l; twoHand(rig, R7, 0.52 * l * (clip === 'strike' || clip === 'slam' ? 1 : 0), -0.8, -0.6, -0.3, l); }
  else {
    // the club rests on the shoulder while walking or lifting a rock, hangs forward at rest
    const c = max(m, th) * (1 - ro), px = mix(mix(-0.50, -0.50, c), -0.62, ro), py = mix(mix(-0.40, -0.06, c) + br, -0.05, ro), pz = mix(mix(0.30, 0.36, c), 0.02, ro) + sw * 0.03; rig.arm(1, px * l, py * l, pz * l, -0.8, -0.6, -0.4); rig.grip(1, mix(mix(0.12, -0.12, c), -0.5, ro), mix(mix(0.0, 0.62, c), 0.5, ro) + 0.03 * sw, mix(mix(0.95, -0.78, c), 0.5, ro));
    let lx = mix(0.52, 0.66, ro), ly = mix(-0.42 + br, 0.0, ro), lz = mix(0.14, 0.05, ro) - sw * 0.26, py2 = -0.5; if (re) { lx = mix(lx, 0.24, re); ly = mix(ly, 0.25, re); lz = mix(lz, 0.42, re); }
    if (th) { const lift = ss(0.26, 0.50, ct), thr = ss(0.66, 0.74, ct); lx = mix(lx, mix(mix(0.30, 0.52, lift), 0.10, thr), th); ly = mix(ly, mix(mix(-0.72, 0.52, lift), 0.18, thr), th); lz = mix(lz, mix(mix(0.42, -0.18, lift), 0.66, thr), th); }
    rig.arm(0, lx * l, ly * l, lz * l, 0.9, py2, -0.4); const f = rig.Rf[0]; rig.orient(B.haL, f, f[2], f[5], f[8], f[1], f[4], f[7]);
  }
}
export { FALL, key, lower, feet, ankle, twoHand, bowArms, SW, O, lo, F, resetO, env, mix, sat, fr };
