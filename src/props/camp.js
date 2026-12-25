import * as THREE from 'three';
import { mat4 } from '@world/build.js';
import { laneDist } from '@world/terrainfn.js';
import { distToPolyline, TAU } from '@core/utils.js';
import { ROAD } from '@core/config.js';
import { CHAR, FRAME, L, ball, barrel, cart, crate, detail, disc, grid, iron, pennon, pole, proxy, rope, sack, spear, spearBundle, stakes, standard, straw, stump, wagon, weaponRack, wood } from './kit.js';
import { ground, heap } from './ground.js';
import { stage } from './battlefield.js';
// ============================================================================
// ENEMY CAMP — the besiegers' tents beyond the spawn points: a black and red pavilion, rows of ridge tents, a rough palisade with a lookout,
// cooking fires, racks and supplies, and two outposts behind the side lanes. Pieces step aside for trees, so nothing grows through a tent.
// ============================================================================
const LITE = { lite: true }, BLACK = 0x2b2a30, BLOOD = 0x6e1a15, HIDES = [0xb5a07c, 0x9a8565, 0x7d6c58, 0xa88c6c, 0x6a5d55], DARK = [[BLOOD, BLACK], [BLACK, 0x5c5a60], [BLACK, 0x7a1f18]];

// A-frame tent, ridge along Z, entrance at +Z with one flap tied back
function tent(m, { w = 3.2, l = 4.4, h = 2.5, c = HIDES[0], c2 = null } = {}) {
  const sag = 0.16 + m.rng() * 0.12, ph = m.rng() * 6, ridge = (u) => h - sag * Math.sin(Math.PI * u) ** 1.2, cloth = (t = 0) => m.color(c).set(L.CLOTH, t + (m.rng() - 0.5) * 0.25);
  const side = (s, u, v) => { const k = 1 - v; return [s * ((w / 2) * k - 0.13 * w * Math.sin(Math.PI * v) * 0.5 + 0.03 * Math.sin(u * 19 + ph) * k), ridge(u) * v - (v === 0 ? 0.10 : 0), (u - 0.5) * (l + 0.25 * k)]; };
  proxy(m, () => { for (const s of [-1, 1]) { const a = m.vert(s * w / 2, 0, -l / 2, s, 1, 0, 0, 0), b = m.vert(s * w / 2, 0, l / 2, s, 1, 0, 0, 0), e = m.vert(0, h - 0.1, -l / 2, s, 1, 0, 0, 0), f = m.vert(0, h - 0.1, l / 2, s, 1, 0, 0, 0); if (s > 0) { m.tri(a, e, f); m.tri(a, f, b); } else { m.tri(a, f, e); m.tri(a, b, f); } m.tri(a, e, a); } const p = m.vert(-w / 2, 0, -l / 2, 0, 0, -1, 0, 0), q = m.vert(w / 2, 0, -l / 2, 0, 0, -1, 0, 0), r = m.vert(0, h - 0.1, -l / 2, 0, 0, -1, 0, 0); m.tri(p, r, q); m.tri(p, q, r); });
  detail(m, () => {
    for (const s of [-1, 1]) { if (c2) { for (let k = 0; k < 4; k++) { m.color(k % 2 ? c2 : c).set(L.CLOTH, (m.rng() - 0.5) * 0.2); grid(m, 2, 4, (u, v) => side(s, (k + u) / 4, v), { both: true, su: 1.1, sv: 2.6 }); } } else { cloth(); grid(m, 6, 4, (u, v) => side(s, u, v), { both: true, su: l, sv: 2.8 }); } }
    cloth(-0.1); grid(m, 4, 3, (u, v) => [(u - 0.5) * w * (1 - v) * 0.98, ridge(0) * v - 0.05, -l / 2 - 0.12 * (1 - v) - 0.07 * Math.sin(u * 9) * (1 - v)], { both: true, su: w, sv: 2.6 });
    cloth(-0.05); grid(m, 3, 3, (u, v) => { const x0 = -w / 2 * (1 - v) * 0.98; return [x0 + (0.06 - x0) * u * 0.96, ridge(1) * v - 0.05, l / 2 + 0.10 * (1 - v) + 0.06 * Math.sin(u * 8 + 1) * (1 - v)]; }, { both: true, su: w / 2, sv: 2.6 });
    cloth(0.1); grid(m, 3, 4, (u, v) => { const e = w / 2 * (1 - v) * 0.98, open = Math.min(1, 0.22 + 0.9 * v * v), q = 1 - u * open; return [e * q + 0.02, ridge(1) * v - 0.05, l / 2 + 0.05 + (1 - v) * (0.12 + 0.45 * u * (1 - v)) + 0.09 * Math.sin(u * 14)]; }, { both: true, su: w / 2, sv: 2.6 });
    for (const z of [-l / 2 - 0.02, l / 2 + 0.03]) { wood(m, 0xb7a68f); m.beam([0.02, -0.2, z], [-0.03, h + 0.32, z], 0.075, 0.075, LITE); }
    wood(m, 0xb7a68f); m.beam([0, ridge(0) - 0.04, -l / 2 - 0.2], [0, ridge(1) - 0.04, l / 2 + 0.35], 0.07, 0.07, LITE);
    for (const s of [-1, 1]) for (const z of [-0.36, 0.36]) { const a = side(s, z + 0.5, 0.42), b = [s * (w / 2 + 0.95), 0.05, z * l * 1.18]; rope(m, [a, b], 0.014); wood(m, 0xb7a68f); m.beam([b[0] - s * 0.05, -0.12, b[2]], [b[0] + s * 0.07, 0.2, b[2]], 0.05, 0.05, LITE); }
    m.rgb(0.5, 0.44, 0.36).set(L.DIRT, -0.2, 0.3); m.quad([-w / 2 + 0.1, 0.05, l / 2], [w / 2 - 0.1, 0.05, l / 2], [w / 2 - 0.1, 0.05, -l / 2], [-w / 2 + 0.1, 0.05, -l / 2]);
  });
}
// striped war pavilion, entrance at +Z
function pavilion(m, R = 4.3, H = 2.5, top = 7.0) {
  const n = 14, at = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r], step = TAU / n; proxy(m, () => { m.cyl(0, 0, 0, R, R, H, 8); m.cyl(0, H, 0, R + 0.3, 0.3, top - H - 0.6, 8); });
  detail(m, () => {
    for (let i = 0; i < n; i++) { const a0 = (i - 0.5) * step, col = i % 2 ? BLOOD : BLACK, sw = (a) => 1 + 0.018 * Math.sin(a * 24); m.color(col).set(L.CLOTH, (m.rng() - 0.5) * 0.12);
      grid(m, 2, 5, (u, v) => { const a = a0 + u * step, q = 1 - v, r = 0.22 + (R + 0.42 - 0.22) * (q ** 1.32), y = H - 0.05 + (top - H) * (1 - q ** 0.86) - 0.13 * Math.sin(u * Math.PI) * q; return at(a, r * (1 - 0.012 * Math.cos((u - 0.5) * 6)), y); }, { both: true, su: 1.6, sv: 5 });
      m.color(i % 2 ? BLACK : 0x8a6a34).set(L.CLOTH, 0); grid(m, 2, 1, (u, v) => at(a0 + u * step, R + 0.44, H - 0.03 - (1 - v) * (u === 0.5 ? 0.62 : 0.36)), { both: true, su: 1.6, sv: 0.5, free: (u, v) => (1 - v) * 0.15 });
      if (i === 0) continue; m.color(col).set(L.CLOTH, -0.05); const tied = i === 1 ? 1 : i === n - 1 ? -1 : 0; grid(m, 3, 2, (u, v) => { const q = tied > 0 ? 0.55 + u * 0.45 : tied < 0 ? u * 0.45 : u, a = a0 + q * step; return at(a, (R + (1 - v) * 0.25) * sw(a) + (tied ? 0.12 * Math.sin(u * 12) : 0), H * v - 0.08); }, { both: true, su: 1.6, sv: 2.4 }); }
    for (let i = 0; i < n; i += 2) { const a = (i + 0.5) * step, q = at(a, R + 0.42, H - 0.02), e = at(a, R + 2.0, 0.04); rope(m, [q, e], 0.018); wood(m, 0xb7a68f); m.beam(at(a, R + 1.95, -0.15), at(a, R + 2.12, 0.3), 0.07, 0.07, LITE); }
    for (const s of [-1, 1]) { wood(m, 0xb7a68f); m.beam([s * 0.95, -0.2, R + 1.9], [s * 0.95, 2.35, R + 1.9], 0.09, 0.09, LITE); } m.color(BLOOD).set(L.CLOTH, 0.1); grid(m, 4, 4, (u, v) => [(u - 0.5) * (1.9 + 0.2 * v), 2.33 + 0.25 * v - 0.16 * Math.sin(v * Math.PI) + 0.03 * Math.sin(u * 11), R + 2.1 - v * 2.0], { both: true, su: 2, sv: 2 });
    wood(m, 0xa48b6e); m.cyl(0, 0, 0, 0.13, 0.08, top + 1.5, 7); m.color(0xb08a3c).set(L.IRON, 0.1); m.lathe(0, 0, [[top - 0.12, 0.26], [top + 0.05, 0.3], [top + 0.18, 0.12]], 9); m.lathe(0, 0, [[top + 1.45, 0.03], [top + 1.58, 0.13], [top + 1.7, 0.04], [top + 2.05, 0.004]], 7);
    m.rgb(0.5, 0.42, 0.36).set(L.DIRT, -0.2, 0.3); disc(m, 0, 0.05, 0, R - 0.1, 12);
  });
  pennon(m, 0, top + 1.4, 0, 2.6, 0.85, BLOOD);
}
// pointed logs along [[x,z],...] in world space
function palisade(S, pts, hgt = 2.9) {
  const { world, m } = S; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 0.4), yaw = Math.atan2(-(bz - az), bx - ax); S.box((ax + bx) / 2, (az + bz) / 2, len / 2, 0.35, yaw);
    const X = (f) => ax + (bx - ax) * f, Z = (f) => az + (bz - az) * f; proxy(m, () => { for (let k = 0; k < 3; k++) m.with(mat4(X((k + 0.5) / 3), world.heightAt(X((k + 0.5) / 3), Z((k + 0.5) / 3)), Z((k + 0.5) / 3), yaw), () => m.box(0, hgt * 0.45, 0, len / 3, hgt * 1.05, 0.26, LITE)); });
    detail(m, () => { for (let k = 0; k < n; k++) { if (m.rng() < 0.035) continue; const x = X((k + 0.5) / n), z = Z((k + 0.5) / n), h = hgt * (0.86 + m.rng() * 0.26), r = 0.17 + m.rng() * 0.05; m.with(mat4(x, world.heightAt(x, z) - 0.3, z, m.rng() * 6, (m.rng() - 0.5) * 0.07, (m.rng() - 0.5) * 0.07), () => { m.rgb(1.3, 1.15, 1.0).set(L.BARK, (m.rng() - 0.5) * 0.7); m.cyl(0, 0, 0, r, r * 0.9, h, 5, { cap: false }); m.rgb(1.7, 1.4, 1.05).set(L.WOOD, (m.rng() - 0.5) * 0.4); m.cyl(0, h, 0, r * 0.9, 0.012, 0.5, 5, { cap: false }); }); }
      const c = Math.cos(yaw), s = Math.sin(yaw), y0 = world.heightAt(ax, az), y1 = world.heightAt(bx, bz); for (const h of [0.75, 1.9]) { m.rgb(1.2, 1.1, 1).set(L.WOOD, -0.1); m.beam([ax + s * 0.26, y0 + h, az + c * 0.26], [bx + s * 0.26, y1 + h, bz + c * 0.26], 0.12, 0.15, LITE); } }); }
}
function cookfire(S, x, z, pot = true, scale = 1.5) {
  const { world, m } = S, y = world.heightAt(x, z); S.fire(x, y + 0.02, z, 'campfire', scale, 46, 11); S.circle(x, z, 1.3);
  m.rgb(0.34, 0.31, 0.29).set(L.DIRT, -0.2); heap(m, world, x, z, 1.25, 1.2, 0.08, 0, { nu: 11, nv: 2, rough: 0.25 }); detail(m, () => { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + m.rng() * 0.2, X = x + Math.sin(a) * 0.78, Z = z + Math.cos(a) * 0.78; m.rgb(0.8, 0.78, 0.75).set(L.ROCK, (m.rng() - 0.5) * 0.5); m.with(mat4(X, world.heightAt(X, Z) + 0.07, Z, m.rng() * 6), () => ball(m, 0, 0, 0, 0.19 + m.rng() * 0.05, { nu: 6, nv: 3, sy: 0.8 })); }
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3; pole(m, [x + Math.sin(a) * 0.6, y + 0.06, z + Math.cos(a) * 0.6], [x - Math.sin(a) * 0.08, y + 0.34, z - Math.cos(a) * 0.08], 0.075, 0.06, 5, { c: i % 2 ? CHAR : 0x6a5a4c, cap: false }); } });
  if (pot) { for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; wood(m, 0xb7a68f); m.beam([x + Math.sin(a) * 1.15, y - 0.1, z + Math.cos(a) * 1.15], [x - Math.sin(a) * 0.1, y + 2.35, z - Math.cos(a) * 0.1], 0.08, 0.08, LITE); } iron(m, -0.3); m.beam([x, y + 2.15, z], [x, y + 1.45, z], 0.025, 0.025, LITE); m.lathe(x, z, [[y + 0.82, 0.04], [y + 0.86, 0.24], [y + 1.02, 0.37], [y + 1.2, 0.38], [y + 1.36, 0.31], [y + 1.42, 0.35], [y + 1.40, 0.28], [y + 1.25, 0.27]], 11); m.rgb(0.5, 0.3, 0.16).set(L.MUD, 0.2); disc(m, x, y + 1.27, z, 0.29, 9); }
  for (const a of [1.2, 2.6, 4.4]) { const X = x + Math.sin(a) * 1.95, Z = z + Math.cos(a) * 1.95; if (a < 2) stump(m, X, world.heightAt(X, Z), Z, 0.27, 0.42); else pole(m, [X - Math.cos(a) * 0.8, world.heightAt(X, Z) + 0.17, Z + Math.sin(a) * 0.8], [X + Math.cos(a) * 0.8, world.heightAt(X, Z) + 0.2, Z - Math.sin(a) * 0.8], 0.2, 0.18, 7, { bark: true }); }
}
function skullPike(S, x, z, h = 2.6) { const { m } = S, y = S.world.heightAt(x, z); m.with(mat4(x, y, z, m.rng() - 0.5, 0.04, (m.rng() - 0.5) * 0.14), () => { wood(m, 0xa48b6e, -0.1); m.cyl(0, -0.3, 0, 0.05, 0.035, h + 0.3, 5); detail(m, () => { m.rgb(1.6, 1.45, 1.15).set(L.PLASTER, -0.1); ball(m, 0, h + 0.12, 0, 0.17, { nu: 7, nv: 4, sy: 0.95 }); m.box(0, h - 0.03, 0.08, 0.17, 0.14, 0.15, LITE); m.color(0x14100d).set(L.WOOD, -0.5); for (const s of [-1, 1]) m.box(s * 0.065, h + 0.12, 0.155, 0.06, 0.065, 0.03, LITE); }); }); }

