// ============================================================================
// RIG — writes a compact pose array (bones*6: rx,ry,rz order YXZ, px,py,pz) from body transforms, foot targets and hand targets.
// Works in character space (rest pose space, before root scale). One shared Rig per skeleton; no allocations after construction.
// ============================================================================
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// row-major 3x3 helpers on Float64Array(9)
const eul = (m, x, y, z) => { const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z); m[0] = cy * cz + sy * sx * sz; m[1] = -cy * sz + sy * sx * cz; m[2] = sy * cx; m[3] = cx * sz; m[4] = cx * cz; m[5] = -sx; m[6] = -sy * cz + cy * sx * sz; m[7] = sy * sz + cy * sx * cz; m[8] = cy * cx; return m; };
const mul = (o, a, b) => { const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7], a8 = a[8], b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3], b4 = b[4], b5 = b[5], b6 = b[6], b7 = b[7], b8 = b[8]; o[0] = a0 * b0 + a1 * b3 + a2 * b6; o[1] = a0 * b1 + a1 * b4 + a2 * b7; o[2] = a0 * b2 + a1 * b5 + a2 * b8; o[3] = a3 * b0 + a4 * b3 + a5 * b6; o[4] = a3 * b1 + a4 * b4 + a5 * b7; o[5] = a3 * b2 + a4 * b5 + a5 * b8; o[6] = a6 * b0 + a7 * b3 + a8 * b6; o[7] = a6 * b1 + a7 * b4 + a8 * b7; o[8] = a6 * b2 + a7 * b5 + a8 * b8; return o; };
const M3 = () => new Float64Array(9);
export class Rig {
  constructor(skeleton) {
    this.n = skeleton.length; this.B = {}; skeleton.forEach((b, i) => (this.B[b.name] = i)); this.rest = skeleton.map((b) => b.pos); this.abs = skeleton.map((b) => b.abs); const B = this.B, L = (n) => Math.hypot(...skeleton[B[n]].pos);
    this.L = { th: L('shL'), sh: L('ftL'), ua: L('faL'), fa: L('haL'), ankle: skeleton[B.ftL].abs[1], hip: skeleton[B.hips].abs[1], hipX: skeleton[B.thL].pos[0], hipDY: skeleton[B.thL].pos[1], hipDZ: skeleton[B.thL].pos[2] };
    this.p = null; this.Rh = M3(); this.Rs = M3(); this.Rc = M3(); this.Pc = new Float64Array(3); this.Ph = new Float64Array(3); this.Ra = [M3(), M3()]; this.Rf = [M3(), M3()]; this.Rhand = [M3(), M3()]; this.t = M3(); this.t2 = M3(); this.hand = [new Float64Array(3), new Float64Array(3)]; this.err = 0;
  }
  begin(pose) { this.p = pose; pose.fill(0); return this; }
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
  // s: 0 left, 1 right. Ankle target in character space, foot pitch (+ = toes down), yaw out
  leg(s, ax, ay, az, fp = 0, yaw = 0) {
    const B = this.B, L = this.L, th = s ? B.thR : B.thL, sh = s ? B.shR : B.shL, ft = s ? B.ftR : B.ftL, H = this.Rh, P = this.Ph, hx = s ? -L.hipX : L.hipX, hy = L.hipDY, hz = L.hipDZ;
    const wx = ax - (P[0] + H[0] * hx + H[1] * hy + H[2] * hz), wy = ay - (P[1] + H[3] * hx + H[4] * hy + H[5] * hz), wz = az - (P[2] + H[6] * hx + H[7] * hy + H[8] * hz);
    let dx = H[0] * wx + H[3] * wy + H[6] * wz, dy = H[1] * wx + H[4] * wy + H[7] * wz, dz = H[2] * wx + H[5] * wy + H[8] * wz;
    if (yaw) { const c = Math.cos(yaw), n = Math.sin(yaw), x = dx * c - dz * n; dz = dx * n + dz * c; dx = x; }
    let D = Math.hypot(dx, dy, dz); const mx = (L.th + L.sh) * 0.9985, mn = Math.abs(L.th - L.sh) + 0.12 * L.th; if (D > mx) { const k = mx / D; dx *= k; dy *= k; dz *= k; this.err = Math.max(this.err, D - mx); D = mx; } else if (D < mn) { const k = mn / Math.max(D, 1e-5); dx *= k; dy *= k; dz *= k; D = mn; }
    const cosk = clamp((D * D - L.th * L.th - L.sh * L.sh) / (2 * L.th * L.sh), -1, 1), kap = Math.acos(cosk), a = L.th + L.sh * cosk, b = L.sh * Math.sin(kap), psi = Math.asin(clamp(dx / a, -0.95, 0.95)), u = a * Math.cos(psi); let th0 = Math.atan2(dz, dy) - Math.atan2(-b, -u); if (th0 > Math.PI) th0 -= 2 * Math.PI; else if (th0 < -Math.PI) th0 += 2 * Math.PI;
    this.set(th, th0, yaw, psi); this.set(sh, kap, 0, 0); const hk = this.p[B.hips * 6]; this.set(ft, fp - (hk + th0 + kap), 0, -psi * 0.7);
  }
  chestFrom(v, o) { const R = this.Rc, P = this.Pc, x = v[0] - P[0], y = v[1] - P[1], z = v[2] - P[2]; o[0] = R[0] * x + R[3] * y + R[6] * z; o[1] = R[1] * x + R[4] * y + R[7] * z; o[2] = R[2] * x + R[5] * y + R[8] * z; return o; }
  // s: 0 left 1 right; wrist target relative to the chest bone (chest space), pole = direction the elbow points to
  arm(s, x, y, z, ex, ey, ez) {
    const B = this.B, L = this.L, ua = s ? B.uaR : B.uaL, fa = s ? B.faR : B.faL, S = this.rest[ua]; let dx = x - S[0], dy = y - S[1], dz = z - S[2]; let D = Math.hypot(dx, dy, dz) || 1e-4; const mx = (L.ua + L.fa) * 0.998, mn = Math.abs(L.ua - L.fa) + 0.2 * L.ua, Dc = clamp(D, mn, mx); dx *= Dc / D; dy *= Dc / D; dz *= Dc / D; D = Dc; this.hand[s][0] = S[0] + dx; this.hand[s][1] = S[1] + dy; this.hand[s][2] = S[2] + dz;
    const nx = dx / D, ny = dy / D, nz = dz / D, e = ex * nx + ey * ny + ez * nz; let px = ex - nx * e, py = ey - ny * e, pz = ez - nz * e; const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
    const ca = clamp((L.ua * L.ua + D * D - L.fa * L.fa) / (2 * L.ua * D), -1, 1), sa = Math.sqrt(1 - ca * ca), ux = nx * ca + px * sa, uy = ny * ca + py * sa, uz = nz * ca + pz * sa;
    let fx = (dx - ux * L.ua) / L.fa, fy = (dy - uy * L.ua) / L.fa, fz = (dz - uz * L.ua) / L.fa; const cf = clamp(ux * fx + uy * fy + uz * fz, -1, 1), kap = -Math.acos(cf);
    let zx = fx - ux * cf, zy = fy - uy * cf, zz = fz - uz * cf, zl = Math.hypot(zx, zy, zz); if (zl < 1e-4) { zx = -px; zy = -py; zz = -pz; zl = 1; } zx /= zl; zy /= zl; zz /= zl;
    const yx = -ux, yy = -uy, yz = -uz, xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx, R = this.Ra[s]; R[0] = xx; R[1] = yx; R[2] = zx; R[3] = xy; R[4] = yy; R[5] = zy; R[6] = xz; R[7] = yz; R[8] = zz;
    this.setR(ua, R); this.set(fa, kap, 0, 0); mul(this.Rf[s], R, eul(this.t, kap, 0, 0));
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
