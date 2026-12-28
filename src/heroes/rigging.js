import { Rig } from '@enemies/rig.js';
import { strideFor, stanceFor } from '@enemies/anim.js';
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

const G2 = new Float64Array(3), foot = { z: 0, y: 0, p: 0 };
function gaitFoot(f, v, S, beta, heavy) {
  const run = sat((v - 1.5) / 1.3), sb = S * beta, front = sb * mix(0.44, 0.50, run), rear = front - sb;
  if (f < beta) { const q = f / beta; foot.z = front - sb * q; foot.p = q < 0.14 ? -0.30 * (1 - q / 0.14) * mix(1, 0.3, run) : q > 0.60 ? 0.80 * ss(0.60, 1, q) : 0; foot.y = 0; }
  else { const q = (f - beta) / (1 - beta), e = q - sin(TAU * q) * 0.10; foot.z = mix(rear, front, e); foot.p = q < 0.45 ? mix(0.80, 0.55, q / 0.45) : mix(0.55, -0.30 * mix(1, 0.3, run), ss(0.45, 1, q)); foot.y = (0.055 + 0.075 * min(v, 3) * heavy) * sin(PI * q) * (1 - 0.25 * q); }
}
export class HeroRig {
  constructor(skeleton) { this.rig = new Rig(skeleton); const B = this.rig.B; this.B = B; this.x = this.rig.abs[B.uaL][0]; this.aimW = new Float64Array(6); this.aimM = new Float64Array(9); this.F = [{ x: 0, y: 0, z: 0, p: 0, g: 0 }, { x: 0, y: 0, z: 0, p: 0, g: 0 }]; }
  // A: figure state (phase, v, move, dx, dz, feet: planted feet in body space, gnd: ground height under each foot, chain angles, eyes)
  solve(P, Q, A) {
    const rig = this.rig, B = this.B, F = this.F, L = rig.L, m = A.move * (1 - Q[V.FREE]), v = A.v, free = Q[V.FREE]; rig.begin(P);
    // ---- lower body
    const S = strideFor(v), beta = stanceFor(v), run = sat((v - 1.5) / 1.3), ph = A.phase, c = cos(TAU * ph), s1 = sin(TAU * ph), amp = 0.014 + 0.012 * v, shift = mix(0, beta * 0.5, run), heavy = A.heavy, back = A.dz < -0.3 ? 0.6 : 1;
    let hy = Q[V.HY] + m * ((-0.016 - 0.022 * v - amp * heavy * cos(2 * TAU * (ph - shift))) * back), hx = Q[V.HX] * (1 - m * 0.6) + m * 0.028 * heavy * cos(TAU * (ph - 0.3)) * (1 - 0.5 * run), hz = Q[V.HZ] * (1 - m) + m * 0.015 * v * A.dz;
    const hyaw = Q[V.HRY] * (1 - m * 0.75) + m * (A.hipYaw - 0.13 * c * min(1, v) * A.dz), hroll = Q[V.HRZ] + m * 0.05 * heavy * sin(TAU * (ph - 0.05)), hp = Q[V.HRX] + m * (0.04 + 0.05 * v) * A.dz;
    const w = (L.hipX * 1.08 + Q[V.SW]);
    for (let s = 0; s < 2; s++) {
      const f = F[s], sg = s ? -1 : 1, pl = A.feet[s]; gaitFoot(fr(ph + s * 0.5), v, S, beta, heavy); const lane = sg * w * mix(0.95, 0.66, run), ax = lane * abs(A.dz) + foot.z * A.dx + lane * 0.35 * abs(A.dx), az = foot.z * A.dz - lane * A.dx * 0.25;
      f.x = mix(pl.x, ax, m); f.z = mix(pl.z, az, m); f.y = mix(pl.y, foot.y, m); f.p = mix(pl.p, foot.p * (0.35 + 0.65 * A.dz), m); f.yaw = mix(pl.yaw, sg * 0.10 + A.hipYaw * 0.8, m); f.g = A.gnd[s];
      if (free > 0) { const k = V.F + s * 4; f.x = mix(f.x, Q[k], free); f.y = mix(f.y, Q[k + 1], free); f.z = mix(f.z, Q[k + 2], free); f.p = mix(f.p, Q[k + 3], free); f.yaw = mix(f.yaw, sg * 0.18, free); f.g *= 1 - free * 0.6; }
    }
    // the pelvis sinks only as far as the planted feet need
    const mx = (L.th + L.sh) * 0.985, H0 = L.hip + L.hipDY; if (free < 0.99) for (let s = 0; s < 2; s++) { const f = F[s]; if (f.y > 0.05) continue; const p = f.p, az = p > 0 ? f.z + 0.125 * (1 - cos(p)) + L.ankle * sin(p) : f.z, ay = p > 0 ? L.ankle * cos(p) + 0.125 * sin(p) : L.ankle, dz = az - hz, dx = f.x - hx - (s ? -1 : 1) * L.hipX, r2 = mx * mx - dz * dz - dx * dx; if (r2 > 0) hy = min(hy, mix(ay + f.g + sqrt(r2) - H0, hy, free)); }
    this.hy = hy;
    const tw = m * (0.10 + 0.05 * v) * c * A.dz, lean = m * (0.03 + 0.050 * v + 0.05 * run) * A.dz, side = m * -0.05 * v * 0.5 * A.dx + A.bank, sp = Q[V.SP] + lean, sy = Q[V.SY] + tw - m * A.hipYaw * 0.9, sr = Q[V.SR] - hroll * 0.9 + side;
    rig.body(hx, hy, hz, hp, hyaw, hroll, sp * 0.42, sy * 0.4, sr * 0.45, sp * 0.58, sy * 0.6, sr * 0.55); rig.look(Q[V.LP] + m * 0.03 * sin(2 * TAU * ph + 0.6), Q[V.LY], Q[V.LR]);
    for (let s = 0; s < 2; s++) { const f = F[s], p = f.p, AK = L.ankle; let ay, az; if (p >= 0) { ay = AK * cos(p) + 0.125 * sin(p); az = f.z + 0.125 + AK * sin(p) - 0.125 * cos(p); } else { ay = AK * cos(p) - 0.06 * sin(p); az = f.z - 0.06 + AK * sin(p) + 0.06 * cos(p); } if (free > 0.5) { ay = mix(ay, f.y + AK * cos(p) * 0.6, free * 2 - 1); az = mix(az, f.z, free * 2 - 1); rig.leg(s, f.x, ay + f.g, az, p, f.yaw); } else rig.leg(s, f.x, ay + f.y + f.g, az, p - A.slope * (1 - m * 0.5) * (f.y < 0.02 ? 1 : 0.4), f.yaw); }
    // ---- arms
    let rx = Q[V.R], ry = Q[V.R + 1], rz = Q[V.R + 2]; const bx = Q[V.RB], by = Q[V.RB + 1], bz = Q[V.RB + 2], archer = B.str !== undefined;
    if (archer) { // the left arm first: it carries the bow, and the string is where the right hand has to go
      const q = sat(Q[V.BOW]), R = rig.Rc, e = A.aim * q, sy = sin(e), cy = cos(e), dx = R[3] * sy + R[6] * cy, dy = R[4] * sy + R[7] * cy, dz = R[5] * sy + R[8] * cy, S = rig.rest[B.uaL], ext = 0.515;
      rig.arm(0, mix(Q[V.L], S[0] + dx * ext, q), mix(Q[V.L + 1], S[1] + dy * ext, q), mix(Q[V.L + 2], S[2] + dz * ext, q), Q[V.LPO], Q[V.LPO + 1], Q[V.LPO + 2]); this.bow(P, Q, A);
      const nk = sat(Q[V.NK]); if (nk > 0.001) { const h = rig.hand[0], H = rig.Rhand[0], W = this.aimW, k = -0.175 - 0.47 * Q[V.DRAW] - 0.055; rx = mix(rx, h[0] - H[1] * 0.08 + W[0] * k - W[3] * 0.012, nk); ry = mix(ry, h[1] - H[4] * 0.08 + W[1] * k - W[4] * 0.012, nk); rz = mix(rz, h[2] - H[7] * 0.08 + W[2] * k - W[5] * 0.012, nk); }
    }
    rig.arm(1, rx, ry, rz, Q[V.RP], Q[V.RP + 1], Q[V.RP + 2]);
    if (bx * bx + by * by + bz * bz > 0.01) rig.grip(1, bx, by, bz); else { const f = rig.Rf[1]; rig.grip(1, f[2], f[5], f[8]); }
    if (Q[V.RT]) rig.add(B.wpn, 0, 0, Q[V.RT]);
    let lx = Q[V.L], ly = Q[V.L + 1], lz = Q[V.L + 2]; const g = archer ? 0 : sat(Q[V.LG]), H = rig.Rhand[1], n = hypot(bx, by, bz) || 1;
    if (g > 0.001) { const h = rig.hand[1], SL = rig.rest[B.uaL], d = Q[V.LD]; G2[0] = h[0] - H[1] * 0.08 + (bx / n) * d; G2[1] = h[1] - H[4] * 0.08 + (by / n) * d; G2[2] = h[2] - H[7] * 0.08 + (bz / n) * d; const dx = G2[0] - SL[0], dy = G2[1] - SL[1], dz = G2[2] - SL[2], q = 0.075 / (hypot(dx, dy, dz) || 1); lx = mix(lx, G2[0] - dx * q, g); ly = mix(ly, G2[1] - dy * q, g); lz = mix(lz, G2[2] - dz * q, g); }
    if (!archer) { rig.arm(0, lx, ly, lz, Q[V.LPO], Q[V.LPO + 1], Q[V.LPO + 2]); const f = rig.Rf[0]; let zx = Q[V.LB], zy = Q[V.LB + 1], zz = Q[V.LB + 2]; const k = max(0, 1 - hypot(zx, zy, zz)); zx += f[2] * k; zy += f[5] * k; zz += f[8] * k; zx = mix(zx, bx / n, g); zy = mix(zy, by / n, g); zz = mix(zz, bz / n, g); let ux = Q[V.LU], uy = Q[V.LU + 1], uz = Q[V.LU + 2]; const u = max(0, 1 - hypot(ux, uy, uz)); ux += f[1] * u; uy += f[4] * u; uz += f[7] * u; ux = mix(ux, f[1], g); uy = mix(uy, f[4], g); uz = mix(uz, f[7], g); rig.orient(B.haL, f, zx, zy, zz, ux, uy, uz, rig.Rhand[0]); }
    if (A.shield) { const f = rig.Rf[0]; rig.orient(B.shd, f, Q[V.SD], Q[V.SD + 1], Q[V.SD + 2], 0.02, 1, -0.06); }
    // ---- fingers, face, eyes
    for (let s = 0; s < 2; s++) { const k = s ? 'R' : 'L', q = s ? Q[V.CR] : max(Q[V.CL], g), sg = s ? 1 : -1; rig.set(B['f1' + k], 0, 0, sg * mix(0.10, 0.42, q)); rig.set(B['f2' + k], 0, 0, sg * mix(0.14, 1.42, q)); rig.set(B['f3' + k], 0, 0, sg * mix(0.10, 1.18, q)); rig.set(B['tb' + k], mix(-0.45, 0.10, q), 0, sg * mix(-0.10, 0.35, q)); }
    rig.set(B.jaw, 0.42 * sat(Q[V.JAW]), 0, 0); rig.set(B.lid, 0.95 * sat(Q[V.LID] + A.blink), 0, 0); rig.set(B.eyL, A.eyeP, A.eyeY, 0); rig.set(B.eyR, A.eyeP, A.eyeY, 0);
    if (B.orb !== undefined) { rig.set(B.orb, 0, 0, A.time * 0.9); rig.off(B.orb, 0, 0, 0.018 * sin(A.time * 1.9)); rig.set(B.or2, 0.35 * sin(A.time * 0.7), 0.35 * cos(A.time * 0.6), -A.time * (1.1 + 3 * A.power)); }
    // ---- hanging cloth and hair: chain angles are kept by the figure
    const K = A.chain; rig.set(B.cl1, K[0], -tw * 0.5 - sy * 0.25, K[4]); rig.set(B.cl2, K[1], 0, K[5]); rig.set(B.cl3, K[2], 0, K[6]); rig.set(B.cl4, K[3], 0, K[7]);
    const T = A.plait; rig.set(B.pl1, T[0], 0, T[3]); rig.set(B.pl2, T[1], 0, T[4]); rig.set(B.pl3, T[2], 0, T[5]);
  }
  // the bow hangs in the left hand or is raised along the line of aim; string, limbs and arrow follow the draw
  bow(P, Q, A) {
    const rig = this.rig, B = this.B, R = rig.Rc, q = sat(Q[V.BOW]), e = A.aim * q, sy = sin(e), c = cos(e), f = rig.Rhand[0], a = rig.Rf[0], dx = R[3] * sy + R[6] * c, dy = R[4] * sy + R[7] * c, dz = R[5] * sy + R[8] * c, ux = R[3] * c - R[6] * sy - 0.16 * R[0], uy = R[4] * c - R[7] * sy - 0.16 * R[1], uz = R[5] * c - R[8] * sy - 0.16 * R[2];
    const hx = mix(Q[V.LB], ux, q), hy = mix(Q[V.LB + 1], uy, q), hz = mix(Q[V.LB + 2], uz, q), fx = mix(Q[V.SD], dx, q), fy = mix(Q[V.SD + 1], dy, q), fz = mix(Q[V.SD + 2], dz, q); rig.orient(B.haL, a, hx, hy, hz, a[1], a[4], a[7], f); rig.orient(B.shd, f, fx, fy, fz, hx, hy, hz, this.aimM);
    const W = this.aimW; W[0] = this.aimM[2]; W[1] = this.aimM[5]; W[2] = this.aimM[8]; W[3] = this.aimM[1]; W[4] = this.aimM[4]; W[5] = this.aimM[7];
    const st = 0.47 * Q[V.DRAW] + A.twang; rig.off(B.str, 0, 0, -st); rig.set(B.bwU, -0.30 * Q[V.DRAW] - A.twang, 0, 0); rig.set(B.bwD, 0.30 * Q[V.DRAW] + A.twang, 0, 0); rig.off(B.arw, 0, Q[V.ARW] > 0.5 ? 0 : -60, -st);
  }
}
export { strideFor, stanceFor };
