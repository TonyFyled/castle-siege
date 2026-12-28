import { Rig } from '@enemies/rig.js';
import { strideFor, lower, resetO, O, F as FT, lo } from '@core/body.js';
import { ankleOf } from '@core/motion.js';
// ============================================================================
// HERO RIGGING — a pose is first an INTENT (about sixty numbers: where the wrists go, where the blade points, how the body leans),
// blended and layered freely, and only then solved into bone angles. Two hands never leave a two-handed grip and planted feet
// stay planted whatever is blended with whatever.
// All positions are body metres (rest pose space). Wrists and directions are in chest space: shoulders at (+-x, .165, 0), +Z ahead.
// ============================================================================
export const TAU = Math.PI * 2, { sin, cos, PI, min, max, abs, sqrt, exp, hypot, atan2 } = Math;
export const mix = (a, b, t) => a + (b - a) * t, sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }, fr = (x) => x - Math.floor(x), wrap = (d) => (d > PI ? d - TAU * Math.ceil((d - PI) / TAU) : d < -PI ? d + TAU * Math.ceil((-d - PI) / TAU) : d);
export const N = 72, V = {
  HX: 0, HY: 1, HZ: 2, HRX: 3, HRY: 4, HRZ: 5,          // hips: offset and rotation
  SP: 6, SY: 7, SR: 8,                                   // spine + chest: pitch, yaw, roll (together)
  LP: 9, LY: 10, LR: 11,                                 // where the head looks (character space)
  R: 12, RB: 15, RP: 18,                                 // right wrist, shaft direction, elbow pole
  L: 21, LB: 24, LPO: 27, LU: 30,                        // left wrist, hand z direction (0 = along the arm), elbow pole, hand up axis
  LG: 33, LD: 34,                                        // left hand on the weapon shaft: weight and distance along it
  CR: 35, CL: 36,                                        // finger curl right / left: 0 open, 1 fist
  JAW: 37, LID: 38, SW: 39,                              // open mouth, closed eyes, stance width
  F: 40,                                                 // free feet: Lx Ly Lz Lpitch Rx Ry Rz Rpitch
  FREE: 48, SPIN: 49, ROLL: 50, LIFT: 51,                // feet leave the ground plan; whole-body yaw, forward roll and height
  DRAW: 52, ARW: 53, BOW: 54,                            // bow string 0..1, arrow on the string, bow raised to aim
  SD: 55, FIGHT: 58, RT: 59, NK: 60,                     // shield facing, fighting stance 0..1, twist of the blade about its axis, right hand on the bow string
};
// ---- tracks: rows [t, a, b, ...]; smooth through every key, flat at the ends, no overshoot where the motion turns
export function track(rows) { const n = rows.length, w = rows[0].length - 1, m = rows.map(() => new Float64Array(w)); for (let i = 1; i < n - 1; i++) { const a = rows[i - 1], b = rows[i], c = rows[i + 1], h0 = b[0] - a[0] || 1e-4, h1 = c[0] - b[0] || 1e-4; for (let k = 0; k < w; k++) { const d0 = (b[k + 1] - a[k + 1]) / h0, d1 = (c[k + 1] - b[k + 1]) / h1; m[i][k] = d0 * d1 <= 0 ? 0 : (d0 * h1 + d1 * h0) / (h0 + h1); } } return { rows, m, w }; }
export function sample(tr, t, out, o = 0) { const r = tr.rows, n = r.length; if (t <= r[0][0]) { for (let k = 0; k < tr.w; k++) out[o + k] = r[0][k + 1]; return; } if (t >= r[n - 1][0]) { for (let k = 0; k < tr.w; k++) out[o + k] = r[n - 1][k + 1]; return; } let i = 0; while (t >= r[i + 1][0]) i++; const a = r[i], b = r[i + 1], h = b[0] - a[0] || 1e-4, u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = (u3 - 2 * u2 + u) * h, h01 = -2 * u3 + 3 * u2, h11 = (u3 - u2) * h; for (let k = 0; k < tr.w; k++) out[o + k] = h00 * a[k + 1] + h10 * tr.m[i][k] + h01 * b[k + 1] + h11 * tr.m[i + 1][k]; }

