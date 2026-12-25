import * as THREE from 'three';
import { mat4 } from '@world/build.js';
import { laneDist, castleDist, roadCoord } from '@world/terrainfn.js';
import { TAU } from '@core/utils.js';
import { CHAR, FRAME, L, RED, WOODS, axe, ball, barrel, cart, chimney, crate, detail, disc, fence, grid, hangCloth, iron, pole, rope, sack, shield, spear, stakes, standard, straw, sword, wheel, wood, arrow, ladder } from './kit.js';
import { ground, heap } from './ground.js';
// ============================================================================
// BATTLEFIELD — what earlier assaults left on the slope: a burnt farmstead, a wrecked siege tower, a smashed catapult, graves, a wayside cross,
// broken fences and the litter of arms. Everything stays clear of the lanes; big pieces are obstacles, litter is not.
// ============================================================================
const pale = (m, k = 1.5) => { m.cr *= k; m.cg *= k; m.cb *= k * 1.02; };
const LITE = { lite: true }, BLACK = 0x2b2a30, HIDE = 0x6b4a33;
const add3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export function helmet(m, M, s = 1) { detail(m, () => m.with(M, () => { iron(m, 0.1); m.lathe(0, 0, [[-0.02, 0.185 * s], [0.02, 0.15 * s], [0.14 * s, 0.135 * s], [0.22 * s, 0.07 * s], [0.25 * s, 0.004]], 9); m.box(0, -0.04, 0.15 * s, 0.035, 0.16 * s, 0.02, LITE); })); }
export function boulder(st, x, y, z, r, seed = 0) { st.set(2, (st.rng() - 0.5) * 0.5 - 0.35, 0.12); ball(st, x, y, z, r, { nu: 9, nv: 5, sy: 0.92 }); }

// dry rubble wall from a to b (local metres), broken top profile H(u 0..1), foundation reaching down to foot
function ruinWall(st, a, b, H, foot, soil, th = 0.52, hole = null) {   // soil(x, z): terrain height in local metres, buried stones are left out
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  st.with(mat4(a[0], 0, a[1], yaw), () => {
    const nc = Math.max(3, Math.round(len / 0.85)), w = len / nc; for (let i = 0; i < nc; i++) { const u = (i + 0.5) / nc, h = H(u) - 0.42; if (h <= foot + 0.2) continue; st.set(2, -0.6, 0.6); if (hole && u > hole[0] && u < hole[1]) { st.box((i + 0.5) * w, (hole[2] + foot) / 2, 0, w, hole[2] - foot, th - 0.12, LITE); if (h > hole[3]) st.box((i + 0.5) * w, (h + hole[3]) / 2, 0, w, h - hole[3], th - 0.12, LITE); } else st.box((i + 0.5) * w, (h + foot) / 2, 0, w, h - foot, th - 0.12, LITE); }
    detail(st, () => { let y = foot, k = 0; while (y < 4.6) { const hh = 0.36 + st.rng() * 0.2; let x = k % 2 ? -0.05 : -0.05 - st.rng() * 0.3; while (x < len - 0.12) { const bw = 0.55 + st.rng() * st.rng() * 1.3 + st.rng() * 0.3, x1 = Math.min(len + 0.06, x + bw), xm = (x + x1) / 2, u = xm / len, top = H(u); if (y + hh * 0.6 < top && y + hh > soil(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u) - 0.12 && !(hole && u > hole[0] && u < hole[1] && y + hh > hole[2] && y < hole[3])) { const loose = y + hh * 1.7 > top; const soot = Math.max(0, Math.sin(xm * 1.7 + a[0] * 2.1 + a[1]) * 0.5 + (y / 3) * 0.55); st.set(2, (st.rng() - 0.5) * 0.9 - 0.25 - soot * 0.5, Math.min(0.75, (y < foot + 0.4 ? 0.35 : 0.08) + soot * 0.75)); st.box(xm, y + hh / 2, (st.rng() - 0.5) * 0.09, x1 - x - 0.02, hh - 0.015, th + st.rng() * 0.1, { b: 0.065, j: 0.075, ry: loose ? (st.rng() - 0.5) * 0.3 : 0, rz: loose ? (st.rng() - 0.5) * 0.14 : 0 }); } x = x1; } y += hh; k++; } });
  });
}
const rubble = (st, world, x, z, R, n, s = 1) => { for (let i = 0; i < n; i++) { const a = st.rng() * TAU, r = R * Math.sqrt(st.rng()), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, q = (0.16 + st.rng() * 0.26) * s; st.set(2, (st.rng() - 0.5) * 0.7); st.box(X, world.heightAt(X, Z) + q * 0.22, Z, q * 1.5, q, q * 1.1, { b: q * 0.16, j: q * 0.16, ry: st.rng() * 6, rx: (st.rng() - 0.5) * 0.6, rz: (st.rng() - 0.5) * 0.6, lite: q < 0.3 }); } };

