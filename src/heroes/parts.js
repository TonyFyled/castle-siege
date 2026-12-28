import * as THREE from 'three';
import { GeoBuilder, bevelBox, loft, patch, twoSided, dome, ball, bladeShape, sword, makeSkeleton, humanSkin, HUMAN, ss, tube, toeWeights } from '@enemies/mesh.js';
import { bakeWear } from '@enemies/armor.js';
// ============================================================================
// HERO PARTS — sculpted heads, jointed hands, layered plate, tailored cloth. Everything a hero wears is assembled from here.
// Rest pose as for the soldiers: feet at y = 0, facing +Z, arms straight down, +X is the character's LEFT.
// Materials and patterns: enemies/armor.js, plus the hero patterns 20..32 of material.js.
// ============================================================================
export const TAU = Math.PI * 2, X = 0.222, EYE = [0.0318, 1.692, 0.0672];
export { GeoBuilder, bevelBox, loft, patch, twoSided, dome, ball, bladeShape, sword, ss, tube };
const { sin, cos, abs, exp, pow, max, min, sign, PI } = Math;
const g1 = (x, w) => exp(-(x * x) / (w * w)), G = (x, y, wx, wy) => exp(-(x * x) / (wx * wx) - (y * y) / (wy * wy));

// ---------------------------------------------------------------- skeleton
export function heroTable({ x = X, hip = 0.1, bow = false, orb = false, falls = false } = {}) {
  const t = HUMAN.map(([n, p, a, y, z]) => (/^(ua|fa|ha|wpn|shd)/.test(n) ? [n, p, sign(a) * x, y, z] : /^(th|sh|ft|to)[LR]$/.test(n) ? [n, p, sign(a) * hip, y, z] : [n, p, a, y, z]));
  if (bow) t[t.findIndex((r) => r[0] === 'shd')] = ['shd', 'haL', x, 0.815, 0];
  t.push(['cl3', 'cl2', 0, 0.68, -0.27], ['cl4', 'cl3', 0, 0.36, -0.31], ['pl1', 'head', 0, 1.79, -0.09], ['pl2', 'pl1', 0, 1.62, -0.15], ['pl3', 'pl2', 0, 1.36, -0.17], ['jaw', 'head', 0, 1.655, -0.012], ['lid', 'head', 0, EYE[1], EYE[2]], ['eyL', 'head', EYE[0], EYE[1], EYE[2]], ['eyR', 'head', -EYE[0], EYE[1], EYE[2]]);
  for (const s of [1, -1]) { const k = s > 0 ? 'L' : 'R', px = s * (x + 0.013); t.push(['f1' + k, 'ha' + k, px, 0.846, 0], ['f2' + k, 'f1' + k, px, 0.806, 0], ['f3' + k, 'f2' + k, px, 0.779, 0], ['tb' + k, 'ha' + k, s * (x + 0.004), 0.873, 0.026]); }
  if (bow) t.push(['bwU', 'shd', x, 1.13, 0], ['bwD', 'shd', x, 0.5, 0], ['str', 'shd', x, 0.815, 0], ['arw', 'shd', x, 0.815, 0]);
  if (falls) t.push(['af1', 'hips', 0, 0.96, 0.150], ['af2', 'af1', 0, 0.56, 0.225], ['ab1', 'hips', 0, 0.96, -0.150], ['ab2', 'ab1', 0, 0.56, -0.225]);
  if (orb) t.push(['orb', 'wpn', -x, 0.815, 1.02], ['or2', 'wpn', -x, 0.815, 1.02]);
  return t;
}
export function rigged(table, opt) {
  const ids = {}; table.forEach((r, i) => (ids[r[0]] = i)); const S = humanSkin(ids); S.ids = ids; const B = ids; // opt.hip is a width, not the height the skin wants
  const down = [[1.42, B.chest, B.cl1], [1.12, B.cl1, B.cl2], [0.76, B.cl2, B.cl3], [0.44, B.cl3, B.cl4]];
  S.cloak = (v) => { for (const [y, a, b] of down) { if (v.y > y + 0.1) return [a, a, 1]; if (v.y > y - 0.1) return [a, b, ss(y - 0.1, y + 0.1, v.y)]; } return [B.cl4, B.cl4, 1]; };
  S.plait = (v) => (v.y > 1.8 ? [B.head, B.head, 1] : v.y > 1.68 ? [B.head, B.pl1, ss(1.68, 1.8, v.y)] : v.y > 1.52 ? [B.pl1, B.pl2, ss(1.52, 1.66, v.y)] : [B.pl2, B.pl3, ss(1.24, 1.42, v.y)]);
  // the long cloth before and behind the legs swings on its own two joints: it lies on the thigh and hangs from the knee
  S.fall = (v) => { const a = v.z > 0 ? B.af1 : B.ab1, b = v.z > 0 ? B.af2 : B.ab2; if (a === undefined) return S.robe(v); return v.y > 0.90 ? [a, B.hips, 1 - ss(0.90, 0.99, v.y)] : v.y > 0.64 ? [a, a, 1] : [a, b, ss(0.48, 0.64, v.y)]; };
  return S;
}
export const start = (opt) => { const table = heroTable(opt), S = rigged(table, opt), b = new GeoBuilder(); return { b, S, I: S.ids, table, x: opt?.x ?? X, hip: opt?.hip ?? 0.1 }; };
export function finish(k) { const geometry = bakeWear(toeWeights(k.b.build(), k.table), { cell: 0.021, reach: 5 }); return { geometry, skeleton: makeSkeleton(k.table), tris: geometry.index.count / 3 }; }

