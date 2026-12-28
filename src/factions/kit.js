import * as THREE from 'three';
import { HUMAN, GeoBuilder, bevelBox, loft, patch, twoSided, dome, ball, rod, bladeShape, sword, tube, makeSkeleton, ss, toeWeights } from '@enemies/mesh.js';
import * as man from '@enemies/soldiers.js';
import { bakeWearSteps } from '@enemies/armor.js';
import { makeRng } from '@core/utils.js';
// ============================================================================
// FACTION WORKSHOP — bodies are modelled on the human frame, then `reshape` gives every people its own build: long arms, hunched necks,
// barrel chests, giants' legs. Weapons, plates, banners and trophies live here so that each army file only says what is particular to it.
// Weapons are built round the fist at the origin of bone `wpn` (or `wp2`, the left hand) with the shaft along +Z.
// ============================================================================
const { PALETTE: C, setup, ring, torsoRows, shieldRim, loftZ, STRING_Z } = man;
export const TAU = Math.PI * 2, HX = Math.PI / 2, X = 0.205, GRIP = [-X, 0.815, 0], GRIP2 = [X, 0.815, 0];
export { THREE, HUMAN, GeoBuilder, bevelBox, loft, patch, twoSided, dome, ball, rod, bladeShape, sword, tube, ss, C, ring, torsoRows, loftZ, makeRng };
export { man };

// a new body on the bench: b builder, S skin functions, I bone ids
export function bench(extra = [], base = HUMAN) { const table = [...base, ...extra], S = setup(table); return { table, S, I: S.ids, b: new GeoBuilder() }; }
export const LEFT_HAND = ['wp2', 'haL', X, 0.815, 0], JAW = ['jaw', 'head', 0, 1.6, 0.03];

// spec: { bone: [width, height, depth], ... } scales the segment a bone carries, `move` shifts a joint against its parent. Feet end on the ground.
export function reshape(g, table, spec, move = {}) {
  const idx = {}; table.forEach((r, i) => (idx[r[0]] = i)); const n = table.length, one = [1, 1, 1], like = { cv: 'chest', to: 'ft' }, S = table.map((r) => { const q = r[0].replace(/[LR]$/, ''); return spec[r[0]] || spec[q] || (like[q] && spec[like[q]]) || one; }), old = table.map((r) => [r[2], r[3], r[4]]), pos = [];
  for (let i = 0; i < n; i++) { const [name, par] = table[i], m = move[name] || (move[name.replace(/[LR]$/, '')] ? [move[name.replace(/[LR]$/, '')][0] * Math.sign(old[i][0] || 1), ...move[name.replace(/[LR]$/, '')].slice(1)] : [0, 0, 0]); if (par === null) { pos.push(old[i].map((v, k) => v + m[k])); continue; } const p = idx[par], s = S[p]; pos.push([0, 1, 2].map((k) => pos[p][k] + s[k] * (old[i][k] - old[p][k]) + m[k])); }
  const f = idx.ftL, dy = old[f][1] * S[f][1] - pos[f][1]; for (const p of pos) p[1] += dy;
  const P = g.attributes.position, N = g.attributes.normal, K = g.attributes.aSkin;
  for (let i = 0; i < P.count; i++) {
    const a = K.getX(i) | 0, b = K.getY(i) | 0, w = K.getZ(i), v = [P.getX(i), P.getY(i), P.getZ(i)], q = [0, 0, 0], nn = [N.getX(i), N.getY(i), N.getZ(i)];
    for (let k = 0; k < 3; k++) { q[k] = w * (pos[a][k] + S[a][k] * (v[k] - old[a][k])) + (1 - w) * (pos[b][k] + S[b][k] * (v[k] - old[b][k])); nn[k] /= Math.max(0.05, w * S[a][k] + (1 - w) * S[b][k]); }
    const l = Math.hypot(...nn) || 1; P.setXYZ(i, ...q); N.setXYZ(i, nn[0] / l, nn[1] / l, nn[2] / l);
  }
  return table.map((r, i) => [r[0], r[1], ...pos[i]]);
}
// last step of every model, spread over frames
export function* done(B, { shape, move, cell = 0.03, reach = 5, floor = true, noise = 0, fine = 0 } = {}) {
  yield; let g = toeWeights(B.b.build(), B.table); yield; if (fine) { g = refine(g, fine); yield; } let table = B.table; if (shape) table = reshape(g, table, shape, move); if (noise) lumps(g, noise); yield; yield* bakeWearSteps(g, { cell, reach, floor }); return { geometry: g, skeleton: makeSkeleton(table), tris: g.index.count / 3 };
}
// slight irregularity for flesh and hide, applied to the finished body
function lumps(g, a) { const P = g.attributes.position, N = g.attributes.normal, M = g.attributes.aMat; for (let i = 0; i < P.count; i++) { if (M.getX(i) !== 3) continue; const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = Math.sin(x * 31 + y * 17) * Math.sin(y * 23 - z * 29) * Math.sin(z * 19 + x * 11) * a; P.setXYZ(i, x + N.getX(i) * k, y + N.getY(i) * k, z + N.getZ(i) * k); } }