function cottage(S, x, z, ry) {
  const { world, m, st } = S, W = 8.4, D = 5.2, c = Math.cos(ry), s = Math.sin(ry), wx = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c]; let lo = 1e9, hi = -1e9; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const h = world.heightAt(...wx(a * W / 2, b * D / 2)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  const Y = hi + 0.05, foot = lo - Y - 0.4, M = mat4(x, Y, z, ry), soil = (lx, lz) => Math.min(world.heightAt(...wx(lx * 1.06, lz * 1.1)), world.heightAt(...wx(lx, lz))) - Y, nz = (a, k) => Math.sin(a * 13.7 + k) * 0.5 + Math.sin(a * 31.1 + k * 2.3) * 0.28; S.box(x, z, W / 2 + 0.7, D / 2 + 0.5, ry);
  st.with(M, () => {
    ruinWall(st, [-W / 2, -D / 2], [W / 2, -D / 2], (u) => 2.15 - 1.2 * Math.max(0, u - 0.45) + 0.35 * nz(u, 1), foot, soil);                                   // back wall, crumbling to the east
    ruinWall(st, [W / 2, D / 2], [W / 2, -D / 2], (u) => (u < 0.5 ? 0.9 + u * 5.2 : 3.5 - (u - 0.5) * 3.4) + 0.22 * nz(u, 4), foot, soil, 0.52, [0.42, 0.62, 1.05, 1.95]); // east gable with its window
    ruinWall(st, [-W / 2, D / 2], [-0.9, D / 2], (u) => 1.95 - 0.7 * u + 0.3 * nz(u, 2), foot, soil); ruinWall(st, [0.5, D / 2], [W / 2, D / 2], (u) => 0.75 + 0.35 * u + 0.35 * nz(u, 7), foot, soil);
    ruinWall(st, [-W / 2, -D / 2], [-W / 2, D / 2], (u) => 1.72 + 2.25 * (1 - Math.abs(2 * u - 1)) + 0.08 * nz(u, 3), foot, soil);
    chimney(st, -W / 2 - 0.35, 0, foot, 5.35, 1.35, 1.9); detail(st, () => { for (let i = 0; i < 7; i++) { st.set(2, (st.rng() - 0.5) * 0.6); st.box(-W / 2 - 0.35 + (st.rng() - 0.5) * 0.8, 5.55 + st.rng() * 0.12, (st.rng() - 0.5) * 1.1, 0.36, 0.24, 0.3, { b: 0.04, j: 0.05, ry: st.rng() * 3, rz: (st.rng() - 0.5) * 0.3 }); } });
    st.set(2, 0.1); st.box(-W / 2 + 0.42, 0.62, -0.75, 0.4, 1.24, 0.32, { b: 0.05, j: 0.03 }); st.box(-W / 2 + 0.42, 0.62, 0.75, 0.4, 1.24, 0.32, { b: 0.05, j: 0.03 }); st.box(-W / 2 + 0.42, 1.36, 0, 0.52, 0.28, 2.0, { b: 0.05, j: 0.02 });   // hearth
    st.set(2, 0.15); st.box(-0.2, 0.0, D / 2 + 0.25, 1.5, 0.2, 0.7, { b: 0.05, j: 0.03 });
  });
  m.with(M, () => {
    m.rgb(0.34, 0.31, 0.29).set(L.DIRT, -0.2, 0.2); grid(m, 6, 4, (u, v) => [(u - 0.5) * (W - 0.4), 0.02 + 0.12 * m.rng(), (0.5 - v) * (D - 0.4)], { su: 4, sv: 2.6 });
    const ch = (t = 0) => wood(m, m.rng() < 0.3 ? 0x4a4038 : CHAR, t + (m.rng() - 0.5) * 0.4), beam = (a, b, w, h, o = { b: 0.025 }) => { ch(); m.beam(a, b, w, h, o); };
    beam([-0.95, -0.1, D / 2], [-0.98, 2.1, D / 2 + 0.05], 0.2, 0.22); beam([0.5, -0.1, D / 2], [0.62, 1.55, D / 2 - 0.04], 0.2, 0.22); beam([-1.25, 2.08, D / 2 + 0.02], [0.35, 1.72, D / 2 + 0.25], 0.2, 0.2);  // door frame, lintel slipping
    beam([-W / 2 + 0.2, 4.35, 0], [-0.4, 3.75, 0.1], 0.18, 0.24); beam([-0.45, 3.85, 0.12], [2.3, 0.15, 1.1], 0.17, 0.22);                                                                   // ridge, broken
    for (const [xx, k] of [[-3.5, 1], [-2.6, 1], [-1.6, 0.8]]) { const a = [xx, 1.95, -D / 2 - 0.25], b = [xx + 0.08, 4.25 - (xx + 3.5) * 0.12, 0]; beam(a, add3(a, b, k), 0.13, 0.17); const c0 = [xx, 1.75, D / 2 + 0.3]; beam(c0, add3(c0, b, k * 0.92 + 0.08), 0.13, 0.17); }
    for (const [a, b] of [[[-0.6, 1.9, -D / 2], [0.9, 0.12, 0.4]], [[1.6, 1.2, -D / 2 + 0.1], [2.5, 0.14, 1.5]], [[0.2, 0.18, -1.6], [3.6, 0.22, -0.3]], [[3.7, 2.1, 0.3], [1.9, 0.12, -1.3]], [[-2.9, 0.16, 1.7], [-0.4, 0.3, 0.2]], [[2.7, 1.0, D / 2], [3.5, -0.55, D / 2 + 2.3]]]) beam(a, b, 0.14, 0.18);
    // scorched rag of thatch still hanging on the west rafters
    for (const [sg, x0, x1] of [[-1, -4.35, -1.7], [1, -4.35, -2.6]]) { const rag = Array.from({ length: 9 }, () => m.rng()); m.rgb(0.40, 0.33, 0.27).set(L.THATCH, -0.3); grid(m, 8, 6, (u, v, i) => { const e = Math.max(0, v - (1 - rag[i] * 0.28)) * 0.3, q = 1 - v; return [x0 + (x1 - x0) * u + (i === 8 ? rag[(v * 6) | 0] * 0.6 - 0.4 : 0), 4.46 - q * (2.3 + rag[i] * 0.5) - (u * 0.3) - e + Math.sin(u * 7 + v * 4) * 0.07 + (m.rng() - 0.5) * 0.09, sg * (0.02 + q * (D / 2 + 0.55 + rag[i] * 0.3))]; }, { both: true, flip: sg < 0, su: 2.4, sv: 3 }); }
    barrel(m, 2.7, 0.1, -1.7, 0.95, { c: 0x4a4038, open: true }); sack(m, -3.0, 0.08, 1.9, 0.9, { c: 0x6a5a44 });
  });
  S.fire(...((p) => [p[0], Y + 0.42, p[1]])(wx(1.5, -0.4)), 'torch', 1.1, 16, 6);                          // the last beams still smoulder
  m.rgb(0.30, 0.27, 0.25).set(L.DIRT, -0.25); for (const [lx, lz, a, b, h, r] of [[4.9, 1.2, 1.7, 1.2, 0.35, 0.4], [1.2, 3.9, 2.4, 1.1, 0.18, 0.1], [-2.8, -3.5, 1.9, 1.0, 0.22, 0]]) heap(m, world, ...wx(lx, lz), a, b, h, ry + r);
  for (const [lx, lz, r, n] of [[5.2, 1.2, 1.7, 15], [2.2, 3.7, 1.5, 8], [-2.6, -3.5, 1.3, 7], [-5.6, 1.8, 1.0, 6]]) rubble(st, world, ...wx(lx, lz), r, n);
}

