import * as THREE from 'three';
import { GeoBuilder, bevelBox, loft, patch, twoSided, dome, ball, rod, bladeShape, sword, makeSkeleton, humanSkin, HUMAN, ss, tube, toeWeights } from './mesh.js';
import { bakeWear, bakeWearSteps } from './armor.js';
// ============================================================================
// Foot soldiers: men-at-arms (3 kits), longbowman, dark mage, risen skeleton, ironclad, engine crew.
// ============================================================================
const C = { steel: 0xb4b7bd, steel2: 0x9599a1, mail: 0x9da0a6, brass: 0xc79c48, leather: 0x6b4529, dleather: 0x3a281c, skin: 0xb98663, tint: 0xf2f2f2, tint2: 0xb4b4b4, linen: 0xa39274, wool: 0x57493a, dwool: 0x3a332c, wood: 0x7d5a38, dwood: 0x54391f, black: 0x15131a, hair: 0x3b2a1c, bone: 0xcabd9c };
const TAU = Math.PI * 2, X = 0.205;
// swap Y and Z of a loft so its axis runs along +Z: rings [z, y, rx, ry, n]
function loftZ(rings, seg, o = {}) { const g = loft(rings.map(([z, y, rx, ry, n = 2.4]) => [0, z, y, rx, ry, n]), seg, o), P = g.attributes.position, N = g.attributes.normal, I = g.index; for (const A of [P, N]) for (let i = 0; i < A.count; i++) { const y = A.getY(i); A.setY(i, A.getZ(i)); A.setZ(i, y); } for (let i = 0; i < I.count; i += 3) { const a = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, a); } return g; }
const ring = (rows, x = 0) => rows.map((r) => [x + (r[5] || 0), r[0], r[3] || 0, r[1], r[2], r[4] || 2]);

