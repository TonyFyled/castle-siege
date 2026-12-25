import * as THREE from 'three';
// ============================================================================
// GEOMETRY BUILDER — merge many procedural parts into ONE BufferGeometry with per-vertex tint / material id / bone weights / chunk id.
//   const b = new GeoBuilder();
//   b.add(bevelBox(1,2,1,.05), { pos:[0,1,0], rot:[0,.3,0], scale:1, color:0x887766, mat:1, bone:3, chunk:0 });
//   mesh.geometry = b.build();
// Attributes written: position, normal, uv, color(vec3 linear tint), aMat(float), aSkin(vec3 boneA,boneB,weightA), aChunk(float), index
// opts.bone      rigid bind to one bone index
// opts.skin(v)   => [boneA, boneB, weightA] per vertex (v = Vector3 in the builder's space AFTER transform) for smooth joints
// opts.color     hex or THREE.Color, opts.colorFn(v) => Color overrides
// ============================================================================
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color();
export class GeoBuilder {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.mat = []; this.skin = []; this.chunk = []; this.idx = []; this.count = 0; this.groups = []; }
  get indexCount() { return this.idx.length; }
  add(g, o = {}) {
    if (o.matrix) _m.copy(o.matrix);
    else {
      _p.fromArray(o.pos || [0, 0, 0]); const r = o.rot || [0, 0, 0]; if (r.isQuaternion) _q.copy(r); else _q.setFromEuler(_e.set(r[0], r[1], r[2], o.order || 'XYZ'));
      const sc = o.scale === undefined ? 1 : o.scale; if (Array.isArray(sc)) _s.fromArray(sc); else _s.setScalar(sc); _m.compose(_p, _q, _s);
    }
    _nm.getNormalMatrix(_m); const flip = _m.determinant() < 0;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, base = this.count;
    if (o.color !== undefined) _c.set(o.color); else _c.setRGB(1, 1, 1);
    const cr = _c.r, cg = _c.g, cb = _c.b;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); this.pos.push(_v.x, _v.y, _v.z);
      if (N) { _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); this.nor.push(_n.x, _n.y, _n.z); } else this.nor.push(0, 1, 0);
      if (U) this.uv.push(U.getX(i), U.getY(i)); else this.uv.push(0, 0);
      if (o.colorFn) { const c = o.colorFn(_v); this.col.push(c.r, c.g, c.b); } else if (C) this.col.push(C.getX(i) * cr, C.getY(i) * cg, C.getZ(i) * cb); else this.col.push(cr, cg, cb);
      this.mat.push(o.mat || 0); this.chunk.push(o.chunk || 0);
      if (o.skin) { const k = o.skin(_v); this.skin.push(k[0], k[1], k[2]); } else this.skin.push(o.bone || 0, o.bone || 0, 1);
    }
    const start = this.idx.length;
    if (g.index) { const I = g.index; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i) + base, b = I.getX(i + 1) + base, c = I.getX(i + 2) + base; if (flip) this.idx.push(a, c, b); else this.idx.push(a, b, c); } }
    else for (let i = 0; i < P.count; i += 3) { if (flip) this.idx.push(base + i, base + i + 2, base + i + 1); else this.idx.push(base + i, base + i + 1, base + i + 2); }
    this.count += P.count; if (o.dispose !== false && g.userData && g.userData.temp) g.dispose();
    return { indexStart: start, indexCount: this.idx.length - start, vertexStart: base, vertexCount: P.count };
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.col, 3));
    g.setAttribute('aMat', f(this.mat, 1)); g.setAttribute('aSkin', f(this.skin, 3)); g.setAttribute('aChunk', f(this.chunk, 1));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