// one storey of a siege tower: posts, sills, braces and what is left of the planking
export function stage(m, w0, w1, h, { planks = 0.6, hide = true, char = 0 } = {}) {
  const P = (sx, sz, v) => { const w = (w0 + (w1 - w0) * v) / 2; return [sx * w, h * v, sz * w]; }, col = () => (m.rng() < char ? CHAR : WOODS[(m.rng() * WOODS.length) | 0]), tw = (t = 0) => { wood(m, col(), t); if (m.cr > 0.1) pale(m, 1.55); };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { tw(-0.1); m.beam(P(sx, sz, -0.02), P(sx, sz, 1.0 + m.rng() * 0.12), 0.24, 0.24, { b: 0.03 }); }
  for (const v of [0.03, 0.52, 0.97]) for (let q = 0; q < 4; q++) { const [a, b] = [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]][q]; if (v > 0.9 && m.rng() < 0.25) continue; tw(); m.beam(P(...a, v), P(...b, v), 0.17, 0.2, { b: 0.022 }); }
  for (let q = 0; q < 4; q++) { const [a, b] = [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]][q], n = 9; tw(); m.beam(P(...a, 0.05), P(...b, 0.5), 0.12, 0.14, LITE);
    if (q === 2) continue; for (let i = 0; i < n; i++) { if (m.rng() > planks) continue; const f = (i + 0.5) / n, v1 = m.rng() < 0.3 ? 0.55 + m.rng() * 0.3 : 0.99, p = add3(P(...a, 0.02), P(...b, 0.02), f), t = add3(P(...a, v1), P(...b, v1), f + (m.rng() - 0.5) * 0.02), out = [(a[0] + b[0]) * 0.07, 0, (a[1] + b[1]) * 0.07]; tw((m.rng() - 0.5) * 0.5); m.beam([p[0] + out[0], p[1], p[2] + out[2]], [t[0] + out[0], t[1], t[2] + out[2]], q % 2 ? 0.05 : w0 / n - 0.03, q % 2 ? w0 / n - 0.03 : 0.05, LITE); } }
  tw(); for (let i = 0; i < 7; i++) if (m.rng() < 0.7) { const f = (i + 0.5) / 7 - 0.5, w = w0 + (w1 - w0) * 0.52; m.box(f * w, h * 0.55, 0, w / 7 - 0.03, 0.06, w * (0.6 + m.rng() * 0.38), LITE); }
  if (hide) for (const [q, vv] of [[-1, 0.96], [1, 0.9]]) { const p = P(0, q, vv); hangCloth(m, mat4(m.rng() * 0.5 - 0.3, p[1], p[2] + q * 0.17, q < 0 ? Math.PI : 0, -0.05), w0 * 0.62, h * 0.55, HIDE, { emblem: false, tatter: 0.45, free: 0.22, nx: 6, ny: 4 }); }
}
function towerWreck(S, x, z, ry) {
  const { world, m } = S, G = ground(world, x, z, ry, { align: 0.75, sink: 0.12 }); S.box(x, z, 2.4, 2.4, ry);
  m.with(G, () => m.with(mat4(0, 0.55, 0, 0, 0.05, -0.13), () => { stage(m, 3.6, 3.2, 4.3, { planks: 0.62, char: 0.25 }); wood(m, FRAME, -0.2); for (const s of [-1, 1]) m.beam([s * 1.55, 0.02, -2.5], [s * 1.55, 0.02, 2.5], 0.26, 0.3, { b: 0.035 }); wheel(m, mat4(-2.05, 0.2, -1.6, Math.PI / 2, 0, 0.4), 0.8, { spokes: 6, w: 0.2 }); wheel(m, mat4(-2.05, 0.2, 1.6, Math.PI / 2, 0, 0.9), 0.8, { spokes: 6, w: 0.2 }); wheel(m, mat4(2.05, 0.25, -1.6, Math.PI / 2, 0, 0.1), 0.8, { spokes: 6, w: 0.2, broken: 0.35 });
    wood(m, CHAR); m.beam([-1.2, 4.3, -1.4], [-0.9, 6.0, -1.7], 0.2, 0.2); m.beam([1.4, 4.2, 1.3], [2.0, 5.2, 1.6], 0.2, 0.2); ladder(m, [0.5, 0.1, 0.2], [0.2, 4.1, -0.9], 0.6, 0.45); }));
  // the upper storey fell down the slope and lies on its side
  const c = Math.cos(ry), s = Math.sin(ry), fx = x + 1.0 * c + 5.4 * s, fz = z - 1.0 * s + 5.4 * c; S.box(fx, fz, 1.9, 1.9, ry + 0.35);
  m.with(ground(world, fx, fz, ry + 0.35, { align: 0.95, sink: 0.1 }), () => m.with(mat4(0, 1.45, -1.55, 0, Math.PI / 2 - 0.06, 0.1), () => stage(m, 3.1, 2.8, 3.1, { planks: 0.5, hide: false, char: 0.45 })));
  m.with(ground(world, x + 3.4 * c - 1.2 * s, z - 3.4 * s - 1.2 * c, 0.6, { align: 1 }), () => wheel(m, mat4(0, 0.12, 0, 0, -Math.PI / 2 + 0.1), 0.8, { spokes: 6, w: 0.2, broken: 0.2 }));
  for (let i = 0; i < 16; i++) { const a = m.rng() * TAU, r = 2.8 + m.rng() * 3.0, X = x + 0.5 * s + Math.cos(a) * r, Z = z + 2.6 + Math.sin(a) * r * 1.25; if (laneDist(X, Z) < 6) continue; m.with(ground(world, X, Z, m.rng() * 6, { align: 1 }), () => { wood(m, m.rng() < 0.35 ? CHAR : undefined, (m.rng() - 0.5) * 0.5); if (m.cr > 0.1) pale(m, 1.5); m.box(0, 0.06 + m.rng() * 0.05, 0, 0.22 + m.rng() * 0.12, 0.05, 1.0 + m.rng() * 1.5, { lite: true, tv: 0.4, rx: (m.rng() - 0.5) * 0.14, rz: (m.rng() - 0.5) * 0.12 }); }); }
}
function catapultWreck(S, x, z, ry) {
  const { world, m, st } = S; S.circle(x, z, 2.5); m.with(ground(world, x, z, ry, { align: 0.95, sink: 0.05 }), () => {
    m.with(mat4(0, 0.35, 0, 0, 0, 0.14), () => { for (const s of [-1, 1]) { wood(m, FRAME); m.beam([s * 0.95, 0, -2.2], [s * 0.95, 0, 2.2], 0.28, 0.32, { b: 0.04 }); } for (const q of [-1.9, -0.2, 1.7]) { wood(m, 0xa48b6e); m.beam([-1.15, 0.06, q], [1.15, 0.06, q], 0.22, 0.22, { b: 0.03 }); }
      wood(m, FRAME, 0.1); m.beam([-0.95, 0.1, 0.2], [-0.98, 2.15, 0.05], 0.26, 0.28, { b: 0.035 }); m.beam([0.95, 0.1, 0.2], [1.08, 1.05, 0.35], 0.26, 0.28, { b: 0.035 }); wood(m, 0xb7a68f); m.beam([-0.95, 1.8, 0.05], [-0.95, 0.15, -1.7], 0.15, 0.17, LITE); m.beam([-0.95, 1.6, 0.1], [-0.95, 0.15, 1.5], 0.15, 0.17, LITE); m.beam([-1.05, 2.05, 0.06], [0.5, 1.45, 0.5], 0.22, 0.24, { b: 0.03 });
      wheel(m, mat4(-1.32, 0.12, -1.45, Math.PI / 2), 0.62, { spokes: 8, w: 0.14 }); wheel(m, mat4(-1.32, 0.12, 1.45, Math.PI / 2, 0, 1), 0.62, { spokes: 8, w: 0.14 }); m.rgb(0.75, 0.6, 0.42).set(L.THATCH, -0.2); m.with(mat4(-0.55, 0.42, 0.2, 0, 0, -Math.PI / 2), () => m.lathe(0, 0, [[-0.35, 0.17], [-0.1, 0.14], [0.2, 0.17], [0.7, 0.13], [1.0, 0.17]], 8)); });
    m.with(mat4(1.9, 0.14, 0.5, 0.5), () => { pole(m, [0, 0.05, -1.7], [0.1, 0.2, 1.4], 0.13, 0.10, 7, { c: 0xa48b6e }); wood(m, FRAME); m.box(0, 0.1, -1.95, 0.62, 0.16, 0.62, { b: 0.03 }); iron(m); m.box(0.02, 0.13, -1.0, 0.3, 0.3, 0.09, LITE); }); wheel(m, mat4(1.7, 0.14, -1.7, 0.4, -Math.PI / 2 + 0.16), 0.62, { spokes: 8, w: 0.14, broken: 0.25 });
    rope(m, [[-0.5, 0.75, 0.2], [0.4, 0.3, 0.9], [1.2, 0.08, 1.5], [1.7, 0.06, 2.3], [1.2, 0.05, 2.8]], 0.03);
  });
  for (const [dx, dz, r] of [[-1.9, 2.6, 0.42], [-1.2, 2.9, 0.36], [-1.65, 2.75, 0.33, 1], [-2.5, 2.3, 0.34]]) boulder(st, x + dx, world.heightAt(x + dx, z + dz) + r * 0.72, z + dz, r);
}
function cartWreck(S, x, z, ry) {
  const { world, m } = S; S.circle(x, z, 1.7); m.with(ground(world, x, z, ry, { sink: 0.04 }), () => m.with(mat4(1.0, 1.22, 0, 0, 0.05, 1.78), () => cart(m, { tail: true })));
  const at = (dx, dz, fn, o) => m.with(ground(world, x + dx, z + dz, m.rng() * 6, o), fn); at(1.6, 1.4, () => sack(m, 0, -0.03, 0, 1)); at(2.3, 0.7, () => sack(m, 0, 0.18, 0, 0.95, { rz: 1.5 })); at(1.9, -0.9, () => crate(m, 0, -0.05, 0, 0.8, 0.62, 0.7, 0, { open: true })); at(-1.8, 1.8, () => barrel(m, 0, 0.3, 0, 0.9, { rz: Math.PI / 2 })); straw(m, x + 1.4, world.heightAt(x + 1.4, z + 0.3) + 0.05, z + 0.3, 1.1);
}
function waysideCross(S, x, z, ry) {
  const { world, st } = S; S.circle(x, z, 1.1); st.with(ground(world, x, z, ry, { align: 0.25, sink: 0.12 }), () => { let y = -0.5; for (const [w, h] of [[2.2, 0.85], [1.55, 0.3], [0.98, 0.34]]) { st.set(2, (st.rng() - 0.5) * 0.3, 0.1); st.box(0, y + h / 2, 0, w, h, w, { b: 0.06, j: 0.03, ry: (st.rng() - 0.5) * 0.05 }); y += h; }
    st.with(mat4(0, y - 0.04, 0, 0.03, -0.035, 0.05), () => { st.set(2, 0.15); st.box(0, 0.95, 0, 0.42, 1.95, 0.3, { b: 0.05, top: [0.74, 0.8] }); st.box(0, 2.32, 0, 0.3, 0.95, 0.24, { b: 0.045 }); st.set(2, 0.05); st.box(0, 2.3, 0, 1.18, 0.29, 0.22, { b: 0.045 }); st.set(2, -0.1); st.with(mat4(0, 2.3, 0, 0, Math.PI / 2), () => st.arcBox(0, 0, 0.33, 0.45, 0, TAU, -0.075, 0.075, 18, { bottom: true })); st.set(2, 0.25); st.box(0, 2.84, 0, 0.36, 0.13, 0.3, { b: 0.04 }); }); });
  const { m } = S; m.with(ground(world, x, z, ry, { align: 0.25, sink: 0.12 }), () => { m.rgb(0.5, 0.52, 0.3).set(L.THATCH, -0.1); m.with(mat4(0.02, 2.55, 0.13, 0, Math.PI / 2 - 0.1), () => m.lathe(0, 0, [[0, 0.21], [0.05, 0.25], [0.1, 0.21], [0.05, 0.16], [0, 0.21]], 9)); });
}
const milestone = (S, x, z, ry, s = 1) => { S.st.with(ground(S.world, x, z, ry, { align: 0.5, sink: 0.25 }), () => S.st.with(mat4(0, 0, 0, 0, -0.06, 0.08, s), () => { S.st.set(2, 0.12); S.st.box(0, 0.55, 0, 0.5, 1.1, 0.3, { b: 0.06, j: 0.02 }); S.st.box(0, 1.16, 0, 0.38, 0.2, 0.27, { b: 0.07 }); })); };
function graves(S, x, z) {
  const { world, m, st } = S; const row = [[-3.0, -0.3, 0.12, 0], [-1.3, 0.15, 0.02, 1], [0.35, -0.2, -0.08, 2], [2.0, 0.25, 0.1, 0]];
  for (const [dx, dz, ry, k] of row) { const X = x + dx, Z = z + dz; m.rgb(1, 0.95, 0.88).set(L.DIRT, -0.05 + dx * 0.03); heap(m, world, X, Z, 0.62, 1.25, 0.34, ry, { nu: 12, nv: 3, rough: 0.12 }); const hx = X - Math.sin(ry) * 1.35, hz = Z - Math.cos(ry) * 1.35, G = ground(world, hx, hz, ry, { align: 0.3, sink: 0.2 });
    if (k === 1) st.with(G, () => st.with(mat4(0, 0, 0, 0, -0.1, 0.05), () => { st.set(2, 0.05); st.box(0, 0.5, 0, 0.6, 1.05, 0.17, { b: 0.05, j: 0.02 }); st.box(0, 1.06, 0, 0.42, 0.2, 0.15, { b: 0.06 }); })); else m.with(G, () => m.with(mat4(0, 0, 0, 0, (m.rng() - 0.5) * 0.2, (m.rng() - 0.5) * 0.3), () => { wood(m, 0xa48b6e, -0.1); m.box(0, 0.65, 0, 0.11, 1.4, 0.09, { b: 0.02 }); m.box(0, 0.98, 0.02, 0.72, 0.11, 0.08, { b: 0.02 }); rope(m, [[-0.09, 0.9, 0.07], [0.09, 1.06, 0.08]], 0.03); if (k === 2) helmet(m, mat4(0, 1.36, 0, 0.3, 0.1, 0.15)); }));
    if (k === 0) m.with(ground(world, X + 0.1, Z + 0.2, 0.4 + ry, { align: 1 }), () => shield(m, mat4(0, 0.36, 0, 0, -Math.PI / 2 + 0.05), { c1: dx < 0 ? RED : 0x2d4f7c, s: 0.85 })); }
  const cx = x - 5.6, cz = z + 1.6; S.circle(cx, cz, 1.1); const y0 = world.heightAt(cx, cz); let n = 0; for (const [r, k, y] of [[0.95, 9, 0.12], [0.68, 7, 0.40], [0.42, 5, 0.68], [0.12, 2, 0.92]]) for (let i = 0; i < k; i++) { const a = (i / k) * TAU + n++ * 0.7, q = 0.38 + st.rng() * 0.16; st.set(2, (st.rng() - 0.5) * 0.7); st.box(cx + Math.cos(a) * r, y0 + y, cz + Math.sin(a) * r, q * 1.25, q * 0.8, q, { b: 0.07, j: 0.06, ry: st.rng() * 6, rz: (st.rng() - 0.5) * 0.3 }); }
  sword(m, mat4(cx, y0 + 2.05, cz, 0.5, Math.PI + 0.08), 1.15);
}