function legs(b, S, { cloth = C.wool, mat = 0, w = 1, greave = true, plate = false, boot = C.dleather, x = 0.095, chunk = 4 } = {}) {
  for (const s of [1, -1]) {
    const sk = S.leg(s), sx = x * s;
    b.add(loft(ring([[0.08, 0.036 * w, 0.04 * w], [0.15, 0.037 * w, 0.044 * w, -0.004], [0.3, 0.049 * w, 0.06 * w, -0.014], [0.42, 0.052 * w, 0.06 * w, -0.008], [0.5, 0.055 * w, 0.063 * w, 0.004], [0.56, 0.06 * w, 0.067 * w, 0.004], [0.72, 0.074 * w, 0.082 * w], [0.86, 0.086 * w, 0.096 * w], [0.97, 0.088 * w, 0.1 * w]], sx), 8, { bottom: false }), { mat, chunk, color: cloth, skin: sk });
    // boot: foot, sole, folded cuff
    b.add(loftZ([[-0.085, 0.05, 0.02, 0.034], [-0.06, 0.052, 0.038 * w, 0.05], [0, 0.056, 0.042 * w, 0.055], [0.06, 0.046, 0.045 * w, 0.045], [0.125, 0.034, 0.047 * w, 0.033], [0.17, 0.028, 0.038 * w, 0.025], [0.2, 0.024, 0.012, 0.012]], 8), { mat: 2, color: boot, pos: [sx, 0, 0], skin: (v) => (v.z > 0.09 || v.y < 0.1 ? [s > 0 ? S.ids.ftL : S.ids.ftR, 0, 1] : sk(v)) });
    b.add(loft(ring([[0.07, 0.046 * w, 0.05 * w], [0.2, 0.05 * w, 0.058 * w, -0.008], [0.29, 0.057 * w, 0.067 * w, -0.012], [0.3, 0.064 * w, 0.074 * w, -0.012], [0.335, 0.063 * w, 0.073 * w, -0.012]], sx), 8, { top: false, bottom: false }), { mat: 2, color: boot, skin: sk });
    if (greave) { b.add(loft(ring([[0.12, 0.05 * w, 0.06 * w, -0.004], [0.24, 0.058 * w, 0.072 * w, -0.006], [0.38, 0.064 * w, 0.078 * w, 0.0], [0.46, 0.064 * w, 0.076 * w, 0.006]], sx), 8, { arc: [0.14, 0.86] }), { mat: 1, color: plate ? C.steel : C.steel2, skin: sk }); }
    if (greave || plate) { b.add(ball([0.066 * w, 0.062 * w, 0.055 * w], 8, 5), { mat: 1, color: C.steel, pos: [sx, 0.51, 0.035], bone: s > 0 ? S.ids.shL : S.ids.shR }); }
    if (plate) { b.add(loft(ring([[0.57, 0.072 * w, 0.08 * w, 0.004], [0.7, 0.086 * w, 0.095 * w, 0.004], [0.84, 0.098 * w, 0.108 * w, 0.004]], sx), 9, { arc: [0.1, 0.9] }), { mat: 1, color: C.steel2, skin: sk }); b.add(loftZ([[-0.03, 0.075, 0.05 * w, 0.045], [0.05, 0.056, 0.054 * w, 0.046], [0.12, 0.042, 0.055 * w, 0.036], [0.19, 0.03, 0.04 * w, 0.024], [0.235, 0.02, 0.01, 0.01]], 8), { mat: 1, color: C.steel2, pos: [sx, 0.004, 0], bone: s > 0 ? S.ids.ftL : S.ids.ftR }); }
  }
}
function arms(b, S, { sleeve = C.linen, mat = 0, chunk = 4, mail = true, vambrace = 1, glove = C.dleather, w = 1, x = X, plate = false, hands = true, tint = false } = {}) {
  for (const s of [1, -1]) {
    const sk = S.arm(s), sx = x * s, bh = s > 0 ? S.ids.haL : S.ids.haR, bf = s > 0 ? S.ids.faL : S.ids.faR, bu = s > 0 ? S.ids.uaL : S.ids.uaR;
    b.add(loft(ring([[0.885, 0.033 * w, 0.036 * w], [0.95, 0.039 * w, 0.043 * w], [1.08, 0.05 * w, 0.054 * w], [1.15, 0.05 * w, 0.054 * w], [1.2, 0.052 * w, 0.057 * w], [1.33, 0.061 * w, 0.066 * w], [1.43, 0.064 * w, 0.07 * w], [1.485, 0.04 * w, 0.045 * w]], sx), 8, { bottom: false }), { mat, chunk: tint ? 0 : chunk, color: sleeve, skin: sk });
    if (mail) b.add(loft(ring([[1.1, 0.068 * w, 0.072 * w], [1.12, 0.066 * w, 0.07 * w], [1.22, 0.066 * w, 0.071 * w], [1.35, 0.074 * w, 0.08 * w], [1.44, 0.072 * w, 0.08 * w], [1.5, 0.035 * w, 0.05 * w]], sx), 8, { bottom: false }), { mat: 1, chunk: 1, color: C.mail, skin: sk });
    if (vambrace) b.add(loft(ring([[0.91, 0.041 * w, 0.045 * w], [0.99, 0.05 * w, 0.054 * w], [1.09, 0.06 * w, 0.064 * w], [1.105, 0.063 * w, 0.067 * w]], sx), 8, { top: false, bottom: false }), { mat: vambrace, color: vambrace === 1 ? C.steel2 : C.leather, bone: bf });
    if (plate) { b.add(ball([0.066 * w, 0.06 * w, 0.066 * w], 8, 5), { mat: 1, color: C.steel, pos: [sx, 1.15, -0.012], bone: bf }); b.add(loft(ring([[1.21, 0.066 * w, 0.072 * w], [1.34, 0.076 * w, 0.082 * w]], sx), 8, { top: false, bottom: false }), { mat: 1, color: C.steel2, bone: bu }); }
    if (hands) fist(b, sx, bh, glove, w, plate ? 1 : glove === C.skin ? 3 : 2);
  }
}
function fist(b, sx, bone, color, w, mat) {
  b.add(bevelBox(0.062 * w, 0.082 * w, 0.088 * w, 0.02), { mat, color, pos: [sx, 0.82, 0], bone }); b.add(loft([[0, -0.03, 0, 0.034 * w, 0.038 * w], [0, 0.045, 0, 0.044 * w, 0.048 * w]], 8, { bottom: false, top: false }), { mat, color, pos: [sx, 0.885, 0], bone });
  b.add(loft([[0, -0.042 * w, 0, 0.017 * w, 0.02 * w, 3], [0, 0.042 * w, 0, 0.017 * w, 0.02 * w, 3]], 6), { mat, color, pos: [sx * (1 - 0.12 * w), 0.787, 0], rot: [Math.PI / 2, 0, 0], bone });
  b.add(loft([[0, 0, 0, 0.013 * w], [0, 0.055 * w, 0, 0.011 * w]], 5), { mat, color, pos: [sx * 0.87, 0.815, 0.048 * w], rot: [-0.4, 0, 0], bone });
}
const torsoRows = (g = 0, w = 1) => [[0.98, 0.158 * w + g, 0.118 * w + g, 0, 2.4], [1.06, 0.152 * w + g, 0.114 * w + g, 0, 2.4], [1.17, 0.168 * w + g, 0.124 * w + g, 0.004, 2.5], [1.29, 0.188 * w + g, 0.136 * w + g, 0.008, 2.6], [1.38, 0.194 * w + g, 0.13 * w + g, 0.004, 2.5], [1.445, 0.166 * w + g, 0.108 * w + g, -0.004, 2.2], [1.485, 0.098 * w + g, 0.08 * w + g, -0.008, 2]];
function skirt(b, S, rows, { seg = 18, folds = 7, amp = 0.075, mat = 0, chunk = 0, color = C.tint, inner, arc, t = 0.008, skin = S.skirt } = {}) {
  const g = loft(ring(rows), seg, { top: false, bottom: false, arc, mod: (u, v) => 1 + amp * (0.15 + 0.85 * v) * Math.cos(u * TAU * folds) * (rows.length > 3 || v > 0 ? 1 : 0) + amp * 0.35 * v * Math.sin(u * TAU * 3 + 1) }); b.add(twoSided(g, t), { mat, chunk, color, skin });
}
function belt(b, S, y = 1.015, rx = 0.176, rz = 0.135, { buckle = true, pouch = true, scabbard = true, color = C.dleather } = {}) {
  const h = S.ids.hips; b.add(loft(ring([[y - 0.026, rx, rz, 0, 2.4], [y - 0.02, rx + 0.008, rz + 0.008, 0, 2.4], [y + 0.02, rx + 0.008, rz + 0.008, 0, 2.4], [y + 0.026, rx, rz, 0, 2.4]]), 14, { top: false, bottom: false }), { mat: 2, color, bone: h });
  if (buckle) { b.add(bevelBox(0.055, 0.056, 0.018, 0.007), { mat: 8, color: C.brass, pos: [0, y, rz + 0.014], bone: h }); b.add(bevelBox(0.026, 0.16, 0.01, 0.004), { mat: 2, color, pos: [-0.05, y - 0.09, rz + 0.016], rot: [0.06, 0, -0.06], bone: h }); }
  if (pouch) b.add(bevelBox(0.085, 0.09, 0.05, 0.018), { mat: 2, color: C.leather, pos: [-0.13, y - 0.055, rz * 0.78], rot: [0, -0.7, 0], bone: h });
  if (scabbard) { b.add(bevelBox(0.026, 0.74, 0.056, 0.01), { mat: 2, color: C.dleather, pos: [rx + 0.045, y - 0.36, -0.14], rot: [0.36, 0, 0.05], bone: h }); b.add(bevelBox(0.034, 0.07, 0.062, 0.01), { mat: 8, color: C.brass, pos: [rx + 0.062, y - 0.69, -0.264], rot: [0.36, 0, 0.05], bone: h }); }
}
function face(b, S, { beard = 0, hair = 0, skin = C.skin } = {}) {
  const h = S.ids.head, sk = S.spine;
  b.add(loft(ring([[1.44, 0.062, 0.066, -0.01], [1.53, 0.056, 0.062, -0.004], [1.562, 0.05, 0.062, 0.012], [1.585, 0.052, 0.072, 0.02, 2.4], [1.615, 0.064, 0.086, 0.012, 2.3], [1.65, 0.072, 0.094, 0.006], [1.69, 0.076, 0.098, 0.002], [1.735, 0.078, 0.1, -0.004], [1.78, 0.066, 0.086, -0.008], [1.812, 0.036, 0.048, -0.01]]), 12), { mat: 3, color: skin, skin: sk });
  b.add(loft([[0, 0, 0.012, 0.017, 0.016], [0, 0.03, 0.006, 0.012, 0.015], [0, 0.058, 0, 0.008, 0.01]], 6), { mat: 3, color: skin, pos: [0, 1.632, 0.098], bone: h });
  b.add(bevelBox(0.108, 0.018, 0.026, 0.008), { mat: 3, color: 0x9a6b4c, pos: [0, 1.698, 0.092], bone: h });
  for (const s of [1, -1]) { b.add(ball([0.017, 0.01, 0.01], 6, 4), { mat: 3, color: 0x2a1a14, pos: [0.031 * s, 1.678, 0.091], bone: h }); }
  b.add(bevelBox(0.05, 0.008, 0.012, 0.003), { mat: 3, color: 0x6d3a2e, pos: [0, 1.61, 0.096], bone: h });
  if (beard) b.add(loft(ring([[1.515, 0.02, 0.022, 0.085], [1.55, 0.05, 0.05, 0.045], [1.59, 0.066, 0.075, 0.03], [1.625, 0.074, 0.09, 0.014], [1.66, 0.077, 0.09, 0.0]]), 10, { arc: [0.2, 0.8] }), { mat: 7, color: beard, bone: h });
  if (hair) b.add(loft(ring([[1.6, 0.075, 0.08, -0.03], [1.7, 0.088, 0.105, -0.012], [1.78, 0.078, 0.098, -0.01], [1.83, 0.03, 0.04, -0.01]]), 10, { arc: [-0.33, 0.33], bottom: false }), { mat: 7, color: hair, bone: h });
}
function coif(b, S, open = 0.13) {
  b.add(loft(ring([[1.42, 0.2, 0.142, 0, 2.3], [1.45, 0.17, 0.128, 0, 2.2], [1.49, 0.12, 0.108, 0], [1.545, 0.088, 0.1, 0.012], [1.565, 0.084, 0.1, 0.012]]), 14, { top: false, bottom: false }), { mat: 1, chunk: 1, color: C.mail, skin: S.spine });
  b.add(loft(ring([[1.55, 0.086, 0.102, 0.008], [1.62, 0.09, 0.106, 0.0], [1.7, 0.096, 0.114, -0.004], [1.77, 0.09, 0.106, -0.006], [1.82, 0.05, 0.06, -0.008]]), 12, { arc: [-0.5 + open, 0.5 - open] }), { mat: 1, chunk: 1, color: C.mail, bone: S.ids.head });
}
function kettle(b, S) {
  const h = S.ids.head; b.add(loft([[0, 1.752, 0, 0.09, 0.1], [0, 1.722, 0, 0.196, 0.21], [0, 1.73, 0, 0.2, 0.214], [0, 1.742, 0, 0.192, 0.206], [0, 1.768, 0, 0.114, 0.126], [0, 1.81, 0, 0.111, 0.123], [0, 1.858, 0, 0.09, 0.1], [0, 1.888, 0, 0.052, 0.058], [0, 1.9, 0, 0.01, 0.011]], 16, { bottom: false }), { mat: 1, color: C.steel, bone: h });
  b.add(bevelBox(0.012, 0.012, 0.22, 0.004), { mat: 1, color: C.steel2, pos: [0, 1.878, 0], bone: h }); b.add(loft([[0, 1.77, 0, 0.1165, 0.1285], [0, 1.785, 0, 0.1165, 0.1285]], 16, { top: false, bottom: false }), { mat: 8, color: C.brass, bone: h });
  for (const s of [1, -1]) b.add(bevelBox(0.008, 0.17, 0.022, 0.003), { mat: 2, color: C.dleather, pos: [0.083 * s, 1.655, 0.045], rot: [0.12, 0, 0.1 * s], bone: h });
}
function nasal(b, S) {
  const h = S.ids.head; b.add(loft([[0, 1.7, 0, 0.103, 0.12], [0, 1.735, 0, 0.106, 0.123], [0, 1.79, 0, 0.098, 0.112], [0, 1.845, 0, 0.074, 0.084], [0, 1.895, 0, 0.038, 0.043], [0, 1.925, 0, 0.008, 0.009]], 12, { bottom: false }), { mat: 1, color: C.steel, bone: h });
  b.add(loft([[0, 1.695, 0, 0.11, 0.127], [0, 1.7, 0, 0.114, 0.131], [0, 1.725, 0, 0.113, 0.13], [0, 1.73, 0, 0.107, 0.124]], 12, { top: false, bottom: false }), { mat: 8, color: C.brass, bone: h });
  b.add(bevelBox(0.026, 0.13, 0.014, 0.005), { mat: 1, color: C.steel, pos: [0, 1.665, 0.126], rot: [0.03, 0, 0], bone: h }); b.add(bevelBox(0.014, 0.012, 0.23, 0.004), { mat: 1, color: C.steel2, pos: [0, 1.84, 0.0], scale: [1, 1, 0.8], bone: h });
}
function greatHelm(b, S, { horns = false, w = 1, plume = false } = {}) {
  const h = S.ids.head; b.add(loft([[0, 1.51, 0.012, 0.108 * w, 0.128 * w, 2.2], [0, 1.54, 0.012, 0.114 * w, 0.138 * w, 2.3], [0, 1.68, 0.006, 0.116 * w, 0.142 * w, 2.3], [0, 1.705, 0.004, 0.115 * w, 0.138 * w, 2.3], [0, 1.79, 0, 0.106 * w, 0.122 * w, 2.2], [0, 1.832, 0, 0.076 * w, 0.088 * w], [0, 1.85, 0, 0.02, 0.022]], 14, { bottom: false }), { mat: 1, color: C.steel, bone: h });
  for (const s of [1, -1]) b.add(bevelBox(0.074 * w, 0.017, 0.03, 0.004), { mat: 0, chunk: 4, color: 0x030304, pos: [0.05 * s * w, 1.698, 0.13 * w], rot: [0, 0.42 * s, 0], bone: h });
  b.add(bevelBox(0.026, 0.31, 0.02, 0.006), { mat: 8, color: C.brass, pos: [0, 1.665, 0.142 * w], rot: [-0.05, 0, 0], bone: h }); for (const s of [1, -1]) { b.add(bevelBox(0.1 * w, 0.022, 0.012, 0.004), { mat: 8, color: C.brass, pos: [0.054 * s * w, 1.724, 0.13 * w], rot: [0, 0.42 * s, 0], bone: h }); for (let i = 0; i < 4; i++) b.add(bevelBox(0.009, 0.009, 0.012, 0.002), { mat: 0, chunk: 4, color: 0x050505, pos: [(0.036 + (i % 2) * 0.024) * s * w, 1.6 + Math.floor(i / 2) * 0.034, 0.139 * w - (i % 2) * 0.012], bone: h }); }
  if (horns) for (const s of [1, -1]) b.add(tube([[0.1 * s, 1.77, 0], [0.2 * s, 1.79, 0.0], [0.27 * s, 1.87, 0.02], [0.27 * s, 1.98, 0.05]], [0.03, 0.006], 7, 3), { mat: 5, color: 0x8b7b5e, bone: h, scale: 1 });
  if (plume) b.add(loft(ring([[1.84, 0.012, 0.03, 0], [1.9, 0.024, 0.09, -0.03], [1.95, 0.024, 0.14, -0.07], [1.93, 0.016, 0.1, -0.16]]), 7), { mat: 7, color: 0x5a1512, bone: h });
}
function pauldron(b, S, s, { x = X, w = 1, lames = 3, color = C.steel, spike = false } = {}) {
  const u = s > 0 ? S.ids.uaL : S.ids.uaR; for (let i = 0; i < lames; i++) { const g = loft(dome([0.098 * w, 0.106 * w], 0.085 * w, 10, 4), 10, { bottom: false }); b.add(g, { mat: 1, color, pos: [(x + 0.012) * s, 1.425 - i * 0.048 * w, 0], rot: [0, 0, -0.32 * s], scale: [1 - i * 0.07, 1 - i * 0.12, 1 - i * 0.05], bone: u }); }
  if (spike) for (let i = 0; i < 2; i++) b.add(loft([[0, 0, 0, 0.022, 0.022], [0, 0.11, 0, 0.002, 0.002]], 6), { mat: 1, color: C.steel2, pos: [(x + 0.03 + i * 0.05) * s, 1.5 - i * 0.03, 0], rot: [0, 0, (-0.35 - i * 0.45) * s], bone: u });
}
function shieldRim(out, curve, w = 0.02, t = 0.016) { // out: closed outline [[x,y],...] CCW seen from +Z
  const n = out.length, P = [], I = []; for (let i = 0; i < n; i++) { const [x, y] = out[i], z = curve(x, y), l = Math.hypot(x, y) || 1, k = (l - w) / l; P.push(x * k, y * k, curve(x * k, y * k) + 0.007, x * (1 + 0.004 / l), y * (1 + 0.004 / l), z + 0.007, x * (1 + 0.004 / l), y * (1 + 0.004 / l), z - t, x * k, y * k, curve(x * k, y * k) - t - 0.003); }
  for (let i = 0; i < n; i++) { const a = i * 4, c = ((i + 1) % n) * 4; for (let k = 0; k < 3; k++) I.push(a + k, a + k + 1, c + k, a + k + 1, c + k + 1, c + k); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function heater(b, bone, pos, { hw = 0.27, H = 0.74 } = {}) {
  const curve = (x) => -x * x * 1.25, half = (v) => hw * Math.pow(Math.min(1, v / 0.68), 0.56), fn = (u, v) => { const v2 = 0.012 + v * 0.988, x = (u * 2 - 1) * half(v2), y = (v2 - 0.56) * H; return [x, y, curve(x)]; };
  b.add(patch(6, 8, fn), { mat: 4, chunk: 2, color: C.tint, pos, bone }); b.add(patch(4, 6, (u, v) => { const p = fn(u, v); p[2] -= 0.018; return p; }, true), { mat: 4, chunk: 11, color: C.dwood, pos, bone });
  const o = []; for (let i = 0; i <= 8; i++) o.push(fn(1, i / 8)); for (let i = 5; i >= 1; i--) o.push(fn(i / 6, 1)); for (let i = 8; i >= 0; i--) o.push(fn(0, i / 8)); b.add(shieldRim(o, curve), { mat: 1, color: C.steel2, pos, bone });
}
function roundShield(b, bone, pos, r = 0.35, o = {}) {
  const curve = (x, y) => -(x * x + y * y) * 0.55, pt = (u, v) => { const a = u * TAU, q = v * r; return [Math.cos(a) * q, Math.sin(a) * q, curve(Math.cos(a) * q, Math.sin(a) * q)]; };
  const face2 = (flip, dz) => { const g = patch(18, 3, (u, v) => { const p = pt(u, 1 - v * 0.98); p[2] += dz; return p; }, flip), U = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, 0.5 + P.getX(i) / r / 2, 0.5 + P.getY(i) / r / 2); return g; };
  b.add(face2(false, 0), { mat: 4, chunk: o.plain ? 11 : 2, color: o.color ?? C.tint, pos, bone }); b.add(face2(true, -0.018), { mat: 4, chunk: 11, color: C.dwood, pos, bone });
  const out = []; for (let i = 0; i < 18; i++) out.push(pt(i / 18, 1)); b.add(shieldRim(out, curve), { mat: o.rim ?? 1, chunk: o.rust ? 5 : 0, color: C.steel2, pos, bone });
  b.add(loft([[0, 0, 0, 0.1, 0.1], [0, 0.008, 0, 0.1, 0.1], [0, 0.012, 0, 0.074, 0.074], [0, 0.045, 0, 0.06, 0.06], [0, 0.068, 0, 0.03, 0.03], [0, 0.074, 0, 0.004, 0.004]], 12, { bottom: false }), { mat: 1, chunk: o.rust ? 5 : 0, color: C.steel, pos: [pos[0], pos[1], pos[2] - 0.004], rot: [Math.PI / 2, 0, 0], bone });
}
function armingSword(b, bone, x = -X, y = 0.815, { rust = false, len = 0.86, w = 0.062 } = {}) {
  const c = rust ? 5 : 0, p = [x, y, 0]; b.add(sword(0.07, 0.07 + len, w, 0.014), { mat: 1, chunk: c, color: 0xc6c9ce, pos: p, bone }); b.add(bevelBox(0.026, 0.215, 0.026, 0.009), { mat: rust ? 1 : 8, chunk: c, color: C.brass, pos: [x, y, 0.062], bone });
  b.add(loft([[0, 0, 0, 0.0145, 0.018], [0, 0.07, 0, 0.017, 0.021], [0, 0.14, 0, 0.0145, 0.018]], 7), { mat: 2, color: C.dleather, pos: [x, y, -0.085], rot: [Math.PI / 2, 0, 0], bone }); b.add(ball([0.018, 0.032, 0.032], 8, 5), { mat: rust ? 1 : 8, chunk: c, color: C.brass, pos: [x, y, -0.108], bone });
}
function battleAxe(b, bone, x = -X, y = 0.815) {
  b.add(loft([[0, -0.2, 0, 0.016, 0.02], [0, 0.2, 0, 0.015, 0.019], [0, 0.66, 0, 0.014, 0.018]], 7), { mat: 4, chunk: 12, color: C.wood, pos: [x, y, 0], rot: [Math.PI / 2, 0, 0], bone });
  const s = [[-0.05, 0.022], [-0.05, -0.022], [0.0, -0.03], [0.07, -0.085], [0.135, -0.135], [0.165, -0.05], [0.17, 0.02], [0.15, 0.09], [0.115, 0.115], [0.06, 0.055], [0.0, 0.03]];
  b.add(bladeShape(s, 0.017, 0.0012, 0.35, [0.03, 0]), { mat: 1, color: 0xbfc2c8, matrix: new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)).setPosition(x, y, 0.58), bone }); b.add(bevelBox(0.03, 0.05, 0.06, 0.008), { mat: 1, color: C.steel2, pos: [x, y, 0.58], bone });
}
function cloak(b, S, { len = 0.36, color = C.tint, chunk = 9, w = 1, seg = 12, y0 = 1.475 } = {}) {
  const rows = [[y0, 0.13 * w, 0.1, -0.03], [1.43, 0.215 * w, 0.135, -0.03], [1.3, 0.225 * w, 0.165, -0.035], [1.1, 0.225 * w, 0.19, -0.05], [0.85, 0.24 * w, 0.21, -0.075], [0.6, 0.26 * w, 0.225, -0.1], [len, 0.28 * w, 0.24, -0.125]];
  const g = loft(ring(rows), seg, { arc: [-0.27, 0.27], mod: (u, v) => 1 + 0.075 * v * Math.cos(u * TAU * 5.5) + 0.03 * Math.sin(u * 21) * v }); b.add(twoSided(g, 0.01), { mat: 0, chunk, color, skin: S.cloak });
}
const finish = (b, table, extra) => { const geometry = bakeWear(toeWeights(b.build(), table), extra); return { geometry, skeleton: makeSkeleton(table), tris: geometry.index.count / 3 }; };
// generator version for bodies that are built during play (roster.js, lookSteps)
function* finishSteps(b, table, extra) { yield; const geometry = toeWeights(b.build(), table); yield; yield* bakeWearSteps(geometry, extra); return { geometry, skeleton: makeSkeleton(table), tris: geometry.index.count / 3 }; }
const setup = (table = HUMAN, opt) => { const ids = {}; table.forEach((r, i) => (ids[r[0]] = i)); const S = humanSkin(ids, opt); S.ids = ids; return S; };

