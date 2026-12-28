import * as THREE from 'three';
import { GeoBuilder, bevelBox, loft, patch, twoSided, ball, ss, tube, makeSkeleton } from '@enemies/mesh.js';
import { bakeWear } from '@enemies/armor.js';
// ============================================================================
// The destrier: a barded war horse with walk, trot and gallop. Same body metres as the men (withers 1.55), facing +Z.
//   buildHorse() → {geometry, skeleton, tris}      gallop(P, B, a) fills its pose; a.phase advances by distance / strideOf(a.v)
//   SEAT: the rider's hips in the space of the bone `body`
// ============================================================================
const TAU = Math.PI * 2, { sin, cos, min, max, sqrt, atan2, acos } = Math, W = 0xffffff, mix = (a, b, t) => a + (b - a) * t, fr = (x) => x - Math.floor(x);
export const HORSE_BONES = [['body', null, 0, 1.2, 0], ['nk1', 'body', 0, 1.36, 0.52], ['nk2', 'nk1', 0, 1.74, 0.82], ['hd', 'nk2', 0, 2.0, 0.98], ['tl1', 'body', 0, 1.42, -0.80], ['tl2', 'tl1', 0, 1.12, -0.96],
  ...[1, -1].flatMap((s) => { const n = s > 0 ? 'L' : 'R', x = 0.165 * s; return [['f1' + n, 'body', x, 1.12, 0.46], ['f2' + n, 'f1' + n, x, 0.62, 0.48], ['f3' + n, 'f2' + n, x, 0.15, 0.45], ['h1' + n, 'body', x * 1.1, 1.16, -0.50], ['h2' + n, 'h1' + n, x * 1.1, 0.86, -0.36], ['h3' + n, 'h2' + n, x * 1.1, 0.55, -0.66], ['h4' + n, 'h3' + n, x * 1.1, 0.15, -0.62]]; })];