const G2 = new Float64Array(3), AN = new Float64Array(3);
export class HeroRig {
  constructor(skeleton) { this.rig = new Rig(skeleton); const B = this.rig.B; this.B = B; this.x = this.rig.abs[B.uaL][0]; this.aimW = new Float64Array(6); this.aimM = new Float64Array(9); this.F = [{ x: 0, y: 0, z: 0, p: 0, g: 0 }, { x: 0, y: 0, z: 0, p: 0, g: 0 }]; }
  // A: figure state (phase, v, move, dx, dz, feet: planted feet in body space, gnd: ground height under each foot, chain angles, eyes)
  solve(P, Q, A) {
    const rig = this.rig, B = this.B, F = this.F, L = rig.L, m = A.move * (1 - Q[V.FREE]), v = A.v, free = Q[V.FREE]; rig.begin(P);
    // ---- lower body: the recorded stride and the planted feet that every walker in the game has. A jump, a roll or a kick (free) takes the feet away from it
    const keep = A.move; A.move = m; resetO(); O.hx = Q[V.HX] * (1 - m * 0.6); O.hy = Q[V.HY]; O.hz = Q[V.HZ] * (1 - m); O.rx = Q[V.HRX]; O.ry = Q[V.HRY]; O.rz = Q[V.HRZ]; O.fight = Q[V.FIGHT]; lower(rig, A, 1, L.hipX * 1.08 + Q[V.SW], O); A.move = keep;
    if (free > 0) { O.X = mix(O.X, Q[V.HX], free); O.Y = mix(O.Y, Q[V.HY], free); O.Z = mix(O.Z, Q[V.HZ], free); O.RX = mix(O.RX, Q[V.HRX], free); O.RY = mix(O.RY, Q[V.HRY], free); O.RZ = mix(O.RZ, Q[V.HRZ], free); } this.hy = O.Y;
    const q = 1 - free, S = lo.sp, C = lo.ch, tw = lo.tw * q, sp = Q[V.SP], sy = Q[V.SY], sr = Q[V.SR] + A.bank * 0.6 * q; rig.body(O.X, O.Y, O.Z, O.RX, O.RY, O.RZ, sp * 0.42 + S[0] * q, sy * 0.4 + S[1] * q, sr * 0.45 + S[2] * q, sp * 0.58 + C[0] * q, sy * 0.6 + C[1] * q, sr * 0.55 + C[2] * q);
    rig.look(Q[V.LP] + lo.hd[0] * 0.5 * q, Q[V.LY] + lo.hd[1] * 0.4 * q, Q[V.LR] + lo.hd[2] * 0.4 * q); const pz = Math.atan(A.slope);
    for (let s = 0; s < 2; s++) {
      const f = FT[s], g = A.gnd[s], sg = s ? -1 : 1, low = f.y < 0.02 ? 1 : 0.4, p = f.p - pz * low * cos(f.yaw); F[s].x = f.x; F[s].z = f.z; F[s].y = f.y; ankleOf(rig, f.x, f.y + g, f.z, p, f.yaw, AN); const fy = f.yaw - O.RY * 0.6;
      if (free > 0) { const k = V.F + s * 4, pp = Q[k + 3], yaw = mix(f.yaw, sg * 0.18, free); rig.leg(s, mix(AN[0], Q[k], free), mix(AN[1], Q[k + 1] + g * 0.4 + L.ankle * cos(pp) * 0.6, free), mix(AN[2], Q[k + 2], free), mix(p, pp, free), yaw, f.r * q, undefined, mix(mix(fy, f.knee, f.kw * 0.8), yaw - O.RY * 0.6, free)); } else rig.leg(s, AN[0], AN[1], AN[2], p, f.yaw, f.r + pz * low * sin(f.yaw) * -1, f.toe, mix(fy, f.knee, f.kw * 0.8));
    }
    if (B.af1 !== undefined) this.falls(P, A, O.RX);
    // ---- arms
    let rx = Q[V.R], ry = Q[V.R + 1], rz = Q[V.R + 2]; const bx = Q[V.RB], by = Q[V.RB + 1], bz = Q[V.RB + 2], archer = B.str !== undefined;
    if (archer) { // the left arm first: it carries the bow, and the string is where the right hand has to go
      const q = sat(Q[V.BOW]), R = rig.Rc, e = A.aim * q, sy = sin(e), cy = cos(e), dx = R[3] * sy + R[6] * cy, dy = R[4] * sy + R[7] * cy, dz = R[5] * sy + R[8] * cy, S = rig.S0[0], ext = 0.515;
      rig.arm(0, mix(Q[V.L], S[0] + dx * ext, q), mix(Q[V.L + 1], S[1] + dy * ext, q), mix(Q[V.L + 2], S[2] + dz * ext, q), Q[V.LPO], Q[V.LPO + 1], Q[V.LPO + 2]); this.bow(P, Q, A);
      const nk = sat(Q[V.NK]); if (nk > 0.001) { const h = rig.hand[0], H = rig.Rhand[0], W = this.aimW, k = -0.175 - 0.47 * Q[V.DRAW] - 0.055; rx = mix(rx, h[0] - H[1] * 0.08 + W[0] * k - W[3] * 0.012, nk); ry = mix(ry, h[1] - H[4] * 0.08 + W[1] * k - W[4] * 0.012, nk); rz = mix(rz, h[2] - H[7] * 0.08 + W[2] * k - W[5] * 0.012, nk); }
    }
    rig.arm(1, rx, ry, rz, Q[V.RP], Q[V.RP + 1], Q[V.RP + 2]);
    if (bx * bx + by * by + bz * bz > 0.01) rig.grip(1, bx, by, bz); else { const f = rig.Rf[1]; rig.grip(1, f[2], f[5], f[8]); }
    if (Q[V.RT]) rig.add(B.wpn, 0, 0, Q[V.RT]);
    let lx = Q[V.L], ly = Q[V.L + 1], lz = Q[V.L + 2]; const g = archer ? 0 : sat(Q[V.LG]), H = rig.Rhand[1], n = hypot(bx, by, bz) || 1;
    if (g > 0.001) { const h = rig.hand[1], SL = rig.S0[0], d = Q[V.LD]; G2[0] = h[0] - H[1] * 0.08 + (bx / n) * d; G2[1] = h[1] - H[4] * 0.08 + (by / n) * d; G2[2] = h[2] - H[7] * 0.08 + (bz / n) * d; const dx = G2[0] - SL[0], dy = G2[1] - SL[1], dz = G2[2] - SL[2], q = 0.075 / (hypot(dx, dy, dz) || 1); lx = mix(lx, G2[0] - dx * q, g); ly = mix(ly, G2[1] - dy * q, g); lz = mix(lz, G2[2] - dz * q, g); }
    if (!archer) { rig.arm(0, lx, ly, lz, Q[V.LPO], Q[V.LPO + 1], Q[V.LPO + 2]); const f = rig.Rf[0]; let zx = Q[V.LB], zy = Q[V.LB + 1], zz = Q[V.LB + 2]; const k = max(0, 1 - hypot(zx, zy, zz)); zx += f[2] * k; zy += f[5] * k; zz += f[8] * k; zx = mix(zx, bx / n, g); zy = mix(zy, by / n, g); zz = mix(zz, bz / n, g); let ux = Q[V.LU], uy = Q[V.LU + 1], uz = Q[V.LU + 2]; const u = max(0, 1 - hypot(ux, uy, uz)); ux += f[1] * u; uy += f[4] * u; uz += f[7] * u; ux = mix(ux, f[1], g); uy = mix(uy, f[4], g); uz = mix(uz, f[7], g); rig.orient(B.haL, f, zx, zy, zz, ux, uy, uz, rig.Rhand[0]); }
    if (A.shield) { const f = rig.Rf[0]; rig.orient(B.shd, f, Q[V.SD], Q[V.SD + 1], Q[V.SD + 2], 0.02, 1, -0.06); }
    // ---- fingers, face, eyes
    for (let s = 0; s < 2; s++) { const k = s ? 'R' : 'L', q = s ? Q[V.CR] : max(Q[V.CL], g), sg = s ? 1 : -1; rig.set(B['f1' + k], 0, 0, sg * mix(0.10, 0.42, q)); rig.set(B['f2' + k], 0, 0, sg * mix(0.14, 1.42, q)); rig.set(B['f3' + k], 0, 0, sg * mix(0.10, 1.18, q)); rig.set(B['tb' + k], mix(-0.45, 0.10, q), 0, sg * mix(-0.10, 0.35, q)); }
    rig.set(B.jaw, 0.42 * sat(Q[V.JAW]), 0, 0); rig.set(B.lid, 0.95 * sat(Q[V.LID] + A.blink), 0, 0); rig.set(B.eyL, A.eyeP, A.eyeY, 0); rig.set(B.eyR, A.eyeP, A.eyeY, 0);
    if (B.orb !== undefined) { rig.set(B.orb, 0, 0, A.time * 0.9); rig.off(B.orb, 0, 0, 0.018 * sin(A.time * 1.9)); rig.set(B.or2, 0.35 * sin(A.time * 0.7), 0.35 * cos(A.time * 0.6), -A.time * (1.1 + 3 * A.power)); }
    // ---- hanging cloth and hair: chain angles are kept by the figure
    const K = A.chain; rig.set(B.cl1, K[0], -tw * 0.6 - sy * 0.25, K[4]); rig.set(B.cl2, K[1], 0, K[5]); rig.set(B.cl3, K[2], 0, K[6]); rig.set(B.cl4, K[3], 0, K[7]);
    const T = A.plait; rig.set(B.pl1, T[0], 0, T[3]); rig.set(B.pl2, T[1], 0, T[4]); rig.set(B.pl3, T[2], 0, T[5]);
  }
  // cloth before and behind the legs: a thigh or a calf pushes it away at once, it falls back in its own time
  falls(P, A, hip) {
    const B = this.B, h = A.mem.h, X = A.ap || (A.ap = new Float64Array(8)), tL = P[B.thL * 6], tR = P[B.thR * 6], kL = P[B.shL * 6], kR = P[B.shR * 6], run = A.v * A.move, lead = tL < tR ? kL : kR;
    const f1 = min(0, min(tL, tR)) * 0.86, b1 = max(0.02, max(tL, tR)) * 0.86, calf = max(tL + kL, tR + kR);
    for (let i = 0; i < 4; i++) {
      const aim = i === 0 ? min(f1, 0.02 * run) : i === 1 ? min(lead * 0.9 + 0.1, -(hip + X[0]) * 0.92 + 0.05 * run) : i === 2 ? b1 + 0.05 * run : max(-(hip + X[2]) * 0.92 * (1 - ss(0.5, 1.1, -hip)) + 0.10 * run, min(1.1, (calf - X[2]) * 0.62)), k = i & 1 ? 130 : 190, c = i & 1 ? 13 : 17;
      if (h > 0) for (let n = Math.ceil(h / 0.012), j = 0, d = h / n; j < n; j++) { X[4 + i] += ((aim - X[i]) * k - X[4 + i] * c) * d; X[i] += X[4 + i] * d; } else X[i] = aim;
      if (i === 0 && X[0] > f1) { X[0] = f1; X[4] = min(0, X[4]); } if (i === 2 && X[2] < b1) { X[2] = b1; X[6] = max(0, X[6]); } X[i] = max(-1.7, min(1.5, X[i]));
    }
    this.rig.set(B.af1, X[0], 0, 0); this.rig.set(B.af2, X[1], 0, 0); this.rig.set(B.ab1, X[2], 0, 0); this.rig.set(B.ab2, X[3], 0, 0);
  }
  // the bow hangs in the left hand or is raised along the line of aim; string, limbs and arrow follow the draw
  bow(P, Q, A) {
    const rig = this.rig, B = this.B, R = rig.Rc, q = sat(Q[V.BOW]), e = A.aim * q, sy = sin(e), c = cos(e), f = rig.Rhand[0], a = rig.Rf[0], dx = R[3] * sy + R[6] * c, dy = R[4] * sy + R[7] * c, dz = R[5] * sy + R[8] * c, ux = R[3] * c - R[6] * sy - 0.16 * R[0], uy = R[4] * c - R[7] * sy - 0.16 * R[1], uz = R[5] * c - R[8] * sy - 0.16 * R[2];
    const hx = mix(Q[V.LB], ux, q), hy = mix(Q[V.LB + 1], uy, q), hz = mix(Q[V.LB + 2], uz, q), fx = mix(Q[V.SD], dx, q), fy = mix(Q[V.SD + 1], dy, q), fz = mix(Q[V.SD + 2], dz, q); rig.orient(B.haL, a, hx, hy, hz, a[1], a[4], a[7], f); rig.orient(B.shd, f, fx, fy, fz, hx, hy, hz, this.aimM);
    const W = this.aimW; W[0] = this.aimM[2]; W[1] = this.aimM[5]; W[2] = this.aimM[8]; W[3] = this.aimM[1]; W[4] = this.aimM[4]; W[5] = this.aimM[7];
    const st = 0.47 * Q[V.DRAW] + A.twang; rig.off(B.str, 0, 0, -st); rig.set(B.bwU, -0.30 * Q[V.DRAW] - A.twang, 0, 0); rig.set(B.bwD, 0.30 * Q[V.DRAW] + A.twang, 0, 0); rig.off(B.arw, 0, Q[V.ARW] > 0.5 ? 0 : -60, -st);
  }
}
export { strideFor };
