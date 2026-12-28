import * as THREE from 'three';
import { limb, rockGeometry } from '@core/geo.js';
import { makeRng, TAU } from '@core/utils.js';
import { Kit, slab, box, sector, stoneProfile } from './rig.js';
// Procedural architecture for the player's structures. Metres, origin on the ground at the footprint centre, front = +Z.
const PI = Math.PI, H = PI / 2;
export const tint = (rng, lo, hi, warm = 0.04) => { const v = lo + (hi - lo) * rng(), w = (rng() - 0.5) * warm; return new THREE.Color(v + w, v, v - w); };
export const cyl = (r0, r1, h, seg = 12) => limb(h, [[0, r0], [1, r1]], seg);
export const flat = (g) => { const n = g.toNonIndexed(); n.computeVertexNormals(); return n; };
export const quad = (w, h, sx = 1, sy = 1) => new THREE.PlaneGeometry(w, h, sx, sy);

// square ashlar course: `half` = half width, alternating bond, returns nothing. skip(x,z) leaves openings
export function course(k, rng, half, y0, y1, thick, odd, opt = {}) {
  const h = y1 - y0, L = half * 2;
  for (let side = 0; side < 4; side++) {
    const long = (side % 2 === 0) !== odd, len = long ? L : L - thick * 2, n = Math.max(2, Math.round(len / 1.25)), w = []; let sum = 0; for (let i = 0; i < n; i++) { const v = 0.75 + rng() * 0.5; w.push(v); sum += v; }
    let x = -len / 2; for (let i = 0; i < n; i++) { const wi = (w[i] / sum) * len, cx = x + wi / 2; x += wi; const out = half - thick / 2 + (rng() - 0.5) * 0.035; const px = side === 0 ? cx : side === 1 ? out : side === 2 ? -cx : -out, pz = side === 0 ? out : side === 1 ? -cx : side === 2 ? -out : cx; if (opt.skip && opt.skip(px, pz, y0)) continue;
      k.p('stone', box(wi - 0.018, h - 0.014, thick, 0.055, rng, 0.03), { pos: [px, (y0 + y1) / 2, pz], rot: [0, side * H, 0], color: tint(rng, 0.84, 1.12) }); }
  }
}
// arched plank door with stone surround, centred on x=0 at depth z, facing +Z (group places it anywhere)
export function door(k, rng, w, h, group, o = {}) {
  const ctr = o.ctr, g = { group, ...(ctr ? { ctr } : {}) }; const spring = h - w / 2;
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.p('stone', box(0.34 + (i % 2) * 0.12, spring / 3 - 0.012, 0.42, 0.04, rng, 0.02), { ...g, pos: [s * (w / 2 + 0.17 + (i % 2) * 0.05), (i + 0.5) * spring / 3, 0.02], color: tint(rng, 1.0, 1.2) });
  for (let i = 0; i < 7; i++) { const a0 = -H + (i / 7) * PI + 0.012, a1 = -H + ((i + 1) / 7) * PI - 0.012; k.p('stone', sector([[w / 2, -0.19], [w / 2 + 0.38, -0.19], [w / 2 + 0.38, 0.23], [w / 2, 0.23]], a0, a1, 2), { ...g, pos: [0, spring, 0], rot: [H, PI, 0], color: tint(rng, 1.0, 1.22) }); }
  const n = 5; for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n, top = spring + Math.sqrt(Math.max(0.01, (w / 2) ** 2 - x * x)); k.p('wood', box(w / n - 0.012, top, 0.09, 0.012), { ...g, pos: [x, top / 2, -0.06], color: tint(rng, 0.62, 0.86) }); }
  for (const y of [0.45, spring * 0.92]) k.p('iron', box(w * 0.94, 0.09, 0.03, 0.008), { ...g, pos: [0, y, 0.0], mat: 3 }); k.p('iron', new THREE.TorusGeometry(0.085, 0.018, 5, 10), { ...g, pos: [w * 0.28, 1.05, 0.03], mat: 3 });
  k.p('stone', box(w + 0.9, 0.2, 0.8, 0.05, rng, 0.03), { ...g, pos: [0, 0.08, 0.42], color: tint(rng, 0.85, 1) });
}
export function slit(k, rng, group) { k.p('iron', slab(0.16, 1.05, 0.04), { group, pos: [0, 0, 0.012], mat: 3, color: 0x111111 }); for (const s of [-1, 1]) k.p('stone', box(0.17, 1.2, 0.16, 0.035, rng, 0.02), { group, pos: [s * 0.165, 0, 0.02], color: tint(rng, 1.02, 1.2) }); k.p('stone', box(0.6, 0.18, 0.2, 0.035, rng, 0.02), { group, pos: [0, 0.68, 0.03], color: tint(rng, 1.02, 1.2) }); }
export const at = (x, y, z, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
// flag on a pole; hanging banner from a crossbar
export function flag(k, x, y, z, h, w, fh, o = {}) { k.p('wood', cyl(0.055, 0.035, h, 6), { ...o, pos: [x, y, z], color: 0x9a8f80, ctr: [x, y + h / 2, z] }); k.p('iron', new THREE.SphereGeometry(0.09, 8, 6), { ...o, pos: [x, y + h + 0.05, z], mat: 1, ctr: [x, y + h / 2, z] }); const g = quad(w, fh, 14, 3); g.translate(w / 2, 0, 0); k.p('cloth', g, { ...o, pos: [x + 0.04, y + h - fh * 0.56, z], mat: 1, ctr: [x, y + h / 2, z] }); }
export function banner(k, group, w, h, o = {}) { const ctr = new THREE.Vector3(0, -h / 2, 0).applyMatrix4(group).toArray(); k.p('cloth', quad(w, h, 3, 10), { ...o, group, pos: [0, -h / 2, 0.09], mat: 2, ctr }); k.p('wood', cyl(0.045, 0.045, w + 0.24, 6), { ...o, group, pos: [w / 2 + 0.12, 0, 0.09], rot: [0, 0, H], color: 0x8a7c6a, ctr }); for (const s of [-1, 1]) k.p('iron', new THREE.SphereGeometry(0.07, 7, 5), { ...o, group, pos: [s * (w / 2 + 0.14), 0, 0.09], mat: 1, ctr }); }
export function shield(k, group, s, gold, o = {}) { const sh = new THREE.Shape(); sh.moveTo(-0.5, 0.55); sh.lineTo(0.5, 0.55); sh.quadraticCurveTo(0.52, -0.15, 0, -0.66); sh.quadraticCurveTo(-0.52, -0.15, -0.5, 0.55); const g = new THREE.ShapeGeometry(sh, 8), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { U.setXY(i, P.getX(i) + 0.5, (P.getY(i) + 0.62) / 1.2); P.setZ(i, 0.14 - P.getX(i) ** 2 * 0.4); } g.computeVertexNormals(); const ctr = new THREE.Vector3().applyMatrix4(group).toArray(); k.p('cloth', g, { ...o, group, scale: s, mat: 3, ctr });
  const pts = [[-0.5, 0.55], [0, 0.56], [0.5, 0.55], [0.47, 0.05], [0.26, -0.4], [0, -0.66], [-0.26, -0.4], [-0.47, 0.05]].map(([x, y]) => new THREE.Vector3(x, y, 0.145 - x * x * 0.4)); k.p('iron', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 24, 0.035, 5, true), { ...o, group, scale: s, mat: gold ? 1 : 0, ctr }); }