export const SEAT = [0, 0.50, -0.06];
export function buildHorse() {
  const I = {}; HORSE_BONES.forEach((r, i) => (I[r[0]] = i)); const b = new GeoBuilder(), hide = 0x5a4030, coat = 0x4a3324, dark = 0x1d1612, body = I.body;
  // a loft along +Z: rows [z, y, rx, ry]
  const along = (rows, seg, o) => { const g = loft(rows.map(([z, y, rx, ry, n = 2.2]) => [0, z, y, rx, ry, n]), seg, o), P = g.attributes.position, N = g.attributes.normal, X = g.index; for (const A of [P, N]) for (let i = 0; i < A.count; i++) { const y = A.getY(i); A.setY(i, A.getZ(i)); A.setZ(i, y); } for (let i = 0; i < X.count; i += 3) { const a = X.getX(i); X.setX(i, X.getX(i + 1)); X.setX(i + 1, a); } return g; };
  b.add(along([[-0.84, 1.24, 0.08, 0.10], [-0.78, 1.22, 0.20, 0.23], [-0.60, 1.21, 0.265, 0.295], [-0.38, 1.21, 0.275, 0.285], [-0.10, 1.19, 0.28, 0.275], [0.2, 1.19, 0.275, 0.29], [0.42, 1.22, 0.245, 0.29], [0.58, 1.24, 0.18, 0.23], [0.68, 1.25, 0.06, 0.09]], 12, {}), { mat: 7, color: hide, bone: body });
  // neck, throat, head
  b.add(loft([[0, 1.18, 0.44, 0.155, 0.24], [0, 1.38, 0.54, 0.125, 0.215], [0, 1.58, 0.68, 0.10, 0.17], [0, 1.76, 0.80, 0.082, 0.135], [0, 1.92, 0.89, 0.07, 0.11], [0, 2.02, 0.95, 0.05, 0.08]], 10, {}), { mat: 7, color: hide, skin: (v) => (v.y < 1.3 ? [body, body, 1] : v.y < 1.52 ? [I.nk1, body, ss(1.28, 1.52, v.y)] : v.y < 1.9 ? [I.nk2, I.nk1, ss(1.6, 1.86, v.y)] : [I.hd, I.nk2, ss(1.92, 2.02, v.y)]) });
  const HM = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.98, 0.97), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.72, 0, 0)), new THREE.Vector3(1, 1, 1));
  b.add(along([[-0.12, 0, 0.06, 0.07], [-0.02, -0.005, 0.088, 0.125], [0.12, -0.015, 0.086, 0.122], [0.28, -0.02, 0.062, 0.088], [0.42, -0.022, 0.054, 0.068], [0.50, -0.028, 0.052, 0.06], [0.545, -0.032, 0.028, 0.034]], 10, {}), { mat: 7, color: hide, matrix: HM, bone: I.hd });
  for (const s of [1, -1]) { b.add(loft([[0, 0, 0, 0.03, 0.02], [0, 0.07, 0.004, 0.028, 0.016], [0, 0.15, 0.01, 0.004, 0.004]], 6), { mat: 7, color: coat, pos: [0.05 * s, 2.06, 0.93], rot: [0.12, 0, -0.16 * s], bone: I.hd }); b.add(ball([0.012, 0.016, 0.02], 6, 4), { mat: 3, color: 0x0c0806, matrix: HM.clone().multiply(new THREE.Matrix4().makeTranslation(0.082 * s, 0.035, 0.10)), bone: I.hd }); }
  // chanfron: steel face plate with a gilded spike, crinet lames down the neck
  const cf = patch(6, 5, (u, v) => { const z = -0.06 + v * 0.46, a = (u - 0.5) * 2.1, w = mix(0.094, 0.06, ss(0.1, 0.8, v)); return [sin(a) * w * 1.08, cos(a) * mix(0.135, 0.075, ss(0.1, 0.9, v)) - 0.012, z]; }, true); b.add(twoSided(cf, 0.008), { mat: 1, color: 0xc3c6cb, matrix: HM, bone: I.hd }); b.add(loft([[0, 0, 0, 0.022], [0, 0.02, 0, 0.02], [0, 0.13, 0.0, 0.002]], 7), { mat: 8, color: 0xc9973f, matrix: HM.clone().multiply(new THREE.Matrix4().makeRotationX(0.35).setPosition(0, 0.12, 0.03)), bone: I.hd });
  for (let i = 0; i < 4; i++) { const y = 1.52 + i * 0.115, z = 0.555 + i * 0.075; b.add(loft([[0, -0.05, 0, 0.115 - i * 0.012, 0.13 - i * 0.012], [0, 0.05, 0.022, 0.108 - i * 0.012, 0.122 - i * 0.012]], 9, { arc: [-0.27, 0.27] }), { mat: 1, color: 0xb4b7bd, pos: [0, y, z + 0.03], rot: [0.62, 0, 0], bone: i < 2 ? I.nk1 : I.nk2 }); }
  b.add(twoSided(patch(2, 9, (u, v) => { const y = 2.06 - v * 0.62, z = 0.87 - v * 0.50 - u * 0.085; return [0.012 * sin(v * 18 + u * 3), y + 0.02 - u * 0.10, z]; }), 0.016), { mat: 7, color: dark, skin: (v) => (v.y > 1.9 ? [I.hd, I.nk2, 0.6] : v.y > 1.64 ? [I.nk2, I.nk2, 1] : [I.nk1, I.nk1, 1]) });
  // legs: upper arm hidden by the trapper, then forearm, cannon, fetlock, hoof
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R', x = 0.165 * s, X = 0.1815 * s, f1 = I['f1' + n], f2 = I['f2' + n], f3 = I['f3' + n], h1 = I['h1' + n], h2 = I['h2' + n], h3 = I['h3' + n], h4 = I['h4' + n];
    b.add(loft([[x, 0.12, 0.45, 0.036, 0.038], [x, 0.17, 0.45, 0.043, 0.047], [x, 0.24, 0.455, 0.034, 0.04], [x, 0.52, 0.475, 0.037, 0.045], [x, 0.60, 0.485, 0.05, 0.057], [x, 0.68, 0.48, 0.05, 0.056], [x, 0.90, 0.465, 0.075, 0.094], [x, 1.14, 0.44, 0.09, 0.14]], 8, { bottom: false }), { mat: 7, color: coat, skin: (v) => (v.y > 0.7 ? [f1, f1, 1] : v.y > 0.54 ? [f1, f2, ss(0.55, 0.69, v.y)] : v.y > 0.2 ? [f2, f2, 1] : [f2, f3, ss(0.13, 0.2, v.y)]) });
    b.add(loft([[X, 0.12, -0.62, 0.037, 0.039], [X, 0.17, -0.625, 0.045, 0.049], [X, 0.24, -0.63, 0.036, 0.043], [X, 0.48, -0.65, 0.041, 0.052], [X, 0.56, -0.655, 0.05, 0.07], [X, 0.64, -0.60, 0.056, 0.078], [X, 0.80, -0.45, 0.085, 0.13], [X, 0.98, -0.42, 0.082, 0.19], [X, 1.2, -0.48, 0.066, 0.19]], 8, { bottom: false }), { mat: 7, color: coat, skin: (v) => (v.y > 0.95 ? [h1, h1, 1] : v.y > 0.76 ? [h1, h2, ss(0.76, 0.95, v.y)] : v.y > 0.64 ? [h2, h2, 1] : v.y > 0.5 ? [h2, h3, ss(0.5, 0.63, v.y)] : v.y > 0.2 ? [h3, h3, 1] : [h3, h4, ss(0.13, 0.2, v.y)]) });
    for (const [px, pz, bn] of [[x, 0.45, f3], [X, -0.62, h4]]) { b.add(loft([[px, 0.0, pz + 0.035, 0.062, 0.07], [px, 0.05, pz + 0.022, 0.053, 0.059], [px, 0.085, pz + 0.008, 0.043, 0.045]], 9), { mat: 5, color: 0x2b2420, bone: bn }); b.add(loft([[px, 0.06, pz + 0.01, 0.062, 0.066], [px, 0.12, pz - 0.005, 0.054, 0.058], [px, 0.19, pz, 0.038, 0.042]], 8, { top: false, bottom: false, mod: (u) => 1 + 0.08 * sin(u * TAU * 7) }), { mat: 7, color: 0x8a7560, bone: bn }); }
  }
  // tail
  b.add(loft([[0, 1.44, -0.79, 0.035, 0.035], [0, 1.34, -0.89, 0.055, 0.06], [0, 1.1, -0.95, 0.065, 0.075], [0, 0.8, -0.97, 0.06, 0.07], [0, 0.55, -0.96, 0.012, 0.02]], 7, { mod: (u) => 1 + 0.12 * sin(u * TAU * 5) }), { mat: 7, color: dark, skin: (v) => (v.y > 1.2 ? [I.tl1, I.tl1, 1] : [I.tl2, I.tl1, ss(1.2, 1.0, v.y)]) });
  // trapper: a skirt round the whole horse with a gold hem, split at chest and tail. Follows the legs below the elbow
  const half = (sd) => { const g = patch(14, 6, (u, v) => { const a = (u * 0.96 + 0.02) * Math.PI, z0 = cos(a), c = Math.pow(Math.abs(z0), 0.72) * Math.sign(z0), sx = Math.pow(sin(a), 0.46), y = 1.44 - 0.02 * z0 - v * 0.90, flare = 0.035 + 0.075 * v; return [sd * sx * (0.272 + flare) * (0.72 + 0.28 * ss(0, 0.28, v)), y, -0.08 + c * (0.70 + flare * 0.9) + 0.012 * v * sin(u * 37)]; }, sd > 0); return twoSided(g, 0.012); };
  const cloth = (v) => { if (v.y > 1.08) return [body, body, 1]; const L = v.x > 0 ? 'L' : 'R', k = 0.55 * ss(1.08, 0.6, v.y); return v.z > 0.12 ? [body, I['f1' + L], 1 - k * ss(0.12, 0.4, v.z)] : v.z < -0.22 ? [body, I['h1' + L], 1 - k * ss(-0.22, -0.5, v.z)] : [body, body, 1]; };
  for (const s of [1, -1]) b.add(half(s), { mat: 0, chunk: 15, color: W, skin: cloth });
  const back = along([[-0.80, 1.235, 0.19, 0.225], [-0.62, 1.225, 0.283, 0.308], [-0.36, 1.225, 0.293, 0.298], [-0.1, 1.205, 0.298, 0.288], [0.2, 1.205, 0.293, 0.303], [0.44, 1.232, 0.262, 0.303], [0.60, 1.25, 0.195, 0.24]], 12, { arc: [0.23, 0.77] }), bu = back.attributes.uv, bp = back.attributes.position; for (let i = 0; i < bu.count; i++) { const c = Math.max(-1, Math.min(1, (bp.getZ(i) + 0.08) / 0.735)); bu.setXY(i, (Math.acos(Math.sign(c) * Math.pow(Math.abs(c), 1.39)) / Math.PI - 0.02) / 0.96, 0.2); } // quartered like the skirt below it
  b.add(twoSided(back, 0.006), { mat: 0, chunk: 15, color: W, bone: body });
  // saddle with high cantle, girth, breast strap with gilded studs
  b.add(twoSided(patch(6, 6, (u, v) => { const z = -0.34 + v * 0.56, a = (u - 0.5) * 1.9, up = 0.16 * Math.pow(Math.abs(v * 2 - 1), 3) * (v < 0.5 ? 1.25 : 1); return [sin(a) * 0.30, 1.21 + cos(a) * 0.325 + up * cos(a), z]; }, true), 0.03), { mat: 2, color: 0x5a1f16, bone: body });
  for (const [z, h] of [[-0.36, 0.17], [0.235, 0.15]]) b.add(tube([[0.2, 1.45, z], [0.13, 1.54 + h * 0.62, z * 1.02], [0, 1.56 + h, z * 1.04], [-0.13, 1.54 + h * 0.62, z * 1.02], [-0.2, 1.45, z]], 0.017, 5, 2), { mat: 8, color: 0xc9973f, bone: body });
  for (const s of [1, -1]) { b.add(bevelBox(0.02, 0.5, 0.05, 0.006), { mat: 2, color: 0x3a241a, pos: [0.335 * s, 1.18, 0.02], rot: [0, 0, 0.09 * s], bone: body }); b.add(tube([[0.35 * s, 0.93, -0.03], [0.41 * s, 0.86, 0.0], [0.41 * s, 0.80, 0.02], [0.30 * s, 0.80, 0.02], [0.30 * s, 0.86, 0.0], [0.35 * s, 0.93, -0.03]], 0.009, 4, 1.4), { mat: 1, color: 0xb4b7bd, bone: body }); }
  for (const s of [1, -1]) b.add(tube([[0.075 * s, 1.72, 1.26], [0.12 * s, 1.66, 0.95], [0.12 * s, 1.72, 0.5], [0.05 * s, 1.82, 0.24]], 0.009, 4, 2), { mat: 2, color: 0x7a2a1e, skin: (v) => (v.z > 1.1 ? [I.hd, I.hd, 1] : v.z > 0.7 ? [I.nk2, I.nk1, 0.5] : [body, body, 1]) });
  const geometry = bakeWear(b.build(), { cell: 0.045 }); return { geometry, skeleton: makeSkeleton(HORSE_BONES), tris: geometry.index.count / 3 };
}
// ---- motion ---------------------------------------------------------------------------------------------------------
// v is speed in body metres per second. Walk below 1.7, trot to 3.4, gallop above
export const strideOf = (v) => (v < 1.7 ? 1.0 + 0.45 * v : v < 3.4 ? 1.77 + 0.50 * (v - 1.7) : 2.62 + 0.52 * (v - 3.4));
const LEGS = [['h', 'L', 0, 0, 0], ['h', 'R', 0.5, 0.5, 0.14], ['f', 'L', 0.25, 0.5, 0.42], ['f', 'R', 0.75, 1.0, 0.56]]; // phase offsets at walk, trot, gallop
// planar two-bone chain hanging down: [upper, lower] pitch (0 = straight down, + = backwards), joint bending forward
const _r = [0, 0];
function two(L1, L2, dy, dz) { let D = sqrt(dy * dy + dz * dz); const M = (L1 + L2) * 0.999, m = Math.abs(L1 - L2) * 1.02 + 0.02; D = D > M ? M : D < m ? m : D; const base = atan2(-dz, -dy), a = acos(max(-1, min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)))), c = acos(max(-1, min(1, (L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2)))); _r[0] = base - a; _r[1] = Math.PI - c; return _r; }
export function gallop(P, B, a) {
  P.fill(0); const v = a.v, t = a.time, m = a.move, wt = ss(1.5, 2.0, v), tg = ss(3.0, 3.8, v), ph = a.phase, S = strideOf(v), beta = mix(mix(0.62, 0.46, wt), 0.30, tg), set = (n, i, x) => { P[B[n] * 6 + i] = x; };
  const rear = a.rear || 0, g1 = sin(TAU * ph + 0.9), bob = m * (mix(0.012 * cos(2 * TAU * ph), 0.045 * cos(2 * TAU * ph + 0.5), wt) * (1 - tg) + tg * 0.07 * sin(TAU * ph - 0.4)), pit = m * tg * 0.10 * g1 - rear * 0.75, by = -0.015 + bob + 0.004 * sin(t * 1.3) + rear * 0.30, bz = rear * -0.12;
  set('body', 4, by); set('body', 0, pit); set('body', 5, bz); set('body', 2, m * 0.018 * sin(TAU * ph) * (1 - tg)); const cb = cos(pit), sb = sin(pit);
  // the neck works against the body, the head stays quiet; a resting horse lowers its head now and then
  const nod = m * mix(0.07 * sin(2 * TAU * ph), 0.10 * g1, tg), graze = (1 - m) * (1 - a.guard) * ss(0.35, 0.9, sin(t * 0.21 + a.seed * 9)), turn = a.cx * 0.8 + (1 - m) * 0.12 * sin(t * 0.43 + a.seed * 4); set('nk1', 0, 0.10 + 0.18 * tg - pit * 0.6 + nod + graze * 0.35); set('nk2', 0, 0.02 + 0.12 * tg - nod * 0.6 + graze * 0.25); set('hd', 0, -0.08 - 0.10 * tg - pit * 0.4 + nod * 0.3 - graze * 0.2 + 0.05 * sin(t * 2.3) * (1 - m)); set('nk1', 1, turn * 0.5); set('nk2', 1, turn * 0.5); set('hd', 1, turn * 0.4);
  set('tl1', 0, 0.10 + 0.45 * tg * m + 0.05 * sin(t * 1.1)); set('tl1', 1, 0.16 * sin(t * 1.7 + a.seed * 5)); set('tl2', 0, 0.10 + 0.35 * tg * m + m * 0.1 * sin(2 * TAU * ph)); set('tl2', 2, 0.14 * sin(t * 1.7 + a.seed * 5 - 0.8));
  for (const [k, sd, o0, o1, o2] of LEGS) {
    const fore = k === 'f', off = mix(mix(o0, o1, wt), o2, tg), f = fr(ph - off + 1), sbt = S * beta; let z, y = 0, sw = 0, st = 1, q; if (f < beta) { q = f / beta; z = sbt * (0.5 - q); st = q; } else { q = (f - beta) / (1 - beta); z = mix(-sbt * 0.5, sbt * 0.5, q - sin(TAU * q) * 0.12); sw = sin(Math.PI * q); y = sw * mix(mix(0.13, 0.20, wt), 0.34, tg) * (fore ? 1 : 0.8); st = -1; }
    z *= m; y *= m; sw *= m; const gz = (fore ? 0.45 : -0.62) + z, slope = max(-0.3, min(0.3, a.gz * gz + a.gx * (sd === 'L' ? 0.17 : -0.17)));
    // hoof pitch: heel up at push-off, toe reaching before landing. Then the fetlock target, turned into the frame of the trunk
    const lift = st >= 0 ? 0.55 * ss(0.72, 1, st) * m : 0.9 * sw, wy = 0.15 + y + slope + 0.05 * lift + (fore ? rear * 0.75 : 0) - (1.2 + by), wz = gz + rear * 0.12 + 0.02 * lift - bz, ty = wy * cb + wz * sb, tz = wz * cb - wy * sb;
    if (fore) { const r = two(0.5004, 0.471, ty + 0.08, tz - 0.46), u = r[0], l = r[1]; set('f1' + sd, 0, u + 0.040); set('f2' + sd, 0, l - 0.1037); set('f3' + sd, 0, lift * 1.1 + rear * 1.2 - (u + l) + 0.0637 - pit); }
    else { const can = -0.10 + 0.55 * sw + (st >= 0 ? mix(-0.10, 0.42, st) : mix(0.42, -0.10, ss(0, 0.9, q))) * m - pit * 0.5, r = two(0.331, 0.4314, ty + 0.402 * cos(can) + 0.04, tz + 0.402 * sin(can) + 0.50), u = r[0], l = r[1]; set('h1' + sd, 0, u + 0.4366); set('h2' + sd, 0, l - 1.2056); set('h3' + sd, 0, can - (u + l) + 0.8687); set('h4' + sd, 0, lift * 0.9 - can - 0.0997 - pit); }
  }
}
// falls on its side; t 0..1, side +-1
export function horseFall(P, B, t, side) {
  P.fill(0); const set = (n, i, x) => { P[B[n] * 6 + i] = x; }, k = ss(0, 0.35, t), r = ss(0.25, 0.75, t), q = ss(0.7, 1, t); set('body', 0, 0.32 * k * (1 - r)); set('body', 4, -0.34 * k - 0.54 * r); set('body', 2, 1.45 * r * side); set('body', 5, 0.25 * k);
  set('nk1', 0, 0.5 * k - 0.35 * r); set('nk2', 0, 0.2 * k); set('nk1', 2, -0.25 * r * side * (1 - q) + 0.12 * q * side); set('hd', 0, 0.2 * k); for (const s of ['L', 'R']) { const e = s === 'L' ? 1 : 0.6; set('f1' + s, 0, -0.9 * k * e + 0.3 * r); set('f2' + s, 0, 1.6 * k * e - 0.7 * r); set('f3' + s, 0, 0.5 * r); set('h1' + s, 0, -0.35 * k + 0.35 * r * e); set('h2' + s, 0, 0.3 * k); set('h3' + s, 0, -0.3 * k + 0.2 * r); } set('tl1', 0, 0.3 * k - 0.2 * r);
}