// kit: 'kettle' | 'nasal' | 'great'
export function buildInfantry(kit) {
  const S = setup(), b = new GeoBuilder(), I = S.ids;
  legs(b, S, { cloth: kit === 'nasal' ? 0x5d4a35 : C.dwool, greave: kit !== 'nasal' }); arms(b, S, { vambrace: kit === 'nasal' ? 2 : 1, sleeve: C.linen });
  skirt(b, S, [[1.02, 0.166, 0.126], [0.92, 0.196, 0.156], [0.78, 0.212, 0.176], [0.66, 0.222, 0.188]], { mat: 1, chunk: 1, color: C.mail, amp: 0.03, seg: 16 });
  // surcoat: heraldic front, plain back, split skirts
  const T = ring(torsoRows(0.012)); b.add(loft(T, 9, { arc: [0.24, 0.76] }), { mat: 0, chunk: 2, color: C.tint, skin: S.torso }); b.add(loft(T, 8, { arc: [-0.24, 0.24] }), { mat: 0, color: C.tint2, skin: S.torso }); b.add(loft(T.slice(-2), 12, { bottom: false }), { mat: 0, color: C.tint2, skin: S.torso });
  const sk = [[1.03, 0.172, 0.13], [0.92, 0.206, 0.166], [0.76, 0.228, 0.195], [0.62, 0.242, 0.214], [0.545, 0.25, 0.225]]; skirt(b, S, sk, { arc: [0.29, 0.71], seg: 12, folds: 4, amp: 0.07, chunk: kit === 'nasal' ? 9 : 0 }); skirt(b, S, sk, { arc: [-0.22, 0.22], seg: 12, folds: 4, amp: 0.07, color: C.tint2, chunk: kit === 'nasal' ? 9 : 0 });
  belt(b, S, 1.012, 0.172, 0.131, { scabbard: kit !== 'nasal' }); if (kit !== 'great') { face(b, S, { beard: kit === 'nasal' ? 0x6a3d1f : 0x3a2a1d }); coif(b, S, kit === 'nasal' ? 0.115 : 0.13); }
  if (kit === 'kettle') { kettle(b, S); heater(b, I.shd, [X, 1.02, 0.115]); armingSword(b, I.wpn); pauldron(b, S, 1, { lames: 2, w: 0.88 }); pauldron(b, S, -1, { lames: 2, w: 0.88 }); }
  if (kit === 'nasal') { nasal(b, S); roundShield(b, I.shd, [X, 1.02, 0.12]); battleAxe(b, I.wpn); b.add(loft(ring([[1.39, 0.225, 0.155, 0, 2.3], [1.42, 0.235, 0.165, 0, 2.3], [1.47, 0.17, 0.14, -0.005], [1.51, 0.12, 0.11, -0.005]]), 14, { top: false, bottom: false, mod: (u) => 1 + 0.05 * Math.sin(u * 60) }), { mat: 7, color: 0x5d4a38, skin: S.spine }); }
  if (kit === 'great') { coif(b, S, 0.13); greatHelm(b, S, { plume: true }); heater(b, I.shd, [X, 1.02, 0.115], { hw: 0.255, H: 0.68 }); armingSword(b, I.wpn, -X, 0.815, { len: 0.94, w: 0.066 }); pauldron(b, S, 1, { lames: 3, w: 1.02 }); pauldron(b, S, -1, { lames: 3, w: 1.02 }); cloak(b, S, { len: 0.44 }); }
  return finish(b, HUMAN);
}
// Pushers and winders of the siege engines: no shield, padded cap, rolled sleeves, mallet at the belt
export function buildCrew() {
  const S = setup(), b = new GeoBuilder(), I = S.ids; legs(b, S, { cloth: 0x6a5a44, greave: false }); arms(b, S, { mail: false, vambrace: 2, sleeve: 0x8f7e62, glove: C.skin });
  b.add(loft(ring(torsoRows(0.014)), 14, {}), { mat: 0, chunk: 4, color: 0x7f6d52, skin: S.torso }); skirt(b, S, [[1.03, 0.17, 0.13], [0.9, 0.2, 0.162], [0.74, 0.218, 0.188], [0.68, 0.222, 0.192]], { chunk: 4, color: 0x7a684e, amp: 0.045 });
  b.add(loft(ring(torsoRows(0.026).slice(1, 6)), 12, { arc: [0.3, 0.7] }), { mat: 2, color: C.leather, skin: S.torso }); belt(b, S, 1.012, 0.174, 0.134, { scabbard: false }); face(b, S, { beard: 0x4a3422 }); 
  b.add(loft(ring([[1.4, 0.23, 0.158, 0, 2.3], [1.45, 0.19, 0.14], [1.5, 0.12, 0.112], [1.55, 0.086, 0.1, 0.004]]), 12, { top: false, bottom: false }), { mat: 0, color: C.tint, skin: S.spine }); b.add(loft(ring([[1.55, 0.087, 0.1, 0.004], [1.66, 0.092, 0.108, -0.006], [1.76, 0.092, 0.11, -0.01], [1.83, 0.055, 0.07, -0.02], [1.845, 0.01, 0.012, -0.03]]), 12, { arc: [-0.37, 0.37] }), { mat: 0, color: C.tint, bone: I.head });
  b.add(loft([[0, 1.72, 0, 0.1, 0.118], [0, 1.76, 0, 0.101, 0.119], [0, 1.82, 0, 0.074, 0.088], [0, 1.85, 0, 0.012, 0.015]], 12, { bottom: false }), { mat: 1, color: C.steel2, bone: I.head });
  return finish(b, HUMAN);
}
export const ARCHER_BONES = [...HUMAN.map((r) => (r[0] === 'shd' ? ['shd', 'haL', X, 0.815, 0] : r)), ['bwU', 'shd', X, 1.11, 0], ['bwD', 'shd', X, 0.52, 0], ['str', 'shd', X, 0.815, 0], ['arw', 'shd', X, 0.815, 0]];
// The bow stands along Y in the left fist, belly toward +Z... the archer aims along bow-local +Z; the string sits at z = -0.17
export const STRING_Z = -0.17;
export function buildArcher() {
  const S = setup(ARCHER_BONES), b = new GeoBuilder(), I = S.ids; legs(b, S, { cloth: 0x4c4a35, greave: false, boot: 0x4a3322 }); arms(b, S, { mail: false, vambrace: 2, sleeve: C.tint2, tint: true, chunk: 0, glove: C.leather });
  b.add(loft(ring(torsoRows(0.012)), 14, {}), { mat: 0, chunk: 4, color: 0x7b6a4e, skin: S.torso }); b.add(loft(ring(torsoRows(0.024).slice(0, 6)), 12, { arc: [0.27, 0.73] }), { mat: 2, color: C.leather, skin: S.torso }); b.add(loft(ring(torsoRows(0.022).slice(0, 6)), 10, { arc: [-0.23, 0.23] }), { mat: 2, color: 0x57391f, skin: S.torso });
  skirt(b, S, [[1.03, 0.172, 0.132], [0.9, 0.206, 0.166], [0.76, 0.228, 0.196], [0.68, 0.236, 0.206]], { color: C.tint, amp: 0.05 }); belt(b, S, 1.012, 0.176, 0.136, { scabbard: false }); face(b, S, { beard: 0x2f2218, hair: 0x2f2218 });
  // hood with a pointed tail
  b.add(loft(ring([[1.36, 0.25, 0.17, 0, 2.3], [1.42, 0.235, 0.162, 0, 2.2], [1.47, 0.175, 0.14], [1.52, 0.112, 0.112, 0.004], [1.56, 0.094, 0.108, 0.006]]), 14, { top: false, bottom: false, mod: (u, v) => 1 + 0.03 * (1 - v) * Math.sin(u * 44) }), { mat: 0, color: C.tint, skin: S.spine });
  b.add(twoSided(loft(ring([[1.545, 0.092, 0.108, 0.006], [1.62, 0.1, 0.122, 0.0], [1.7, 0.108, 0.13, -0.006], [1.77, 0.1, 0.126, -0.016], [1.83, 0.064, 0.092, -0.036], [1.855, 0.02, 0.04, -0.07]]), 12, { arc: [-0.41, 0.41] }), 0.012), { mat: 0, color: C.tint, bone: I.head }); b.add(loft([[0, 0, 0, 0.055, 0.05], [0, 0.12, 0, 0.03, 0.028], [0, 0.24, 0, 0.006, 0.006]], 7), { mat: 0, color: C.tint, pos: [0, 1.8, -0.085], rot: [-2.35, 0, 0], bone: I.head });
  b.add(tube([[-0.13, 1.44, 0.1], [-0.02, 1.27, 0.155], [0.1, 1.1, 0.135], [0.17, 1.03, 0.04]], 0.013, 5), { mat: 2, color: C.dleather, skin: S.torso });
  // quiver on the back with fletched shafts
  const Q = new THREE.Matrix4().compose(new THREE.Vector3(-0.06, 1.08, -0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0.32)), new THREE.Vector3(1, 1, 1)); b.add(loft([[0, 0, 0, 0.045, 0.04], [0, 0.42, 0, 0.062, 0.055], [0, 0.44, 0, 0.068, 0.06], [0, 0.46, 0, 0.062, 0.055]], 9, { top: false }), { mat: 2, color: C.leather, matrix: Q, bone: I.chest });
  for (let i = 0; i < 6; i++) { const a = i * 1.05, m = Q.clone().multiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.032, 0.42, Math.sin(a) * 0.028)); b.add(loft([[0, 0, 0, 0.006], [0, 0.16 + (i % 3) * 0.02, 0, 0.006]], 4), { mat: 4, color: 0xa88c60, matrix: m, bone: I.chest }); b.add(bevelBox(0.036, 0.085, 0.004, 0.001), { mat: 7, color: i % 2 ? 0xb9b2a2 : 0x8a2a20, matrix: m.clone().multiply(new THREE.Matrix4().makeRotationY(i).setPosition(0, 0.1 + (i % 3) * 0.02, 0)), bone: I.chest }); }
  // longbow: yew, D-section; limbs bend on their own bones
  const bz = (y) => -0.17 * Math.pow(Math.abs(y) / 0.92, 2) , rows = []; for (let i = 0; i <= 14; i++) { const y = -0.92 + (i / 14) * 1.84, k = 1 - Math.pow(Math.abs(y) / 0.95, 2) * 0.72; rows.push([0, y, bz(y), 0.017 * k + 0.003, 0.021 * k + 0.003]); }
  const bs = (v) => { const y = v.y - 0.815; return Math.abs(y) < 0.2 ? [I.shd, I.shd, 1] : y > 0 ? [I.bwU, I.shd, ss(0.2, 0.46, y)] : [I.bwD, I.shd, ss(0.2, 0.46, -y)]; }; b.add(loft(rows, 6), { mat: 4, color: 0x9a6a35, pos: [X, 0.815, 0.0], skin: bs }); b.add(loft([[0, -0.07, 0, 0.022, 0.026], [0, 0.07, 0, 0.022, 0.026]], 7), { mat: 2, color: C.dleather, pos: [X, 0.815, 0], bone: I.shd });
  for (const s of [1, -1]) { b.add(ball([0.009, 0.014, 0.012], 5, 4), { mat: 5, color: C.bone, pos: [X, 0.815 + 0.925 * s, -0.172], bone: s > 0 ? I.bwU : I.bwD }); const g = loft([[0, 0, 0, 0.0035], [0, 0.915, 0, 0.0035]], 4), end = s > 0 ? I.bwU : I.bwD; b.add(g, { mat: 0, chunk: 4, color: 0xd8cfb8, pos: [X, 0.815, STRING_Z], scale: [1, s, 1], skin: (v) => (Math.abs(v.y - 0.815) < 0.02 ? [I.str, I.str, 1] : [end, end, 1]) }); }
  // nocked arrow: nock at the string, 0.78 long
  b.add(loft([[0, 0, 0, 0.0055], [0, 0.78, 0, 0.0055]], 5), { mat: 4, chunk: 12, color: 0xb0946a, pos: [X, 0.815, STRING_Z], rot: [Math.PI / 2, 0, 0], bone: I.arw }); b.add(bladeShape([[0, 0.06], [-0.014, 0], [0.014, 0]], 0.004), { mat: 1, color: C.steel, pos: [X, 0.815, STRING_Z + 0.77], rot: [Math.PI / 2, 0, 0], bone: I.arw }); for (let i = 0; i < 3; i++) b.add(bevelBox(0.003, 0.026, 0.1, 0.001), { mat: 7, color: 0xb9b2a2, matrix: new THREE.Matrix4().makeRotationZ((i * TAU) / 3).multiply(new THREE.Matrix4().makeTranslation(0, 0.016, 0)).setPosition(X + Math.sin((-i * TAU) / 3) * 0.016, 0.815 + Math.cos((i * TAU) / 3) * 0.016, STRING_Z + 0.08), bone: I.arw });
  return finish(b, ARCHER_BONES);
}
export function buildMage() {
  const S = setup(), b = new GeoBuilder(), I = S.ids, robe = 0x3c3350, robe2 = 0x241f33, T = ring(torsoRows(0.02));
  legs(b, S, { cloth: robe2, greave: false }); b.add(loft(T, 14), { mat: 0, chunk: 4, color: robe, skin: S.torso });
  // floor-length robe: outer panels with rune hem over a ragged under-robe
  const under = [[1.03, 0.17, 0.132], [0.85, 0.215, 0.185], [0.6, 0.25, 0.225], [0.35, 0.28, 0.26], [0.12, 0.31, 0.29], [0.03, 0.32, 0.3]]; skirt(b, S, under, { seg: 22, folds: 8, amp: 0.08, chunk: 9, color: robe2, skin: S.robe });
  const over = [[1.035, 0.182, 0.142], [0.85, 0.228, 0.2], [0.6, 0.262, 0.24], [0.4, 0.286, 0.27], [0.22, 0.304, 0.29]]; skirt(b, S, over, { arc: [0.53, 0.86], seg: 9, folds: 3, amp: 0.06, chunk: 6, color: C.tint, skin: S.robe }); skirt(b, S, over, { arc: [0.14, 0.47], seg: 9, folds: 3, amp: 0.06, chunk: 6, color: C.tint, skin: S.robe }); skirt(b, S, over, { arc: [-0.13, 0.13], seg: 7, folds: 2, amp: 0.06, chunk: 6, color: C.tint, skin: S.robe });
  belt(b, S, 1.02, 0.178, 0.14, { scabbard: false, color: 0x4a2f1c }); b.add(bevelBox(0.075, 0.42, 0.012, 0.004), { mat: 0, color: C.tint, pos: [0, 0.8, 0.19], rot: [-0.14, 0, 0], skin: S.skirt });
  // bell sleeves
  for (const s of [1, -1]) { const sk = S.arm(s), sx = X * s; b.add(twoSided(loft(ring([[1.47, 0.05, 0.055], [1.42, 0.074, 0.08], [1.28, 0.074, 0.08], [1.14, 0.08, 0.088, -0.006], [1.0, 0.1, 0.125, -0.03], [0.88, 0.115, 0.16, -0.06], [0.84, 0.118, 0.17, -0.07]], sx), 10, { top: false, bottom: false, mod: (u, v) => 1 + 0.05 * v * Math.sin(u * 31) }), 0.01), { mat: 0, chunk: 6, color: C.tint, skin: sk }); b.add(loft(ring([[0.885, 0.028, 0.03], [1.0, 0.034, 0.038], [1.12, 0.038, 0.042]], sx), 7), { mat: 3, color: 0x8d8078, skin: sk }); fist(b, sx, s > 0 ? I.haL : I.haR, 0x8d8078, 0.86, 3); }
  // gorget of bone talismans, mantle, deep hood with a hidden face
  b.add(loft(ring([[1.34, 0.262, 0.178, 0, 2.3], [1.42, 0.245, 0.17, 0, 2.2], [1.48, 0.175, 0.145], [1.54, 0.118, 0.12, 0.006]]), 16, { top: false, bottom: false, mod: (u, v) => 1 + 0.05 * (1 - v) * Math.cos(u * 50) }), { mat: 0, color: C.tint, skin: S.spine }); for (let i = 0; i < 7; i++) { const a = 0.32 + i * 0.06, t = a * TAU - Math.PI / 2; b.add(loft([[0, 0, 0, 0.002], [0, 0.03, 0, 0.012, 0.008], [0, 0.07, 0, 0.007, 0.006]], 5), { mat: 5, color: C.bone, pos: [Math.cos(t) * 0.235, 1.33, Math.sin(t) * 0.175], bone: I.chest }); }
  b.add(twoSided(loft(ring([[1.52, 0.1, 0.122, 0.018], [1.6, 0.114, 0.148, 0.014], [1.69, 0.12, 0.16, 0.01], [1.77, 0.112, 0.156, 0.002], [1.84, 0.078, 0.122, -0.016], [1.885, 0.03, 0.06, -0.05]]), 14, { arc: [-0.4, 0.4] }), 0.014), { mat: 0, color: C.tint, bone: I.head }); b.add(ball([0.082, 0.115, 0.1], 10, 6), { mat: 3, color: 0x17121a, pos: [0, 1.68, 0.0], bone: I.head }); b.add(loft([[0, 0, 0.01, 0.03, 0.018], [0, 0.05, 0.006, 0.045, 0.03], [0, 0.09, -0.01, 0.05, 0.03]], 7), { mat: 3, color: 0x6e625c, pos: [0, 1.575, 0.075], bone: I.head }); for (const s of [1, -1]) b.add(ball([0.013, 0.007, 0.007], 6, 4), { mat: 6, color: 0x7f3dff, pos: [0.032 * s, 1.69, 0.098], bone: I.head });
  cloak(b, S, { len: 0.14, color: C.tint2, seg: 12 });
  // staff: gnarled wood, iron claw around a burning crystal
  const st = []; for (let i = 0; i <= 9; i++) { const t = i / 9; st.push([Math.sin(t * 9) * 0.008, -0.85 + t * 1.75, Math.cos(t * 7) * 0.008, 0.019 + 0.006 * Math.sin(t * 23) + t * 0.004]); } b.add(loft(st, 7), { mat: 4, chunk: 12, color: 0x4a3524, pos: [-X, 0.815, 0], rot: [Math.PI / 2, 0, 0], bone: I.wpn });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4, c = Math.cos(a), s = Math.sin(a); b.add(tube([[c * 0.015, s * 0.015, 0.86], [c * 0.075, s * 0.075, 0.95], [c * 0.075, s * 0.075, 1.06], [c * 0.03, s * 0.03, 1.16]], 0.011, 5), { mat: 1, chunk: 3, color: C.steel2, pos: [-X, 0.815, 0], bone: I.wpn }); } b.add(loft([[0, 0, 0, 0.003], [0, 0.07, 0, 0.042], [0, 0.12, 0, 0.034], [0, 0.2, 0, 0.002]], 5), { mat: 6, color: 0x8a4bff, pos: [-X, 0.815, 0.92], rot: [Math.PI / 2, 0, 0], bone: I.wpn });
  return finish(b, HUMAN);
}
// spine, ribs, pelvis, limbs and skull; o = { color, eyes, skull:false leaves the head off, hands:false }
export function skeletonBody(b, S, o = {}) {
  const I = S.ids, color = o.color ?? C.bone, X = Math.abs(o.x ?? 0.205), B = (g, q) => b.add(g, { mat: 5, color, ...q });
  const bone = (p, q, r, bn, k = 1.9) => { const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q).sub(a), L = d.length(); B(loft([[0, 0, 0, r * k * 0.8], [0, L * 0.05, 0, r * k], [0, L * 0.16, 0, r * 0.92], [0, L * 0.84, 0, r * 0.92], [0, L * 0.95, 0, r * k], [0, L, 0, r * k * 0.8]], 6), { matrix: new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), ...(typeof bn === 'number' ? { bone: bn } : { skin: bn }) }); };
  // spine
  for (let i = 0; i < 14; i++) { const y = 0.99 + i * 0.047, z = -0.045 - Math.sin(Math.min(1, i / 10) * 3.1) * 0.022 + Math.max(0, i - 10) * 0.012; B(loft([[0, -0.018, 0, 0.026 - i * 0.0006, 0.022], [0, 0, 0, 0.021 - i * 0.0006, 0.018], [0, 0.018, 0, 0.026 - i * 0.0006, 0.022]], 6), { pos: [0, y, z], skin: S.spine }); if (i % 2 === 0) B(loft([[0, 0, 0, 0.01, 0.014], [0, 0.05, 0, 0.004, 0.006]], 4), { pos: [0, y, z - 0.012], rot: [-1.9, 0, 0], skin: S.spine }); }
  // ribcage, sternum, clavicles, scapulae
  for (let i = 0; i < 8; i++) { const y = 1.42 - i * 0.038, w = [0.085, 0.118, 0.14, 0.15, 0.154, 0.15, 0.138, 0.118][i], d = [0.07, 0.095, 0.112, 0.118, 0.12, 0.112, 0.092, 0.06][i], dr = 0.03 + i * 0.007; for (const s of [1, -1]) B(tube([[0.018 * s, y + 0.012, -0.066], [w * 0.75 * s, y + 0.006, -0.085], [w * s, y - dr * 0.4, -0.01], [w * 0.78 * s, y - dr, d * 0.72], [(i < 6 ? 0.026 : w * 0.55) * s, y - dr * 0.8, i < 6 ? d : d * 1.05]], 0.0095, 4, 1.5), { skin: S.torso }); }
  B(loft([[0, 0, 0, 0.012, 0.007], [0, 0.05, 0.006, 0.02, 0.009], [0, 0.17, -0.012, 0.022, 0.009], [0, 0.2, -0.02, 0.03, 0.01]], 6), { pos: [0, 1.2, 0.118], skin: S.torso }); for (const s of [1, -1]) { B(tube([[0.02 * s, 1.41, 0.09], [0.1 * s, 1.44, 0.06], [0.195 * s, 1.445, 0.0]], 0.011, 5), { bone: s > 0 ? I.cvL : I.cvR }); B(bladeShape([[-0.05, 0.07], [0.0, -0.1], [0.055, 0.075]].map(([x, y]) => [x * s, y]).sort((p, q) => (s > 0 ? 0 : 0)), 0.008, 0.003, 0.6), { pos: [0.12 * s, 1.36, -0.1], rot: [0.12, 0, 0], bone: s > 0 ? I.cvL : I.cvR, scale: s > 0 ? 1 : [1, 1, 1] }); }
  // pelvis
  for (const s of [1, -1]) { B(tube([[0.02 * s, 0.98, -0.07], [0.1 * s, 1.04, -0.05], [0.135 * s, 1.03, 0.02], [0.11 * s, 0.95, 0.05], [0.05 * s, 0.9, 0.055], [0.0, 0.905, 0.06]], 0.018, 6), { bone: I.hips }); B(ball([0.034, 0.04, 0.034], 7, 5), { pos: [0.095 * s, 0.935, 0], bone: I.hips }); } B(loft([[0, 0, 0, 0.012], [0, 0.06, 0, 0.032, 0.016], [0, 0.12, 0, 0.036, 0.02]], 6), { pos: [0, 0.9, -0.07], bone: I.hips });
  // limbs
  for (const s of [1, -1]) {
    const ua = s > 0 ? I.uaL : I.uaR, fa = s > 0 ? I.faL : I.faR, ha = s > 0 ? I.haL : I.haR, th = s > 0 ? I.thL : I.thR, sh = s > 0 ? I.shL : I.shR, ft = s > 0 ? I.ftL : I.ftR, x = X * s, lx = 0.095 * s;
    bone([x, 1.16, 0], [x, 1.445, 0], 0.0145, ua); bone([x + 0.014 * s, 0.895, 0.006], [x + 0.01 * s, 1.15, 0.004], 0.009, fa); bone([x - 0.014 * s, 0.895, -0.006], [x - 0.012 * s, 1.15, -0.006], 0.0085, fa); bone([lx, 0.51, 0], [lx + 0.012 * s, 0.94, 0], 0.0175, th); bone([lx, 0.09, 0], [lx, 0.49, 0.004], 0.0155, sh, 1.75); bone([lx + 0.024 * s, 0.1, -0.012], [lx + 0.02 * s, 0.47, -0.012], 0.0075, sh, 1.4); B(ball([0.022, 0.026, 0.016], 6, 4), { pos: [lx, 0.505, 0.03], bone: sh });
    B(bevelBox(0.05, 0.05, 0.06, 0.014), { pos: [lx, 0.045, -0.03], bone: ft }); for (let i = 0; i < 4; i++) rod(b, [lx + (i - 1.5) * 0.011, 0.055, 0.0], [lx + (i - 1.5) * 0.019, 0.014, 0.16 - Math.abs(i - 1) * 0.012], 0.0095, 0.0065, 5, { mat: 5, color, bone: ft });
    B(bevelBox(0.03, 0.045, 0.055, 0.01), { pos: [x, 0.86, 0], bone: ha }); for (let i = 0; i < 4; i++) { const z = -0.03 + i * 0.02; B(tube([[x, 0.845, z], [x + 0.012 * s, 0.8, z], [x - 0.012 * s, 0.775, z], [x - 0.034 * s, 0.795, z]], 0.0075, 3, 1), { bone: ha }); }
  }
  if (o.skull === false) return;
  // skull
  const h = I.head; B(loft(ring([[1.6, 0.046, 0.05, 0.016, 2.3], [1.625, 0.056, 0.074, 0.018, 2.4], [1.655, 0.062, 0.08, 0.012, 2.3], [1.69, 0.071, 0.088, 0.004], [1.73, 0.077, 0.097, -0.004], [1.77, 0.072, 0.092, -0.008], [1.805, 0.045, 0.06, -0.01], [1.818, 0.012, 0.016, -0.01]]), 12), { bone: h }); for (const s of [1, -1]) { b.add(ball([0.0215, 0.0195, 0.013], 8, 5), { mat: 5, color: 0x0b0806, pos: [0.031 * s, 1.692, 0.08], bone: h }); b.add(ball(0.0055, 5, 4), { mat: 6, color: o.eyes ?? 0x4fd0ff, pos: [0.031 * s, 1.692, 0.093], bone: h }); B(tube([[0.052 * s, 1.715, 0.076], [0.066 * s, 1.672, 0.055], [0.05 * s, 1.655, 0.075]], 0.008, 4), { bone: h }); }
  B(bevelBox(0.105, 0.014, 0.022, 0.006), { pos: [0, 1.718, 0.083], bone: h }); b.add(bladeShape([[0, 0.022], [-0.012, -0.012], [0.012, -0.012]], 0.004), { mat: 5, color: 0x0b0806, pos: [0, 1.655, 0.096], bone: h }); for (let i = 0; i < 6; i++) B(loft([[0, -0.009, 0, 0.005, 0.005, 4], [0, 0.009, 0, 0.0045, 0.004, 4]], 4), { pos: [(i - 2.5) * 0.0115, 1.607, 0.082 - Math.abs(i - 2.5) * 0.004], bone: h, color: o.teeth ?? 0xd8cdae });
  B(tube([[0.054, 1.64, 0.01], [0.05, 1.588, 0.03], [0.026, 1.574, 0.075], [-0.026, 1.574, 0.075], [-0.05, 1.588, 0.03], [-0.054, 1.64, 0.01]], 0.0125, 5), { bone: h }); for (let i = 0; i < 5; i++) B(loft([[0, -0.0075, 0, 0.0045, 0.0045, 4], [0, 0.0075, 0, 0.0045, 0.004, 4]], 4), { pos: [(i - 2) * 0.0115, 1.588, 0.08 - Math.abs(i - 2) * 0.004], bone: h, color: o.teeth ?? 0xd8cdae });
}
export function buildSkeleton() {
  const S = setup(), b = new GeoBuilder(), I = S.ids, h = I.head; skeletonBody(b, S);
  // grave goods: torn loincloth, rag mantle, rusted cap, sword, broken targe
  const tat = [[1.02, 0.13, 0.095], [0.85, 0.16, 0.13], [0.68, 0.175, 0.15], [0.56, 0.18, 0.16]]; for (const a of [[0.38, 0.62], [-0.14, 0.12]]) skirt(b, S, tat, { arc: a, seg: 6, folds: 2, amp: 0.05, chunk: 9, color: C.tint2 }); b.add(loft(ring([[0.985, 0.132, 0.096], [1.025, 0.13, 0.094]]), 12, { top: false, bottom: false }), { mat: 2, color: C.dleather, bone: I.hips });
  const rag = loft(ring([[1.47, 0.09, 0.09, -0.02], [1.43, 0.2, 0.135, -0.01], [1.36, 0.225, 0.155], [1.27, 0.235, 0.165]]), 9, { arc: [-0.35, 0.17], mod: (u, v) => 1 + 0.05 * v * Math.sin(u * 27) }); b.add(twoSided(rag, 0.006), { mat: 0, chunk: 9, color: C.tint, skin: S.torso }); b.add(loft([[0, 1.735, -0.004, 0.09, 0.112], [0, 1.76, -0.005, 0.09, 0.112], [0, 1.81, -0.008, 0.066, 0.082], [0, 1.835, -0.01, 0.01, 0.014]], 11, { bottom: false }), { mat: 1, chunk: 5, color: C.steel2, bone: h, rot: [0, 0, 0.06], pos: [0.1, 0.0, 0] });
  armingSword(b, I.wpn, -X, 0.815, { rust: true, len: 0.74, w: 0.058 }); roundShield(b, I.shd, [X, 1.02, 0.075], 0.25, { plain: true, color: 0x5e4a34, rust: true });
  return finish(b, HUMAN, { cell: 0.02 });
}
const BX = 0.262; export const BRUTE_BONES = HUMAN.map(([n, p, x, y, z]) => { if (/^(ua|fa|ha|wpn|shd)/.test(n)) return [n, p, Math.sign(x) * BX, y, z]; if (/^(th|sh|ft|to)[LR]$/.test(n)) return [n, p, Math.sign(x) * 0.12, y, z]; return [n, p, x, y, z]; });
export function buildBrute() {
  const S = setup(BRUTE_BONES), b = new GeoBuilder(), I = S.ids, W = 1.3; legs(b, S, { cloth: C.dwool, w: W, plate: true, x: 0.12 }); arms(b, S, { w: W, x: BX, plate: true });
  b.add(loft(ring(torsoRows(0, 1.24)), 14), { mat: 1, chunk: 1, color: C.mail, skin: S.torso });
  // breastplate with keel, backplate, gorget, tassets
  const bp = [[1.05, 0.2, 0.158, 0.006, 2.4], [1.14, 0.222, 0.182, 0.012, 2.3], [1.25, 0.246, 0.202, 0.018, 2.2], [1.36, 0.25, 0.19, 0.012, 2.3], [1.44, 0.2, 0.15, 0, 2.3], [1.47, 0.15, 0.13, 0, 2]]; b.add(loft(ring(bp), 16, { arc: [0.22, 0.78], mod: (u) => 1 + 0.07 * Math.exp(-Math.pow((u - 0.5) * 14, 2)) }), { mat: 1, color: C.steel, skin: S.torso }); b.add(loft(ring(bp), 12, { arc: [-0.24, 0.24] }), { mat: 1, color: C.steel2, skin: S.torso });
  b.add(loft(ring([[1.42, 0.17, 0.155, 0.004], [1.47, 0.135, 0.138, 0.006], [1.54, 0.128, 0.142, 0.01], [1.565, 0.14, 0.156, 0.01]]), 14, { top: false, bottom: false }), { mat: 1, color: C.steel, skin: S.spine });
  for (let i = 0; i < 4; i++) { const y = 1.055 - i * 0.055, g = 0.205 + i * 0.016; b.add(loft(ring([[y - 0.066, g + 0.016, g * 0.82 + 0.014, 0.004, 2.4], [y - 0.06, g + 0.02, g * 0.82 + 0.018, 0.004, 2.4], [y, g, g * 0.82, 0.004, 2.4]]), 16, { top: false, bottom: false }), { mat: 1, color: i % 2 ? C.steel2 : C.steel, skin: i > 1 ? S.skirt : S.torso }); }
  skirt(b, S, [[0.98, 0.21, 0.175], [0.8, 0.255, 0.225], [0.66, 0.268, 0.242], [0.6, 0.272, 0.246]], { mat: 1, chunk: 1, color: C.mail, amp: 0.03 }); const tb = [[1.0, 0.22, 0.2], [0.8, 0.28, 0.256], [0.6, 0.3, 0.28], [0.46, 0.31, 0.29]]; skirt(b, S, tb, { arc: [0.39, 0.61], seg: 6, folds: 2, amp: 0.04, chunk: 9 }); skirt(b, S, tb, { arc: [-0.12, 0.12], seg: 6, folds: 2, amp: 0.04, chunk: 9, color: C.tint2 });
  belt(b, S, 1.03, 0.214, 0.174, { scabbard: false, pouch: false }); greatHelm(b, S, { horns: true, w: 1.13 }); pauldron(b, S, 1, { x: BX, w: 1.5, lames: 4, spike: true }); pauldron(b, S, -1, { x: BX, w: 1.5, lames: 4, spike: true }); cloak(b, S, { len: 0.5, w: 1.28 });
  // war maul: shaft along +Z, head at .92
  const p = [-BX, 0.815, 0]; b.add(loft([[0, -0.62, 0, 0.024], [0, 0.2, 0, 0.023], [0, 0.98, 0, 0.022]], 8), { mat: 4, chunk: 12, color: C.dwood, pos: p, rot: [Math.PI / 2, 0, 0], bone: I.wpn }); b.add(loft([[0, -0.06, 0, 0.026], [0, 0.28, 0, 0.026]], 8, { top: false, bottom: false }), { mat: 2, color: C.dleather, pos: [p[0], p[1], -0.2], rot: [Math.PI / 2, 0, 0], bone: I.wpn });
  b.add(bevelBox(0.15, 0.36, 0.16, 0.026), { mat: 1, color: C.steel2, pos: [p[0], p[1], 0.94], bone: I.wpn }); for (const s of [1, -1]) { b.add(bevelBox(0.19, 0.06, 0.2, 0.02), { mat: 1, color: C.steel, pos: [p[0], p[1] + 0.17 * s, 0.94], bone: I.wpn }); for (let i = 0; i < 4; i++) b.add(loft([[0, 0, 0, 0.026, 0.026, 6], [0, 0.05, 0, 0.003, 0.003]], 4), { mat: 1, color: C.steel, pos: [p[0] + ((i & 1) - 0.5) * 0.09, p[1] + 0.2 * s, 0.94 + ((i >> 1) - 0.5) * 0.09], rot: [s > 0 ? 0 : Math.PI, 0, 0], bone: I.wpn }); } b.add(loft([[0, 0, 0, 0.034, 0.034], [0, 0.18, 0, 0.003, 0.003]], 6), { mat: 1, color: C.steel, pos: [p[0], p[1], 1.0], rot: [Math.PI / 2, 0, 0], bone: I.wpn }); for (const z of [0.8, -0.6]) b.add(loft([[0, 0, 0, 0.032], [0, 0.05, 0, 0.032]], 8), { mat: 8, color: C.brass, pos: [p[0], p[1], z], rot: [Math.PI / 2, 0, 0], bone: I.wpn });
  return finish(b, BRUTE_BONES);
}
export { C as PALETTE, legs, arms, face, loftZ, finish, finishSteps, setup, ring, fist, torsoRows, skirt, belt, coif, kettle, nasal, greatHelm, pauldron, shieldRim, heater, roundShield, armingSword, battleAxe, cloak };