export function archerTower() {
  const k = new Kit(), rng = makeRng(11);
  // battered stone base with a splayed plinth that disappears into any slope
  k.p('stone', box(5.0, 2.9, 5.0, 0.18), { pos: [0, -1.2, 0], color: 0xd4cfc8 }); course(k, rng, 2.42, 0.2, 0.75, 0.7, false);
  for (let i = 0; i < 6; i++) course(k, rng, 2.22 - i * 0.055, 0.75 + i * 0.78, 0.75 + (i + 1) * 0.78, 0.62, i % 2 === 0, { skip: (x, z, y) => z > 1.5 && Math.abs(x) < 0.6 && y < 2.0 });
  k.p('stone', slab(3.4, 4.6, 3.4), { pos: [0, 2.8, 0], color: 0x3a3632, mover: 9 }); course(k, rng, 2.12, 5.43, 5.72, 0.7, true);
  door(k, rng, 1.05, 2.15, at(0, 0.32, 2.2)); for (const s of [1, 2, 3]) slit(k, rng, at([0, 2.0, 0, -2.0][s], 3.9, [0, 0, -2.0, 0][s], s * H)); slit(k, rng, at(0, 4.25, 2.0));
  // timber stage: posts, cross braces, raking struts under an overhanging deck
  const W = (lo = 0.72, hi = 1.05) => ({ color: tint(rng, lo, hi, 0.07) }), dk = 7.35, D = 2.62;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.beam('wood', [sx * 1.72, 5.7, sz * 1.72], [sx * 1.72, dk, sz * 1.72], 0.32, 0.32, { ...W(), fine: true }); k.beam('wood', [sx * 2.28, dk, sz * 2.28], [sx * 2.28, 10.2, sz * 2.28], 0.24, 0.24, { ...W(), fine: true }); k.beam('wood', [sx * 2.0, 4.65, sz * 2.0], [sx * 2.5, dk - 0.1, sz * 2.5], 0.22, 0.22, W()); }
  for (let s = 0; s < 4; s++) { const g = at(0, 0, 0, s * H); const B = (a, b, w, h, o) => { const pa = new THREE.Vector3(...a).applyMatrix4(g), pb = new THREE.Vector3(...b).applyMatrix4(g); k.beam('wood', pa.toArray(), pb.toArray(), w, h, { ...W(), ...o }); };
    B([-1.6, 5.85, 1.74], [1.6, 7.15, 1.74], 0.16, 0.16); B([1.6, 5.85, 1.80], [-1.6, 7.15, 1.80], 0.16, 0.16); B([-1.9, 5.8, 1.78], [1.9, 5.8, 1.78], 0.26, 0.2); B([-2.75, dk - 0.14, 2.42], [2.75, dk - 0.14, 2.42], 0.24, 0.26);
    for (const x of [-0.75, 0.75]) B([x, 5.5, 1.95], [x, dk - 0.2, 2.55], 0.17, 0.17);
    // hoarding: uneven upright planks, rail, cap
    for (let i = 0; i < 12; i++) { const x = -D + (i + 0.5) * (2 * D / 12), h = 1.02 + (i % 4 < 2 ? 0.2 : 0) + rng() * 0.06; k.p('wood', slab(2 * D / 12 - 0.022, h, 0.075), { group: g, pos: [x, dk + 0.02 + h / 2, D + (rng() - 0.5) * 0.02], ...W(0.66, 1.1), brk: rng() < 0.16 ? 0.5 + rng() * 0.3 : 0 }); }
    B([-D, dk + 0.32, D - 0.09], [D, dk + 0.32, D - 0.09], 0.09, 0.13, {}); B([-D, dk + 0.92, D - 0.09], [D, dk + 0.92, D - 0.09], 0.09, 0.13, {});
    B([-2.6, 10.12, 2.28], [2.6, 10.12, 2.28], 0.22, 0.24); B([-2.28, 9.35, 2.28], [-1.45, 10.05, 2.28], 0.12, 0.12); B([2.28, 9.35, 2.28], [1.45, 10.05, 2.28], 0.12, 0.12);
    // higher hoarding boards with shooting gaps (firing speed 2, 3)
    for (let i = 0; i < 5; i++) { const x = -2.1 + i * 1.05; k.p('wood', slab(0.42, 0.62 + (i % 2) * 0.1, 0.07), { group: g, pos: [x, dk + 1.5, D + 0.03], ...W(0.8, 1.15), track: 1, min: 2 }); }
    k.p('wood', slab(5.0, 0.06, 0.55), { group: g, pos: [0, 9.98, D + 0.18], rot: [0.5, 0, 0], ...W(0.7, 0.9), track: 1, min: 3 });
    shield(k, at(0, 0, 0, s * H).multiply(at(-1.3, dk + 0.62, D + 0.05)), 0.62, false); shield(k, at(0, 0, 0, s * H).multiply(at(1.3, dk + 0.62, D + 0.05)), 0.62, false); shield(k, at(0, 0, 0, s * H).multiply(at(0, dk + 0.66, D + 0.07)), 0.8, true, { track: 2, min: 3 });
    // iron: corner straps (damage 1), riveted plates (damage 2)
    for (const sx of [-1, 1]) for (const y of [1.6, 3.4]) k.p('iron', box(0.5, 0.16, 0.05, 0.012), { group: g, pos: [sx * (1.94 - (y - 1.6) * 0.03), y, 2.26 - y * 0.055], mat: 3, track: 2, min: 1 });
    for (const x of [-2.1, -0.7, 0.7, 2.1]) k.p('iron', box(0.55, 0.34, 0.045, 0.012), { group: g, pos: [x, dk + 0.2, D + 0.07], mat: 0, track: 2, min: 2 });
  }
  for (let i = 0; i < 12; i++) k.p('wood', slab(5.24 / 12 - 0.02, 0.09, 5.24), { pos: [-D + (i + 0.5) * 5.24 / 12, dk + 0.0, 0], ...W(0.7, 1.0) }); for (const z of [-1.2, 0, 1.2]) k.beam('wood', [-2.7, dk - 0.17, z], [2.7, dk - 0.17, z], 0.2, 0.22, W());
  // shingled roof: nine overlapping courses of individually cut shakes
  const R = 3.12, y0 = 10.02, top = 12.55, rows = 9; for (let r = 0; r < rows; r++) { const f = r / rows, half = R * (1 - f), y = y0 + (top - y0) * f, n = Math.max(1, Math.round((half * 2) / 0.62)), sl = Math.atan2(top - y0, R), len = (Math.hypot(top - y0, R) / rows) * 1.55;
    for (let s = 0; s < 4; s++) { const g = at(0, 0, 0, s * H); for (let i = 0; i < n; i++) { const w = (half * 2) / n, x = -half + (i + 0.5) * w, cut = Math.max(0, Math.abs(x) + w / 2 - half + 0.02); k.p('wood', slab(w - 0.02, 0.055, len + rng() * 0.07), { group: g, pos: [x * 0.985, y + 0.13 + rng() * 0.02, half - len * 0.36 * Math.cos(sl) - cut * 0.2], rot: [sl, 0, (rng() - 0.5) * 0.03], color: tint(rng, 0.42, 0.72, 0.03), brk: rng() < 0.12 ? 0.45 + rng() * 0.4 : 0 }); } } }
  for (const s of [0, 1, 2, 3]) { const a = s * H + PI / 4, c = Math.sin(a), n = Math.cos(a), q = R * Math.SQRT2; k.beam('wood', [c * q, y0 + 0.1, n * q], [c * 0.1, top + 0.12, n * 0.1], 0.15, 0.13, W(0.6, 0.75)); }
  k.p('wood', slab(3.6, 0.1, 3.6), { pos: [0, 10.25, 0], color: 0x3a3029 });
  k.p('iron', cyl(0.12, 0.02, 0.8, 7), { pos: [0, top, 0], mat: 3, track: 0, max: 0 }); flag(k, 0, top - 0.1, 0, 2.2, 1.5, 0.75, { track: 0, min: 1 }); k.p('iron', limb(0.75, [[0, 0.1], [0.3, 0.17], [0.55, 0.08], [1, 0.01]], 8), { pos: [0, top + 2.2, 0], mat: 1, track: 0, min: 3 });
  for (const s of [0, 1, 3]) banner(k, at(0, 0, 0, s * H).multiply(at(s ? 0 : 1.35, 5.35, 2.2)), 0.95, 2.6, { track: 0, min: 2 });
  for (const s of [0, 1, 2, 3]) k.beam('iron', new THREE.Vector3(-R, y0 + 0.02, R).applyAxisAngle(new THREE.Vector3(0, 1, 0), s * H).toArray(), new THREE.Vector3(R, y0 + 0.02, R).applyAxisAngle(new THREE.Vector3(0, 1, 0), s * H).toArray(), 0.07, 0.1, { mat: 1, track: 0, min: 3 });
  // ladder at the back, arrow barrels on the deck
  for (const x of [-0.32, 0.32]) k.beam('wood', [x, -0.4, -3.45], [x, dk + 0.7, -2.72], 0.1, 0.08, W(0.85, 1.05)); for (let i = 0; i < 16; i++) { const f = (i + 0.5) / 16; k.beam('wood', [-0.34, f * (dk + 0.3), -3.41 + f * 0.68], [0.34, f * (dk + 0.3), -3.41 + f * 0.68], 0.055, 0.055, { ...W(0.85, 1.1) }); }
  const barrel = (x, z, o) => { k.p('wood', limb(0.75, [[0, 0.21], [0.5, 0.26], [1, 0.22]], 10), { pos: [x, dk + 0.05, z], ...W(0.8, 1), ...o }); for (const y of [0.16, 0.56]) k.p('iron', new THREE.TorusGeometry(0.25, 0.018, 4, 12), { pos: [x, dk + 0.05 + y, z], rot: [H, 0, 0], mat: 3, ...o }); for (let i = 0; i < 8; i++) { const a = i * 2.4, q = 0.12 * Math.sqrt(i / 8); k.p('wood', slab(0.03, 0.75, 0.03), { pos: [x + Math.cos(a) * q, dk + 0.85, z + Math.sin(a) * q], rot: [(rng() - 0.5) * 0.25, 0, (rng() - 0.5) * 0.25], color: 0xcfb58c, ...o }); k.p('cloth', slab(0.012, 0.2, 0.09), { pos: [x + Math.cos(a) * q * 1.6, dk + 1.2, z + Math.sin(a) * q * 1.6], color: i % 3 ? 0xc9c2b2 : 0x7a1d18, ...o }); } };
  barrel(0.15, -0.2, {}); barrel(-2.1, 0.1, { track: 1, min: 1 }); barrel(2.05, -0.5, { track: 1, min: 3 });
  // fire bowl for burning arrows (damage 2+)
  k.p('iron', limb(0.3, [[0, 0.1], [0.6, 0.3], [1, 0.34]], 10), { pos: [-2.0, dk + 0.8, -2.0], mat: 3, track: 2, min: 2 }); k.p('iron', cyl(0.05, 0.05, 0.8, 6), { pos: [-2.0, dk, -2.0], mat: 3, track: 2, min: 2 });
  return k;
}

