import * as THREE from 'three';
import { GeoBuilder, bevelBox, weldNormals } from '@core/geo.js';
// ============================================================================
// Character modelling helpers: lofts, cloth panels, curved plates, blades, skin weight functions, skeleton tables.
// Everything is modelled in rest pose: feet at y=0, facing +Z, arms hanging straight down, +X is the character's LEFT.
// ============================================================================
const TAU = Math.PI * 2;
const sgnPow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

// rings: [[x, y, z, rx, rz, n=2, tilt=0], ...] swept along +Y (or -Y). n>2 = boxier section, tilt leans the ring around X.
// o.arc [a0,a1] in turns (0 = back, .5 = front) for open panels, o.mod(u,v) radial multiplier, o.top/o.bottom caps, o.vs explicit v per ring
export function loft(rings, seg = 12, o = {}) {
  const P = [], U = [], I = [], R = rings.length, [a0, a1] = o.arc || [0, 1], open = !!o.arc, up = rings[R - 1][1] >= rings[0][1];
  for (let r = 0; r < R; r++) {
    const [x, y, z, rx, rz = rx, n = 2, tilt = 0] = rings[r], v = o.vs ? o.vs[r] : r / (R - 1), e = 2 / n;
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, a = (a0 + (a1 - a0) * u) * TAU - Math.PI / 2, m = o.mod ? o.mod(u, v, r) : 1, px = sgnPow(Math.cos(a), e) * rx * m, pz = sgnPow(Math.sin(a), e) * rz * m;
      P.push(x + px, y + pz * Math.sin(tilt) + (o.lift ? o.lift(u, v) : 0), z + pz * Math.cos(tilt)); U.push(u, v);
    }
  }
  const T = (a, b, c) => (up ? I.push(a, b, c) : I.push(a, c, b));
  for (let r = 0; r < R - 1; r++) for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; T(a, c, b); T(b, c, d); }
  const cap = (r, top) => { const g = rings[r], ci = P.length / 3; P.push(g[0], g[1] + (top ? o.topPeak || 0 : 0), g[2]); U.push(0.5, r / (R - 1)); for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i; if (top) T(ci, a + 1, a); else T(ci, a, a + 1); } };
  if (!open && o.bottom !== false) cap(0, false); if (!open && o.top !== false) cap(R - 1, true);
  const g = make(P, U, I); g.computeVertexNormals(); if (!open) seam(g, R, seg); return g;
}
function make(P, U, I) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; }
function seam(g, R, seg) { const n = g.attributes.normal; for (let r = 0; r < R; r++) { const a = r * (seg + 1), b = a + seg, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } }
// Parametric sheet: fn(u,v) -> [x,y,z], nu*nv quads. Front side = du x dv.
export function patch(nu, nv, fn, flip = false) {
  const P = [], U = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...fn(i / nu, j / nv)); U.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
  const g = make(P, U, I); g.computeVertexNormals(); return g;
}
// adds the inside of a thin sheet, offset by t
export function twoSided(g, t = 0.006) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index, n = P.count, p = [...P.array], nn = [...N.array], u = [...U.array], ix = [...I.array];
  for (let i = 0; i < n; i++) { p.push(P.getX(i) - N.getX(i) * t, P.getY(i) - N.getY(i) * t, P.getZ(i) - N.getZ(i) * t); nn.push(-N.getX(i), -N.getY(i), -N.getZ(i)); u.push(U.getX(i), U.getY(i)); }
  for (let i = 0; i < I.count; i += 3) ix.push(I.getX(i) + n, I.getX(i + 2) + n, I.getX(i + 1) + n);
  const o = make(p, u, ix); o.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); return o;
}
export const dome = (r, h, seg = 12, rows = 4, y0 = 0, n = 2) => { const g = []; for (let i = 0; i <= rows; i++) { const a = (i / rows) * Math.PI * 0.5, k = Math.max(0.02, Math.cos(a)); g.push([0, y0 + Math.sin(a) * h, 0, r[0] * k, r[1] * k, n]); } return g; };
export function ball(r, seg = 8, rows = 6) { const g = []; const [x, y, z] = Array.isArray(r) ? r : [r, r, r]; for (let i = 0; i <= rows; i++) { const a = -Math.PI / 2 + (i / rows) * Math.PI, k = Math.max(0.03, Math.cos(a)); g.push([0, Math.sin(a) * y, 0, x * k, z * k]); } return loft(g, seg, { top: false, bottom: false }); }
// rod between two points
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
export function rod(b, p, q, r0, r1, seg, opts) { _a.set(...p); _b.set(...q).sub(_a); const L = _b.length(), g = loft([[0, 0, 0, r0], [0, L, 0, r1]], seg); b.add(g, { ...opts, matrix: new THREE.Matrix4().compose(_a, new THREE.Quaternion().setFromUnitVectors(_y, _b.normalize()), new THREE.Vector3(1, 1, 1)) }); }
// flat-shaded extruded outline in the XY plane, bevelled toward a centre ridge (blades, axe heads). pts CCW [[x,y]...], half thickness t at the inset ridge, edge thickness e
export function bladeShape(pts, t, e = 0.001, inset = 0.45, c = null) {
  const n = pts.length, P = [], I = []; if (!c) { c = [0, 0]; for (const p of pts) { c[0] += p[0] / n; c[1] += p[1] / n; } }
  const tri = (a, b, d) => { const i = P.length / 3; P.push(...a, ...b, ...d); I.push(i, i + 1, i + 2); };
  for (const s of [1, -1]) for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], ip = [c[0] + (p[0] - c[0]) * inset, c[1] + (p[1] - c[1]) * inset, s * t], iq = [c[0] + (q[0] - c[0]) * inset, c[1] + (q[1] - c[1]) * inset, s * t], op = [p[0], p[1], s * e], oq = [q[0], q[1], s * e], cc = [c[0], c[1], s * t]; if (s > 0) { tri(op, oq, iq); tri(op, iq, ip); tri(ip, iq, cc); } else { tri(oq, op, iq); tri(iq, op, ip); tri(iq, ip, cc); } }
  const g = make(P, new Array((P.length / 3) * 2).fill(0), I); g.computeVertexNormals(); return g;
}
// straight blade along +Z from z0 to z1 with fuller. Flat of the blade faces +-X, edges +-Y
export function sword(z0, z1, w, t = 0.011) {
  const L = z1 - z0, rows = [[0, 1], [0.35, 0.93], [0.86, 0.72], [0.955, 0.42], [1, 0.02]], prof = [[1, 0], [0.45, 1], [0.16, 0.42], [-0.16, 0.42], [-0.45, 1], [-1, 0], [-0.45, -1], [-0.16, -0.42], [0.16, -0.42], [0.45, -1]], P = [], I = [], m = prof.length;
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < m; i++) { const j = (i + 1) % m, f = (a, k) => { const fu = rows[a][0] < 0.7 ? 1 : 2.2; return [prof[k][1] * t * 0.5 * (Math.abs(prof[k][0]) < 0.2 ? Math.min(1, prof[k][1] ? fu : 1) : 1) * Math.max(0.15, rows[a][1]), prof[k][0] * w * 0.5 * rows[a][1], z0 + L * rows[a][0]]; }, k = P.length / 3; P.push(...f(r, i), ...f(r, j), ...f(r + 1, i), ...f(r + 1, j)); I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const g = make(P, new Array((P.length / 3) * 2).fill(0), I); g.computeVertexNormals(); return g;
}
export const colorRamp = (stops) => { const cs = stops.map(([t, c]) => [t, new THREE.Color(c)]), out = new THREE.Color(); return (t) => { let i = 0; while (i < cs.length - 2 && t > cs[i + 1][0]) i++; const [a, A] = cs[i], [b, B] = cs[i + 1]; return out.copy(A).lerp(B, Math.min(1, Math.max(0, (t - a) / (b - a)))); }; };
export const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// table: [name, parentName|null, x, y, z] with ABSOLUTE rest positions -> crowd skeleton
export function makeSkeleton(table) {
  const idx = {}; table.forEach((r, i) => (idx[r[0]] = i));
  return table.map(([name, par, x, y, z]) => { const p = par === null ? null : table[idx[par]]; return { name, parent: p ? idx[par] : -1, pos: p ? [x - p[2], y - p[3], z - p[4]] : [x, y, z], abs: [x, y, z] }; });
}
// cv = shoulder blade and collar bone: it carries the arm. to = the toes: the heel lifts while they stay on the ground
export const HUMAN = [
  ['hips', null, 0, 0.96, 0], ['spine', 'hips', 0, 1.08, 0], ['chest', 'spine', 0, 1.27, 0], ['neck', 'chest', 0, 1.495, -0.01], ['head', 'neck', 0, 1.575, 0],
  ['cvL', 'chest', 0.03, 1.425, 0.01], ['uaL', 'cvL', 0.205, 1.435, 0], ['faL', 'uaL', 0.205, 1.15, 0], ['haL', 'faL', 0.205, 0.895, 0],
  ['cvR', 'chest', -0.03, 1.425, 0.01], ['uaR', 'cvR', -0.205, 1.435, 0], ['faR', 'uaR', -0.205, 1.15, 0], ['haR', 'faR', -0.205, 0.895, 0],
  ['thL', 'hips', 0.095, 0.93, 0], ['shL', 'thL', 0.095, 0.5, 0], ['ftL', 'shL', 0.095, 0.09, 0], ['toL', 'ftL', 0.095, 0.03, 0.125],
  ['thR', 'hips', -0.095, 0.93, 0], ['shR', 'thR', -0.095, 0.5, 0], ['ftR', 'shR', -0.095, 0.09, 0], ['toR', 'ftR', -0.095, 0.03, 0.125],
  ['cl1', 'chest', 0, 1.44, -0.13], ['cl2', 'cl1', 0, 1.02, -0.2],
  ['wpn', 'haR', -0.205, 0.815, 0.0], ['shd', 'faL', 0.205, 1.02, 0.0],
];
// footwear is modelled in one piece: whatever lies in front of the ball of the foot is handed over to the toes
export function toeWeights(g, table) {
  const ix = {}; table.forEach((r, i) => (ix[r[0]] = i)); const K = g.attributes.aSkin, P = g.attributes.position;
  for (const s of ['L', 'R']) { const f = ix['ft' + s], t = ix['to' + s]; if (t === undefined) continue; const z = table[t][4], a = z * 0.76, b = z * 1.24; for (let i = 0; i < K.count; i++) if ((K.getX(i) === f || K.getY(i) === f) && P.getZ(i) > a && P.getY(i) < table[f][3] * 1.6) K.setXYZ(i, t, f, ss(a, b, P.getZ(i))); }
  return g;
}
// skin weight functions for the table above. B = bone index map
export function humanSkin(B, S = {}) {
  const hipY = S.hip ?? 0.93, kneeY = S.knee ?? 0.5, ankY = S.ankle ?? 0.09, elbY = S.elbow ?? 1.15, wrY = S.wrist ?? 0.895, k = S.k ?? 1;
  const chain = (list, y) => { for (const [a, b, y0, y1] of list) { if (y >= y1) return [a, a, 1]; if (y > y0) return [a, b, ss(y0, y1, y)]; } const e = list[list.length - 1]; return [e[1], e[1], 1]; };
  const sp = [[B.head, B.neck, 1.55 * k, 1.6 * k], [B.neck, B.chest, 1.46 * k, 1.52 * k], [B.chest, B.spine, 1.16 * k, 1.34 * k], [B.spine, B.hips, 0.98 * k, 1.13 * k]];
  const torso = [[B.chest, B.spine, 1.16 * k, 1.34 * k], [B.spine, B.hips, 0.98 * k, 1.13 * k]];
  // the shoulder girdle: cloth, mail and plate over the shoulders ride on the collar bones
  const girdle = (list) => (v) => { const x = Math.abs(v.x); if (B.cvL !== undefined && v.y > 1.28 * k && x > 0.07 * k && v.y < 1.52 * k) return [v.x > 0 ? B.cvL : B.cvR, B.chest, 0.8 * ss(0.07 * k, 0.19 * k, x) * ss(1.28 * k, 1.41 * k, v.y)]; return chain(list, v.y); };
  const leg = (s) => { const L = s > 0 ? [B.thL, B.shL, B.ftL] : [B.thR, B.shR, B.ftR]; return (v) => (v.y > hipY - 0.02 * k ? [B.hips, L[0], ss(hipY - 0.02 * k, hipY + 0.07 * k, v.y) * 0.7] : chain([[L[0], L[1], kneeY - 0.055 * k, kneeY + 0.055 * k], [L[1], L[2], ankY - 0.02 * k, ankY + 0.05 * k]], v.y)); };
  const arm = (s) => { const L = s > 0 ? [B.uaL, B.faL, B.haL] : [B.uaR, B.faR, B.haR]; return (v) => chain([[L[0], L[1], elbY - 0.05 * k, elbY + 0.05 * k], [L[1], L[2], wrY - 0.02 * k, wrY + 0.03 * k]], v.y); };
  // hanging skirts follow the thighs; below the knee they pick up a little of the shins
  const skirt = (v) => { if (v.y > hipY + 0.03 * k) return [B.hips, B.hips, 1]; const f = 0.5 + 0.5 * Math.max(-1, Math.min(1, v.x / (0.1 * k))); return [B.thL, B.thR, f]; };
  const robe = (v) => { if (v.y > hipY + 0.03 * k) return [B.hips, B.hips, 1]; const f = 0.5 + 0.5 * Math.max(-1, Math.min(1, v.x / (0.13 * k))); if (v.y < kneeY - 0.02 * k) { const L = v.x >= 0 ? [B.shL, B.thL] : [B.shR, B.thR]; const c = Math.min(1, Math.abs(v.x) / (0.06 * k)); return c > 0.6 ? [L[0], L[1], 0.42 * ss(kneeY, kneeY * 0.35, v.y)] : [B.thL, B.thR, f]; } return [B.thL, B.thR, f]; };
  const cloak = (v) => (v.y > 1.4 * k ? [B.chest, B.chest, 1] : v.y > 1.14 * k ? [B.cl1, B.chest, 1 - ss(1.3 * k, 1.42 * k, v.y)] : [B.cl2, B.cl1, 1 - ss(0.9 * k, 1.14 * k, v.y)]);
  return { spine: girdle(sp), torso: girdle(torso), leg, arm, skirt, robe, cloak };
}
export { GeoBuilder, bevelBox, weldNormals };
// light tube: Catmull-Rom through points, `div` spans between points, radius may taper [r0, r1]
export function tube(points, radius = 0.02, seg = 5, div = 1.6) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), n = Math.max(2, Math.round((points.length - 1) * div)), g = new THREE.TubeGeometry(c, n, Array.isArray(radius) ? 1 : radius, seg, false);
  if (Array.isArray(radius)) { const P = g.attributes.position, q = new THREE.Vector3(); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, q); const r = radius[0] + (radius[1] - radius[0]) * (i / n); for (let j = 0; j <= seg; j++) { const k = i * (seg + 1) + j; P.setXYZ(k, q.x + (P.getX(k) - q.x) * r, q.y + (P.getY(k) - q.y) * r, q.z + (P.getZ(k) - q.z) * r); } } }
  return g;
}