// Chamfered box: flat faces, bevels with blended normals so edges catch light. b = bevel size. jitter(rng) displaces the 8 corners for hand-cut looks.
export function bevelBox(w, h, d, b = 0.03, rng = null, jitter = 0) {
  b = Math.min(b, w * 0.45, h * 0.45, d * 0.45);
  const P = [], N = [], I = [], hx = w / 2, hy = h / 2, hz = d / 2;
  const off = []; for (let i = 0; i < 8; i++) off.push(rng ? [(rng() - 0.5) * jitter, (rng() - 0.5) * jitter, (rng() - 0.5) * jitter] : [0, 0, 0]);
  const S = (i) => [(i & 1) ? 1 : -1, (i & 2) ? 1 : -1, (i & 4) ? 1 : -1];
  // vertex on corner c belonging to face axis a
  const vert = (c, a) => { const s = S(c), o = off[c]; return [s[0] * (a === 0 ? hx : hx - b) + o[0], s[1] * (a === 1 ? hy : hy - b) + o[1], s[2] * (a === 2 ? hz : hz - b) + o[2]]; };
  const nrm = (c, a) => { const s = S(c), n = [0, 0, 0]; n[a] = s[a]; return n; };
  const push = (p, n) => { P.push(...p); N.push(...n); return P.length / 3 - 1; };
  const tri = (a, b2, c) => { // ensure outward winding (convex about the origin)
    const A = P.slice(a * 3, a * 3 + 3), B = P.slice(b2 * 3, b2 * 3 + 3), C = P.slice(c * 3, c * 3 + 3);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * (A[0] + B[0] + C[0]) + ny * (A[1] + B[1] + C[1]) + nz * (A[2] + B[2] + C[2]) < 0) I.push(a, c, b2); else I.push(a, b2, c);
  };
  const id = {}; for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) id[c * 3 + a] = push(vert(c, a), nrm(c, a));
  for (let a = 0; a < 3; a++) for (let s = 0; s < 2; s++) { const cs = []; for (let c = 0; c < 8; c++) if (((c >> a) & 1) === s) cs.push(id[c * 3 + a]); tri(cs[0], cs[1], cs[2]); tri(cs[1], cs[3], cs[2]); }
  for (let a = 0; a < 3; a++) { const o1 = (a + 1) % 3, o2 = (a + 2) % 3; for (let m = 0; m < 4; m++) { const c0 = ((m & 1) << o1) | (((m >> 1) & 1) << o2), c1 = c0 | (1 << a); const A = id[c0 * 3 + o1], B = id[c1 * 3 + o1], C = id[c0 * 3 + o2], D = id[c1 * 3 + o2]; tri(A, B, C); tri(B, D, C); } }
  for (let c = 0; c < 8; c++) tri(id[c * 3], id[c * 3 + 1], id[c * 3 + 2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  const U = []; for (let i = 0; i < P.length; i += 3) { const n = [Math.abs(N[i]), Math.abs(N[i + 1]), Math.abs(N[i + 2])]; if (n[0] > 0.5) U.push(P[i + 2], P[i + 1]); else if (n[1] > 0.5) U.push(P[i], P[i + 2]); else U.push(P[i], P[i + 1]); }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
// Tapered capsule-ish limb along +Y from y=0 to y=len with a radius profile: radii = [[t, rx, rz?], ...]
export function limb(len, radii, seg = 8, capped = true) {
  const P = [], I = [], U = []; const rows = radii.length;
  for (let r = 0; r < rows; r++) { const [t, rx, rz = rx, ox = 0, oz = 0] = radii[r]; for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; P.push(Math.cos(a) * rx + ox, t * len, Math.sin(a) * rz + oz); U.push(i / seg, t); } }
  for (let r = 0; r < rows - 1; r++) for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  if (capped) { const cap = (r, up) => { const [t, , , ox = 0, oz = 0] = radii[r], ci = P.length / 3; P.push(ox, t * len, oz); U.push(0.5, t); for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i; if (up) I.push(ci, a + 1, a); else I.push(ci, a, a + 1); } }; cap(0, false); cap(rows - 1, true); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  // weld the seam normals
  const n = g.attributes.normal; for (let r = 0; r < rows; r++) { const a = r * (seg + 1), b = a + seg; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
// Tube through points [[x,y,z],...] with constant or per-point radius
export function tube(points, radius = 0.05, seg = 6, closed = false) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal'); return new THREE.TubeGeometry(c, Math.max(2, points.length * 4), radius, seg, closed);
}
// Displace vertices along normals or arbitrary: fn(v, n, i) mutates v. Recomputes normals (welded by position when weld=true).
export function displace(g, fn, weld = true) {
  const P = g.attributes.position, N = g.attributes.normal; const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (N) n.fromBufferAttribute(N, i); fn(v, n, i); P.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); if (weld) weldNormals(g); return g;
}
export function weldNormals(g, eps = 1e3) {
  const P = g.attributes.position, N = g.attributes.normal, map = new Map(), keys = [];
  for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * eps)},${Math.round(P.getY(i) * eps)},${Math.round(P.getZ(i) * eps)}`; keys.push(k); let a = map.get(k); if (!a) map.set(k, (a = [0, 0, 0])); a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); }
  for (let i = 0; i < P.count; i++) { const a = map.get(keys[i]), l = Math.hypot(a[0], a[1], a[2]) || 1; N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); } return g;
}
// Irregular rock: noise-displaced icosphere, flattened. Returned geometry is ~unit radius.
export function rockGeometry(rng, detail = 1, rough = 0.35) {
  const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, seeds = []; for (let i = 0; i < 9; i++) seeds.push([rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1, 0.55 + rng() * 0.4]);
  for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); for (const s of seeds) { const l = Math.hypot(s[0], s[1], s[2]), d = (x * s[0] + y * s[1] + z * s[2]) / l; if (d > s[3]) { const k = (d - s[3]) * (0.6 + rough); x -= (s[0] / l) * k; y -= (s[1] / l) * k; z -= (s[2] / l) * k; } } P.setXYZ(i, x, y, z); }
  g.computeVertexNormals(); return g;
}