export const CANNON = { pivotY: 9.05, muzzle: 2.75 };
export function cannonTower() {
  const k = new Kit(), rng = makeRng(29), W = (lo = 0.7, hi = 1.0) => ({ color: tint(rng, lo, hi, 0.07) });
  const Ro = (y) => 3.42 - 0.42 * Math.pow(Math.max(0, y) / 6.2, 0.75), ys = [-2.4, -0.9, 0.35, 1.2, 2.05, 2.85, 3.65, 4.45, 5.25, 6.05];
  k.p('stone', cyl(3.05, 2.7, 6.2, 20), { pos: [0, -0.1, 0], color: 0x3a3632, mover: 9 });
  for (let r = 0; r < ys.length - 1; r++) { const n = 11, off = (r % 2) * 0.5; for (let i = 0; i < n; i++) { const j = 0.12 * (rng() - 0.5), a0 = ((i + off) / n) * TAU + 0.004, a1 = ((i + 1 + off) / n) * TAU - 0.004, o = (rng() - 0.5) * 0.06 + (r < 3 ? 0.16 : 0); const mid = ((a0 + a1) / 2 + PI) % TAU - PI; if (Math.abs(mid) < 0.24 && ys[r] >= 0.3 && ys[r] < 2.0) continue; k.p('stone', sector(stoneProfile(2.55, Ro(ys[r]) + o, Ro(ys[r + 1]) + o, ys[r] + 0.008, ys[r + 1] - 0.008, 0.06), a0, a1, 2), { color: tint(rng, 0.82, 1.1) }); void j; } }
  door(k, rng, 1.2, 2.25, at(0, 0.34, 3.26));
  for (const a of [0.95, 2.2, PI, 4.08, 5.33]) { const g = at(0, 0, 0, a); k.p('stone', box(0.95, 3.4, 0.9, 0.08, rng, 0.05), { group: g, pos: [0, 0.4, 3.42], color: tint(rng, 0.9, 1.05) }); k.p('stone', box(0.8, 1.7, 0.6, 0.07, rng, 0.05), { group: g, pos: [0, 2.85, 3.3], rot: [-0.14, 0, 0], color: tint(rng, 0.9, 1.05) }); k.p('stone', box(1.02, 0.2, 1.05, 0.05, rng, 0.03), { group: g, pos: [0, 2.12, 3.42], rot: [0.12, 0, 0], color: tint(rng, 1.05, 1.2) }); }
  for (const a of [0.4, -0.4, 1.57, 2.65, 3.63, -1.57]) slit(k, rng, at(Math.sin(a) * (Ro(4.4) + 0.02), 4.4, Math.cos(a) * (Ro(4.4) + 0.02), a));
  // machicolated crown on corbels
  const nc = 18; for (let i = 0; i < nc; i++) { const a = (i / nc) * TAU, g = at(0, 0, 0, a); k.p('stone', box(0.36, 0.42, 0.5, 0.06, rng, 0.03), { group: g, pos: [0, 5.85, 3.12], color: tint(rng, 0.95, 1.15) }); k.p('stone', box(0.38, 0.42, 0.86, 0.06, rng, 0.03), { group: g, pos: [0, 6.27, 3.24], color: tint(rng, 0.95, 1.15) }); }
  const n = 14; for (let i = 0; i < n; i++) { const a0 = (i / n) * TAU + 0.004, a1 = ((i + 1) / n) * TAU - 0.004; k.p('stone', sector(stoneProfile(2.3, 3.72, 3.72, 6.48, 7.0, 0.05), a0, a1, 2), { color: tint(rng, 0.9, 1.1) }); k.p('stone', sector(stoneProfile(3.12, 3.66, 3.62, 7.01, 7.55, 0.05), a0 + 0.1, a1 + 0.1, 2), { color: tint(rng, 0.86, 1.08), brk: rng() < 0.15 ? 0.55 + rng() * 0.25 : 0 }); }
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; k.p('stone', sector(stoneProfile(3.12, 3.62, 3.58, 7.56, 8.18, 0.06), a - 0.21, a + 0.21, 3), { color: tint(rng, 0.88, 1.12), brk: i % 3 === 1 ? 0.4 + rng() * 0.35 : 0 }); k.p('stone', sector([[3.05, 8.19], [3.68, 8.19], [3.68, 8.27], [3.36, 8.42], [3.05, 8.3]], a - 0.23, a + 0.23, 3), { color: tint(rng, 1.02, 1.2), brk: i % 3 === 1 ? 0.38 : 0 }); }
  k.p('wood', new THREE.CylinderGeometry(3.12, 3.12, 0.1, 24), { pos: [0, 7.0, 0], color: 0x9c9080 }); for (let i = 0; i < 13; i++) { const x = -2.9 + i * 0.483, L = 2 * Math.sqrt(Math.max(0.2, 3.08 ** 2 - x * x)); k.p('wood', slab(0.46, 0.07, L), { pos: [x, 7.07, 0], ...W(0.72, 1) }); }
  // iron hoops round the drum
  for (const y of [1.35, 3.85, 5.35]) { k.p('iron', new THREE.TorusGeometry(Ro(y) + 0.05, 0.05, 4, 28).scale(1, 1, 1.9), { pos: [0, y, 0], rot: [H, 0, 0], mat: 3, ...(y === 3.85 ? {} : { track: 2, min: 1 }) }); }
  // --- turning carriage (mover 1)
  const Y = 7.1, C = { mover: 1 }; k.p('wood', cyl(1.75, 1.75, 0.22, 20), { pos: [0, Y, 0], ...W(0.6, 0.7), ...C }); k.p('iron', new THREE.TorusGeometry(1.75, 0.06, 5, 32), { pos: [0, Y + 0.14, 0], rot: [H, 0, 0], mat: 3, ...C });
  for (const s of [-1, 1]) { const sh = new THREE.Shape(); sh.moveTo(-1.75, 0); sh.lineTo(1.35, 0); sh.lineTo(1.35, 0.55); sh.lineTo(0.62, 1.0); sh.lineTo(0.55, 1.72); sh.lineTo(-0.45, 1.72); sh.lineTo(-0.62, 1.05); sh.lineTo(-1.75, 0.5); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }); g.rotateY(-H); k.p('wood', g, { pos: [s * 0.68 + 0.1, Y + 0.36, 0], ...W(0.62, 0.75), ...C });
    for (const z of [-1.15, 0.95]) { k.p('wood', cyl(0.4, 0.4, 0.16, 16), { pos: [s * 0.98 + 0.08, Y + 0.58, z], rot: [0, 0, H], ...W(0.7, 0.85), ...C }); k.p('iron', new THREE.TorusGeometry(0.4, 0.045, 4, 16).scale(1, 1, 1.8), { pos: [s * 0.98, Y + 0.58, z], rot: [0, H, 0], mat: 3, ...C }); k.p('iron', cyl(0.09, 0.07, 0.3, 8), { pos: [s * 0.98 + 0.15, Y + 0.58, z], rot: [0, 0, H], mat: 3, ...C }); }
    k.p('iron', box(0.05, 0.12, 2.6, 0.01), { pos: [s * 0.82, Y + 0.72, -0.2], mat: 3, ...C }); k.p('iron', box(0.3, 0.14, 0.62, 0.03), { pos: [s * 0.68, Y + 2.08, 0.05], mat: 3, ...C }); }
  for (const z of [-1.4, 1.05]) k.beam('wood', [-0.75, Y + 0.6, z], [0.75, Y + 0.6, z], 0.2, 0.2, { ...W(0.6, 0.7), ...C }); k.p('wood', box(0.5, 0.26, 0.9, 0.04), { pos: [0, Y + 1.0, -1.15], rot: [0.15, 0, 0], ...W(0.7, 0.85), ...C });
  // --- bombard (mover 2): hooped bronze barrel along +Z, trunnions at the pivot
  const py = CANNON.pivotY, B = { mover: 2, ctr: [0, py, 0.5], mat: 2 }; const bar = limb(4.35, [[0, 0.2], [0.02, 0.44], [0.1, 0.5], [0.13, 0.55], [0.17, 0.55], [0.19, 0.5], [0.36, 0.49], [0.38, 0.55], [0.42, 0.55], [0.44, 0.46], [0.66, 0.415], [0.68, 0.47], [0.71, 0.47], [0.73, 0.4], [0.9, 0.37], [0.93, 0.44], [0.97, 0.5], [1, 0.47]], 20, false); k.p('iron', bar, { pos: [0, py, -1.6], rot: [H, 0, 0], ...B });
  k.p('iron', new THREE.RingGeometry(0.24, 0.475, 20), { pos: [0, py, 2.75], ...B }); const bore = limb(1.3, [[0, 0.24], [1, 0.24]], 14, false); bore.scale(-1, 1, 1); k.p('iron', bore, { pos: [0, py, 1.45], rot: [H, 0, 0], ...B, mat: 3, color: 0x111111 }); k.p('iron', new THREE.CircleGeometry(0.24, 14), { pos: [0, py, 1.5], ...B, mat: 3, color: 0x0a0a0a });
  k.p('iron', new THREE.SphereGeometry(0.2, 10, 8), { pos: [0, py, -1.75], ...B }); k.p('iron', cyl(0.16, 0.16, 1.7, 10), { pos: [0.85, py, 0.05], rot: [0, 0, H], ...B }); k.p('iron', cyl(0.05, 0.07, 0.14, 8), { pos: [0, py + 0.5, -1.05], ...B, mat: 1 }); for (const z of [-0.2, 0.75]) k.p('iron', new THREE.TorusGeometry(0.17, 0.045, 5, 10, PI), { pos: [0, py + 0.44, z], rot: [0, H, 0], ...B });
  for (const [z, r, t] of [[-0.94, 0.57, 1], [0.14, 0.565, 2], [1.42, 0.49, 2], [2.52, 0.53, 3]]) k.p('iron', new THREE.TorusGeometry(r, 0.055, 5, 18), { pos: [0, py, z], ...B, mat: 1, track: 2, min: t }); k.p('iron', limb(0.55, [[0, 0.47], [0.3, 0.42], [0.7, 0.44], [1, 0.58]], 20, false), { pos: [0, py, 2.55], rot: [H, 0, 0], ...B, track: 0, min: 2 });
  // --- deck clutter: shot pyramid, powder kegs, ready rack, sponge tub
  const ball = new THREE.IcosahedronGeometry(0.2, 1); let bi = 0; for (const [y, m] of [[0, 3], [1, 2], [2, 1]]) for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) k.p('iron', ball, { pos: [2.15 + (i - (m - 1) / 2) * 0.4, 7.3 + y * 0.28, -1.0 + (j - (m - 1) / 2) * 0.4], mat: 3, dispose: false, ...(bi++ > 8 ? { track: 1, min: 1 } : {}) });
  const keg = (x, z, o = {}) => { k.p('wood', limb(0.72, [[0, 0.24], [0.5, 0.31], [1, 0.25]], 12), { pos: [x, 7.1, z], ...W(0.75, 0.95), ...o }); for (const y of [0.1, 0.62]) k.p('iron', new THREE.TorusGeometry(0.275, 0.02, 3, 12), { pos: [x, 7.1 + y, z], rot: [H, 0, 0], mat: 3, ...o }); }; keg(-2.3, -1.0); keg(-2.55, -0.35, { track: 1, min: 1 }); keg(-1.9, -1.6, { track: 1, min: 2 });
  for (let i = 0; i < 2; i++) { const g = at(0, 0, 0, i ? 2.45 : -2.45), o = { track: 1, min: 2 + i, group: g }; k.p('wood', box(1.1, 0.12, 0.5, 0.02), { pos: [0, 7.3, 2.65], ...W(), ...o }); for (let b = 0; b < 3; b++) k.p('iron', ball, { pos: [-0.36 + b * 0.36, 7.55, 2.65], mat: 3, ...o }); }
  // colours: banners down the drum (range), gilded parapet caps (damage 3), standard at the back
  for (const a of [0.72, -0.72]) banner(k, at(Math.sin(a) * 3.75, 6.9, Math.cos(a) * 3.75, a), 1.0, 2.9, { track: 0, min: 1 }); for (const a of [2.6, -2.6]) banner(k, at(Math.sin(a) * 3.75, 6.9, Math.cos(a) * 3.75, a), 1.0, 2.9, { track: 0, min: 2 });
  flag(k, 0, 7.0, -2.75, 4.0, 1.7, 0.95, {}); k.p('iron', limb(0.6, [[0, 0.08], [0.3, 0.16], [0.6, 0.07], [1, 0.01]], 8), { pos: [0, 11.0, -2.75], mat: 1, track: 0, min: 3 });
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; k.p('iron', sector([[3.0, 8.4], [3.72, 8.27], [3.74, 8.33], [3.36, 8.52], [3.0, 8.46]], a - 0.24, a + 0.24, 3), { mat: 1, track: 2, min: 3 }); }
  return k;
}