// ---------------------------------------------------------------- generic pieces
export const ring = (rows, x = 0) => rows.map((r) => [x + (r[5] || 0), r[0], r[3] || 0, r[1], r[2], r[4] || 2]);
export function loftZ(rings, seg, o = {}) { const g = loft(rings.map(([z, y, rx, ry, n = 2.4, x = 0]) => [x, z, y, rx, ry, n]), seg, o), P = g.attributes.position, N = g.attributes.normal, I = g.index; for (const A of [P, N]) for (let i = 0; i < A.count; i++) { const y = A.getY(i); A.setY(i, A.getZ(i)); A.setZ(i, y); } for (let i = 0; i < I.count; i += 3) { const a = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, a); } return g; }
// pipe through a polyline (no smoothing): trims, straps, cords. r may be a function of 0..1; flat < 1 squashes it against dir `up`
export function pipe(pts, r = 0.006, seg = 5, { closed = false, flat = 1, out = null } = {}) {
  const n = pts.length, P = [], I = [], U = [], T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), a = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = pts[i], q0 = pts[closed ? (i + n - 1) % n : max(0, i - 1)], q1 = pts[closed ? (i + 1) % n : min(n - 1, i + 1)]; T.set(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]).normalize();
    if (out) { const o = out(p, i / (n - 1 || 1)); A.set(o[0], o[1], o[2]); } else A.set(abs(T.y) > 0.9 ? 1 : 0, abs(T.y) > 0.9 ? 0 : 1, 0); A.addScaledVector(T, -A.dot(T)).normalize(); B.crossVectors(T, A);
    const R = typeof r === 'function' ? r(i / (n - 1 || 1)) : r; for (let j = 0; j <= seg; j++) { const w = (j / seg) * TAU; a.copy(B).multiplyScalar(cos(w) * R); c.copy(A).multiplyScalar(sin(w) * R * flat); P.push(p[0] + a.x + c.x, p[1] + a.y + c.y, p[2] + a.z + c.z); U.push(j / seg, i / (n - 1 || 1)); }
  }
  const m = closed ? n : n - 1; for (let i = 0; i < m; i++) for (let j = 0; j < seg; j++) { const p = i * (seg + 1) + j, q = ((i + 1) % n) * (seg + 1) + j; I.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const curve = (pts, n) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'); return c.getPoints(n).map((p) => [p.x, p.y, p.z]); };
export const cord = (pts, r, seg = 5, div = 4, o) => pipe(curve(pts, (pts.length - 1) * div), r, seg, o);
// the outline of one loft ring as points (same angles as loft): for trims and rivets on plate edges
export function rim([x, y, z, rx, rz, n = 2, tilt = 0], seg, arc = [0, 1], push = 0, mod = null, v = 0) { const o = [], e = 2 / n; for (let i = 0; i <= seg; i++) { const u = i / seg, a = (arc[0] + (arc[1] - arc[0]) * u) * TAU - PI / 2, c = cos(a), s = sin(a), m = mod ? mod(u, v) : 1, px = sign(c) * pow(abs(c), e) * (rx * m + push), pz = sign(s) * pow(abs(s), e) * (rz * m + push); o.push([x + px, y + pz * sin(tilt), z + pz * cos(tilt)]); } return o; }
// a plate with turned edges: rows as in ring(), trims top/bottom in brass, optional rivets
export function plate(b, rows, o = {}) {
  const { seg = 20, arc = null, color, mat = 1, chunk = 0, skin, bone, x = 0, trim = 0.0055, trimColor = 0xc79c48, trimMat = 8, top = true, bottom = true, sides = true, mod = null, rivets = 0, two = false, trimChunk = 0 } = o, R = ring(rows, x), base = { skin, bone };
  const g = loft(R, seg, { arc: arc || undefined, top: false, bottom: false, mod }); b.add(two ? twoSided(g, 0.006) : g, { ...base, mat, chunk, color }); if (!trim) return;
  const t = { ...base, mat: trimMat, chunk: trimChunk, color: trimColor }, a = arc || [0, 1], N = R.length - 1, out = (p) => [p[0] - x, 0, p[2]];
  if (bottom) b.add(pipe(rim(R[0], seg, a, 0.001, mod, 0), trim, 3, { closed: false, flat: 0.8, out }), t); if (top) b.add(pipe(rim(R[N], seg, a, 0.001, mod, 1), trim, 3, { closed: false, flat: 0.8, out }), t);
  if (arc && sides) for (const u of [0, 1]) { const pts = R.map((r, i) => rim(r, 1, a, 0.001, mod, i / N)[u]); b.add(pipe(pts, trim, 3, { flat: 0.8, out }), t); }
  if (rivets) for (const r of [R[0], R[N]]) { const pts = rim([r[0], r[1] + (r === R[0] ? 0.016 : -0.016), r[2], r[3], r[4], r[5]], rivets, a, 0.002, mod, r === R[0] ? 0 : 1); for (const p of pts) b.add(ball([0.0052, 0.0052, 0.0052], 5, 3), { ...base, mat: trimMat, color: trimColor, pos: p }); }
}
export const rivet = (b, p, r, o) => b.add(ball([r, r, r], 6, 3), { mat: 8, color: 0xc79c48, pos: p, ...o });

// ---------------------------------------------------------------- head
const ROWS = [[1.556, 0.036, 0.040, -0.036], [1.572, 0.048, 0.070, -0.050], [1.588, 0.0555, 0.0885, -0.058], [1.608, 0.0620, 0.0915, -0.066], [1.630, 0.0670, 0.0925, -0.074], [1.650, 0.0712, 0.0930, -0.084], [1.670, 0.0748, 0.0925, -0.093], [1.692, 0.0765, 0.0905, -0.099], [1.712, 0.0772, 0.0930, -0.1035], [1.740, 0.0785, 0.0925, -0.106], [1.770, 0.0770, 0.0835, -0.104], [1.800, 0.0680, 0.0625, -0.092], [1.822, 0.0500, 0.0360, -0.070], [1.838, 0.0260, 0.0100, -0.042], [1.844, 0.0030, -0.0140, -0.020]];
const YS = (() => { const y = [1.556, 1.565, 1.573, 1.580, 1.586, 1.592, 1.598, 1.604, 1.609, 1.6135, 1.617, 1.6195, 1.6213, 1.6237, 1.6256, 1.628, 1.631, 1.635, 1.6385, 1.642, 1.6455, 1.649, 1.653, 1.657, 1.661, 1.665, 1.669, 1.673, 1.677, 1.681, 1.685, 1.689, 1.693, 1.697, 1.701, 1.705, 1.709, 1.713, 1.718, 1.724, 1.732, 1.742, 1.753, 1.765, 1.778, 1.791, 1.803, 1.814, 1.824, 1.832, 1.838, 1.842, 1.844]; return y; })();
function headRow(y) { let i = 0; while (i < ROWS.length - 2 && y > ROWS[i + 1][0]) i++; const a = ROWS[max(0, i - 1)], b = ROWS[i], c = ROWS[i + 1], d = ROWS[min(ROWS.length - 1, i + 2)], t = (y - b[0]) / (c[0] - b[0]), o = []; for (let k = 1; k < 4; k++) { const m0 = ((c[k] - a[k]) / (c[0] - a[0] || 1)) * (c[0] - b[0]), m1 = ((d[k] - b[k]) / (d[0] - b[0] || 1)) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t; o.push((2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m1); } return o; }
// f: jaw width, chin, brow, nose (length/width), cheek, lips, gaunt, age   (1 = an average man)
export function headPoint(th, y, f) {
  const [rx0, zf, zb] = headRow(y), c = cos(th), s = sin(th), jaw = ss(1.668, 1.60, y), rx = rx0 * (1 + (f.jaw - 1) * jaw * 0.9) * f.width, n = 2.25, e = 2 / n; let x = sign(s) * pow(abs(s), e) * rx, z = c >= 0 ? pow(c, e) * zf : -pow(-c, 2 / 2.1) * -zb;
  if (c <= 0) return [x, y, z]; const X = abs(x), F = ss(0, 0.35, c); let d = 0;
  d += 0.0062 * f.brow * G(X - 0.029, y - 1.7115, 0.024, 0.0085) + 0.003 * f.brow * G(X, y - 1.712, 0.012, 0.008);
  d -= 0.0165 * G(X - 0.0315, y - 1.691, 0.0185, 0.0115);
  d += 0.0058 * f.cheek * G(X - 0.050, y - 1.668, 0.019, 0.013) - 0.0055 * f.gaunt * G(X - 0.050, y - 1.632, 0.018, 0.018);
  const nt = min(1, max(0, (1.712 - y) / 0.066)), nh = y > 1.6425 - 0.004 && y < 1.722 ? (0.006 + 0.0225 * pow(nt, 1.35)) * f.nose * ss(1.6385, 1.6475, y) * ss(1.722, 1.704, y) : 0, nw = (0.0072 + 0.0060 * nt * nt) * f.noseW; d += nh * g1(X, nw * 1.25);
  d += 0.0085 * f.nose * G(X - 0.0135 * f.noseW, y - 1.6475, 0.0066, 0.0062);
  d += 0.0046 * f.lips * G(X, y - 1.6278, 0.0205, 0.0042) * (1 - 0.25 * g1(X, 0.004)) + 0.0058 * f.lips * G(X, y - 1.6165, 0.0175, 0.0046) - 0.0042 * G(X, y - 1.6225, 0.0245, 0.0016) - 0.0025 * G(X, y - 1.608, 0.018, 0.004);
  d -= 0.0022 * f.age * G(X - 0.037 - (1.645 - y) * 0.35, y - 1.636, 0.0055, 0.016);
  d += 0.0068 * f.chin * G(X, y - 1.594, 0.0175, 0.0105); d -= 0.0035 * G(X - 0.066, y - 1.722, 0.012, 0.018);
  return [x * (1 - 0.03 * G(X - 0.07, y - 1.72, 0.02, 0.02)), y, z + d * F];
}
export const FACE = { jaw: 1, chin: 1, brow: 1, nose: 1, noseW: 1, cheek: 1, lips: 1, gaunt: 0.5, age: 0.6, width: 1 };
export function head(k, { face = {}, skin = 0xb98663, eye = 0x3f6f8a, ears = true, lid = 0, covered = false } = {}) {
  const { b, S, I } = k, f = { ...FACE, ...face }, nu = 46, nv = YS.length - 1, P = [], U = [], Q = [], jawW = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const t = (i / nu) * 2 - 1, th = PI * (0.5 * t + 0.5 * t * t * t), p = headPoint(th, YS[j], f); P.push(...p); U.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (covered && (YS[j] > 1.755 || (YS[j] > 1.60 && Math.abs(i / nu - 0.5) > 0.40))) continue; const a = j * (nu + 1) + i, c = a + 1, d = a + nu + 1, e = d + 1; Q.push(a, c, d, c, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(Q); g.computeVertexNormals();
  b.add(g, { mat: 3, chunk: 26, color: skin, skin: (v) => { if (v.z > 0.0 && v.y < 1.6225) return [I.jaw, I.head, min(1, ss(0, 0.045, v.z) * 1.0)]; if (v.y < 1.6 && v.z <= 0) return [I.head, I.neck, ss(1.55, 1.6, v.y)]; return [I.head, I.head, 1]; } });
  // neck with the two tendons that frame the throat
  b.add(loft(ring([[1.415, 0.082, 0.070, -0.012], [1.46, 0.064, 0.062, -0.014], [1.51, 0.056, 0.058, -0.014], [1.555, 0.054, 0.058, -0.008], [1.60, 0.056, 0.060, -0.012]]), 20, { top: false, bottom: false, mod: (u) => 1 + 0.07 * (g1(u - 0.40, 0.03) + g1(u - 0.60, 0.03)) }), { mat: 3, chunk: 0, color: skin, skin: S.spine });
  for (const s of [1, -1]) {
    const c = [EYE[0] * s, EYE[1], EYE[2]], eb = s > 0 ? I.eyL : I.eyR, sph = (a0, a1, r, w) => patch(12, 6, (u, v) => { const el = a0 + (a1 - a0) * v, az = (u - 0.5) * w; return [c[0] + sin(az) * cos(el) * r, c[1] + sin(el) * r, c[2] + cos(az) * cos(el) * r]; });
    b.add(ball([0.0126, 0.0126, 0.0126], 14, 10), { mat: 3, chunk: 27, color: eye, pos: c, rot: [PI / 2, 0, 0], bone: eb });
    b.add(sph(0.36 + lid, 1.75, 0.0137, 2.7), { mat: 3, color: skin, colorFn: tone(skin, 0.86), bone: I.lid }); b.add(sph(-1.5, -0.52, 0.0135, 2.6), { mat: 3, colorFn: tone(skin, 0.86), bone: I.head });
    b.add(pipe(curve([[c[0] - 0.0115, c[1] + 0.0035, c[2] + 0.0076], [c[0] - 0.005, c[1] + 0.0062, c[2] + 0.0118], [c[0] + 0.004, c[1] + 0.0062, c[2] + 0.0120], [c[0] + 0.0118, c[1] + 0.0030, c[2] + 0.0070]], 8), 0.0009, 3), { mat: 3, color: 0x120c0a, bone: I.lid });
    if (ears) { const e = [0.0775 * s * f.width, 1.683, -0.012]; b.add(loft([[0, -0.030, 0.004, 0.006, 0.010], [0, -0.018, 0, 0.0085, 0.014], [0, 0.004, -0.004, 0.0105, 0.018], [0, 0.020, -0.006, 0.0095, 0.017], [0, 0.030, -0.006, 0.004, 0.009]], 9), { mat: 3, colorFn: tone(skin, 0.95), pos: e, rot: [0.12, -0.35 * s, 0.10 * s], bone: I.head }); }
  }
}
const tone = (hex, k) => { const c = new THREE.Color(hex).multiplyScalar(k); return () => c; };
// a lock of hair: flattened, tapering, following a curve
export function lock(pts, w = 0.012, t = 0.5, seg = 5, div = 4, tip = 0.12) { return pipe(curve(pts, (pts.length - 1) * div), (u) => w * (tip + (1 - tip) * pow(sin(PI * min(1, 0.18 + u * 0.82)), 0.7)), seg, { flat: t, out: (p) => [p[0], (p[1] - 1.70) * 0.6, p[2] + 0.01] }); }
export function brows(k, { color = 0x2a1d14, w = 0.0042, tilt = 0 } = {}) { for (const s of [1, -1]) k.b.add(pipe(curve([[0.010 * s, 1.7085 - tilt * 0.4, 0.0965], [0.026 * s, 1.7145, 0.0945], [0.042 * s, 1.7135 + tilt * 0.3, 0.084], [0.053 * s, 1.707 + tilt, 0.0685]], 9), (u) => w * (0.35 + 0.65 * sin(PI * min(1, 0.25 + u * 0.75))), 4, { flat: 0.5, out: () => [0, 0, 1] }), { mat: 7, color, bone: k.I.head }); }

// ---------------------------------------------------------------- hands: palm, four jointed fingers, thumb. style 'glove' | 'plate' | 'skin'
export function hand(k, s, { color = 0x3a281c, mat = 2, plates = 0, plateColor = 0x9599a1, w = 1, cuff = 0, trim = 0xc79c48 } = {}) {
  const { b, I, x } = k, n = s > 0 ? 'L' : 'R', H = I['ha' + n], X0 = x * s, o = (bone) => ({ mat, color, bone }), out = 0.013 * s;
  b.add(loft(ring([[0.836, 0.0140 * w, 0.039 * w, 0, 2.8, out], [0.850, 0.0165 * w, 0.041 * w, 0, 2.8, out], [0.875, 0.0185 * w, 0.038 * w, 0.001, 2.6, out], [0.900, 0.0250 * w, 0.031 * w, 0, 2.2, out * 0.4], [0.925, 0.0310 * w, 0.033 * w, 0, 2, 0]], X0), 12), o(H));
  for (let i = 0; i < 4; i++) {
    const z = (-0.0285 + i * 0.019) * w, L = [0.9, 1, 1.03, 0.96][i], r = [0.0074, 0.0082, 0.0085, 0.0082][i] * w, px = X0 + out; let y = 0.848;
    for (let j = 0; j < 3; j++) { const len = [0.042, 0.027, 0.024][j] * (j === 2 ? L : 1), q = r * (1 - j * 0.07); b.add(loft(ring([[y - len - 0.003, q * 0.62, q * 0.62], [y - len + 0.002, q * 0.93, q * 0.93], [y - len * 0.4, q, q], [y, q * 0.98, q * 0.98]], px), 7), { ...o(I['f' + (j + 1) + n]), pos: [0, 0, z] }); if (plates && j < 2) b.add(loft(ring([[y - len + 0.003, q * 1.35, q * 1.25], [y - len * 0.4, q * 1.5, q * 1.36], [y - 0.002, q * 1.45, q * 1.3]], px + 0.0015 * s), 6, { arc: s > 0 ? [0.02, 0.48] : [0.52, 0.98] }), { mat: 1, color: plateColor, pos: [0, 0, z], bone: I['f' + (j + 1) + n] }); y -= len; }
    if (plates) b.add(ball([0.0085 * w, 0.0085, 0.0095], 6, 4), { mat: 8, color: trim, pos: [px + 0.007 * s, 0.846, z], bone: H });
  }
  const T = I['tb' + n]; b.add(pipe(curve([[X0 + 0.006 * s, 0.888, 0.020], [X0 + 0.001 * s, 0.868, 0.037], [X0 - 0.006 * s, 0.846, 0.046], [X0 - 0.013 * s, 0.826, 0.048]], 7), (u) => 0.0118 * w * (1 - 0.36 * u * u), 7), o(T)); b.add(ball([0.0078 * w, 0.0078, 0.0078], 6, 4), { ...o(T), pos: [X0 - 0.0132 * s, 0.8255, 0.048] });
  if (plates) { b.add(loft(ring([[0.842, 0.021 * w, 0.044 * w, 0, 2.8, out], [0.868, 0.0265 * w, 0.045 * w, 0, 2.6, out], [0.895, 0.031 * w, 0.041 * w, 0, 2.3, out * 0.6]], X0), 9, { arc: s > 0 ? [0.0, 0.5] : [0.5, 1.0] }), { mat: 1, color: plateColor, bone: H }); }
  if (cuff) plate(b, [[0.905, 0.040 * w, 0.043 * w, 0, 2], [0.93, 0.044 * w, 0.048 * w], [0.985, 0.058 * w, 0.063 * w], [1.01, 0.064 * w, 0.070 * w]], { x: X0, seg: 14, color: plateColor, bone: I['fa' + n], trimColor: trim, trim: 0.0045 });
}

// ---------------------------------------------------------------- body foundations
export const torsoRows = (g = 0, w = 1, d = 1) => [[0.965, 0.156 * w + g, 0.118 * d + g, 0, 2.4], [1.02, 0.152 * w + g, 0.114 * d + g, 0, 2.4], [1.09, 0.150 * w + g, 0.113 * d + g, 0.002, 2.4], [1.17, 0.164 * w + g, 0.122 * d + g, 0.006, 2.5], [1.25, 0.182 * w + g, 0.134 * d + g, 0.010, 2.6], [1.33, 0.196 * w + g, 0.136 * d + g, 0.008, 2.6], [1.39, 0.198 * w + g, 0.126 * d + g, 0.002, 2.5], [1.445, 0.170 * w + g, 0.108 * d + g, -0.006, 2.2], [1.482, 0.108 * w + g, 0.084 * d + g, -0.010, 2]];
// waist narrower, bust fuller
export const ladyRows = (g = 0) => [[0.955, 0.166 + g, 0.120 + g, -0.004, 2.3], [1.01, 0.150 + g, 0.108 + g, 0, 2.3], [1.08, 0.127 + g, 0.094 + g, 0.004, 2.2], [1.15, 0.130 + g, 0.100 + g, 0.008, 2.2], [1.23, 0.146 + g, 0.122 + g, 0.018, 2.2], [1.30, 0.158 + g, 0.127 + g, 0.018, 2.3], [1.37, 0.166 + g, 0.110 + g, 0.004, 2.4], [1.435, 0.152 + g, 0.094 + g, -0.008, 2.2], [1.478, 0.086 + g, 0.074 + g, -0.012, 2]];
export const armRows = (g = 0, w = 1) => [[0.89, 0.030 * w + g, 0.033 * w + g], [0.94, 0.034 * w + g, 0.038 * w + g], [1.01, 0.043 * w + g, 0.047 * w + g, 0.002], [1.085, 0.049 * w + g, 0.053 * w + g, 0.003], [1.15, 0.047 * w + g, 0.051 * w + g, -0.002], [1.21, 0.052 * w + g, 0.058 * w + g, 0], [1.30, 0.062 * w + g, 0.068 * w + g, 0.004], [1.38, 0.065 * w + g, 0.071 * w + g, 0], [1.445, 0.060 * w + g, 0.066 * w + g, -0.002], [1.482, 0.034 * w + g, 0.040 * w + g, -0.004]];
export const legRows = (g = 0, w = 1) => [[0.075, 0.034 * w + g, 0.040 * w + g, -0.004], [0.16, 0.038 * w + g, 0.046 * w + g, -0.008], [0.27, 0.050 * w + g, 0.060 * w + g, -0.016], [0.36, 0.055 * w + g, 0.066 * w + g, -0.016], [0.44, 0.051 * w + g, 0.059 * w + g, -0.006], [0.50, 0.053 * w + g, 0.060 * w + g, 0.004], [0.57, 0.058 * w + g, 0.066 * w + g, 0.006], [0.68, 0.071 * w + g, 0.080 * w + g, 0.006], [0.80, 0.083 * w + g, 0.093 * w + g, 0.003], [0.90, 0.088 * w + g, 0.101 * w + g, -0.002], [0.985, 0.086 * w + g, 0.102 * w + g, -0.006]];
export function limbs(k, { cloth = 0x3a332c, mat = 0, chunk = 4, w = 1, sleeve = 0x3a332c, sleeveMat = 0, sleeveChunk = 4, armW = 1, seg = 14 } = {}) { const { b, S, x, hip } = k; for (const s of [1, -1]) { b.add(loft(ring(legRows(0, w), hip * s), seg, { bottom: false }), { mat, chunk, color: cloth, skin: S.leg(s) }); b.add(loft(ring(armRows(0, armW), x * s), seg - 2, { bottom: false }), { mat: sleeveMat, chunk: sleeveChunk, color: sleeve, skin: S.arm(s) }); } }
// a leather boot with sole, welt, folded cuff and straps
export function boot(k, s, { color = 0x3a281c, sole = 0x1d140e, top = 0.40, cuff = 0.05, straps = 2, buckle = 0xc79c48, w = 1, cuffColor = null, point = 0 } = {}) {
  const { b, S, I, hip } = k, sx = hip * s, F = I[s > 0 ? 'ftL' : 'ftR'], sk = S.leg(s);
  b.add(loftZ([[-0.092, 0.052, 0.020, 0.036], [-0.070, 0.054, 0.037 * w, 0.050], [-0.02, 0.060, 0.040 * w, 0.058], [0.04, 0.054, 0.043 * w, 0.051], [0.10, 0.041, 0.047 * w, 0.038], [0.155, 0.033, 0.043 * w, 0.030], [0.195 + point * 0.4, 0.029, 0.029 * w, 0.024], [0.215 + point, 0.028, 0.008, 0.012]], 14), { mat: 2, color, pos: [sx, 0, 0], skin: (v) => (v.z > 0.06 || v.y < 0.1 ? [F, F, 1] : sk(v)) });
  b.add(loftZ([[-0.098, 0.009, 0.022, 0.009], [-0.07, 0.009, 0.040 * w, 0.0095], [0.02, 0.009, 0.041 * w, 0.0095], [0.11, 0.009, 0.051 * w, 0.0095], [0.18, 0.009, 0.040 * w, 0.0095], [0.223 + point, 0.010, 0.010, 0.008]], 12), { mat: 2, color: sole, pos: [sx, 0, 0], bone: F });
  const R = legRows(0.008, w * 1.02).filter((r) => r[0] < top - 0.02), last = R[R.length - 1]; b.add(loft(ring([...R, [top, last[1] + 0.004, last[2] + 0.004, last[3]]], sx), 14, { top: false, bottom: false, mod: (u, v) => 1 + 0.025 * sin(v * 34 + u * 5) * (1 - v) }), { mat: 2, color, skin: sk });
  if (cuff) { const r = last; b.add(twoSided(loft(ring([[top - cuff, r[1] + 0.016, r[2] + 0.018, r[3]], [top - 0.004, r[1] + 0.012, r[2] + 0.013, r[3]], [top + 0.006, r[1] + 0.006, r[2] + 0.007, r[3]]], sx), 14, { top: false, bottom: false, mod: (u, v) => 1 + 0.03 * (1 - v) * sin(u * 25) }), 0.004), { mat: 2, color: cuffColor ?? color, skin: sk }); }
  for (let i = 0; i < straps; i++) { const y = 0.115 + i * ((top - 0.20) / max(1, straps)), q = R.reduce((a, r) => (abs(r[0] - y) < abs(a[0] - y) ? r : a)); b.add(loft(ring([[y - 0.011, q[1] + 0.006, q[2] + 0.007, q[3]], [y, q[1] + 0.009, q[2] + 0.010, q[3]], [y + 0.011, q[1] + 0.006, q[2] + 0.007, q[3]]], sx), 14, { top: false, bottom: false }), { mat: 2, color: sole, skin: sk }); b.add(bevelBox(0.008, 0.024, 0.022, 0.003), { mat: 8, color: buckle, pos: [sx + (q[1] + 0.012) * s, y, q[3]], skin: sk }); }
}
// full leg harness: sabaton, greave, winged poleyn, cuisse
export function legPlate(k, s, { color = 0xb4b7bd, color2 = 0x9599a1, trim = 0xc79c48, w = 1, chunk = 0, spike = 0 } = {}) {
  const { b, S, I, hip } = k, sx = hip * s, n = s > 0 ? 'L' : 'R', F = I['ft' + n], sh = I['sh' + n], sk = S.leg(s), o = { x: sx, skin: sk, color, trimColor: trim, chunk };
  b.add(loftZ([[-0.098, 0.048, 0.022, 0.036], [-0.06, 0.056, 0.044 * w, 0.054], [0.0, 0.062, 0.048 * w, 0.062], [0.045, 0.054, 0.050 * w, 0.054]], 14), { mat: 1, color: color2, pos: [sx, 0, 0], bone: F });
  for (let i = 0; i < 6; i++) { const z = 0.036 + i * 0.030, h = 0.052 - i * 0.0052, ww = (0.052 + (i < 3 ? 0.0015 * i : 0.0045 - (i - 2) * 0.004)) * w; b.add(loftZ([[z, h * 0.62, ww, h * 0.66, 2.3], [z + 0.030, h * 0.55, ww * 0.985, h * 0.58, 2.3], [z + 0.036, h * 0.52, ww * 0.95, h * 0.52, 2.3]], 12, { bottom: false }), { mat: 1, color: i % 2 ? color2 : color, pos: [sx, 0.006, 0], bone: F }); }
  b.add(loftZ([[-0.10, 0.007, 0.024, 0.008], [-0.06, 0.007, 0.043 * w, 0.008], [0.11, 0.007, 0.054 * w, 0.008], [0.20, 0.007, 0.042 * w, 0.008], [0.245, 0.010, 0.010, 0.007]], 10), { mat: 2, color: 0x1d140e, pos: [sx, 0, 0], bone: F }); b.add(loftZ([[0.205, 0.024, 0.036 * w, 0.022], [0.235, 0.020, 0.022 * w, 0.016], [0.256 + spike, 0.017, 0.004, 0.004]], 10), { mat: 1, color, pos: [sx, 0.002, 0], bone: F });
  plate(b, [[0.095, 0.052 * w, 0.062 * w, -0.004], [0.13, 0.050 * w, 0.060 * w, -0.006], [0.22, 0.060 * w, 0.071 * w, -0.012], [0.33, 0.068 * w, 0.079 * w, -0.012], [0.42, 0.065 * w, 0.075 * w, -0.002], [0.455, 0.066 * w, 0.077 * w, 0.002]], { ...o, seg: 18, mod: (u) => 1 + 0.10 * g1(u - 0.5, 0.035) }); b.add(bevelBox(0.012, 0.22, 0.010, 0.003), { mat: 8, color: trim, pos: [sx, 0.27, 0.071 * w], rot: [-0.05, 0, 0], skin: sk });
  // knee: domed cup, two lames, side wing
  const c = [sx, 0.512, 0.016]; b.add(loft(dome([0.062 * w, 0.050 * w], 0.058, 14, 6), 14, { bottom: false, mod: (u) => 1 + 0.08 * g1(u - 0.0, 0.08) }), { mat: 1, color, chunk, pos: c, rot: [PI / 2 - 0.08, 0, 0], bone: sh }); b.add(pipe(rim([0, 0, 0, 0.062 * w, 0.050 * w], 16).map(([a, , z]) => [a, -z, 0]), 0.0055, 4), { mat: 8, color: trim, pos: [c[0], c[1], c[2] + 0.004], bone: sh });
  plate(b, [[0.448, 0.066 * w, 0.074 * w, 0.004], [0.482, 0.069 * w, 0.079 * w, 0.006]], { ...o, seg: 14, arc: [0.20, 0.80], trim: 0.003 }); plate(b, [[0.540, 0.069 * w, 0.080 * w, 0.008], [0.578, 0.071 * w, 0.080 * w, 0.008]], { ...o, seg: 14, arc: [0.18, 0.82], trim: 0.003 });
  b.add(bladeShape([[0.052, 0], [0.020, 0.046], [-0.032, 0.040], [-0.018, 0], [-0.032, -0.040], [0.020, -0.046]], 0.007, 0.002, 0.5), { mat: 1, color, pos: [sx + 0.071 * w * s, 0.512, -0.010], rot: [0, PI / 2 * s, 0], bone: sh }); rivet(b, [sx + 0.079 * w * s, 0.512, -0.010], 0.009, { bone: sh, color: trim });
  plate(b, [[0.575, 0.069 * w, 0.079 * w, 0.006], [0.66, 0.080 * w, 0.090 * w, 0.006], [0.76, 0.091 * w, 0.102 * w, 0.004], [0.84, 0.097 * w, 0.109 * w, 0.002]], { ...o, seg: 18, arc: [0.06, 0.94], rivets: 0, mod: (u) => 1 + 0.05 * g1(u - 0.5, 0.05) });
}
// arm harness: rerebrace, couter with wing, vambrace
export function armPlate(k, s, { color = 0xb4b7bd, color2 = 0x9599a1, trim = 0xc79c48, w = 1, chunk = 0, upper = true } = {}) {
  const { b, S, I, x } = k, X0 = x * s, n = s > 0 ? 'L' : 'R', fa = I['fa' + n], ua = I['ua' + n], o = { x: X0, color, trimColor: trim, chunk, seg: 16, trim: 0.0042 };
  plate(b, [[0.945, 0.043 * w, 0.048 * w], [1.00, 0.051 * w, 0.056 * w, 0.002], [1.07, 0.059 * w, 0.064 * w, 0.003], [1.105, 0.061 * w, 0.066 * w, 0.002]], { ...o, bone: fa, mod: (u) => 1 + 0.09 * g1(u - (s > 0 ? 0.25 : 0.75), 0.035) });
  b.add(loft(dome([0.056 * w, 0.054 * w], 0.052, 12, 5), 12, { bottom: false }), { mat: 1, color, chunk, pos: [X0, 1.150, -0.018], rot: [-PI / 2, 0, 0], bone: fa }); b.add(pipe(rim([0, 0, 0, 0.056 * w, 0.054 * w], 14).map(([a, , z]) => [a, z, 0]), 0.0045, 4), { mat: 8, color: trim, pos: [X0, 1.150, -0.018], bone: fa });
  b.add(bladeShape([[0.044, 0], [0.018, 0.040], [-0.030, 0.032], [-0.016, 0], [-0.030, -0.032], [0.018, -0.040]], 0.006, 0.0018, 0.5), { mat: 1, color, pos: [X0 + 0.058 * w * s, 1.150, 0.004], rot: [0, PI / 2 * s, 0], bone: fa }); rivet(b, [X0 + 0.065 * w * s, 1.150, 0.004], 0.0075, { bone: fa, color: trim });
  if (upper) { plate(b, [[1.195, 0.060 * w, 0.066 * w], [1.27, 0.068 * w, 0.074 * w, 0.003], [1.345, 0.074 * w, 0.080 * w, 0.003]], { ...o, color: color2, bone: ua }); }
}
// layered shoulder: a big domed cap over lames that march down the arm
export function pauldron(k, s, { color = 0xb4b7bd, color2 = 0x9599a1, trim = 0xc79c48, w = 1, lames = 4, chunk = 0, crest = 0, y = 1.418, flare = 1 } = {}) {
  const { b, I, x } = k, u = I[s > 0 ? 'uaL' : 'uaR'], cx = (x + 0.010) * s;
  for (let i = lames; i >= 0; i--) {
    const q = i === 0 ? 1.10 : 1 - i * 0.045, rx = 0.104 * w * q, rz = 0.112 * w * q, h = (i === 0 ? 0.098 : 0.080) * w, py = y + 0.004 - i * 0.040 * w, tilt = (-0.36 - i * 0.03) * s * flare, M = new THREE.Matrix4().compose(new THREE.Vector3(cx, py, -0.002), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, tilt)), new THREE.Vector3(1, 1, 1));
    const g = loft(dome([rx, rz], h, 20, i === 0 ? 8 : 5, 0, 2.2).slice(0, i === 0 ? undefined : 5), 20, { bottom: false, top: i === 0, mod: (a, v) => 1 + (i === 0 ? 0.05 * g1(a - (s > 0 ? 0.25 : 0.75), 0.06) * (1 - v) : 0) }); b.add(g, { mat: 1, color: i % 2 ? color2 : color, chunk: i === 0 ? chunk : 0, matrix: M, bone: u });
    b.add(pipe(rim([0, 0.002, 0, rx, rz, 2.2], 22, [0, 1], 0.001), i === 0 ? 0.0065 : 0.004, 4, { flat: 0.8, out: (p) => [p[0], 0, p[2]] }), { mat: 8, color: trim, matrix: M, bone: u });
    if (i === 0) for (let j = 0; j < 9; j++) { const a = (j / 9) * TAU + 0.2, p = new THREE.Vector3(cos(a) * rx * 0.985, 0.018, sin(a) * rz * 0.985).applyMatrix4(M); rivet(b, [p.x, p.y, p.z], 0.0055 * w, { bone: u, color: trim }); }
  }
  if (crest) { const pts = []; for (let i = 0; i <= 8; i++) { const a = -1.25 + (i / 8) * 2.5; pts.push([cx + (0.055 * w + 0.02) * s * cos(a * 0.5), y + 0.082 * w + 0.03 * cos(a), sin(a) * 0.092 * w]); } b.add(twoSided(patch(8, 3, (a, v) => { const i = a * 8, j = min(7, i | 0), f = i - j, p = pts[j], q = pts[j + 1]; return [p[0] + (q[0] - p[0]) * f + v * crest * 0.35 * s, p[1] + (q[1] - p[1]) * f + v * crest * (0.6 + 0.4 * sin(a * PI)), p[2] + (q[2] - p[2]) * f]; }), 0.007), { mat: 1, color, chunk, bone: u }); }
}
// chain mail or cloth skirts and coat tails
export function skirt(k, rows, { seg = 28, folds = 8, amp = 0.06, mat = 0, chunk = 4, color = 0x3a332c, arc, t = 0.007, skin, phase = 0 } = {}) { k.b.add(twoSided(loft(ring(rows), seg, { top: false, bottom: false, arc, mod: (u, v) => 1 + amp * v * cos(u * TAU * folds + phase) + amp * 0.4 * v * sin(u * TAU * 3 + 1) }), t), { mat, chunk, color, skin: skin || k.S.skirt }); }
export function belt(k, { y = 1.0, rx = 0.176, rz = 0.136, z = 0, h = 0.024, color = 0x3a281c, buckle = 0xc79c48, studs = 14, n = 2.4 } = {}) {
  const { b, I } = k, o = { mat: 2, color, bone: I.hips }; b.add(loft(ring([[y - h, rx, rz, z, n], [y - h * 0.8, rx + 0.008, rz + 0.008, z, n], [y + h * 0.8, rx + 0.008, rz + 0.008, z, n], [y + h, rx, rz, z, n]]), 28, { top: false, bottom: false }), o);
  for (const p of rim([0, y, z, rx + 0.010, rz + 0.010, n], studs).slice(1)) if (p[2] < rz * 0.9) b.add(bevelBox(0.013, 0.013, 0.013, 0.004), { mat: 8, color: buckle, pos: p, bone: I.hips }); return rz + z + 0.012;
}
// cape: long loft around the back with deep folds; gather = folds at the shoulders
export function cape(k, { len = 0.18, color = 0x5a1216, lining = null, w = 1, chunk = 28, y0 = 1.47, seg = 40, rows = 16, folds = 6, amp = 0.09, arc = 0.27, spread = 1, back = 1, mat = 0, rag = 0, trimW = 0 } = {}) {
  const { b, S } = k, R = []; for (let i = 0; i <= rows; i++) { const v = i / rows, y = y0 + (len - y0) * v, sh = min(1, v * 9); R.push([0, y, -0.035 - 0.085 * v * back, (0.125 + 0.10 * sh + 0.07 * v * spread) * w, (0.095 + 0.055 * sh + 0.10 * v) * (0.5 + 0.5 * w), 2.2]); }
  const mod = (u, v) => 1 + amp * (0.12 + 0.88 * pow(v, 0.8)) * cos(u * TAU * folds * 1.0 + 0.4) * (0.75 + 0.25 * sin(u * 17)) + 0.02 * v * sin(u * 41), g = loft(R, seg, { arc: [-arc, arc], mod, lift: (u, v) => (rag ? -rag * v * v * abs(sin(u * 23) * 0.6 + sin(u * 51) * 0.4) : 0) - 0.02 * v * cos((u - 0.5) * PI * 2) });
  b.add(g, { mat, chunk, color, skin: S.cloak }); const inner = twoSided(g, 0.008), n = g.attributes.position.count, I = inner.index, cut = g.index.count, q = new THREE.BufferGeometry(); for (const a in inner.attributes) q.setAttribute(a, inner.attributes[a]); q.setIndex([...I.array].slice(cut)); void n; b.add(q, { mat, chunk, color: lining ?? color, skin: S.cloak });
}
// tufts of fur along a loop: loop = [[x,y,z], ...] outward normals from the centre
export function fur(k, loop, { len = 0.05, r = 0.012, color = 0x3a2c20, tint = 0.35, n = 60, droop = 0.6, skin, bone, seg = 3, center = [0, 1.42, 0], layers = 2 } = {}) {
  const { b } = k, c = new THREE.Color(), L = loop.length - 1; let h = 7; const rnd = () => ((h = (h * 16807) % 2147483647) / 2147483647);
  for (let j = 0; j < layers; j++) for (let i = 0; i < n; i++) { const f = ((i + rnd() * 0.8) / n) * L, a = f | 0, t = f - a, p = loop[a], q = loop[min(L, a + 1)], x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t - j * 0.018, z = p[2] + (q[2] - p[2]) * t, dx = x - center[0], dz = z - center[2], l = Math.hypot(dx, dz) || 1, m = len * (0.7 + rnd() * 0.6) * (1 - j * 0.12), sw = (rnd() - 0.5) * 0.9, ox = dx / l - (dz / l) * sw, oz = dz / l + (dx / l) * sw; c.set(color).multiplyScalar(1 - tint + rnd() * 2 * tint);
    b.add(pipe([[x, y, z], [x + ox * m * 0.55, y + m * (0.10 - 0.25 * droop), z + oz * m * 0.55], [x + ox * m * 0.95, y - m * droop, z + oz * m * 0.95]], (u) => r * (1 - 0.85 * u) + 0.0008, seg, { flat: 0.6 }), { mat: 7, color: c, skin, bone }); }
}
export function book(b, p, rot, bone, color, trim = 0xc79c48) { b.add(bevelBox(0.075, 0.100, 0.030, 0.004), { mat: 2, color, pos: p, rot, bone }); b.add(bevelBox(0.070, 0.092, 0.024, 0.002), { mat: 5, color: 0xd9ccb0, pos: [p[0] + 0.004, p[1], p[2]], rot, bone }); for (const y of [0.042, -0.042]) b.add(bevelBox(0.080, 0.010, 0.034, 0.003), { mat: 8, color: trim, pos: [p[0], p[1] + y, p[2]], rot, bone }); }
export function pouch(b, p, rot, bone, color, buckle = 0xc79c48, w = 1) { b.add(bevelBox(0.080 * w, 0.078 * w, 0.044 * w, 0.016), { mat: 2, color, pos: p, rot, bone }); const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)); b.add(bevelBox(0.084 * w, 0.040 * w, 0.050 * w, 0.012), { mat: 2, color, matrix: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.024 * w, 0.002)), bone }); b.add(bevelBox(0.014, 0.018, 0.010, 0.003), { mat: 8, color: buckle, matrix: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.006, 0.028 * w)), bone }); }
export const crystal = (h, r, seg = 6) => { const g = loft([[0, -h * 0.5, 0, r * 0.06], [0, -h * 0.18, 0, r * 0.92], [0, h * 0.12, 0, r], [0, h * 0.5, 0, r * 0.05]], seg).toNonIndexed(); g.computeVertexNormals(); return g; };
export const mix4 = (pos, rot = [0, 0, 0], sc = 1) => new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(sc, sc, sc));
export { curve };