// ---- frames ---------------------------------------------------------------------------------------------------------
// matrix whose +Z runs along the given direction, at p
export const along = (p, d, up = [0, 1, 0]) => { const z = new THREE.Vector3(...d).normalize(), u = new THREE.Vector3(...up); if (Math.abs(u.dot(z)) > 0.95) u.set(1, 0, 0); const x = u.cross(z).normalize(), y = new THREE.Vector3().crossVectors(z, x); return new THREE.Matrix4().makeBasis(x, y, z).setPosition(...p); };
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
export const stand = (p) => ({ pos: p, rot: [HX, 0, 0] });                       // turns a +Y loft into a +Z shaft at the grip
const flat = (p) => new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)).setPosition(...p);  // outline (x,y) → blade: x = edge side (+Y), y = along the shaft

// ---- steel ----------------------------------------------------------------------------------------------------------
export const spike = (b, p, d, len, r, o, seg = 5) => { const q = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len]; rod(b, p, q, r, r * 0.06, seg, { mat: 1, color: C.steel2, ...o }); };
export const horn = (b, pts, r, o, seg = 7) => b.add(tube(pts, [r, r * 0.12], seg, 2.4), { mat: 5, color: 0x7d6c50, ...o });
export function shaft(b, bone, p, z0, z1, r, { color = C.dwood, wrap = true, chunk = 12, mat = 4 } = {}) { b.add(loft([[0, z0, 0, r * 0.9], [0, (z0 + z1) / 2, 0, r], [0, z1, 0, r * 0.92]], 7), { mat, chunk, color, ...stand(p), bone }); if (wrap) b.add(loft([[0, -0.09, 0, r * 1.22], [0, 0.09, 0, r * 1.22]], 7, { top: false, bottom: false }), { mat: 2, color: C.dleather, ...stand(p), bone }); }
export function spear(b, bone = 0, p = GRIP, { back = -0.75, front = 1.25, r = 0.016, head = 0.26, color, steel = 0xb9bdc4, chunk = 0, wing = false } = {}) {
  shaft(b, bone, p, back, front, r, { color }); const h = [p[0], p[1], p[2] + front]; b.add(bladeShape([[0.012, 0], [0.034, head * 0.32], [0, head], [-0.034, head * 0.32], [-0.012, 0]], 0.012, 0.0012, 0.35), { mat: 1, chunk, color: steel, matrix: flat(h), bone });
  b.add(loft([[0, -0.1, 0, r * 1.25], [0, 0.03, 0, r * 1.05]], 7), { mat: 1, chunk, color: C.steel2, ...stand(h), bone }); if (wing) for (const s of [1, -1]) spike(b, [h[0], h[1], h[2] - 0.03], [0, s, 0.35], 0.07, 0.011, { bone, chunk });
}
export function halberd(b, bone, p, { back = -1.0, front = 1.15, r = 0.02, s = 1, color = C.dwood, steel = 0x9a9ea6, chunk = 0, spikeLen = 0.4 } = {}) {
  shaft(b, bone, p, back, front, r, { color }); const z = p[2] + front - 0.16 * s, P = [p[0], p[1], z];
  b.add(bladeShape([[0.02, -0.06], [0.10, -0.10], [0.24, -0.20], [0.30, -0.05], [0.31, 0.08], [0.25, 0.22], [0.12, 0.10], [0.02, 0.08]].map(([x, y]) => [x * s, y * s]), 0.016 * s, 0.0015, 0.4, [0.1 * s, 0.01]), { mat: 1, chunk, color: steel, matrix: flat(P), bone });
  b.add(bladeShape([[-0.02, 0.05], [-0.02, -0.05], [-0.12, -0.03], [-0.24, -0.10], [-0.15, 0.03]].map(([x, y]) => [x * s, y * s]), 0.013 * s, 0.0015, 0.4), { mat: 1, chunk, color: steel, matrix: flat(P), bone });
  b.add(bladeShape([[0.018, 0], [0.026, spikeLen * 0.25], [0, spikeLen], [-0.026, spikeLen * 0.25], [-0.018, 0]].map(([x, y]) => [x * s, y * s]), 0.014 * s, 0.001, 0.3), { mat: 1, chunk, color: steel, matrix: flat([p[0], p[1], p[2] + front]), bone }); b.add(loft([[0, -0.34 * s, 0, r * 1.2], [0, 0.04, 0, r * 1.3]], 8), { mat: 1, chunk, color: C.steel2, ...stand([p[0], p[1], p[2] + front]), bone });
}
export function greatsword(b, bone, p, { len = 1.22, w = 0.075, t = 0.017, guard = 0.34, grip = 0.32, color = 0xa9adb5, chunk = 0, fit = 0x55565c, waves = 0, mat = 1 } = {}) {
  let g = sword(0.1, 0.1 + len, w, t); if (waves) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i), k = Math.min(1, (z - 0.1) / 0.2); P.setY(i, P.getY(i) + Math.sin(z * 26) * waves * k * (1 - ss(len * 0.8, len, z))); } g.computeVertexNormals(); }
  b.add(g, { mat, chunk, color, pos: p, bone }); b.add(loft([[0, -guard / 2, 0, 0.01, 0.012], [0, -guard * 0.35, 0, 0.016, 0.02], [0, 0, 0, 0.026, 0.032], [0, guard * 0.35, 0, 0.016, 0.02], [0, guard / 2, 0.0, 0.01, 0.012]], 7), { mat: 1, color: fit, pos: [p[0], p[1], p[2] + 0.09], bone });
  b.add(loft([[0, 0.08, 0, 0.019], [0, -grip * 0.5, 0, 0.022], [0, -grip, 0, 0.018]], 8), { mat: 2, color: 0x241a14, ...stand(p), bone }); b.add(ball([0.03, 0.036, 0.036], 8, 6), { mat: 1, color: fit, pos: [p[0], p[1], p[2] - grip - 0.02], bone });
}
// broad notched chopper
export function cleaver(b, bone, p, { len = 0.72, w = 0.14, color = 0x7f7d78, chunk = 5, teeth = 3, t = 0.02 } = {}) {
  const o = [[-0.028, 0.08], [0.03, 0.08], [w * 0.62, len * 0.3], [w * 0.8, len * 0.55]]; for (let i = 0; i < teeth; i++) { const y = len * (0.6 + i * 0.12); o.push([w * 0.62, y], [w * (0.95 + i * 0.04), y + len * 0.07]); } o.push([w * 0.35, len * 1.06], [-w * 0.18, len * 0.92], [-0.035, len * 0.4]);
  b.add(bladeShape(o, t * 0.5, 0.0015, 0.5, [w * 0.2, len * 0.5]), { mat: 1, chunk, color, matrix: flat(p), bone }); b.add(loft([[0, -0.14, 0, 0.02], [0, 0.1, 0, 0.018]], 6), { mat: 2, color: 0x3a2618, ...stand(p), bone }); b.add(bevelBox(0.045, 0.12, 0.03, 0.008), { mat: 1, chunk, color: 0x5e5c59, pos: [p[0], p[1], p[2] + 0.085], bone });
}
export function axe(b, bone, p, { len = 0.62, back = 0.2, s = 1, twin = false, color = 0x8d8c8a, chunk = 5, r = 0.018, wood = 0x4d3721 } = {}) {
  shaft(b, bone, p, -back, len, r, { color: wood }); const head = [[0.0, -0.045], [0.07, -0.06], [0.17, -0.17], [0.235, -0.07], [0.24, 0.05], [0.18, 0.17], [0.07, 0.055], [0.0, 0.045]].map(([x, y]) => [x * s, y * s]), P = [p[0], p[1], p[2] + len - 0.07 * s];
  b.add(bladeShape(head, 0.022 * s, 0.0015, 0.4, [0.07 * s, 0]), { mat: 1, chunk, color, matrix: flat(P), bone }); if (twin) b.add(bladeShape(head.map(([x, y]) => [-x, y]).reverse(), 0.022 * s, 0.0015, 0.4, [-0.07 * s, 0]), { mat: 1, chunk, color, matrix: flat(P), bone }); else spike(b, [P[0], P[1] - 0.01, P[2]], [0, -1, 0], 0.12 * s, 0.022 * s, { bone, chunk });
  b.add(bevelBox(0.05 * s, 0.07 * s, 0.1 * s, 0.01), { mat: 1, chunk, color: 0x57555a, pos: P, bone });
}
export function mace(b, bone, p, { len = 0.6, r = 0.075, flanges = 7, color = 0x77797f, chunk = 0 } = {}) { shaft(b, bone, p, -0.16, len, 0.016, {}); const h = [p[0], p[1], p[2] + len]; b.add(loft([[0, -r * 1.3, 0, r * 0.45], [0, 0, 0, r * 0.62], [0, r * 1.3, 0, r * 0.35]], 8), { mat: 1, chunk, color, ...stand(h), bone }); for (let i = 0; i < flanges; i++) { const a = (i / flanges) * TAU; spike(b, [h[0] + Math.cos(a) * r * 0.4, h[1] + Math.sin(a) * r * 0.4, h[2]], [Math.cos(a), Math.sin(a), 0.1], r * 0.85, r * 0.3, { bone, chunk, color }, 4); } }