export const MAGE = { crystalY: 12.35, bands: 3 };
export function mageTower() {
  const k = new Kit(), rng = makeRng(47), N = 8; const Ro = (y) => (y < 1.2 ? 2.75 - y * 0.5 : 2.02 - (y - 1.2) * 0.062);
  k.p('stone', cyl(1.75, 1.35, 9.2, 16), { pos: [0, -0.1, 0], color: 0x35333a, mover: 9 });
  for (let i = 0; i < 12; i++) { const a0 = (i / 12) * TAU, a1 = ((i + 1) / 12) * TAU; k.p('stone', sector(stoneProfile(1.6, 2.98, 2.92, -2.4, 0.28, 0.08), a0 + 0.004, a1 - 0.004, 2), { color: tint(rng, 0.85, 1) }); k.p('stone', sector(stoneProfile(1.6, 2.7, 2.62, 0.29, 0.72, 0.07), a0 + 0.13, a1 + 0.122, 2), { color: tint(rng, 0.92, 1.1) }); }
  const ys = [0.73, 1.45, 2.15, 2.85, 3.35, 4.1, 4.85, 5.35, 6.1, 6.85, 7.35, 8.05]; const band = [3, 7, 10];
  for (let r = 0; r < ys.length - 1; r++) {
    if (band.includes(r)) { const rr = Ro(ys[r]) + 0.05; k.p('glow', sector([[rr - 0.5, ys[r]], [rr, ys[r]], [rr, ys[r + 1]], [rr - 0.5, ys[r + 1]]], 0, TAU, 40), { warp: null, mat: 0 }); for (const y of [ys[r] - 0.03, ys[r + 1] - 0.05]) k.p('iron', new THREE.TorusGeometry(rr + 0.03, 0.05, 4, 28), { pos: [0, y + 0.04, 0], rot: [H, 0, 0], mat: 1 }); continue; }
    for (let i = 0; i < N; i++) { const off = (r % 2) * 0.5, a0 = ((i + off) / N) * TAU + 0.005, a1 = ((i + 1 + off) / N) * TAU - 0.005, mid = ((a0 + a1) / 2 + PI) % TAU - PI; if (Math.abs(mid) < 0.3 && r < 2) continue; const o = (rng() - 0.5) * 0.04; k.p('stone', sector(stoneProfile(1.3, Ro(ys[r]) + o, Ro(ys[r + 1]) + o, ys[r] + 0.007, ys[r + 1] - 0.007, 0.05), a0, a1, 2), { color: tint(rng, 0.86, 1.08) }); }
  }
  // band uv: u in metres round the drum, v 0..1 across the band
  { const b = k.bufs.glow; for (let i = 0; i < b.n; i++) { const y = b.P[i * 3 + 1], a = Math.atan2(b.P[i * 3], b.P[i * 3 + 2]); let j = 0; for (let q = 0; q < 3; q++) if (y > ys[band[q]] - 0.02) j = q; const r = band[j]; b.U[i * 2] = (((a + TAU) % TAU) / TAU) * 12.5 * (Math.abs(b.U[i * 2]) < 1e-6 && i % 2 ? 1 : 1); b.U[i * 2 + 1] = (y - ys[r]) / (ys[r + 1] - ys[r]); }
    // close the seam: the last column must not wrap back to zero
    for (let t = 0; t < b.I.length; t += 3) { const q = [b.I[t], b.I[t + 1], b.I[t + 2]], u = q.map((v) => b.U[v * 2]); if (Math.max(...u) - Math.min(...u) > 6) q.forEach((v, j) => { if (u[j] < 0.01) b.U[v * 2] = 12.5; }); } }
  door(k, rng, 1.0, 2.2, at(0, 0.34, 2.5)); k.p('stone', box(1.75, 2.3, 0.9, 0.1, rng, 0.03), { pos: [0, 1.35, 1.96], color: 0xd8d2ca }); { const g = new THREE.CylinderGeometry(0.02, 1.25, 0.9, 4); g.rotateY(PI / 4); k.p('stone', flat(g), { pos: [0, 3.2, 2.05], scale: [1.05, 1, 0.8] }); }
  // cantilevered steps winding up the shaft
  for (let i = 0; i < 19; i++) { const a = 0.75 + i * 0.36, y = 0.75 + i * 0.36; k.p('stone', sector(stoneProfile(1.2, Ro(y) + 0.72, Ro(y) + 0.72, y, y + 0.17, 0.035), a, a + 0.40, 2), { color: tint(rng, 1.0, 1.2), brk: i % 6 === 4 ? 0.5 + 0.02 * i : 0 }); if (i % 3 === 1) { const r = Ro(y) + 0.62; k.p('iron', cyl(0.025, 0.02, 0.85, 5), { pos: [Math.sin(a + 0.2) * r, y + 0.16, Math.cos(a + 0.2) * r], mat: 3 }); } }
  // pointed lit windows
  for (const [a, y] of [[0.0, 4.45], [PI * 0.62, 5.0], [-PI * 0.62, 3.9], [PI, 6.2], [0, 6.35]]) { const g = at(Math.sin(a) * (Ro(y) - 0.02), y, Math.cos(a) * (Ro(y) - 0.02), a); const sh = new THREE.Shape(); sh.moveTo(-0.17, -0.45); sh.lineTo(0.17, -0.45); sh.lineTo(0.17, 0.15); sh.quadraticCurveTo(0.14, 0.4, 0, 0.55); sh.quadraticCurveTo(-0.14, 0.4, -0.17, 0.15); const wg = new THREE.ShapeGeometry(sh, 5), U = wg.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) / 0.34 + 0.5, U.getY(i) + 0.45); k.p('glow', wg, { group: g, pos: [0, 0, 0.09], mat: 2 }); const pts = [[-0.2, -0.48], [-0.2, 0.17], [0, 0.62], [0.2, 0.17], [0.2, -0.48]]; for (let i = 0; i < 4; i++) k.beam('stone', new THREE.Vector3(...pts[i], 0.1).applyMatrix4(g).toArray(), new THREE.Vector3(...pts[i + 1], 0.1).applyMatrix4(g).toArray(), 0.13, 0.17, { color: tint(rng, 1.05, 1.2) }); k.p('stone', box(0.62, 0.13, 0.26, 0.03), { group: g, pos: [0, -0.52, 0.08], color: tint(rng, 1.05, 1.2) }); }
  // flared gothic head
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, g = at(0, 0, 0, a); k.p('stone', box(0.26, 0.95, 0.3, 0.05, rng, 0.02), { group: g, pos: [0, 8.1, 1.72], rot: [0.42, 0, 0], color: tint(rng, 1, 1.15) }); k.p('stone', box(0.3, 0.3, 0.62, 0.05, rng, 0.02), { group: g, pos: [0, 8.55, 1.95], color: tint(rng, 1, 1.15) }); }
  for (let i = 0; i < 12; i++) { const a0 = (i / 12) * TAU, a1 = ((i + 1) / 12) * TAU; k.p('stone', sector([[0.2, 8.72], [2.2, 8.72], [2.46, 8.86], [2.46, 9.05], [2.38, 9.12], [0.2, 9.12]], a0 + 0.004, a1 - 0.004, 2), { color: tint(rng, 0.95, 1.1) }); }
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU, g = at(0, 0, 0, a); k.p('stone', box(0.16, 0.62, 0.16, 0.03), { group: g, pos: [0, 9.42, 2.25], color: tint(rng, 1.0, 1.15), brk: i % 3 === 0 ? 0.55 : 0 }); }
  k.p('stone', sector([[2.12, 9.72], [2.38, 9.72], [2.38, 9.86], [2.12, 9.86]], 0, TAU, 32), { color: 0xf2ece2 });
  // six curved claws of dark stone sheathed in gilt cradle the crystal
  const cy = MAGE.crystalY; for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU, c = Math.sin(a), s = Math.cos(a); const prof = [[1.75, 9.1], [2.25, 10.2], [2.35, 11.3], [1.95, 12.35], [1.25, 13.1]]; const ctr = [c * 2, 11.2, s * 2]; for (let j = 0; j < 4; j++) { const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], w = 0.34 - j * 0.065; k.beam('stone', [c * r0, y0 - 0.05, s * r0], [c * r1, y1 + 0.05, s * r1], w, w * 1.25, { color: tint(rng, 0.7, 0.8), ctr }); if (j < 3) k.p('iron', new THREE.TorusGeometry(w * 0.72, 0.04, 5, 4), { pos: [c * r1, y1, s * r1], rot: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(c * (r1 - r0), y1 - y0, s * (r1 - r0)).normalize()), mat: 1, ctr, track: 0, min: 0 }); } k.p('iron', limb(0.6, [[0, 0.11], [0.25, 0.09], [1, 0.008]], 7), { pos: [c * 1.27, 13.05, s * 1.27], rot: [-s * 0.95, 0, c * 0.95], mat: 1, ctr }); k.p('iron', limb(0.9, [[0, 0.1], [0.3, 0.07], [1, 0.005]], 6), { pos: [c * 2.36, 11.35, s * 2.36], rot: [s * 0.7, 0, -c * 0.7], mat: 1, ctr, track: 0, min: 2 }); }
  // gilt pedestal, crystal, shards, orrery
  k.p('iron', limb(1.5, [[0, 0.75], [0.12, 0.6], [0.3, 0.28], [0.6, 0.22], [0.82, 0.42], [1, 0.5]], 14), { pos: [0, 9.1, 0], mat: 1 });
  const crys = (r, h) => { const P = [], n = 6; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, rr = r * (i % 2 ? 0.86 : 1), rs = r * ((i + 1) % 2 ? 0.86 : 1); const A = [Math.cos(a) * rr, -h * 0.12, Math.sin(a) * rr], B = [Math.cos(b) * rs, -h * 0.12, Math.sin(b) * rs], C = [Math.cos(a) * rr * 0.86, h * 0.16, Math.sin(a) * rr * 0.86], D = [Math.cos(b) * rs * 0.86, h * 0.16, Math.sin(b) * rs * 0.86], T = [0, h * 0.5, 0], Q = [0, -h * 0.5, 0]; P.push(...A, ...C, ...B, ...B, ...C, ...D, ...C, ...T, ...D, ...A, ...B, ...Q); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; };
  for (let l = 0; l < 4; l++) k.p('glow', crys([0.52, 0.62, 0.74, 0.88][l], [1.7, 2.05, 2.4, 2.8][l]), { pos: [0, cy, 0], mat: 1, mover: 6, ctr: [0, cy, 0], track: 2, min: l, max: l === 3 ? 9 : l });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, lv = i % 3 === 0 ? 1 : i % 3 === 1 ? 2 : 3; k.p('glow', crys(0.11, 0.5), { pos: [Math.sin(a) * 1.55, cy + (i % 2 ? 0.35 : -0.25), Math.cos(a) * 1.55], mat: 1, mover: 7, ctr: [Math.sin(a) * 1.55, cy, Math.cos(a) * 1.55], track: 1, min: lv }); }
  const ring = (r, mv, o = {}) => { k.p('iron', new THREE.TorusGeometry(r, 0.045, 4, 36).scale(1, 1, 1.7), { pos: [0, cy, 0], rot: [H, 0, 0], mat: 1, mover: mv, ctr: [0, cy, 0], ...o }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.p('iron', box(0.05, 0.16, 0.12, 0.01), { pos: [Math.sin(a) * r, cy, Math.cos(a) * r], rot: [0, a, 0], mat: 1, mover: mv, ctr: [0, cy, 0], ...o }); } }; ring(1.22, 3); ring(1.02, 4); ring(1.42, 5, { track: 0, min: 1 });
  for (const a of [0.9, -0.9, PI]) banner(k, at(Math.sin(a) * 2.5, 8.95, Math.cos(a) * 2.5, a), 0.8, 2.7, { track: 0, min: a === PI ? 3 : 1 });
  return k;
}

