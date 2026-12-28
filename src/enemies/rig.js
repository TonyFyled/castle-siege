// ============================================================================
// RIG — writes a compact pose array (bones*6: rx,ry,rz order YXZ, px,py,pz) from body transforms, foot targets and hand targets.
// Works in character space (rest pose space, before root scale). One shared Rig per skeleton; no allocations after construction.
// ============================================================================
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), max0 = (v) => (v > 0 ? v : 0);
// row-major 3x3 helpers on Float64Array(9)
import { eul, mul } from '@core/rot.js';
const M3 = () => new Float64Array(9);
export class Rig {
  constructor(skeleton) {
    this.n = skeleton.length; this.B = {}; skeleton.forEach((b, i) => (this.B[b.name] = i)); this.rest = skeleton.map((b) => b.pos); this.abs = skeleton.map((b) => b.abs); const B = this.B, L = (n) => Math.hypot(...skeleton[B[n]].pos);
    this.L = { th: L('shL'), sh: L('ftL'), ua: L('faL'), fa: L('haL'), ankle: skeleton[B.ftL].abs[1], hip: skeleton[B.hips].abs[1], hipX: skeleton[B.thL].pos[0], hipDY: skeleton[B.thL].pos[1], hipDZ: skeleton[B.thL].pos[2] };
    this.p = null; this.Rh = M3(); this.Rs = M3(); this.Rc = M3(); this.Pc = new Float64Array(3); this.Ph = new Float64Array(3); this.Ra = [M3(), M3()]; this.Rf = [M3(), M3()]; this.Rhand = [M3(), M3()]; this.t = M3(); this.t2 = M3(); this.hand = [new Float64Array(3), new Float64Array(3)]; this.err = 0;
    // shoulder girdle: rest shoulder and collar bone in chest space, where the shoulder is now, how far the blade follows the arm
    const at = (n) => skeleton[B[n]].abs.map((v, k) => v - skeleton[B.chest].abs[k]); this.S0 = [at('uaL'), at('uaR')]; this.C0 = B.cvL === undefined ? null : [at('cvL'), at('cvR')]; this.S = [new Float64Array(3), new Float64Array(3)]; this.Rv = [M3(), M3()]; this.cv = new Float64Array(4); this.follow = 1;
    this.L.toe = B.toL === undefined ? 0 : skeleton[B.toL].abs[2] - skeleton[B.ftL].abs[2]; this.L.ball = B.toL === undefined ? 0 : skeleton[B.toL].abs[1]; this.Rl = M3(); this.Rw = M3();
  }
  begin(pose) { this.p = pose; this.el = null; pose.fill(0); this.cv.fill(0); for (let s = 0; s < 2; s++) { const S = this.S[s], S0 = this.S0[s]; S[0] = S0[0]; S[1] = S0[1]; S[2] = S0[2]; } return this; }
  set(b, x, y, z) { const k = b * 6; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; }
  add(b, x, y, z) { const k = b * 6; this.p[k] += x; this.p[k + 1] += y; this.p[k + 2] += z; }
  off(b, x, y, z) { const k = b * 6; this.p[k + 3] = x; this.p[k + 4] = y; this.p[k + 5] = z; }
  // hips offset from rest + rotation, then spine and chest rotations; computes the chest frame in character space
  body(hx, hy, hz, hrx, hry, hrz, srx, sry, srz, crx, cry, crz) {
    const B = this.B, r = this.rest; this.off(B.hips, hx, hy, hz); this.set(B.hips, hrx, hry, hrz); this.set(B.spine, srx, sry, srz); this.set(B.chest, crx, cry, crz);
    const H = eul(this.Rh, hrx, hry, hrz), P = this.Ph; P[0] = r[B.hips][0] + hx; P[1] = r[B.hips][1] + hy; P[2] = r[B.hips][2] + hz;
    const S = r[B.spine], C = r[B.chest], t = this.t, Pc = this.Pc; const x1 = P[0] + H[0] * S[0] + H[1] * S[1] + H[2] * S[2], y1 = P[1] + H[3] * S[0] + H[4] * S[1] + H[5] * S[2], z1 = P[2] + H[6] * S[0] + H[7] * S[1] + H[8] * S[2];
    mul(this.Rs, H, eul(t, srx, sry, srz)); const R = this.Rs; Pc[0] = x1 + R[0] * C[0] + R[1] * C[1] + R[2] * C[2]; Pc[1] = y1 + R[3] * C[0] + R[4] * C[1] + R[5] * C[2]; Pc[2] = z1 + R[6] * C[0] + R[7] * C[1] + R[8] * C[2]; mul(this.Rc, R, eul(t, crx, cry, crz)); return this;
  }
  // keeps the head level and aimed: absolute pitch/yaw/roll in character space, split over neck and head
  look(pitch, yaw, roll, k = 1) { const B = this.B, p = this.p, h = B.hips * 6, s = B.spine * 6, c = B.chest * 6, bx = p[h] + p[s] + p[c], by = p[h + 1] + p[s + 1] + p[c + 1], bz = p[h + 2] + p[s + 2] + p[c + 2]; const x = clamp(pitch - bx * k, -0.9, 0.9), y = clamp(yaw - by * k, -1.2, 1.2), z = clamp(roll - bz * k, -0.5, 0.5); this.set(B.neck, x * 0.4, y * 0.4, z * 0.4); this.set(B.head, x * 0.6, y * 0.6, z * 0.6); }
  // s: 0 left, 1 right. Ankle target, foot pitch (+ = toes down), yaw and roll in character space: a planted foot does not turn with the pelvis.
  // knee: which way the knee points (yaw in the pelvis' frame), after the foot when left out
  // toe: bend of the toes against the foot; left out, they stay flat while the heel is up. Near full stretch the knee eases instead of snapping straight.
  leg(s, ax, ay, az, fp = 0, yaw = 0, roll = 0, toe, knee) {
    const B = this.B, L = this.L, th = s ? B.thR : B.thL, sh = s ? B.shR : B.shL, ft = s ? B.ftR : B.ftL, H = this.Rh, P = this.Ph, hx = s ? -L.hipX : L.hipX, hy = L.hipDY, hz = L.hipDZ;
    const wx = ax - (P[0] + H[0] * hx + H[1] * hy + H[2] * hz), wy = ay - (P[1] + H[3] * hx + H[4] * hy + H[5] * hz), wz = az - (P[2] + H[6] * hx + H[7] * hy + H[8] * hz);
    let dx = H[0] * wx + H[3] * wy + H[6] * wz, dy = H[1] * wx + H[4] * wy + H[7] * wz, dz = H[2] * wx + H[5] * wy + H[8] * wz;
    const ky = knee === undefined ? yaw - this.p[B.hips * 6 + 1] * 0.6 : knee; if (ky) { const c = Math.cos(ky), n = Math.sin(ky), x = dx * c - dz * n; dz = dx * n + dz * c; dx = x; }
    let D = Math.hypot(dx, dy, dz); const full = L.th + L.sh, mx = full * 0.9985, soft = full * 0.035, mn = Math.abs(L.th - L.sh) + 0.12 * L.th; if (D > mx - soft) { const q = mx - soft * Math.exp(-(D - mx + soft) / soft), k = q / D; dx *= k; dy *= k; dz *= k; if (D > mx) this.err = Math.max(this.err, D - mx); D = q; } else if (D < mn) { const k = mn / Math.max(D, 1e-5); dx *= k; dy *= k; dz *= k; D = mn; }
    const cosk = clamp((D * D - L.th * L.th - L.sh * L.sh) / (2 * L.th * L.sh), -1, 1), kap = Math.acos(cosk), a = L.th + L.sh * cosk, b = L.sh * Math.sin(kap), psi = Math.asin(clamp(dx / a, -0.95, 0.95)), u = a * Math.cos(psi); let th0 = Math.atan2(dz, dy) - Math.atan2(-b, -u); if (th0 > Math.PI) th0 -= 2 * Math.PI; else if (th0 < -Math.PI) th0 += 2 * Math.PI;
    this.set(th, th0, ky, psi); this.set(sh, kap, 0, 0); // the foot against the shin: R(shin)^T * R(foot)
    const T = this.t, S = mul(this.Rl, H, eul(T, th0, ky, psi)), W = mul(this.Rw, S, eul(T, kap, 0, 0)), F = eul(T, fp, yaw, roll), A = this.t2; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i * 3 + j] = W[i] * F[j] + W[3 + i] * F[3 + j] + W[6 + i] * F[6 + j]; this.setR(ft, A);
    const to = s ? B.toR : B.toL; if (to !== undefined) this.set(to, toe === undefined ? -0.92 * Math.max(0, Math.min(0.9, fp)) : toe, 0, 0);
  }
  chestFrom(v, o) { const R = this.Rc, P = this.Pc, x = v[0] - P[0], y = v[1] - P[1], z = v[2] - P[2]; o[0] = R[0] * x + R[3] * y + R[6] * z; o[1] = R[1] * x + R[4] * y + R[7] * z; o[2] = R[2] * x + R[5] * y + R[8] * z; return o; }
  // the shoulder blade follows the arm: it lifts when the hand goes up and slides round the ribs when the hand reaches ahead or across.  cv = [lift, reach] of left and right, added by the motion
  girdle(s, x, y, z) {
    if (!this.C0) return; const S0 = this.S0[s], C = this.C0[s], S = this.S[s], sg = s ? -1 : 1, l = this.L.ua + this.L.fa, up = (y - S0[1]) / l, fw = (z - S0[2]) / l, ac = (-sg * (x - S0[0])) / l, f = this.follow; let e = up > -0.45 ? (up + 0.45) * 0.30 * f : 0; e = clamp(e + this.cv[s * 2], -0.22, 0.6); const p = clamp((fw * 0.26 + max0(ac) * 0.16) * f + this.cv[s * 2 + 1], -0.35, 0.5);
    this.set(s ? this.B.cvR : this.B.cvL, 0, -sg * p, sg * e); const R = eul(this.Rv[s], 0, -sg * p, sg * e), a = S0[0] - C[0], b = S0[1] - C[1], c = S0[2] - C[2]; S[0] = C[0] + R[0] * a + R[1] * b + R[2] * c; S[1] = C[1] + R[3] * a + R[4] * b + R[5] * c; S[2] = C[2] + R[6] * a + R[7] * b + R[8] * c;
  }
  // s: 0 left 1 right; wrist target relative to the chest bone (chest space), pole = direction the elbow points to
  arm(s, x, y, z, ex, ey, ez) {
    this.girdle(s, x, y, z); const B = this.B, L = this.L, ua = s ? B.uaR : B.uaL, fa = s ? B.faR : B.faL, S = this.S[s]; let dx = x - S[0], dy = y - S[1], dz = z - S[2]; let D = Math.hypot(dx, dy, dz) || 1e-4; const mx = (L.ua + L.fa) * 0.998, mn = Math.abs(L.ua - L.fa) + 0.2 * L.ua, Dc = clamp(D, mn, mx); dx *= Dc / D; dy *= Dc / D; dz *= Dc / D; D = Dc; this.hand[s][0] = S[0] + dx; this.hand[s][1] = S[1] + dy; this.hand[s][2] = S[2] + dz;
    const nx = dx / D, ny = dy / D, nz = dz / D, e = ex * nx + ey * ny + ez * nz; let px = ex - nx * e, py = ey - ny * e, pz = ez - nz * e, pl = Math.hypot(px, py, pz); const weak = 1 - pl / (0.42 * (Math.hypot(ex, ey, ez) || 1));
    if (weak > 0) { const ax = s ? -0.35 : 0.35, q = ax * nx + 0.15 * ny - nz, w = weak * weak * (3 - 2 * weak) * pl + weak * 0.1; px += (ax - nx * q) * w; py += (0.15 - ny * q) * w; pz += (-1 - nz * q) * w; pl = Math.hypot(px, py, pz); } pl = pl || 1; px /= pl; py /= pl; pz /= pl; // the arm lies along its pole: the elbow goes back and out instead of flipping round
    const E = this.el; if (E) { // and it swings round the arm no faster than a shoulder can turn. E = the elbows of the last frame, then the time since
      const i = s * 3, q = E[i] * nx + E[i + 1] * ny + E[i + 2] * nz; let ax = E[i] - nx * q, ay = E[i + 1] - ny * q, az = E[i + 2] - nz * q; const al = Math.hypot(ax, ay, az); if (al > 0.2) { ax /= al; ay /= al; az /= al; const co = ax * px + ay * py + az * pz, lim = 15 * E[6]; if (co < Math.cos(Math.min(3.1, lim))) { let bx = px - ax * co, by = py - ay * co, bz = pz - az * co; const bl = Math.hypot(bx, by, bz); if (bl < 1e-3) { bx = ny * az - nz * ay; by = nz * ax - nx * az; bz = nx * ay - ny * ax; } else { bx /= bl; by /= bl; bz /= bl; } const c = Math.cos(lim), n = Math.sin(lim); px = ax * c + bx * n; py = ay * c + by * n; pz = az * c + bz * n; } } E[i] = px; E[i + 1] = py; E[i + 2] = pz; }
    const ca = clamp((L.ua * L.ua + D * D - L.fa * L.fa) / (2 * L.ua * D), -1, 1), sa = Math.sqrt(1 - ca * ca), ux = nx * ca + px * sa, uy = ny * ca + py * sa, uz = nz * ca + pz * sa;
    let fx = (dx - ux * L.ua) / L.fa, fy = (dy - uy * L.ua) / L.fa, fz = (dz - uz * L.ua) / L.fa; const cf = clamp(ux * fx + uy * fy + uz * fz, -1, 1), kap = -Math.acos(cf);
    let zx = fx - ux * cf, zy = fy - uy * cf, zz = fz - uz * cf, zl = Math.hypot(zx, zy, zz); if (zl < 1e-4) { zx = -px; zy = -py; zz = -pz; zl = 1; } zx /= zl; zy /= zl; zz /= zl;
    const yx = -ux, yy = -uy, yz = -uz, xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx, R = this.Ra[s]; R[0] = xx; R[1] = yx; R[2] = zx; R[3] = xy; R[4] = yy; R[5] = zy; R[6] = xz; R[7] = yz; R[8] = zz;
    if (this.C0) { const V = this.Rv[s], A = this.t2; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i * 3 + j] = V[i] * R[j] + V[3 + i] * R[3 + j] + V[6 + i] * R[6 + j]; this.setR(ua, A); } else this.setR(ua, R); this.set(fa, kap, 0, 0); mul(this.Rf[s], R, eul(this.t, kap, 0, 0));
  }
  setR(b, R) { const k = b * 6; this.p[k] = Math.asin(clamp(-R[5], -1, 1)); this.p[k + 1] = Math.atan2(R[2], R[8]); this.p[k + 2] = Math.atan2(R[3], R[4]); }
  // orient bone b (child of a frame with rotation Rp in chest space) so that its +Z = (zx,zy,zz) and its +Y is as close as possible to (yx,yy,yz)
  orient(b, Rp, zx, zy, zz, yx, yy, yz, out) {
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l; const d = yx * zx + yy * zy + yz * zz; yx -= zx * d; yy -= zy * d; yz -= zz * d; l = Math.hypot(yx, yy, yz); if (l < 1e-4) { yx = zy; yy = zz; yz = zx; const q = yx * zx + yy * zy + yz * zz; yx -= zx * q; yy -= zy * q; yz -= zz * q; l = Math.hypot(yx, yy, yz) || 1; } yx /= l; yy /= l; yz /= l;
    const xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx, A = this.t2, P = Rp; // local = P^T * [x y z]
    A[0] = P[0] * xx + P[3] * xy + P[6] * xz; A[1] = P[0] * yx + P[3] * yy + P[6] * yz; A[2] = P[0] * zx + P[3] * zy + P[6] * zz; A[3] = P[1] * xx + P[4] * xy + P[7] * xz; A[4] = P[1] * yx + P[4] * yy + P[7] * yz; A[5] = P[1] * zx + P[4] * zy + P[7] * zz; A[6] = P[2] * xx + P[5] * xy + P[8] * xz; A[7] = P[2] * yx + P[5] * yy + P[8] * yz; A[8] = P[2] * zx + P[5] * zy + P[8] * zz;
    this.setR(b, A); if (out) { out[0] = xx; out[1] = yx; out[2] = zx; out[3] = xy; out[4] = yy; out[5] = zy; out[6] = xz; out[7] = yz; out[8] = zz; }
  }
  // hand holding a shaft: shaft points along (zx,zy,zz); the wrist keeps the hand in line with the forearm as far as the grip allows
  grip(s, zx, zy, zz) { const f = this.Rf[s]; this.orient(s ? this.B.haR : this.B.haL, f, zx, zy, zz, f[1], f[4], f[7], this.Rhand[s]); }
}
export { eul, mul, M3 };
