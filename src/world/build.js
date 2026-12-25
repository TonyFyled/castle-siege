import * as THREE from 'three';
import { bevelBox } from '@core/geo.js';
import { makeRng, TAU } from '@core/utils.js';
import { forBlocks, courseY } from './masonry.js';
// ============================================================================
// MB — fast mesh builder for the world. Writes position, normal, uv (metres), aSt (mode/layer, occlusion, tint), color and aChunk.
// State (mode, tint, occ, col, chunk, M) applies to whatever is added next.
// ============================================================================
const TOPO = Array.from(bevelBox(1, 1, 1, 0.1).index.array);           // vertex id = corner*3 + axis
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
export const mat4 = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(s, s, s));
export class MB {
  constructor(seed = 1, cap = 8192) {
    this.n = 0; this.ni = 0; this.cap = cap; this.P = new Float32Array(cap * 3); this.N = new Float32Array(cap * 3); this.U = new Float32Array(cap * 2); this.S = new Float32Array(cap * 3); this.C = new Float32Array(cap * 3); this.K = new Float32Array(cap); this.I = new Uint32Array(cap * 3);
    this.mode = 1; this.occ = 0; this.tint = 0; this.cr = this.cg = this.cb = 1; this.chunk = -1; this.M = null; this.rng = makeRng(seed); this.chunks = []; this.split = false; this.J = []; this.divert = false;   // split: raised panels go last in the index, geometry.userData.shadowCount = indices without them
  }
  color(hex) { const c = new THREE.Color(hex); this.cr = c.r; this.cg = c.g; this.cb = c.b; return this; }
  rgb(r, g, b) { this.cr = r; this.cg = g; this.cb = b; return this; }
  set(mode, tint = 0, occ = 0) { this.mode = mode; this.tint = tint; this.occ = occ; return this; }
  with(m, fn) { const o = this.M; this.M = o ? new THREE.Matrix4().multiplyMatrices(o, m) : m; fn(this); this.M = o; return this; }
  _grow() { const c = this.cap * 2, g = (a, k, T = Float32Array) => { const b = new T(c * k); b.set(a); return b; }; this.P = g(this.P, 3); this.N = g(this.N, 3); this.U = g(this.U, 2); this.S = g(this.S, 3); this.C = g(this.C, 3); this.K = g(this.K, 1); this.cap = c; }
  vert(x, y, z, nx, ny, nz, u, v, occ = this.occ) {
    if (this.n >= this.cap) this._grow(); const i = this.n++, a = i * 3;
    if (this.M) { const e = this.M.elements; const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; const A = e[0] * nx + e[4] * ny + e[8] * nz, B = e[1] * nx + e[5] * ny + e[9] * nz, D = e[2] * nx + e[6] * ny + e[10] * nz; x = X; y = Y; z = Z; nx = A; ny = B; nz = D; }
    const l = Math.hypot(nx, ny, nz) || 1; const { P, N, S, C } = this;
    P[a] = x; P[a + 1] = y; P[a + 2] = z; N[a] = nx / l; N[a + 1] = ny / l; N[a + 2] = nz / l; this.U[i * 2] = u; this.U[i * 2 + 1] = v; S[a] = this.mode; S[a + 1] = occ; S[a + 2] = this.tint; C[a] = this.cr; C[a + 1] = this.cg; C[a + 2] = this.cb; this.K[i] = this.chunk; return i;
  }
  tri(a, b, c) { if (this.divert) { this.J.push(a, b, c); return; } if (this.ni + 3 > this.I.length) { const t = new Uint32Array(this.I.length * 2); t.set(this.I); this.I = t; } this.I[this.ni++] = a; this.I[this.ni++] = b; this.I[this.ni++] = c; }
  // CCW from outside. uv: [[u,v]x4] or omitted (planar metres, u along the longer edge)
  quad(a, b, c, d, uv, occs, nrm) {
    let nx, ny, nz; const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2]; nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx;
    if (nrm) [nx, ny, nz] = nrm;
    if (!uv) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), H = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), o = this.rng() * 7, p = this.rng() * 5; uv = L >= H ? [[o, p], [o + L, p], [o + L, p + H], [o, p + H]] : [[o, p], [o, p + L], [o + H, p + L], [o + H, p]]; }
    const o = occs || [this.occ, this.occ, this.occ, this.occ];
    const i = this.vert(a[0], a[1], a[2], nx, ny, nz, uv[0][0], uv[0][1], o[0]); this.vert(b[0], b[1], b[2], nx, ny, nz, uv[1][0], uv[1][1], o[1]); this.vert(c[0], c[1], c[2], nx, ny, nz, uv[2][0], uv[2][1], o[2]); this.vert(d[0], d[1], d[2], nx, ny, nz, uv[3][0], uv[3][1], o[3]);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3); return i;
  }
  tri3(a, b, c, uv) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; uv = uv || [[0, 0], [Math.hypot(ux, uy, uz), 0], [0, Math.hypot(vx, vy, vz)]]; const i = this.vert(...a, nx, ny, nz, ...uv[0]); this.vert(...b, nx, ny, nz, ...uv[1]); this.vert(...c, nx, ny, nz, ...uv[2]); this.tri(i, i + 1, i + 2); }
  // bevelled box centred at (x,y,z); o: {ry,rx,rz,b,j(jitter),lite,tv(random tint amount),top:[sx,sz] taper}
  box(x, y, z, w, h, d, o = {}) {
    const b = Math.min(o.b ?? 0.03, w * 0.45, h * 0.45, d * 0.45), H = [w / 2, h / 2, d / 2], rng = this.rng, L = w >= h && w >= d ? 0 : h >= d ? 1 : 2, ou = rng() * 11, ov = rng() * 7, A = (L + 1) % 3, B = (L + 2) % 3;
    const m = o.ry || o.rx || o.rz ? mat4(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0) : null, t0 = this.tint; if (o.tv) this.tint += (rng() - 0.5) * 2 * o.tv;
    const run = () => {
      const base = this.n, v = [0, 0, 0]; const tx = o.top ? o.top[0] : 1, tz = o.top ? o.top[1] : 1;
      for (let c = 0; c < 8; c++) { const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1]; const j = o.j ? [(rng() - 0.5) * o.j, (rng() - 0.5) * o.j, (rng() - 0.5) * o.j] : null;
        for (let a = 0; a < 3; a++) { for (let k = 0; k < 3; k++) v[k] = s[k] * (o.lite ? H[k] : a === k ? H[k] : H[k] - b) + (j ? j[k] : 0); if (o.top && s[1] > 0) { v[0] *= tx; v[2] *= tz; } const n = [0, 0, 0]; n[a] = s[a]; const uu = a === L ? v[A] : v[L], vv = a === L ? v[B] : a === A ? v[B] : v[A]; if (m) this.vert(v[0], v[1], v[2], n[0], n[1], n[2], uu + ou, vv + ov); else this.vert(v[0] + x, v[1] + y, v[2] + z, n[0], n[1], n[2], uu + ou, vv + ov); } }
      const cnt = o.lite ? 36 : TOPO.length; for (let i = 0; i < cnt; i += 3) this.tri(base + TOPO[i], base + TOPO[i + 1], base + TOPO[i + 2]);
    };
    if (m) this.with(m, run); else run(); this.tint = t0; return this;
  }
  // beam between two points (wood grain along it)
  beam(a, b, w, h, o = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz); const ry = Math.atan2(-dz, dx), rz = Math.asin(dy / L);
    return this.with(new THREE.Matrix4().makeTranslation((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).multiply(new THREE.Matrix4().makeRotationY(ry)).multiply(new THREE.Matrix4().makeRotationZ(rz)), () => this.box(0, 0, 0, L, h, w, { b: 0.02, ...o }));
  }
  // tapered cylinder standing on (x,y,z); uv: u along the axis, v around
  cyl(x, y, z, r0, r1, h, seg = 10, o = {}) {
    const run = () => { const ou = this.rng() * 9, ov = this.rng() * 5, base = this.n, sl = (r0 - r1) / h, rm = Math.max(r0, r1);
      for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, s = Math.sin(a), c = Math.cos(a), v = o.uvAround ? a * rm + ov : ov + a * rm; if (o.uvAround) { this.vert(s * r0, 0, c * r0, s, sl, c, v, ou); this.vert(s * r1, h, c * r1, s, sl, c, v, ou + h); } else { this.vert(s * r0, 0, c * r0, s, sl, c, ou, v); this.vert(s * r1, h, c * r1, s, sl, c, ou + h, v); } }
      for (let i = 0; i < seg; i++) { const a = base + i * 2; this.tri(a, a + 2, a + 1); this.tri(a + 1, a + 2, a + 3); }
      if (o.cap !== false) for (const top of o.bottom ? [1, 0] : [1]) { const r = top ? r1 : r0, yy = top ? h : 0; if (r < 0.01) continue; const c0 = this.vert(0, yy, 0, 0, top ? 1 : -1, 0, ou, ov); for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU; this.vert(Math.sin(a) * r, yy, Math.cos(a) * r, 0, top ? 1 : -1, 0, ou + Math.sin(a) * r, ov + Math.cos(a) * r); } for (let i = 0; i < seg; i++) if (top) this.tri(c0, c0 + 1 + i, c0 + 2 + i); else this.tri(c0, c0 + 2 + i, c0 + 1 + i); } };
    return this.with(mat4(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0), run);
  }
  // surface of revolution about (cx,cz): prof = [[y,r],...] bottom -> top. uv u = angle*ur, v = arc length (or y when vy)
  lathe(cx, cz, prof, seg, o = {}) {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, ur = o.ur || Math.max(...prof.map((p) => p[1])), uo = o.uo || 0; let v = o.v0 || 0;
    for (let j = 0; j < prof.length - 1; j++) { const [y0, r0] = prof[j], [y1, r1] = prof[j + 1], dy = y1 - y0, dr = r1 - r0, L = Math.hypot(dy, dr), ny = -dr / L, nr = dy / L; if (L < 1e-5) continue; const v0 = o.vy ? y0 : v, v1 = o.vy ? y1 : v + L; v += L; const k = o.uk ? o.uk[j] : 1; const base = this.n; const oc0 = o.occ ? o.occ(y0) : this.occ, oc1 = o.occ ? o.occ(y1) : this.occ;
      for (let i = 0; i <= seg; i++) { const a = a0 + ((a1 - a0) * i) / seg, s = Math.sin(a), c = Math.cos(a); this.vert(cx + s * r0, y0, cz + c * r0, s * nr, ny, c * nr, a * ur * k + uo, v0, oc0); this.vert(cx + s * r1, y1, cz + c * r1, s * nr, ny, c * nr, a * ur * k + uo, v1, oc1); }
      for (let i = 0; i < seg; i++) { const q = base + i * 2; if (r0 > 1e-4) this.tri(q, q + 2, q + 1); if (r1 > 1e-4) this.tri(q + 1, q + 2, q + 3); } }
    return this;
  }
  // closed curved box between radii/angles/heights
  arcBox(cx, cz, r0, r1, a0, a1, y0, y1, seg = 2, o = {}) {
    const ur = r1, uo = o.uo || 0, vo = o.vo || 0, p = (r, a, y) => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];
    for (let i = 0; i < seg; i++) { const a = a0 + ((a1 - a0) * i) / seg, b = a0 + ((a1 - a0) * (i + 1)) / seg, ua = a * ur + uo, ub = b * ur + uo;
      this.quad(p(r1, a, y0), p(r1, b, y0), p(r1, b, y1), p(r1, a, y1), [[ua, y0 + vo], [ub, y0 + vo], [ub, y1 + vo], [ua, y1 + vo]]); this.quad(p(r0, b, y0), p(r0, a, y0), p(r0, a, y1), p(r0, b, y1), [[ub, y0 + vo], [ua, y0 + vo], [ua, y1 + vo], [ub, y1 + vo]]);
      this.quad(p(r1, a, y1), p(r1, b, y1), p(r0, b, y1), p(r0, a, y1), [[ua, r1], [ub, r1], [ub, r0], [ua, r0]]); if (o.bottom !== false) this.quad(p(r0, a, y0), p(r0, b, y0), p(r1, b, y0), p(r1, a, y0), [[ua, r0], [ub, r0], [ub, r1], [ua, r1]]); }
    if (o.ends !== false) { this.quad(p(r0, a0, y0), p(r1, a0, y0), p(r1, a0, y1), p(r0, a0, y1), [[r0, y0 + vo], [r1, y0 + vo], [r1, y1 + vo], [r0, y1 + vo]]); this.quad(p(r1, a1, y0), p(r0, a1, y0), p(r0, a1, y1), p(r1, a1, y1), [[r1, y0 + vo], [r0, y0 + vo], [r0, y1 + vo], [r1, y1 + vo]]); }
    return this;
  }
  // carved stone standing proud of a face: 8 vertices with rounded edges
  panel(face, u0, u1, y0, y1, dep, o = {}) {
    const g = 0.012, b = Math.min(0.045, (u1 - u0) * 0.3, (y1 - y0) * 0.3), rng = this.rng, back = o.back ?? -0.03, uo = o.uo || 0, vo = o.vo || 0, base = this.n; const n = face.n((u0 + u1) / 2, (y0 + y1) / 2), t = face.t((u0 + u1) / 2), t1 = (rng() - 0.5) * dep * 0.5, t2 = (rng() - 0.5) * dep * 0.5; const oc = o.occ || null;
    const us = [u0, u1, u1, u0], ys = [y0, y0, y1, y1], su = [1, -1, -1, 1], sy = [1, 1, -1, -1];
    for (let i = 0; i < 4; i++) { const u = us[i] + su[i] * g, y = ys[i] + sy[i] * g, p = face.p(u, y, back); this.vert(p[0], p[1], p[2], n[0] * 0.5 - t[0] * su[i], n[1] * 0.5 - sy[i], n[2] * 0.5 - t[2] * su[i], u + uo, y + vo, oc ? oc(y) : this.occ); }
    for (let i = 0; i < 4; i++) { const u = us[i] + su[i] * (g + b), y = ys[i] + sy[i] * (g + b), p = face.p(u, y, dep - su[i] * t1 - sy[i] * t2); this.vert(p[0], p[1], p[2], n[0] - t[0] * su[i] * 0.16, n[1] - sy[i] * 0.16, n[2] - t[2] * su[i] * 0.16, u + uo, y + vo, oc ? oc(y) : this.occ); }
    this.divert = this.split && this.chunk < 0; this.tri(base + 4, base + 5, base + 6); this.tri(base + 4, base + 6, base + 7); for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; this.tri(base + j, base + k, base + 4 + k); this.tri(base + j, base + 4 + k, base + 4 + j); } this.divert = false;
  }
  // cover a face with proud stones following the shared masonry layout. courses k0..k1-1, u0..u1 (texture u)
  masonry(face, k0, k1, u0, u1, cover, o = {}) {
    const rng = this.rng, dmin = o.dmin ?? 0.015, dmax = o.dmax ?? 0.07, t0 = this.tint, vo = o.vo || 0;
    for (let k = k0; k < k1; k++) forBlocks(k, u0, u1, (a, b, ya, yb) => { a = Math.max(a, u0); b = Math.min(b, u1); ya -= vo; yb -= vo; if (o.y1 !== undefined && yb > o.y1) yb = o.y1; if (b - a < 0.16 || yb - ya < 0.12 || rng() > cover) return; if (o.skip && o.skip(a, b, ya, yb)) return; this.tint = t0 + (rng() - 0.5) * 0.5; this.panel(face, a, b, ya, yb, dmin + (dmax - dmin) * rng() * rng() + (rng() < 0.05 ? 0.035 : 0), { vo, occ: o.occ }); });
    this.tint = t0; return this;
  }
  begin(kind, row = 0, col = 0) { this._cs = { kind, row, col, i0: this.ni, v0: this.n }; this.chunk = this.chunks.length; }
  end(extra) {
    const c = this._cs, P = this.P; let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = c.v0; i < this.n; i++) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; }
    this.chunks.push({ index: this.chunks.length, indexStart: c.i0, indexCount: this.ni - c.i0, center: new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), size: new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), kind: c.kind, row: c.row, col: c.col, ...extra }); this.chunk = -1;
  }
  build({ color = false, chunk = false } = {}) {
    const g = new THREE.BufferGeometry(), n = this.n, f = (a, k) => new THREE.BufferAttribute(a.slice(0, n * k), k);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('uv', f(this.U, 2)); g.setAttribute('aSt', f(this.S, 3)); if (color) g.setAttribute('color', f(this.C, 3)); if (chunk) g.setAttribute('aChunk', f(this.K, 1));
    const nb = this.ni; let I = this.I.subarray(0, nb); if (this.J.length) { const q = new Uint32Array(nb + this.J.length); q.set(I); q.set(this.J, nb); I = q; g.userData.shadowCount = nb; } g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
// skip the raised panels in the shadow pass (they stand 3-10 cm proud: invisible in the shadow map, but 60 % of the triangles)
export function cheapShadow(m) { const g = m.geometry, n = g.userData.shadowCount; if (n) { m.onBeforeShadow = () => { g.drawRange.count = n; }; m.onAfterShadow = () => { g.drawRange.count = Infinity; }; } return m; }
// face descriptors: p(u,y,d) position, n(u,y) normal, t(u) tangent (direction of +u). u is the TEXTURE coordinate.
export const flatFace = (x, y, z, tx, tz, uo = 0, slope = null) => { const nx = -tz, nz = tx; // t x up = n
  return { p: (u, yy, d) => { const q = u - uo, e = d + (slope ? slope(yy) : 0); return [x + tx * q + nx * e, y + yy, z + tz * q + nz * e]; }, n: () => [nx, slope ? 0.28 : 0, nz], t: () => [tx, 0, tz] }; };
export const roundFace = (cx, cz, rfn, r0, uo = 0, y = 0) => ({ p: (u, yy, d) => { const a = (u - uo) / r0, r = rfn(yy) + d; return [cx + Math.sin(a) * r, y + yy, cz + Math.cos(a) * r]; }, n: (u, yy) => { const a = (u - uo) / r0, sl = (rfn(yy - 0.05) - rfn(yy + 0.05)) * 10; return [Math.sin(a), sl, Math.cos(a)]; }, t: (u) => { const a = (u - uo) / r0; return [Math.cos(a), 0, -Math.sin(a)]; } });
export { courseY };
