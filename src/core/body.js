import { CH, motion, sample, footAt } from './motion.js';
// ============================================================================
// HOW A BODY MOVES. Shared by every two-legged figure in the game (attackers, garrison, factions, heroes):
//   follow()  turns the path a body really took into speed, direction, lean and the phase of its stride
//   lower()   pelvis and feet: recorded walk, run and sprint blended by speed and stretched to the stride the ground asks for; feet that stand stay where
//             they are in the world until the body has moved too far off, then take a step
//   actAt()   a recorded blow, bent in time so that it lands at the moment the game wants
//   Ease      changes of action carry the momentum of the old one over instead of fading between two still pictures
// Lengths are body metres (hips at .96 for a man); l stretches them for bigger bodies.
// ============================================================================
const TAU = Math.PI * 2, { sin, cos, PI, min, max, abs, sqrt, exp, hypot, atan2 } = Math, mix = (a, b, t) => a + (b - a) * t, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (d) => (d > PI ? d - TAU * Math.ceil((d - PI) / TAU) : d < -PI ? d + TAU * Math.ceil((-d - PI) / TAU) : d), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const strideFor = (v) => (v < 1 ? 0.42 + 0.80 * v : 1.22 + 0.46 * (v - 1));            // body metres per full cycle at body speed v
// ---- the recorded gaits
const GAITS = { man: ['walk', 'run', 'sprint'], lady: ['walkLady', 'run', 'sprint'], big: ['walkBig', 'run', 'sprint'], dead: ['dead', 'deadRun', 'sprint'] };
export const G = new Float64Array(CH.N), T = new Float64Array(CH.N), I = new Float64Array(CH.N), D = new Float64Array(CH.N);
export const GA = new Float64Array(28);           // arms of a man with empty hands
const AV = new Float64Array(3), LEAN = { big: 0.05, dead: 0.14, lady: -0.03 };
const LEG = CH.leg, LN = CH.LEG, ARM = CH.arm, AN = CH.ARM;
function mean(c) { if (c.mean) return c.mean; const m = (c.mean = new Float64Array(c.nc)); for (let i = 0; i < c.n; i++) for (let k = 0; k < c.nc; k++) m[k] += c.d[i * c.nc + k] / c.n; return m; }
// blended frame of the stride at phase ph into G. The feet move back exactly as fast as the ground does: their travel is scaled by game stride / recorded stride
export function gait(ph, v, set = 'man') {
  const names = GAITS[set] || GAITS.man, S = strideFor(max(0.25, v)), sp = ss(3.3, 4.9, v), run = ss(1.35, 2.25, v), W = [1 - run, run * (1 - sp), run * sp]; G.fill(0); GA.fill(0); AV.fill(0);
  for (let j = 0; j < 3; j++) {
    const w = W[j]; if (w < 1e-3) continue; const c = motion(names[j]), M = mean(c), k = S / c.S, q = clamp(k, 0.3, 1.25) ** 0.75; sample(c, ph, T);
    for (let s = 0; s < 2; s++) { const o = LEG + s * LN; T[o + 2] *= k; T[o + 1] = max(0, T[o + 1] - 0.008) * q; T[o + 3] *= q; T[o + 6] *= q; }
    T[1] *= q; T[0] *= q; T[2] *= q; for (const i of [3, 4, 5, 7, 10]) T[i] = M[i] + (T[i] - M[i]) * min(1, q); for (let i = 0; i < CH.N; i++) G[i] += T[i] * w; for (let i = 0; i < 3; i++) AV[i] += M[3 + i * 3] * w; if (j === 0) for (let i = 0; i < 28; i++) GA[i] += T[ARM + i] * w;
  }
  if (run > 1e-3) { const c = motion('sprint'), M = mean(c), k = mix(0.62, 1, sp); sample(c, ph, T); for (let i = 0; i < 28; i++) GA[i] += (M[ARM + i] + (T[ARM + i] - M[ARM + i]) * k) * run; } // the recorded jog carries a polearm
  // a jog with a pole keeps the shoulders very quiet: borrow some swing from the sprint
  if (run > 1e-3 && sp < 1) { const M = mean(motion('sprint')), k = run * (1 - sp) * 0.45; for (const i of [4, 7, 8, 10, 11]) G[i] += (T[i] - M[i]) * k; G[1] += (T[1] - M[1]) * k * 0.35; }
  // every recording leans in its own way: the average lean is set by speed and by the kind of body
  const L = 0.09 + 0.065 * min(v, 5) + (LEAN[set] || 0), th = 0.35 * L, mh = AV[0], ms = AV[1], mc = AV[2]; G[3] += th - mh; G[6] += (L - th) * 0.45 - ms; G[9] += (L - th) * 0.55 - mc;
  G.run = run; G.sprint = sp; return G;
}
// how far the hands of a man with empty hands are from the middle of their swing: left x y z, right x y z
const HS = new Float64Array(6); export function handSwing(ph, v, set = 'man') { gait(ph, v, set); const run = G.run, a = mean(motion((GAITS[set] || GAITS.man)[0])), b = mean(motion('sprint')); for (let s = 0; s < 2; s++) for (let i = 0; i < 3; i++) { const k = s * AN + i; HS[s * 3 + i] = GA[k] - a[ARM + k] * (1 - run) - b[ARM + k] * run; } return HS; }
// ---- what lower() hands on: pelvis offset and rotation (X..RZ), feet, and the part of the stride that belongs to trunk, head and arms
export const O = { hx: 0, hy: 0, hz: 0, rx: 0, ry: 0, rz: 0, fight: 0, act: null, X: 0, Y: 0, Z: 0, RX: 0, RY: 0, RZ: 0 }, resetO = () => { O.hx = O.hy = O.hz = O.rx = O.ry = O.rz = O.fight = 0; O.act = null; };
export const lo = { run: 0, c: 1, s: 0, sp: new Float64Array(3), ch: new Float64Array(3), hd: new Float64Array(3), aL: new Float64Array(3), aR: new Float64Array(3), tw: 0, lean: 0, pit: 0 };
const foot = () => ({ x: 0, y: 0, z: 0, p: 0, yaw: 0, r: 0, toe: undefined, knee: undefined, c: true, kw: 0 }); export const F = [foot(), foot()];
// a body's memory between frames; the stage keeps it in its animation state
export const memory = () => ({ el: new Float64Array(7), x: NaN, z: 0, yaw: 0, lx: 0, lz: 0, ax: 0, az: 0, back: false, h: 0, s: 1, wx: 0, wz: 0, wy: 0, ok: false, cut: false, foot: [0, 1].map(() => ({ go: false, lx: NaN, lz: 0, lw: 0, ly: 0, lp: 0, lr: 0, ey: 0, ep: 0, er: 0, lim: 0, on: false, x: 0, z: 0, yaw: 0, ox: 0, oz: 0, oy: 0, st: -1, fx: 0, fz: 0, fy: 0, d: 0.25 })), hip: { on: false, t: 0, last: new Float64Array(6), vel: new Float64Array(6), x0: new Float64Array(6), v0: new Float64Array(6) } });
export function forget(m) { m.four = null; m.el.fill(0); m.x = NaN; m.ok = false; m.lx = m.lz = m.ax = m.az = 0; m.back = false; m.cut = false; m.hip.on = false; m.hip.last.fill(0); m.hip.vel.fill(0); for (const f of m.foot) { f.on = false; f.st = -1; f.ox = f.oz = f.oy = f.ey = f.ep = f.er = 0; f.lx = NaN; f.lim = 0; } }
// call once per evaluated frame. S = world metres per body metre of this look (scale), l = leg length against a man's. Returns metres travelled
export function follow(a, x, z, yaw, h, S, l = 1, top = 6, still = false, stride = strideFor) {
  const m = a.mem, s = sin(yaw), c = cos(yaw); m.wx = x; m.wz = z; m.wy = yaw; m.s = S; m.h = h; if (Number.isNaN(m.x) || hypot(x - m.x, z - m.z) > 4) { forget(m); m.x = x; m.z = z; m.yaw = yaw; } m.ok = !still;
  const dx = x - m.x, dz = z - m.z, step = hypot(dx, dz), w = h > 0 ? wrap(yaw - m.yaw) / h : 0; m.x = x; m.z = z; m.yaw = yaw; if (!(h > 0)) return step; const u = S * l, k = min(1, h * 9), q = min(1, step > 0 ? (top * h) / step : 1) / (h * u), sx = (dx * c - dz * s) * q, sz = (dx * s + dz * c) * q, px = m.lx, pz = m.lz;
  m.lx += (sx - m.lx) * k; m.lz += (sz - m.lz) * k; const v = hypot(m.lx, m.lz), kk = min(1, h * 7); m.ax += (clamp((m.lx - px) / h, -8, 8) - m.ax) * kk; m.az += (clamp((m.lz - pz) / h, -8, 8) - m.az) * kk;
  a.v = v; const goal = sat((v * u - 0.10) / 0.45), was = a.move; a.move += (goal - a.move) * k; if (was < 0.02 && a.move >= 0.02) { const f = m.foot, back = (f[0].z - z) * c + (f[0].x - x) * s < (f[1].z - z) * c + (f[1].x - x) * s; a.phase = Math.floor(a.phase) + (back ? 0.6 : 0.1); } // the rear foot goes first
  if (v > 0.15) { if (m.lz < -0.30 * v) m.back = true; else if (m.lz > -0.05 * v) m.back = false; const d = clamp(m.back ? atan2(-m.lx, -m.lz) : atan2(m.lx, m.lz), -1.45, 1.45); a.dir += (d - a.dir) * min(1, h * 8); } else a.dir *= 1 - k * 0.5;
  a.phase += ((m.back ? -1 : 1) * step) / (stride(max(0.25, v)) * u); if (abs(a.phase) > 1e4) a.phase %= 1; a.turn = (a.turn || 0) + (w - (a.turn || 0)) * min(1, h * 8); a.cx += (clamp(-w * 0.08, -0.4, 0.4) - a.cx) * min(1, h * 5); return step;
}
// ---- pelvis and feet. w = half the width of the stance, o = O: what the action adds; o.act = frame of a recorded blow whose feet are used
export function lower(rig, a, l, w, o, toes = 0.16) {
  const v = a.v, m = a.move, t = a.time, kn = (a.kneel || 0) * (1 - m), mem = a.mem, th = a.dir || 0, set = a.gait || 'man', L = rig.L, act = o.act, hs = L.hip / 0.96, still = 1 - m; rig.el = mem.el; mem.el[6] = mem.h; lo.run = ss(1.5, 2.6, v); lo.c = cos(TAU * a.phase); lo.s = sin(TAU * a.phase);
  gait(a.phase, v, set); // standing: slow shift of weight from leg to leg, or a fighter's bounce; trunk and head live a little
  const rd = motion('ready'), id = motion('idle'), fight = min(1, o.fight), sd = a.seed || 0; sample(rd, t / rd.dur + sd * 3, I); sample(id, t / id.dur + sd * 5, D); const mr = mean(rd), mi = mean(id); for (let i = 0; i < CH.N; i++) I[i] = (I[i] - mr[i]) * fight + (D[i] - mi[i]) * (1 - fight);
  const lean = Math.tanh(2.6 * sin(t * 0.23 + sd * 17)) * (1 - fight) * (1 - kn) * 0.030, q = act ? 0 : 1, dyn = m * min(1, v);
  let hx = mix((lean + I[0]) * q, G[0], m) * l + o.hx * (act ? 1 : 1), hy = mix((I[1] - 0.012 - 0.035 * o.fight - abs(lean) * 0.25) * q, G[1], m) * hs + o.hy - 0.40 * kn, hz = mix(I[2] * q, G[2] + 0.012 * v, m) * l + o.hz;
  let rx = mix(o.rx + I[3] * q, G[3] + o.rx * 0.4, m) + clamp(mem.az * 0.016, -0.10, 0.13), ry = mix(o.ry + I[4] * q, G[4] + o.ry * 0.3 + th * 0.5, m), rz = mix(o.rz + (I[5] - lean * 1.5) * q, G[5] + o.rz, m) + clamp(-mem.ax * 0.008 + (a.turn || 0) * min(2.5, v) * 0.012, -0.12, 0.12);
  for (let s = 0; s < 2; s++) {
    const f = F[s], sg = s ? -1 : 1, k = LEG + s * LN, toe = L.toe || 0.125 * l; let ix, iz, iy = 0, ip = 0, yw, ic = true, knee, kw = 0, tb;
    if (act) { ix = act[k] * l + sg * (w - 0.1 * l) * 0.8; iz = act[k + 2] * l; iy = act[k + 1] * l; ip = act[k + 3]; yw = act[k + 4]; ic = act[k + 8] > 0.5; knee = act[k + 7]; kw = 1; tb = act[k + 6]; }
    else { yw = sg * (toes + (s ? 0.02 + 0.30 * o.fight : 0)); const ax = sg * (w + 0.035 * o.fight * l), az = (s ? -0.17 : 0.17) * o.fight * l + (s ? -0.02 : 0.03) * l + (s ? -0.32 : 0.18) * kn; ix = ax + sin(yw) * toe; iz = az + cos(yw) * toe; if (kn > 0 && s) { ip = 1.05 * kn; ix = mix(ix, ax, kn); iz = mix(iz, az + 0.06, kn); } }
    // the stride, turned to where the body really goes
    const wide = G[k] * l + sg * (w - 0.1 * l) * 0.75, gz = G[k + 2] * l, cd = cos(th), sn = sin(th), bk = mem.back ? 0.55 : 1, gx = wide * (1 - 0.35 * abs(sn)) + gz * sn, zz = gz * cd - wide * sn * 0.35;
    f.x = mix(ix, gx, m); f.z = mix(iz, zz, m); f.y = mix(iy, G[k + 1] * l * bk, m); f.p = mix(ip, G[k + 3] * bk, m); f.yaw = mix(yw, G[k + 4] + th * 0.7 + sg * 0.05, m); f.r = m * G[k + 5] + (act ? act[k + 5] * still : 0); f.c = m > 0.5 ? G[k + 8] > 0.5 : ic; const gk = G[k + 7] + (th * 0.7 - ry * 0.6) * m; if (kw || m > 0.01) { f.kw = min(1, m + kw); f.knee = kw ? mix(knee, gk, m) : gk; } else { f.kw = 0; f.knee = 0; } f.toe = tb === undefined || m > 0.5 ? undefined : tb;
    plant(a, s, m, l, act);
  }
  // hips pass through the same easing as the rest when the action changes, before the legs are solved: the feet do not notice
  HP[0] = hx; HP[1] = hy; HP[2] = hz; HP[3] = rx; HP[4] = ry; HP[5] = rz; hipEase(mem); hx = HP[0]; hy = HP[1]; hz = HP[2]; rx = HP[3]; ry = HP[4]; rz = HP[5];
  // the pelvis sinks just enough for the standing feet to reach the ground
  const mx = (L.th + L.sh) * 0.985, H0 = L.hip + L.hipDY, d = L.ankle - (L.ball || 0), tz = L.toe || 0.125 * l; for (let s = 0; s < 2; s++) { const f = F[s]; if (f.y > 0.03 * l) continue; const cp = cos(f.p), sp = sin(f.p), ay = (L.ball || 0) + d * cp + tz * sp, bz = d * sp - tz * cp, az = f.z + bz * cos(f.yaw) - hz, ax = f.x + bz * sin(f.yaw) - hx - (s ? -1 : 1) * L.hipX, g = a.gnd ? a.gnd[s] : clamp(a.gx * f.x + a.gz * f.z, -0.35 * l, 0.35 * l), r2 = mx * mx - az * az - ax * ax; if (r2 > 0) hy = min(hy, ay + g + f.y + sqrt(r2) - H0); }
  o.X = hx; o.Y = hy; o.Z = hz; o.RX = rx; o.RY = ry; o.RZ = rz;
  const gm = lastMean(v, set); // trunk, head and hands of the stride; the shoulders stay square to where the body faces
  const nt = still * q; for (let i = 0; i < 3; i++) { lo.sp[i] = G[6 + i] * m + I[6 + i] * nt; lo.ch[i] = G[9 + i] * m + I[9 + i] * nt; lo.hd[i] = I[12 + i] * nt + (G[12 + i] - HM[i]) * m; } lo.sp[1] -= (ry - G[4]) * 0.45 * m; lo.ch[1] -= (ry - G[4]) * 0.5 * m; lo.sp[2] -= (rz * 0.35 * still - lean * 0.6) * q; lo.sp[0] += clamp(mem.az * 0.010, -0.08, 0.10); lo.ch[2] -= clamp(rz * 0.3, -0.05, 0.05) * m;
  for (let i = 0; i < 3; i++) { lo.aL[i] = (G[ARM + i] - gm[i]) * m + I[ARM + i] * nt * 0.6; lo.aR[i] = (G[ARM + AN + i] - gm[3 + i]) * m + I[ARM + AN + i] * nt * 0.6; } lo.lean = (G[3] + G[6] + G[9]) * m; lo.tw = G[7] * m + G[10] * m;
}
const HP = new Float64Array(6), GM = new Float64Array(6), HM = new Float64Array(3);
function lastMean(v, set) { const names = GAITS[set] || GAITS.man, sp = ss(3.3, 4.9, v), run = ss(1.35, 2.25, v), W = [1 - run, run * (1 - sp), run * sp]; GM.fill(0); HM.fill(0); for (let j = 0; j < 3; j++) { if (W[j] < 1e-3) continue; const M = mean(motion(names[j])); for (let i = 0; i < 3; i++) { GM[i] += M[ARM + i] * W[j]; GM[3 + i] += M[ARM + AN + i] * W[j]; HM[i] += M[12 + i] * W[j]; } } return GM; }
function hipEase(mem) {
  const H = mem.hip, h = mem.h; if (mem.cut) { mem.cut = false; if (h > 0) { H.on = true; H.t = 0; for (let i = 0; i < 6; i++) { H.x0[i] = clamp(H.last[i] - HP[i], -0.8, 0.8); H.v0[i] = clamp(H.vel[i], -3, 3); } } }
  if (H.on) { const k = 13, t = (H.t += h), e = exp(-k * t); if (t > 0.6) H.on = false; for (let i = 0; i < 6; i++) HP[i] += (H.x0[i] + (H.v0[i] + k * H.x0[i]) * t) * e; } if (h > 0) for (let i = 0; i < 6; i++) { H.vel[i] = (HP[i] - H.last[i]) / h; H.last[i] = HP[i]; }
}
// one foot against the world
function plant(a, s, m, l, act) {
  const M = a.mem, f = F[s], Q = M.foot[s], P = M.foot[1 - s]; if (!M.ok || !(M.s > 0)) { Q.on = false; Q.st = -1; Q.ox = Q.oz = Q.oy = 0; Q.lx = NaN; return; } const S = M.s, sy = sin(M.wy), cy = cos(M.wy), h = M.h, go = m > 0.5 || !!act;
  const lock = () => { const x = f.x + Q.ox, z = f.z + Q.oz; Q.x = M.wx + (x * cy + z * sy) * S; Q.z = M.wz + (-x * sy + z * cy) * S; Q.yaw = M.wy + f.yaw + Q.oy; Q.on = true; Q.st = -1; };
  const err = () => { const dx = (Q.x - M.wx) / S, dz = (Q.z - M.wz) / S; Q.ox = dx * cy - dz * sy - f.x; Q.oz = dx * sy + dz * cy - f.z; Q.oy = wrap(Q.yaw - M.wy - f.yaw); };
  // the action changed: the foot goes on from where it is, whatever the new motion wants of it
  if ((M.cut || Q.go !== go) && Q.lx === Q.lx) { const dx = (Q.lx - M.wx) / S, dz = (Q.lz - M.wz) / S; Q.ox = dx * cy - dz * sy - f.x; Q.oz = dx * sy + dz * cy - f.z; Q.oy = wrap(Q.lw - M.wy - f.yaw); Q.ey = Q.ly - f.y; Q.ep = Q.lp - f.p; Q.er = Q.lr - f.r; Q.lim = hypot(Q.ox, Q.oz); if (!go && !Q.on) { Q.st = 0; Q.fx = Q.ox; Q.fz = Q.oz; Q.fy = Q.oy; Q.d = 0.24; } else if (Q.st >= 0) { Q.fx = Q.ox; Q.fz = Q.oz; Q.fy = Q.oy; Q.st = 0; } } Q.go = go;
  if (go) { // striding or striking: the recording says which foot carries
    if (Q.st >= 0) Q.st = -1; if (f.c) { if (!Q.on) lock(); err(); const e = hypot(Q.ox, Q.oz), yl = 0.6; Q.lim = max((act ? 0.30 : 0.15) * l, Q.lim * exp(-h * 9)); const lim = Q.lim; if (e > lim || abs(Q.oy) > yl) { const k = min(1, lim / (e || 1)); Q.ox *= k; Q.oz *= k; Q.oy = clamp(Q.oy, -yl, yl); lock(); } } else { Q.on = false; const k = exp(-h * 11); Q.ox *= k; Q.oz *= k; Q.oy *= k; }
  } else { // standing: both feet stay put until one of them is too far from where it belongs
    Q.lim = 0.6 * l; if (Q.st >= 0) { Q.st += h / Q.d; if (Q.st >= 1) { Q.ox = Q.oz = Q.oy = 0; lock(); } else { const q = Q.st, e = 1 - q * q * (3 - 2 * q), d = min(0.4, hypot(Q.fx, Q.fz) / l); Q.ox = Q.fx * e; Q.oz = Q.fz * e; Q.oy = Q.fy * e; f.y += sin(PI * q) * (0.035 + 0.14 * d) * l; f.p += sin(PI * min(1, q * 1.35)) * (0.22 + 0.5 * d) * (q < 0.74 ? 1 : 0); f.c = false; } }
    else { if (!Q.on) lock(); err(); const e = hypot(Q.ox, Q.oz) / l, y = abs(Q.oy), busy = P.st >= 0 && P.st < 0.75; if (e > 0.62) { Q.ox = Q.oz = Q.oy = 0; lock(); } else if (!busy && (e > 0.115 || y > 0.42) && (e >= hypot(P.ox, P.oz) / l || P.st >= 0 || y > 0.42)) { Q.st = 0; Q.fx = Q.ox; Q.fz = Q.oz; Q.fy = Q.oy; Q.d = 0.21 + 0.22 * min(0.5, e) + (l > 1.5 ? 0.18 : 0); Q.on = false; } }
  }
  f.x += Q.ox; f.z += Q.oz; f.yaw += Q.oy; if (Q.ey || Q.ep || Q.er) { f.y = max(0, f.y + Q.ey); f.p += Q.ep; f.r += Q.er; const k = exp(-h * 14); Q.ey *= k; Q.ep *= k; Q.er *= k; if (abs(Q.ey) + abs(Q.ep) + abs(Q.er) < 1e-3) Q.ey = Q.ep = Q.er = 0; }
  Q.lx = M.wx + (f.x * cy + f.z * sy) * S; Q.lz = M.wz + (-f.x * sy + f.z * cy) * S; Q.lw = M.wy + f.yaw; Q.ly = f.y; Q.lp = f.p; Q.lr = f.r;
}
// legs into the pose, after rig.body
export function feet(rig, a, l) {
  const pz = Math.atan(a.gz), px = Math.atan(a.gx); for (let s = 0; s < 2; s++) { const f = F[s], low = f.y < 0.02 * l ? 1 : 0.4, g = a.gnd ? a.gnd[s] : clamp(a.gx * f.x + a.gz * f.z, -0.35 * l, 0.35 * l), c = cos(f.yaw), n = sin(f.yaw); const fy = f.yaw - rig.p[rig.B.hips * 6 + 1] * 0.6; footAt(rig, s, f.x, f.y + g, f.z, f.p - (pz * c + px * n) * low, f.yaw, f.r + (px * c - pz * n) * low, f.toe, mix(fy, f.knee, f.kw * 0.8)); }
}
// ---- arms. armOf: exactly as recorded. swingArm: an empty hand, hanging at (x y z from the shoulder, elbow toward e) when he stands and swinging with the stride when he walks
export function armOf(rig, s, M, o = ARM) { const k = o + s * AN, L = rig.L, ka = (L.ua + L.fa) / 0.54, S = rig.S0[s]; rig.arm(s, S[0] + M[k] * ka, S[1] + M[k + 1] * ka, S[2] + M[k + 2] * ka, M[k + 3], M[k + 4], M[k + 5]); rig.orient(s ? rig.B.haR : rig.B.haL, rig.Rf[s], M[k + 8], M[k + 9], M[k + 10], M[k + 11], M[k + 12], M[k + 13], rig.Rhand[s]); }
export function swingArm(rig, s, m, x, y, z, ex, ey, ez, wide = 0) {
  const k = s * AN, L = rig.L, ka = (L.ua + L.fa) / 0.54, S = rig.S0[s], d = s ? lo.aR : lo.aL, q = 1 - m; x = x * q + (GA[k] + (s ? -wide : wide)) * m + (m < 1 ? d[0] * q : 0); y = y * q + GA[k + 1] * m + d[1] * q; z = z * q + GA[k + 2] * m + d[2] * q; rig.arm(s, S[0] + x * ka, S[1] + y * ka, S[2] + z * ka, ex * q + GA[k + 3] * m, ey * q + GA[k + 4] * m, ez * q + GA[k + 5] * m);
  const f = rig.Rf[s]; rig.orient(s ? rig.B.haR : rig.B.haL, f, f[2] * q + GA[k + 8] * m, f[5] * q + GA[k + 9] * m, f[8] * q + GA[k + 10] * m, f[1] * q + GA[k + 11] * m, f[4] * q + GA[k + 12] * m, f[7] * q + GA[k + 13] * m, rig.Rhand[s]);
}
// pelvis and feet of a recorded blow go to lower() through o
export function borrow(o, act, rig, l, m) { const hs = rig.L.hip / 0.96, q = 1 - m; o.act = act; o.hx += act[0] * l * q; o.hy += act[1] * hs * (1 - 0.6 * m); o.hz += act[2] * l * q; o.rx += act[3]; o.ry += act[4]; o.rz += act[5] * (1 - 0.5 * m); o.fight = 1; }
// the whole trunk: designed pitch, yaw and roll (sp cy cr), a recorded blow if there is one, the stride and the breath
export function trunk(rig, o, act, m, sp, cy, cr, breathe = 0) { const k = act ? 1 - 0.3 * m : 0, A = act || D, up = act ? 0.07 : 0, S = lo.sp, C = lo.ch; rig.body(o.X, o.Y, o.Z, o.RX, o.RY, o.RZ, sp * 0.5 + S[0] + (A[6] - up) * k + breathe * 0.5, cy * 0.4 + S[1] + A[7] * k, cr * 0.5 + S[2] + A[8] * k, sp * 0.5 + C[0] + (A[9] - up) * k + breathe, cy * 0.6 + C[1] + A[10] * k, cr * 0.5 + C[2] + A[11] * k); lo.pit = o.RX + sp + S[0] + C[0] + (A[6] + A[9]) * k; }
// ---- recorded blows. clip name of the game -> recordings that fit; vr picks one
const ACTS = { chop: ['cutA', 'cutD', 'cutA'], slash: ['cutB', 'cutC', 'cutB'], thrust: ['stab'], jab: ['stab'], over: ['stab'], smash: ['slam'], sweep: ['sweep'], gchop: ['slam'], gcleave: ['sweep'], hammer: ['hammer'], smite: ['sweep'], bash: ['bash'], stab2: ['stab'], cheer: ['cheer', 'cheer1'] }, HANDS = new Set(['chop', 'slash', 'smash', 'sweep', 'gchop', 'gcleave', 'hammer', 'smite']); // the others lend only trunk and legs
const A1 = new Float64Array(CH.N);
export function actAt(name, ct, moment, vr = 0, out = A1) { const L = ACTS[name]; if (!L) return null; const c = motion(L[Math.floor(abs(vr)) % L.length]), h = c.hit ?? 0.5, u = ct < moment ? (ct / moment) * h : h + ((ct - moment) / max(1e-3, 1 - moment)) * (1 - h); sample(c, u, out); out.hands = HANDS.has(name); return out; }
// ---- one body's change of action: rotation offsets of every bone against the new motion, thrown forward with the speed they had, dying away like a damped spring
const q0 = new Float64Array(4), q1 = new Float64Array(4), q2 = new Float64Array(4), rv = new Float64Array(3);
const eq = (P, o, q) => { const a = P[o] / 2, b = P[o + 1] / 2, c = P[o + 2] / 2, sx = sin(a), cx = cos(a), sy = sin(b), cy = cos(b), sz = sin(c), cz = cos(c); q[0] = sx * cy * cz + cx * sy * sz; q[1] = cx * sy * cz - sx * cy * sz; q[2] = cx * cy * sz - sx * sy * cz; q[3] = cx * cy * cz + sx * sy * sz; return q; };
// rotation vector that leads from b to a
const between = (a, b, r) => { const x = -b[0], y = -b[1], z = -b[2], w = b[3], X = a[3] * x + a[0] * w + a[1] * z - a[2] * y, Y = a[3] * y - a[0] * z + a[1] * w + a[2] * x, Z = a[3] * z + a[0] * y - a[1] * x + a[2] * w, W = a[3] * w - a[0] * x - a[1] * y - a[2] * z, g = W < 0 ? -1 : 1, s = hypot(X, Y, Z), k = s < 1e-6 ? 0 : (2 * atan2(s, W * g) * g) / s; r[0] = X * k; r[1] = Y * k; r[2] = Z * k; return r; };
export class Ease {
  // nb bones, cap bodies, own: bones that look after themselves while the body walks (hips and legs)
  constructor(nb, cap, own = []) { this.nb = nb; const n = nb * 6 * cap; this.a = new Float32Array(n); this.b = new Float32Array(n); this.x = new Float32Array(n); this.v = new Float32Array(n); this.t = new Float32Array(cap).fill(9); this.k = new Float32Array(cap).fill(14); this.h = new Float32Array(cap); this.seen = new Uint8Array(cap); this.own = new Uint8Array(nb); for (const b of own) if (b !== undefined) this.own[b] = 1; }
  clear(s) { this.t[s] = 9; this.seen[s] = 0; }
  // P: the new pose, changed in place. cut: the action changed this frame. k: how quickly the old motion is forgotten (1/s). all: legs too
  run(s, P, h, cut, k = 14, all = false) {
    const n = this.nb * 6, o = s * n, { a, b, x, v } = this;
    if (cut && this.seen[s] > 1 && h > 0) { this.t[s] = 0; this.k[s] = k; const ih = 1 / max(1 / 240, this.h[s]); for (let i = 0; i < n; i += 6) { if (this.own[i / 6] && !all) { for (let j = 0; j < 6; j++) x[o + i + j] = v[o + i + j] = 0; continue; } eq(a, o + i, q0); eq(b, o + i, q1); eq(P, i, q2); between(q0, q2, rv); for (let j = 0; j < 3; j++) x[o + i + j] = rv[j]; between(q0, q1, rv); const w = hypot(rv[0], rv[1], rv[2]) * ih, lim = w > 9 ? 9 / w : 1; for (let j = 0; j < 3; j++) v[o + i + j] = rv[j] * ih * lim; for (let j = 3; j < 6; j++) { const d = a[o + i + j] - P[i + j]; x[o + i + j] = abs(d) > 5 ? 0 : d; v[o + i + j] = 0; } } }
    if (this.t[s] < 1) { const t = (this.t[s] += cut ? 0 : h), kk = this.k[s], e = exp(-kk * t); if (kk * t > 7) this.t[s] = 9; else for (let i = 0; i < n; i += 6) { const X = x[o + i], Y = x[o + i + 1], Z = x[o + i + 2], vx = v[o + i], vy = v[o + i + 1], vz = v[o + i + 2], r0 = (X + (vx + kk * X) * t) * e, r1 = (Y + (vy + kk * Y) * t) * e, r2 = (Z + (vz + kk * Z) * t) * e, w = hypot(r0, r1, r2); if (w > 1e-4) { const f = sin(w / 2) / w, c = cos(w / 2), ax = r0 * f, ay = r1 * f, az = r2 * f; eq(P, i, q2); const bx = q2[0], by = q2[1], bz = q2[2], bw = q2[3], qx = c * bx + ax * bw + ay * bz - az * by, qy = c * by - ax * bz + ay * bw + az * bx, qz = c * bz + ax * by - ay * bx + az * bw, qw = c * bw - ax * bx - ay * by - az * bz, m12 = clamp(2 * (qy * qz - qw * qx), -1, 1); P[i] = -Math.asin(m12); P[i + 1] = atan2(2 * (qx * qz + qw * qy), 1 - 2 * (qx * qx + qy * qy)); P[i + 2] = atan2(2 * (qx * qy + qw * qz), 1 - 2 * (qx * qx + qz * qz)); } for (let j = 3; j < 6; j++) { const d = x[o + i + j]; if (d) P[i + j] += d * (1 + kk * t) * e; } } }
    for (let i = 0; i < n; i++) { b[o + i] = a[o + i]; a[o + i] = P[i]; } this.h[s] = h > 0 ? h : 1 / 60; if (this.seen[s] < 2) this.seen[s]++;
  }
}
// ---- keyed tracks written by hand: rows [t, ...values]. The motion flows through every key without stopping (monotone cubic); a row with one number more than its predecessor is struck: it speeds up right into the key
const K = new Float64Array(16);
function slopes(tr) { const n = tr.length, w = tr[0].length - 1, m = tr.map(() => new Float64Array(w)); for (let i = 1; i < n - 1; i++) { const A = tr[i - 1], B = tr[i], C = tr[i + 1], h0 = B[0] - A[0] || 1e-4, h1 = C[0] - B[0] || 1e-4; if (B.length > A.length && B.length > w + 1) continue; for (let k = 0; k < w; k++) { const d0 = (B[k + 1] - A[k + 1]) / h0, d1 = (C[k + 1] - B[k + 1]) / h1; m[i][k] = d0 * d1 <= 0 ? 0 : (d0 * h1 + d1 * h0) / (h0 + h1); if (m[i][k]) { const lim = 3 * min(abs(d0), abs(d1)); m[i][k] = clamp(m[i][k], -lim, lim); } } } return (tr.m = m); }
export function key(tr, t, out = K) {
  let i = 0; const n = tr.length, M = tr.m || slopes(tr); while (i < n - 2 && t >= tr[i + 1][0]) i++; const a = tr[i], b = tr[i + 1], h = b[0] - a[0] || 1e-4, u = sat((t - a[0]) / h), w = tr[0].length - 1;
  if (b.length > a.length && b.length > w + 1) { const e = u * u; for (let k = 1; k <= w; k++) out[k - 1] = a[k] + (b[k] - a[k]) * e; return out; } const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = (u3 - 2 * u2 + u) * h, h01 = 3 * u2 - 2 * u3, h11 = (u3 - u2) * h; for (let k = 1; k <= w; k++) out[k - 1] = h00 * a[k] + h10 * M[i][k - 1] + h01 * b[k] + h11 * M[i + 1][k - 1]; return out;
}
export { mix, sat, ss, wrap, clamp, TAU };