export function buildBattlefield(S) {
  const { world, m, st } = S, h = world.heightAt;
  cottage(S, 27, 92, -0.22); towerWreck(S, -23, 72, 0.3); catapultWreck(S, 16.5, 63, -0.5); cartWreck(S, 14, 117, 0.7); waysideCross(S, -7.6, 80, 0.15); milestone(S, 11.4, 100, -0.3); milestone(S, -13.6, 131, 0.4, 0.95); milestone(S, 10.4, 165, -0.2, 1.05); graves(S, -17, 104);
  fence(m, [[17.5, 85], [16.4, 97], [19.5, 103.5], [31, 104.5]], h, { broken: 0.35, c: 0xe6dccb }); fence(m, [[39, 88], [38, 98]], h, { broken: 0.5, c: 0xe6dccb }); fence(m, [[-13.5, 91], [-24, 89.5], [-33, 91.5]], h, { broken: 0.4, c: 0xd9cdb9 }); fence(m, [[15, 128], [17.5, 139], [28, 141]], h, { broken: 0.45, c: 0xe6dccb }); fence(m, [[-23, 136], [-24, 146]], h, { broken: 0.5, c: 0xd9cdb9 });
  for (const [x, z, ry, len, b] of [[-14.5, 63.5, 0.12, 5.2, 0.1], [-13.2, 53.5, 0.25, 4.2, 0.35], [14.4, 54.5, -0.2, 4.6, 0.2], [13.6, 77.5, -0.1, 4.6, 0.3], [-52.5, 73, 0.6, 4.6, 0.3], [55, 72, -0.6, 4.6, 0.25]]) { S.box(x, z, len / 2, 0.9, ry); m.with(ground(world, x, z, ry, { sink: 0.08 }), () => stakes(m, len, { broken: b })); }
  // shot that fell short, half buried in torn earth
  for (const [x, z, r] of [[-11, 71, 0.5], [9.5, 88, 0.42], [-31, 84, 0.46], [29.5, 74, 0.5], [-9.5, 59, 0.44], [10.8, 70.5, 0.38], [57, 82, 0.48], [-70, 96, 0.5]]) { m.rgb(0.62, 0.55, 0.48).set(L.DIRT, -0.2); heap(m, world, x, z + 0.35, 1.25, 1.45, 0.2, 0.3, { nu: 11, nv: 3, rough: 0.35 }); boulder(st, x, h(x, z) + r * 0.45, z, r); }
  // tattered colours of both sides
  for (const [x, z, ry, col, enemy, H, lx, lz] of [[-11.5, 68, 0.3, BLACK, true, 4.2, 0.1, 0.12], [12.2, 84, -0.4, RED, false, 3.9, -0.12, -0.18], [-32, 79.5, 0.6, BLACK, true, 4.4, 0.06, -0.2], [46.5, 64, -0.3, BLACK, true, 4.0, 0.12, 0.2], [-10.8, 112, 0.2, RED, false, 3.7, 0.16, 0.1], [21.5, 122, -0.6, BLACK, true, 4.1, -0.1, 0.2]]) m.with(mat4(x, h(x, z), z, ry, lx, lz), () => standard(m, mat4(), H, col, { enemy, w: 1.05, len: 2.1, tatter: 0.55, free: 0.6 }));
  for (const [x, z, ry] of [[-16.5, 56.5, 0.5], [18.5, 57.5, -0.7]]) m.with(ground(world, x, z, ry, { align: 1 }), () => ladder(m, [0, 0.08, -2.2], [0.2, 0.16, 2.1], 0.6, 0.45));
  // litter: rejection sampled, thickest in front of the walls and around the wrecks, never on a lane
  const HOT = [[-23, 74, 9], [16, 63, 8], [27, 93, 10], [-12, 60, 9], [12, 58, 9], [-16, 104, 7], [14, 115, 7], [-36, 62, 12], [36, 62, 12], [0, 110, 26], [-55, 84, 14], [56, 84, 14]], put = (clear) => { for (let t = 0; t < 40; t++) { const [cx, cz, R] = HOT[(m.rng() * HOT.length) | 0], a = m.rng() * TAU, r = R * Math.sqrt(m.rng()), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (laneDist(x, z) < clear || castleDist(x, z) < 6 || z < 47) continue; if (world.obstacles.some((o) => o.prop && Math.hypot(o.x - x, o.z - z) < (o.r || Math.max(o.hw, o.hd)) + 0.7)) continue; return [x, z]; } return null; };
  const flat = (x, z, dy = 0.03) => ground(world, x, z, m.rng() * 6, { align: 1, sink: -dy }), stuck = (x, z, tilt) => mat4(x, h(x, z) - 0.12, z, m.rng() * 6, tilt), C = [[RED, 0xd8b45a], [RED, 0xcfc4ae], [BLACK, 0x7a1f18], [BLACK, 0x5c5a60], [0x7a1f18, BLACK]];
  for (let i = 0; i < 13; i++) { const p = put(5.2); if (!p) continue; const [c1, c2] = C[(m.rng() * C.length) | 0], o = { c1, c2, round: m.rng() < 0.5, broken: m.rng() < 0.4, s: 0.95 }; if (i % 4 === 0) m.with(ground(world, ...p, m.rng() * 6, { align: 0.6 }), () => shield(m, mat4(0, 0.36, 0, 0, -0.35 - m.rng() * 0.3, (m.rng() - 0.5) * 0.7), o)); else m.with(flat(...p, 0.05), () => shield(m, mat4(0, 0.02, 0, 0, -Math.PI / 2 + (m.rng() - 0.5) * 0.2, 0), o)); }
  for (let i = 0; i < 30; i++) { const p = put(5); if (!p) continue; if (i % 3) spear(m, stuck(...p, 0.15 + m.rng() * 0.5), 1.5 + m.rng() * 1.0, { head: m.rng() < 0.2 }); else m.with(flat(...p, 0.06), () => spear(m, mat4(0, 0, -1.2, 0, Math.PI / 2), 2.4)); }
  for (let i = 0; i < 9; i++) { const p = put(5); if (p) m.with(flat(...p, 0.05), () => sword(m, mat4(0, 0, 0, 0, Math.PI / 2 - 0.02), 1)); } for (let i = 0; i < 10; i++) { const p = put(5); if (p) m.with(flat(...p, 0.05), () => helmet(m, mat4(0, 0.06, 0, 0, 0.7 + m.rng(), 0.4))); } for (let i = 0; i < 4; i++) { const p = put(5); if (p) m.with(flat(...p, 0.05), () => axe(m, mat4(0, 0, 0, 0, Math.PI / 2, 0.1), 0.95)); }
  // arrows stand in groups and lean away from the wall that shot them
  for (let i = 0; i < 28; i++) { const p = put(3.6); if (!p) continue; const n = 2 + ((m.rng() * 5) | 0); for (let k = 0; k < n; k++) { const x = p[0] + (m.rng() - 0.5) * 3.2, z = p[1] + (m.rng() - 0.5) * 3.2; if (laneDist(x, z) < 3) continue; arrow(m, mat4(x, h(x, z) - 0.14, z, Math.PI + (m.rng() - 0.5) * 0.7, 0.35 + m.rng() * 0.45), 0.95); } }
}