export function spikeBarrier() {
  const k = new Kit(), rng = makeRng(83), W = (lo = 0.62, hi = 0.95) => ({ color: tint(rng, lo, hi, 0.08) });
  const log = (a, b, r, o = {}) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); k.p('wood', limb(L, [[0, r * 1.08], [0.3, r], [0.7, r * 0.93], [1, r * 0.86]], 8), { pos: a, rot: q, ...W(), ...o }); return q; };
  log([-2.45, 0.62, -0.1], [2.45, 0.66, -0.05], 0.17); log([-2.3, 0.2, -0.75], [2.35, 0.17, -0.7], 0.14); log([-2.3, 0.12, 0.62], [2.3, 0.16, 0.58], 0.13);
  for (const x of [-2.0, 2.0]) { log([x - 0.05, -0.25, 0.95], [x + 0.05, 1.45, -0.95], 0.12); log([x + 0.1, -0.25, -0.95], [x, 1.35, 0.85], 0.11); }
  const n = 11; for (let i = 0; i < n; i++) { // sharpened stakes; every one has its own breaking point
    const x = -2.15 + (i / (n - 1)) * 4.3 + (rng() - 0.5) * 0.12, tilt = 0.86 + (i % 2) * 0.2 + rng() * 0.1, L = 2.35 + rng() * 0.45, r = 0.085 + rng() * 0.03, y0 = 0.02, z0 = -0.78 + (i % 2) * 0.1, dir = new THREE.Vector3((rng() - 0.5) * 0.22, Math.cos(tilt), Math.sin(tilt)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), brk = 0.12 + ((i * 7) % n) / n * 0.86, ctr = [x, 0.8, 0.2];
    k.p('wood', limb(L * 0.8, [[0, r * 1.1], [0.6, r], [1, r * 0.95]], 7), { pos: [x, y0, z0], rot: q, ...W(0.7, 1.05), brk, ctr }); const tip = dir.clone().multiplyScalar(L * 0.8).add(new THREE.Vector3(x, y0, z0)); k.p('wood', limb(L * 0.22, [[0, r * 0.95], [1, 0.006]], 6), { pos: tip.toArray(), rot: q, color: 0xffe9c4, scale: 1, brk, ctr });
    k.p('wood', limb(L * 0.36, [[0, r * 1.1], [0.8, r], [0.86, r * 0.7], [1, r * 0.25]], 6), { pos: [x, y0, z0], rot: q, ...W(0.7, 0.9) });   // stump that stays when the stake snaps
    if (i % 2 === 0) k.p('iron', limb(0.34, [[0, r * 1.15], [0.3, r * 0.9], [1, 0.004]], 6), { pos: dir.clone().multiplyScalar(L * 0.78).add(new THREE.Vector3(x, y0, z0)).toArray(), rot: q, mat: 3, brk, ctr });
    for (let j = 0; j < 2; j++) k.p('wood', new THREE.TorusGeometry(0.2, 0.026, 4, 8), { pos: [x, 0.63 + j * 0.05, -0.08], rot: [0.5 + j * 0.9, 0.3, 0], color: 0xe0c795 });
  }
  for (let i = 0; i < 9; i++) k.p('stone', rockGeometry(rng, 1, 0.35), { pos: [-2.3 + i * 0.56 + rng() * 0.3, 0.02, -0.95 + rng() * 0.4], scale: [0.24 + rng() * 0.16, 0.14 + rng() * 0.1, 0.22 + rng() * 0.12], color: tint(rng, 0.6, 0.95) });
  return k;
}