export function buildCamp(S) {
  const { world, scene, m } = S, h = world.heightAt, trees = [], used = [], A = new THREE.Sphere();
  scene.updateMatrixWorld(true); scene.traverse((o) => { if (!o.isInstancedMesh || !o.geometry.attributes.aLeaf) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); A.copy(o.geometry.boundingSphere); if (A.radius < 2) return; const a = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) { const z = a[i * 16 + 14]; if (z > 165) trees.push([a[i * 16 + 12], z]); } });
  // nearest spot to (x, z) free of trees, lanes, the road and earlier pieces
  const ok = (x, z, r) => laneDist(x, z) > r + 5 && distToPolyline(x, z, ROAD).d > r + 4.2 && !trees.some(([a, b]) => Math.hypot(a - x, b - z) < r + 0.7) && !used.some(([a, b, c]) => Math.hypot(a - x, b - z) < r + c + 0.4);
  const spot = (x, z, r, fn, reach = 9) => { for (let q = 0; q < reach; q += 0.75) for (let k = 0; k < (q ? 12 : 1); k++) { const a = k * 0.5236 + q, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; if (ok(X, Z, r)) { used.push([X, Z, r]); fn(X, Z); return true; } } return false; };
  const lean = (x, z, ry, o) => ground(world, x, z, ry, { align: 0.55, sink: 0.05, ...o }), face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  const pitch = (x, z, tx, tz, o = {}, lit = 0) => spot(x, z, 2.7, (X, Z) => { const ry = face(X, Z, tx, tz) + (m.rng() - 0.5) * 0.4, w = o.w || 3.0 + m.rng() * 0.5, l = o.l || 4.0 + m.rng() * 0.8; m.with(lean(X, Z, ry), () => tent(m, { c: HIDES[(m.rng() * HIDES.length) | 0], h: 2.35 + m.rng() * 0.4, ...o, w, l })); S.box(X, Z, w / 2 + 0.2, l / 2 + 0.2, ry); if (lit) S.glow({ x: X, y: h(X, Z) + 1.0, z: Z }, lit); });
  const flag = (x, z, H, o = {}) => spot(x, z, 0.5, (X, Z) => { m.with(mat4(X, h(X, Z), Z, face(X, Z, 0, 120) + (m.rng() - 0.5) * 0.3, (m.rng() - 0.5) * 0.05, (m.rng() - 0.5) * 0.07), () => standard(m, mat4(), H, o.c ?? BLACK, { enemy: true, w: 1.7, len: 3.7, tatter: 0.22, free: 0.7, ...o })); S.circle(X, Z, 0.4); });

  // the front of the camp: palisade with a sally gap, a lookout, war banners and skulls along the road
  palisade(S, [[-15.5, 181.5], [-22.5, 176.4], [-31.5, 173.4]]); palisade(S, [[-37.5, 172.6], [-47, 172.2], [-57, 175.4]]); palisade(S, [[17, 181.5], [24, 177.6], [31.5, 177.6]]);
  for (const [x, z, r] of [[-17, 180.5, 1.6], [-20.5, 178, 1.8], [-25, 175.6, 2.2], [-29.5, 174, 2], [-39.5, 172.6, 2.2], [-44, 172.4, 2.4], [-49, 172.8, 2.4], [-54.5, 174.6, 2.4], [18.5, 180.7, 1.8], [22, 178.8, 2], [26, 177.6, 2.2], [30, 177.6, 1.8]]) used.push([x, z, r]);
  spot(-20.5, 183.5, 1.9, (x, z) => { S.box(x, z, 1.7, 1.7, 0.1); m.with(ground(world, x, z, 0.1, { align: 0, sink: 0.35 }), () => { stage(m, 2.9, 2.3, 4.6, { planks: 0.25, hide: false }); m.with(mat4(0, 4.55, 0), () => { wood(m, 0xcdb9a2); for (let i = 0; i < 6; i++) m.box(-1.15 + i * 0.46, 0.08, 0, 0.44, 0.07, 2.8, LITE); for (const s of [-1, 1]) { for (const q of [-1, 1]) m.beam([s * 1.25, 0, q * 1.25], [s * 1.15, 2.5, q * 1.15], 0.13, 0.13, LITE); m.box(s * 1.3, 0.65, 0, 0.06, 0.9, 2.6, LITE); m.box(0, 0.65, s * 1.3, 2.6, 0.9, 0.06, LITE); } m.color(0x5b4634).set(L.CLOTH, 0); grid(m, 4, 4, (u, v) => { const X = u * 2 - 1, Z = v * 2 - 1; return [X * 1.6, 3.35 - Math.max(Math.abs(X), Math.abs(Z)) * 1.05, Z * 1.6]; }, { both: true, su: 3, sv: 3 }); }); }); });
  for (const [x, z, H, c] of [[-32.6, 170.8, 8.6, BLACK], [-37, 170.2, 8.2, BLACK], [-14.2, 183.6, 7.6, BLACK], [15.6, 183.2, 7.6, BLACK], [33, 175.8, 6.6, BLOOD], [-59, 177.5, 6.8, BLOOD], [-29, 193, 6.8, BLACK]]) flag(x, z, H, { c, w: H > 7.5 ? 2.1 : 1.6, len: H > 7.5 ? 4.6 : 3.3 });
  for (const [x, z] of [[10.4, 187], [-3.7, 187], [11, 192.5], [-3.4, 192.5]]) skullPike(S, x, z, 2.3 + m.rng() * 0.6);
  // the warlord's pavilion looks out through the gap
  spot(-43.5, 189, 5.6, (x, z) => { const ry = face(x, z, -34.5, 172); m.with(lean(x, z, ry, { align: 0.3, sink: 0.12 }), () => pavilion(m)); S.circle(x, z, 4.9); S.glow({ x, y: h(x, z) + 1.7, z }, 60); for (const s of [-1, 1]) { const c = Math.cos(ry), q = Math.sin(ry), X = x + q * 7.2 + c * s * 2.1, Z = z + c * 7.2 - q * s * 2.1; flag(X, Z, 5.2, { w: 1.2, len: 2.5, c: s > 0 ? BLACK : BLOOD }); } }, 12);
  // fires first, tents turned towards them
  const F = [[-33.5, 180.5], [-25.5, 187.5], [-50.5, 180.5], [24.5, 184]], fires = []; for (const [x, z] of F) spot(x, z, 2.3, (X, Z) => { fires.push([X, Z]); cookfire(S, X, Z, fires.length % 2 === 1); }); const near = (x, z) => fires.reduce((b, f) => (Math.hypot(f[0] - x, f[1] - z) < Math.hypot(b[0] - x, b[1] - z) ? f : b), fires[0] || [4, 180]);
  [[-28.5, 178.2, 0, 0], [-39.8, 177.6, 9, 0], [-33.5, 187.4, 8, 1], [-45.2, 178, 0, 0], [-56, 181, 0, 0], [-54.5, 187.5, 9, 0], [-20, 190.5, 0, 0], [-27, 194, 8, 0], [-35, 195, 0, 1], [-51, 195, 0, 0], [19, 187.5, 9, 0], [28.5, 181.6, 0, 0], [-60.5, 185, 0, 0]].forEach(([x, z, lit, stripe], i) => { const f = near(x, z); pitch(x, z, f[0], f[1], stripe ? { c: BLOOD, c2: BLACK, w: 3.6, l: 5, h: 2.9 } : i > 8 ? { w: 2.7, l: 3.8 } : {}, lit); });
  // arms, stores, transport
  for (const [x, z, k] of [[-25, 179, 0], [20.5, 183.2, 2]]) spot(x, z, 1.3, (X, Z) => { const [c1, c2] = DARK[k]; S.box(X, Z, 1.2, 0.5, 0); m.with(lean(X, Z, Math.PI + (m.rng() - 0.5) * 0.5), () => weaponRack(m, 0, 0, 0, 0, { w: 2.1, n: 4, shields: 2, c1, c2, round: k !== 1 })); }, 6);
  spot(-57.5, 192, 2.6, (X, Z) => { S.box(X, Z, 1.4, 2.4, 0.5); m.with(lean(X, Z, 0.5, { sink: 0.02 }), () => wagon(m, { cloth: 0x6d6152 })); straw(m, X - 1.6, h(X - 1.6, Z - 2.6) + 0.04, Z - 2.6, 0.9); }); spot(-19, 194.5, 2.2, (X, Z) => { S.box(X, Z, 1.1, 2.0, -0.6); m.with(lean(X, Z, -0.6, { sink: 0.02 }), () => cart(m, { pitch: 0.24, load: (q) => { for (const [x, z] of [[-0.35, -0.8], [0.35, -0.7], [0, 0.1], [-0.2, 0.85]]) sack(q, x, 0, z, 0.85, { c: 0x8a7650 }); } })); });
  const stores = (x, z) => spot(x, z, 1.5, (X, Z) => { S.circle(X, Z, 1.3); m.with(lean(X, Z, m.rng() * 6, { align: 1, sink: 0.03 }), () => { crate(m, -0.5, 0, 0, 0.95, 0.8, 0.8, 0.1); crate(m, -0.45, 0.8, 0.05, 0.75, 0.6, 0.65, 0.5); barrel(m, 0.55, 0, 0.35, 1); barrel(m, 0.65, 0, -0.5, 0.92); sack(m, 0.05, 0, 0.95, 0.9, { c: 0x7d6a4c }); }); }, 6);
  stores(-38.2, 182.6); stores(-51, 177); stores(28, 186); spot(-56, 170.5, 1.9, (X, Z) => { S.box(X, Z, 1.9, 0.8, 0.3); m.with(lean(X, Z, 0.3), () => { for (const [y, z] of [[0.2, -0.45], [0.2, 0], [0.2, 0.45], [0.56, -0.22], [0.56, 0.23]]) pole(m, [-1.9 + m.rng() * 0.3, y, z], [1.8 + m.rng() * 0.3, y, z], 0.21, 0.19, 7, { bark: true }); }); });
  for (const [x, z] of [[-30, 183.5], [-46.5, 176], [22, 180.8]]) spot(x, z, 0.8, (X, Z) => { S.circle(X, Z, 0.7); spearBundle(m, X, h(X, Z), Z, 6); });
  // outposts behind the side lanes
  for (const s of [-1, 1]) { const x = s * 98, z = s < 0 ? 178 : 176; spot(x, z, 2.3, (X, Z) => { cookfire(S, X, Z, s > 0, 1.4); pitch(X + s * 5.5, Z + 3.0, X, Z, { h: 2.6 }, 8); pitch(X - s * 2.5, Z + 6.5, X, Z); flag(X - s * 5, Z - 1.5, 6.8, { w: 1.6, len: 3.4 }); flag(X + s * 8, Z - 2, 6.0, { w: 1.5, len: 3.0, c: BLOOD }); const px = X + s * 3, pz = Z - 6.5; palisade(S, [[px - 4, pz + 0.6], [px + 4, pz]], 2.6); spot(X + s * 1, Z - 3.4, 0.8, (a, b) => { S.circle(a, b, 0.7); spearBundle(m, a, h(a, b), b, 5); }); }); }
  for (const [x, z, ry] of [[-27, 169.2, 0.32], [-44, 167.8, 0.02], [25, 172.8, -0.05]]) m.with(ground(world, x, z, ry + Math.PI, { sink: 0.08 }), () => { S.box(x, z, 2.3, 0.9, ry); stakes(m, 4.6, { broken: 0.05 }); });
}