// ---- plates ---------------------------------------------------------------------------------------------------------
export const plate = (b, rows, seg, o, opts) => b.add(loft(ring(rows), seg, opts || {}), { mat: 1, color: C.steel2, ...o });
// breast and back plate with a keel, w widens it
export function cuirass(b, S, { w = 1, color = C.steel2, chunk = 0, keel = 0.07, back = true, mat = 1, d = 1 } = {}) {
  const r = [[1.035, 0.186, 0.146, 0.004, 2.4], [1.1, 0.19, 0.152, 0.006, 2.4], [1.18, 0.204, 0.168, 0.012, 2.3], [1.28, 0.222, 0.178, 0.016, 2.2], [1.37, 0.222, 0.166, 0.01, 2.3], [1.435, 0.178, 0.134, 0, 2.3], [1.462, 0.138, 0.118, 0, 2]].map(([y, a, c, z, n]) => [y, a * w, c * w * d, z, n]);
  b.add(loft(ring(r), 18, { arc: [0.22, 0.78], mod: (u) => 1 + keel * Math.exp(-(((u - 0.5) * 13) ** 2)) }), { mat, chunk, color, skin: S.torso }); if (back) b.add(loft(ring(r), 12, { arc: [-0.25, 0.25] }), { mat, chunk, color, skin: S.torso });
}
export const gorget = (b, S, { w = 1, color = C.steel2, chunk = 0, h = 0.05 } = {}) => b.add(loft(ring([[1.42, 0.165 * w, 0.146 * w, 0.004], [1.47, 0.12 * w, 0.126 * w, 0.006], [1.52, 0.112 * w, 0.13 * w, 0.01], [1.52 + h, 0.124 * w, 0.146 * w, 0.014]]), 14, { top: false, bottom: false }), { mat: 1, chunk, color, skin: S.spine });
// overlapping hoops from the waist down
export function faulds(b, S, { n = 4, w = 1, y = 1.05, color = C.steel2, alt = C.steel, chunk = 0, step = 0.052, flare = 0.015 } = {}) { for (let i = 0; i < n; i++) { const q = y - i * step, g = (0.186 + i * flare) * w; b.add(loft(ring([[q - step - 0.012, g + 0.014, g * 0.82 + 0.012, 0.004, 2.4], [q - step - 0.006, g + 0.018, g * 0.82 + 0.016, 0.004, 2.4], [q, g, g * 0.82, 0.004, 2.4]]), 16, { top: false, bottom: false }), { mat: 1, chunk, color: i % 2 ? alt : color, skin: i > 1 ? S.skirt : S.torso }); } }
// shoulder of n lames; `ridge` raises a standing collar, spikes point outward
export function shoulder(b, S, s, { w = 1, n = 3, color = C.steel2, chunk = 0, spikes = 0, ridge = false, mat = 1, x = X, seg = 11, spikeLen = 0.12, spikeColor = 0x55555a, trim = 0 } = {}) {
  const u = s > 0 ? S.ids.uaL : S.ids.uaR, ch = S.ids.chest; // upper plates hang from the breast, lower ones ride on the arm
  for (let i = 0; i < n; i++) { const k = Math.min(1, (n > 3 ? 0.22 : 0.5) + (i * 0.8) / Math.max(1, n - 1)); b.add(loft(dome([0.105 * w, 0.112 * w], 0.09 * w, seg, 4), seg, { bottom: false }), { mat, chunk, color, pos: [(x + 0.014 * w) * s, 1.425 - i * 0.05 * w, 0], rot: [0, 0, -0.32 * s], scale: [1 - i * 0.05, 1 - i * 0.1, 1 - i * 0.03], skin: () => [u, ch, k] }); }
  if (trim) b.add(loft([[0, -0.004, 0, 0.108 * w, 0.115 * w], [0, 0.012, 0, 0.11 * w, 0.117 * w]], seg, { top: false, bottom: false }), { mat: 1, color: trim, pos: [(x + 0.014 * w) * s, 1.425, 0], rot: [0, 0, -0.32 * s], skin: () => [u, ch, n > 3 ? 0.22 : 0.5] });
  if (ridge) b.add(twoSided(patch(8, 2, (a, v) => { const t = -1.15 + a * 2.3; return [Math.cos(t) * 0.02 * s + (x - 0.03) * s, 1.46 + v * 0.1 * w * Math.cos(t * 0.8), Math.sin(t) * 0.1 * w]; }), 0.008), { mat: 1, chunk, color, bone: ch });
  for (let i = 0; i < spikes; i++) { const a = -0.5 + (i / Math.max(1, spikes - 1)) * 1.0; spike(b, [(x + 0.05 * w) * s, 1.49 + 0.01 * w, a * 0.09 * w], [(0.55 + 0.15 * i) * s, 0.8, a * 0.7], spikeLen * w, 0.02 * w, { skin: () => [u, ch, 0.3], color: spikeColor }); }
}
// tall curved shield; drawn in uv 0..1 by the insignia pattern of the surface layer
export function towerShield(b, bone, pos, { hw = 0.3, H = 1.25, curve = 2.1, chunk = 13, mat = 4, color = C.tint, rim = C.steel2, boss = true, low = 0.52, ribs = 0 } = {}) {
  const z = (x) => -x * x * curve, fn = (u, v) => { const e = Math.min(1, Math.min(v, 1 - v) * 14), x = (u * 2 - 1) * hw * (0.9 + 0.1 * Math.sqrt(e)); return [x, (v - low) * H, z(x)]; };
  b.add(patch(8, 8, fn), { mat, chunk, color, pos, bone }); b.add(patch(6, 4, (u, v) => { const p = fn(u, v); p[2] -= 0.02; return p; }, true), { mat: 4, chunk: 11, color: C.dwood, pos, bone });
  const o = []; for (let i = 0; i <= 6; i++) o.push(fn(i / 6, 0)); for (let i = 1; i <= 8; i++) o.push(fn(1, i / 8)); for (let i = 5; i >= 0; i--) o.push(fn(i / 6, 1)); for (let i = 7; i >= 1; i--) o.push(fn(0, i / 8)); b.add(shieldRim(o, (x) => z(x), 0.026, 0.02), { mat: 1, color: rim, pos, bone });
  if (boss) { b.add(loft([[0, 0, 0, 0.085, 0.1], [0, 0.012, 0, 0.066, 0.08], [0, 0.05, 0, 0.05, 0.06], [0, 0.075, 0, 0.004, 0.004]], 10, { bottom: false }), { mat: 1, color: rim, pos: [pos[0], pos[1], pos[2] - 0.004], rot: [HX, 0, 0], bone }); }
  for (let i = 0; i < ribs; i++) { const y = (0.2 + (i * 0.6) / Math.max(1, ribs - 1) - low) * H; b.add(tube([[-hw * 0.95, y, z(hw * 0.95) + 0.008], [-hw * 0.5, y, z(hw * 0.5) + 0.01], [0, y, 0.01], [hw * 0.5, y, z(hw * 0.5) + 0.01], [hw * 0.95, y, z(hw * 0.95) + 0.008]], 0.013, 4), { mat: 1, color: rim, pos, bone }); }
}
// ---- cloth, trophies ------------------------------------------------------------------------------------------------
// standard on a pole: gonfalon hangs from a crossbar. chunk = banner pattern of the surface layer
export function banner(b, bone, p, { h = 1.9, w = 0.62, L = 1.05, pole = 0.02, chunk = 17, color = C.tint, back = -0.9, tip = 'spear', metal = C.steel2, tails = 2 } = {}) {
  shaft(b, bone, p, back, h, pole, { wrap: true }); const T = [p[0], p[1], p[2]]; rod(b, [T[0] - w * 0.55, T[1] + pole, T[2] + h - 0.12], [T[0] + w * 0.55, T[1] + pole, T[2] + h - 0.12], pole * 0.8, pole * 0.8, 6, { mat: 4, chunk: 10, color: C.dwood, bone });
  const cut = (u, v) => (v > 0.8 ? 1 - ((v - 0.8) / 0.2) * 0.32 * (0.5 - 0.5 * Math.cos(u * TAU * tails)) : 1), g = patch(8, 10, (u, v) => [T[0] - (u - 0.5) * w, T[1] + pole * 1.8 + 0.02 * Math.sin(u * 9 + v * 3) * v, T[2] + h - 0.12 - v * L * cut(u, v)]); b.add(twoSided(g, 0.006), { mat: 0, chunk, color, bone });
  if (tip === 'spear') b.add(bladeShape([[0.012, 0], [0.04, 0.09], [0, 0.26], [-0.04, 0.09], [-0.012, 0]], 0.012, 0.001, 0.35), { mat: 1, color: metal, matrix: flat([T[0], T[1], T[2] + h]), bone });
}
export function skull(b, m, bone, { s = 1, color = C.bone, eyes = 0, horns = 0 } = {}) {
  const B = (g, o) => b.add(g, { mat: 5, color, bone, ...o, matrix: o && o.m ? m.clone().multiply(o.m) : m }); B(loft([[0, -0.075 * s, 0.012 * s, 0.046 * s, 0.05 * s, 2.3], [0, -0.03 * s, 0.012 * s, 0.06 * s, 0.078 * s, 2.4], [0, 0.03 * s, 0, 0.076 * s, 0.096 * s], [0, 0.08 * s, -0.008 * s, 0.07 * s, 0.09 * s], [0, 0.125 * s, -0.01 * s, 0.012 * s, 0.016 * s]], 9), {});
  for (const k of [1, -1]) { b.add(ball([0.021 * s, 0.02 * s, 0.013 * s], 7, 4), { mat: eyes ? 6 : 5, color: eyes || 0x0b0806, bone, matrix: m.clone().multiply(at(0.031 * k * s, 0.006 * s, 0.078 * s)) }); if (horns) b.add(tube([[0.06 * k * s, 0.05 * s, 0], [0.13 * k * s, 0.07 * s, 0.01 * s], [0.18 * k * s, 0.15 * s, 0.03 * s], [0.17 * k * s, (0.15 + horns) * s, 0.06 * s]], [0.022 * s, 0.004 * s], 6, 2), { mat: 5, color: 0x6b5b42, bone, matrix: m }); }
  B(loft([[0, 0, 0, 0.026 * s, 0.03 * s], [0, 0.03 * s, 0, 0.05 * s, 0.05 * s]], 8), { m: at(0, -0.105 * s, 0.03 * s) });
}
export function chain(b, pts, n, r, opts) { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), p = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Quaternion(), z = new THREE.Vector3(1, 0, 0); for (let i = 0; i < n; i++) { c.getPointAt((i + 0.5) / n, p); c.getTangentAt((i + 0.5) / n, t); q.setFromUnitVectors(z, t).multiply(new THREE.Quaternion().setFromAxisAngle(z, (i & 1) * HX)); b.add(new THREE.TorusGeometry(r, r * 0.3, 4, 7), { mat: 1, chunk: 5, color: 0x5d5b5a, matrix: new THREE.Matrix4().compose(p.clone(), q.clone(), new THREE.Vector3(1.4, 1, 1)), ...opts }); } }
export const strap = (b, pts, w, o) => b.add(tube(pts, w, 5, 2), { mat: 2, color: C.dleather, ...o });
// fringe of fur round a ring of the body
export const fur = (b, rows, seg, o, f = 40) => b.add(loft(ring(rows), seg, { top: false, bottom: false, mod: (u, v) => 1 + 0.07 * Math.sin(u * TAU * f * 0.18 + v * 9) + 0.04 * Math.sin(u * f) }), { mat: 7, color: 0x3a2a1d, ...o });
export const flap = (b, S, rows, o) => { const { arc = [0.38, 0.62], seg = 6, folds = 2, amp = 0.05, t = 0.008, ...rest } = o; const g = loft(ring(rows), seg, { top: false, bottom: false, arc, mod: (u, v) => 1 + amp * (0.15 + 0.85 * v) * Math.cos(u * TAU * folds) }); b.add(twoSided(g, t), { mat: 0, chunk: 9, color: C.tint, skin: S.skirt, ...rest }); };
// domed nails along a ring or a line of points
export const rivets = (b, pts, r, o) => { for (const p of pts) b.add(ball([r, r, r], 6, 4), { mat: 1, color: 0x9a9da4, pos: p, ...o }); };
export const ringPts = (y, rx, rz, n, a0 = 0, a1 = 1, z = 0, x = 0) => Array.from({ length: n }, (_, i) => { const a = (a0 + ((a1 - a0) * (i + 0.5)) / n) * TAU - HX; return [x + Math.cos(a) * rx, y, z + Math.sin(a) * rz]; });
// raised border along an arc of a body ring
export const trim = (b, y, rx, rz, w, o, { arc, z = 0, n = 2, seg = 16, x = 0 } = {}) => b.add(loft([[x, y - w, z, rx, rz, n], [x, y - w * 0.7, z, rx + w * 0.6, rz + w * 0.6, n], [x, y + w * 0.7, z, rx + w * 0.6, rz + w * 0.6, n], [x, y + w, z, rx, rz, n]], seg, { top: false, bottom: false, arc }), { mat: 1, color: 0x6d6f76, ...o });
// long bone between two points, thicker at both ends
export function bone(b, p, q, r, o, k = 1.8, seg = 7) { const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q).sub(a), L = d.length(); b.add(loft([[0, 0, 0, r * k * 0.7], [0, L * 0.04, 0, r * k], [0, L * 0.15, 0, r], [0, L * 0.5, 0, r * 0.88], [0, L * 0.85, 0, r], [0, L * 0.96, 0, r * k], [0, L, 0, r * k * 0.7]], seg), { mat: 5, chunk: 25, color: 0xb3a684, ...o, matrix: new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)) }); }
// longbow in the left hand with string and nocked arrow (bones bwU bwD str arw of ARCHER_BONES); spikes set thorns along the limbs
export function longbow(b, S, { color = 0x9a6a35, mat = 4, chunk = 0, fletch = 0xb9b2a2, tip = C.steel, thorns = 0, string = 0xd8cfb8 } = {}) {
  const I = S.ids, rows = []; for (let i = 0; i <= 14; i++) { const y = -0.92 + (i / 14) * 1.84, k = 1 - Math.pow(Math.abs(y) / 0.95, 2) * 0.68; rows.push([0, y, -0.17 * Math.pow(Math.abs(y) / 0.92, 2), 0.02 * k + 0.003, 0.025 * k + 0.003]); }
  const bs = (v) => { const y = v.y - 0.815; return Math.abs(y) < 0.2 ? [I.shd, I.shd, 1] : y > 0 ? [I.bwU, I.shd, ss(0.2, 0.46, y)] : [I.bwD, I.shd, ss(0.2, 0.46, -y)]; }; b.add(loft(rows, 7), { mat, chunk, color, pos: [X, 0.815, 0], skin: bs }); b.add(loft([[0, -0.07, 0, 0.026, 0.03], [0, 0.07, 0, 0.026, 0.03]], 7), { mat: 2, color: C.dleather, pos: [X, 0.815, 0], bone: I.shd });
  for (const s of [1, -1]) { const end = s > 0 ? I.bwU : I.bwD; b.add(loft([[0, 0, 0, 0.0036], [0, 0.915, 0, 0.0036]], 4), { mat: 0, chunk: 4, color: string, pos: [X, 0.815, STRING_Z], scale: [1, s, 1], skin: (v) => (Math.abs(v.y - 0.815) < 0.02 ? [I.str, I.str, 1] : [end, end, 1]) }); for (let i = 0; i < thorns; i++) { const y = 0.24 + i * 0.16; spike(b, [X, 0.815 + y * s, -0.17 * (y / 0.92) ** 2 + 0.01], [0, 0.5 * s, 1], 0.1 - i * 0.012, 0.013, { mat, chunk, color, skin: bs }, 4); } }
  b.add(loft([[0, 0, 0, 0.0065], [0, 0.78, 0, 0.0065]], 5), { mat: 4, chunk: 12, color: 0x5b4a34, pos: [X, 0.815, STRING_Z], rot: [HX, 0, 0], bone: I.arw }); b.add(bladeShape([[0, 0.09], [-0.02, 0], [0.02, 0]], 0.005), { mat: 1, color: tip, pos: [X, 0.815, STRING_Z + 0.77], rot: [HX, 0, 0], bone: I.arw }); for (let i = 0; i < 3; i++) b.add(bevelBox(0.003, 0.03, 0.11, 0.001), { mat: 7, color: fletch, matrix: new THREE.Matrix4().makeRotationZ((i * TAU) / 3).setPosition(X + Math.sin((-i * TAU) / 3) * 0.018, 0.815 + Math.cos((i * TAU) / 3) * 0.018, STRING_Z + 0.08), bone: I.arw });
}
// floor-length robe in torn panels over a darker one
export function robes(b, S, { over = C.tint, under = 0x17171b, chunk = 9, w = 1, hem = 0.04, seg = 1, arcs = [[0.53, 0.86], [0.14, 0.47], [-0.13, 0.13]], amp = 0.07 } = {}) {
  const k = (r) => r.map(([y, a, c]) => [y, a * w, c * w]); man.skirt(b, S, k([[1.03, 0.17, 0.132], [0.85, 0.215, 0.185], [0.6, 0.25, 0.225], [0.35, 0.28, 0.26], [hem + 0.09, 0.31, 0.29], [hem, 0.32, 0.3]]), { seg: Math.round(22 * seg), folds: 8, amp: amp + 0.01, chunk: 9, color: under, skin: S.robe }); const o = k([[1.035, 0.182, 0.142], [0.85, 0.228, 0.2], [0.6, 0.262, 0.24], [0.4, 0.286, 0.27], [hem + 0.16, 0.306, 0.292]]); arcs.forEach((arc, i) => man.skirt(b, S, o, { arc, seg: Math.round(9 * seg), folds: 3, amp, chunk, color: over, skin: S.robe }));
}
// wide sleeves that hang open at the wrist
export function sleeves(b, S, { color = C.tint, chunk = 0, w = 1, seg = 11, len = 0 } = {}) { for (const s of [1, -1]) b.add(twoSided(loft(ring([[1.48, 0.05, 0.055], [1.42, 0.078 * w, 0.084 * w], [1.28, 0.078 * w, 0.084 * w], [1.14, 0.086 * w, 0.094 * w, -0.006], [1.0, 0.105 * w, 0.13 * w, -0.03], [0.88, 0.12 * w, 0.168 * w, -0.06], [0.82 - len, 0.124 * w, 0.18 * w, -0.08 - len * 0.5]], X * s), seg, { top: false, bottom: false, mod: (u, v) => 1 + 0.06 * v * Math.sin(u * 31) }), 0.01), { mat: 0, chunk, color, skin: S.arm(s) }); }
// ---- four-legged bodies -----------------------------------------------------------------------------------------------
// left and right joint of a leg; its parent is the trunk (hips, chest) or the joint above on the same side
export const pair = (n, p, x, y, z) => ['L', 'R'].map((q) => [n + q, p === 'hips' || p === 'chest' ? p : p + q, q === 'L' ? x : -x, y, z]);
// one leg from rows [y, rx, rz, z]: u upper, l lower, f foot joint, ky height of the knee
export const limb = (b, I, rows, s, u, l, f, ky, o, x) => { const q = s > 0 ? 'L' : 'R'; b.add(loft(ring(rows, x * s), o.seg || 11), { ...o, skin: (v) => (v.y > ky ? [I[u + q], I[l + q], ss(ky, ky + 0.12, v.y)] : [I[l + q], I[f + q], ss(0.08, 0.17, v.y)]) }); };
// ---- the last smoothing of a commander --------------------------------------------------------------------------------
// Splits the longest edges until the body has about `target` triangles and lifts every new vertex onto the curve its neighbours describe.
// Corners meant to be hard (where normals part by more than 30 degrees) stay straight, so plates keep their edges and no seam opens.
export function refine(g, target) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, T = I.length / 3, n = P.length / 3; if (T >= target) return g; const at = new Map(), id = new Int32Array(n), S = []; for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; let q = at.get(k); if (q === undefined) { at.set(k, (q = S.length)); S.push([0, 0, 0, 0]); } id[i] = q; for (let j = 0; j < 3; j++) S[q][j] += N[i * 3 + j]; }
  for (const s of S) { const l = Math.hypot(s[0], s[1], s[2]) || 1; s[0] /= l; s[1] /= l; s[2] /= l; } for (let i = 0; i < n; i++) { const s = S[id[i]]; if (s[0] * N[i * 3] + s[1] * N[i * 3 + 1] + s[2] * N[i * 3 + 2] < 0.87) s[3] = 1; }
  const len = (a, b) => Math.fround(Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2])), all = new Float32Array(I.length); for (let t = 0; t < I.length; t++) all[t] = len(I[t], I[t % 3 === 2 ? t - 2 : t + 1]); const L = all.slice().sort()[Math.max(0, all.length - (target - T))] + 1e-5;
  const names = Object.keys(g.attributes), out = {}, mid = new Map(); for (const k of names) out[k] = Array.from(g.attributes[k].array); let count = n; const idx = [];
  const half = (a, b) => { const k = a < b ? a * n + b : b * n + a; let m = mid.get(k); if (m !== undefined) return m; m = count++; mid.set(k, m); for (const w of names) { const s = g.attributes[w].itemSize, A = g.attributes[w].array, near = w === 'aSkin' ? (A[a * 3 + 2] > A[b * 3 + 2] ? a : b) : a; for (let j = 0; j < s; j++) out[w].push(w === 'position' || w === 'normal' || w === 'uv' || w === 'color' ? (A[a * s + j] + A[b * s + j]) / 2 : A[near * s + j]); }
    if (g.attributes.aSkin) { const A = g.attributes.aSkin.array, o = m * 3; if (A[a * 3] === A[b * 3] && A[a * 3 + 1] === A[b * 3 + 1]) out.aSkin[o + 2] = (A[a * 3 + 2] + A[b * 3 + 2]) / 2; }
    const o = m * 3, l = Math.hypot(out.normal[o], out.normal[o + 1], out.normal[o + 2]) || 1; for (let j = 0; j < 3; j++) out.normal[o + j] /= l; const sa = S[id[a]], sb = S[id[b]]; if (!sa[3] && !sb[3]) { let da = 0, db = 0; for (let j = 0; j < 3; j++) { da += (out.position[o + j] - P[a * 3 + j]) * sa[j]; db += (out.position[o + j] - P[b * 3 + j]) * sb[j]; } for (let j = 0; j < 3; j++) out.position[o + j] -= 0.35 * (da * sa[j] + db * sb[j]); } return m; };
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], x = all[t] > L ? half(a, b) : -1, y = all[t + 1] > L ? half(b, c) : -1, z = all[t + 2] > L ? half(c, a) : -1, k = (x >= 0) + (y >= 0) + (z >= 0); if (!k) idx.push(a, b, c); else if (k === 3) idx.push(a, x, z, x, b, y, z, y, c, x, y, z); else if (k === 1) { if (x >= 0) idx.push(a, x, c, x, b, c); else if (y >= 0) idx.push(a, b, y, a, y, c); else idx.push(a, b, z, z, b, c); } else if (x < 0) idx.push(c, z, y, a, b, y, a, y, z); else if (y < 0) idx.push(a, x, z, x, b, c, x, c, z); else idx.push(b, y, x, a, x, y, a, y, c); }
  const r = new THREE.BufferGeometry(); for (const k of names) { const A = g.attributes[k]; r.setAttribute(k, new THREE.BufferAttribute(new A.array.constructor(out[k]), A.itemSize, A.normalized)); } r.setIndex(idx); return r;
}
