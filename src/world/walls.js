import * as THREE from 'three';
import { PLATEAU_Y, WALL_SEGMENTS, HP } from '@core/config.js';
import { nextId } from '@core/utils.js';
import { MB, flatFace, courseY } from './build.js';
import { nearestJoint } from './masonry.js';
// ============================================================================
// CURTAIN WALLS — every segment is one mesh of closed chunks. Chunk borders follow the real joints of the masonry (toothed edges), and
// neighbouring segments interlock, so the intact wall is seamless and a broken one shows stepped courses and a rubble core.
// ============================================================================
const EDGE_SEED = {}; let es = 0;
export function buildWalls(scene, stone) {
  return WALL_SEGMENTS.map((def) => {
    const mb = new MB(def.index * 31 + 7, 9000), L = def.length, T = def.thickness, H = def.height, hz = T / 2, cols = 5, W = L / cols; if (EDGE_SEED[def.side + def.yaw.toFixed(3)] === undefined) EDGE_SEED[def.side + def.yaw.toFixed(3)] = (es += 3.37);
    const cx = Math.cos(def.yaw), sx = -Math.sin(def.yaw), uo = def.x * cx + def.z * sx + EDGE_SEED[def.side + def.yaw.toFixed(3)];   // continuous texture coordinate along the whole edge
    const X = (c) => -L / 2 + c * W, jx = (k, c) => nearestJoint(k, X(c) + uo) - uo, top = H - 0.28;
    const outer = flatFace(0, 0, hz - 0.02, 1, 0, uo), innerU = 4.7 - uo, inner = { p: (u, y, d) => [-(u - innerU), y, -hz + 0.02 - d], n: () => [0, 0, -1], t: () => [-1, 0, 0] };
    const underLedge = (y) => (y > H - 1.7 ? Math.min(0.75, (y - (H - 1.7)) * 0.62) : 0);
    // one course: closed box, faces textured, joints/ends in rubble
    const slab = (xa, xb, y0, y1, z0, z1, zb0 = z1, zb1 = z1) => {      // front face may slope from zb0 (bottom) to zb1 (top)
      mb.set(1); const oA = underLedge(y0), oB = underLedge(y1);
      mb.quad([xa, y0, zb0], [xb, y0, zb0], [xb, y1, zb1], [xa, y1, zb1], [[xa + uo, y0], [xb + uo, y0], [xb + uo, y1], [xa + uo, y1]], [oA, oA, oB, oB]);
      mb.quad([xb, y0, z0], [xa, y0, z0], [xa, y1, z0], [xb, y1, z0], [[-xb + innerU, y0], [-xa + innerU, y0], [-xa + innerU, y1], [-xb + innerU, y1]]);
      mb.set(3, 0, 0.12); mb.quad([xa, y0, z0], [xa, y0, zb0], [xa, y1, zb1], [xa, y1, z0], [[z0, y0], [zb0, y0], [zb1, y1], [z0, y1]]); mb.quad([xb, y0, zb0], [xb, y0, z0], [xb, y1, z0], [xb, y1, zb1], [[zb0, y0], [z0, y0], [z0, y1], [zb1, y1]]);
      mb.quad([xa, y1, zb1], [xb, y1, zb1], [xb, y1, z0], [xa, y1, z0], [[xa, zb1], [xb, zb1], [xb, z0], [xa, z0]]); mb.quad([xa, y0, z0], [xb, y0, z0], [xb, y0, zb0], [xa, y0, zb0], [[xa, z0], [xb, z0], [xb, zb0], [xa, zb0]]);
    };
    for (let c = 0; c < cols; c++) for (let r = 0; r < 4; r++) {
      mb.begin('body', r, c);
      for (let k = r * 4; k < r * 4 + 4; k++) { const xa = jx(k, c), xb = jx(k, c + 1), y0 = courseY(k), y1 = Math.min(courseY(k + 1), top); slab(xa, xb, y0, y1, -hz + 0.02, hz - 0.02); mb.set(1); if (k > 1) mb.masonry(outer, k, k + 1, xa + uo, xb + uo, 0.78, { y1: top, occ: underLedge, dmin: 0.012, dmax: 0.085 }); mb.masonry(inner, k, k + 1, -xb + innerU, -xa + innerU, 0.16, { y1: top, dmax: 0.06 }); }
      mb.end();
    }
    // battered foot, its crown course and the footing below ground
    const slope = (y) => 0.98 * Math.pow(Math.max(0, (1.72 - y) / 2.84), 1.15) + 0.06, foot = { p: (u, y, d) => [u - uo, y, hz + slope(y) + d], n: () => [0, 0.32, 0.95], t: () => [1, 0, 0] };
    for (let c = 0; c < cols; c++) {
      mb.begin('foundation', 0, c);
      for (let k = -2; k < 3; k++) { const xa = jx(k + 8, c), xb = jx(k + 8, c + 1), y0 = courseY(k), y1 = courseY(k + 1); slab(xa, xb, y0, y1, y1 <= 0.01 ? -hz - 0.1 : hz - 0.06, 0, hz + slope(y0), hz + slope(y1)); mb.set(1); if (k > -2) mb.masonry(foot, k, k + 1, xa + uo, xb + uo, 0.85, { dmin: 0.02, dmax: 0.10 }); }
      const xa = jx(10, c), xb = jx(10, c + 1), n = Math.max(1, Math.round((xb - xa) / 1.3)); for (let i = 0; i < n; i++) { mb.set(2, (mb.rng() - 0.4) * 0.5); const a = xa + ((xb - xa) * i) / n, b = xa + ((xb - xa) * (i + 1)) / n; mb.box((a + b) / 2, 1.80, hz + 0.03, b - a - 0.02, 0.20, 0.34, { b: 0.05, j: 0.02 }); }
      mb.end();
    }
    // wall walk: flagged slab on corbels
    for (let c = 0; c < cols; c++) {
      const xa = X(c), xb = X(c + 1), z0 = -hz - 0.24, z1 = hz + 0.24; mb.begin('walk', 4, c);
      mb.set(1); mb.quad([xa, H, z1], [xb, H, z1], [xb, H, z0], [xa, H, z0], [[xa + uo, 1.1 - z1], [xb + uo, 1.1 - z1], [xb + uo, 1.1 - z0], [xa + uo, 1.1 - z0]]); mb.set(3); mb.quad([xa, top, z0], [xb, top, z0], [xb, top, z1], [xa, top, z1]); mb.quad([xa, top, z0], [xa, top, z1], [xa, H, z1], [xa, H, z0]); mb.quad([xb, top, z1], [xb, top, z0], [xb, H, z0], [xb, H, z1]);
      mb.set(2, -0.1, 0.1); mb.quad([xb, top, z0], [xa, top, z0], [xa, H, z0], [xb, H, z0]); mb.quad([xa, top, z1], [xb, top, z1], [xb, H, z1], [xa, H, z1]);
      const nt = 2; for (let i = 0; i < nt; i++) { const a = xa + (W * i) / nt, b = xa + (W * (i + 1)) / nt; mb.set(2, (mb.rng() - 0.3) * 0.5); mb.box((a + b) / 2, H - 0.10, hz + 0.24, W / nt - 0.015, 0.24, 0.17, { b: 0.045 }); mb.set(2, (mb.rng() - 0.5) * 0.5); mb.box((a + b) / 2, H + 0.02, -hz - 0.17, W / nt - 0.02, 0.26, 0.24, { b: 0.05, j: 0.03 }); }
      const nc = Math.round(W / 0.72); for (let i = 0; i < nc; i++) { const x = xa + (W * (i + 0.5)) / nc; mb.set(2, (mb.rng() - 0.5) * 0.4, 0.28); mb.box(x, top - 0.13, hz + 0.13, 0.27, 0.26, 0.32, { lite: true }); mb.box(x, top - 0.36, hz + 0.05, 0.25, 0.24, 0.20, { lite: true }); }
      if (c % 2 === 1) { mb.set(2, -0.1, 0.35); mb.box(xa, top - 0.17, -hz - 0.10, 0.3, 0.34, 0.28, { b: 0.06 }); }
      mb.end();
    }
    // parapet and merlons
    const pz0 = hz - 0.30, pz1 = hz + 0.24, sill = 0.80, my = H + sill, mh = 1.06, V = -0.18, pu = uo + 2.2, bk = 5.3 - uo;
    const po = flatFace(0, 0, pz1 - 0.02, 1, 0, pu), pi = { p: (u, y, d) => [-(u - bk), y, pz0 + 0.02 - d], n: () => [0, 0, -1], t: () => [-1, 0, 0] };
    const wallBox = (xa, xb, y0, y1, vo, k) => { mb.set(1); mb.quad([xa, y0, pz1 - 0.02], [xb, y0, pz1 - 0.02], [xb, y1, pz1 - 0.02], [xa, y1, pz1 - 0.02], [[xa + pu, y0 + vo], [xb + pu, y0 + vo], [xb + pu, y1 + vo], [xa + pu, y1 + vo]]); mb.quad([xb, y0, pz0 + 0.02], [xa, y0, pz0 + 0.02], [xa, y1, pz0 + 0.02], [xb, y1, pz0 + 0.02], [[-xb + bk, y0 + vo], [-xa + bk, y0 + vo], [-xa + bk, y1 + vo], [-xb + bk, y1 + vo]]);
      mb.quad([xa, y0, pz0 + 0.02], [xa, y0, pz1 - 0.02], [xa, y1, pz1 - 0.02], [xa, y1, pz0 + 0.02], [[pz0, y0 + vo], [pz1, y0 + vo], [pz1, y1 + vo], [pz0, y1 + vo]]); mb.quad([xb, y0, pz1 - 0.02], [xb, y0, pz0 + 0.02], [xb, y1, pz0 + 0.02], [xb, y1, pz1 - 0.02], [[pz1, y0 + vo], [pz0, y0 + vo], [pz0, y1 + vo], [pz1, y1 + vo]]);
      mb.set(3); mb.quad([xa, y1, pz1], [xb, y1, pz1], [xb, y1, pz0], [xa, y1, pz0]); mb.quad([xa, y0, pz0], [xb, y0, pz0], [xb, y0, pz1], [xa, y0, pz1]);
      mb.set(1); mb.masonry(po, k, k + 2, xa + pu, xb + pu, 0.8, { vo, y1, dmin: 0.01, dmax: 0.05 }); mb.masonry(pi, k, k + 2, -xb + bk, -xa + bk, 0.55, { vo, y1, dmin: 0.01, dmax: 0.04 }); };
    for (let c = 0; c < cols; c++) { const xa = X(c), xb = X(c + 1), m = (xa + xb) / 2, mw = W * 0.60; mb.begin('parapet', 5, c); wallBox(xa, xb, H, my - 0.14, 0, 16);
      mb.set(2, 0.1); mb.box(xa + W * 0.0 + (m - mw / 2 - xa) / 2, my - 0.07, (pz0 + pz1) / 2, m - mw / 2 - xa + 0.02, 0.16, pz1 - pz0 + 0.10, { b: 0.04 }); mb.box((m + mw / 2 + xb) / 2, my - 0.07, (pz0 + pz1) / 2, xb - m - mw / 2 + 0.02, 0.16, pz1 - pz0 + 0.10, { b: 0.04 }); mb.set(2, 0); mb.box(m, my - 0.07, (pz0 + pz1) / 2, mw, 0.15, pz1 - pz0 + 0.01, { b: 0.02 }); mb.end();
      mb.begin('merlon', 6, c); const slit = (c + def.index) % 2 === 0, y1 = my + mh * (0.985 + mb.rng() * 0.03); if (slit) { wallBox(m - mw / 2, m - 0.065, my, y1, V, 17); wallBox(m + 0.065, m + mw / 2, my, y1, V, 17); mb.set(2, 0.2); mb.box(m - 0.13, my + 0.5, pz1 + 0.0, 0.13, 0.95, 0.07, { b: 0.02 }); mb.box(m + 0.13, my + 0.5, pz1 + 0.0, 0.13, 0.95, 0.07, { b: 0.02 }); } else wallBox(m - mw / 2, m + mw / 2, my, y1, V, 17);
      mb.set(2, 0.15 + (mb.rng() - 0.5) * 0.4); mb.box(m, y1 + 0.08, (pz0 + pz1) / 2, mw + 0.14, 0.17, pz1 - pz0 + 0.18, { b: 0.055, top: [0.97, 0.80], j: 0.02 }); mb.end(); }
    const g = mb.build({ chunk: true }), mesh = new THREE.Mesh(g, stone); mesh.name = def.id; mesh.position.set(def.x, PLATEAU_Y, def.z); mesh.rotation.y = def.yaw; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    return { id: def.id, uid: nextId(), kind: 'wall', team: 'defender', type: 'wall', def, index: def.index, position: new THREE.Vector3(def.x, PLATEAU_Y, def.z), radius: def.length / 2, height: def.height, hp: HP.wall, maxHp: HP.wall, armor: 0, alive: true, stage: 0, breached: false, mesh, chunks: mb.chunks };
  });
}
