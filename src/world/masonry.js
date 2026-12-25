import { makeRng } from '@core/utils.js';
// ============================================================================
// MASONRY LAYOUT — one deterministic pattern of coursed blocks shared by the texture bake AND by the geometry builders, so carved
// (extruded) stones, broken wall edges and painted joints always coincide.
// Tile: TILE_W x TILE_H metres. Course boundaries repeat every TILE_H starting at the plateau level.
// ============================================================================
export const TILE_W = 9, TILE_H = 4.5;
const CH = [0.62, 0.50, 0.58, 0.54, 0.66, 0.48, 0.56, 0.56];
export const COURSES = CH.length;
export const COURSE_Y = CH.reduce((a, h) => (a.push(a[a.length - 1] + h), a), [0]);   // 0 .. 4.5
COURSE_Y[COURSES] = TILE_H;

// ROWS[c] = sorted blocks {x0,x1,split,r}; x0 in [0,TILE_W), x1 may exceed TILE_W (wraps)
export const ROWS = [];
{
  const rng = makeRng(90210); let prev = [];
  for (let c = 0; c < COURSES; c++) {
    const h = CH[c]; let best = null, bestScore = -1e9;
    for (let attempt = 0; attempt < 60; attempt++) {
      const n = 9 + Math.floor(rng() * 4), w = []; let sum = 0;
      for (let i = 0; i < n; i++) { const v = 0.5 + rng() * rng() * 1.1 + (rng() < 0.2 ? 0.35 : 0); w.push(v); sum += v; }
      const k = TILE_W / sum, off = rng() * TILE_W, joints = []; let x = off;
      for (let i = 0; i < n; i++) { joints.push(x % TILE_W); x += w[i] * k; }
      let score = 0;
      for (const j of joints) for (const p of prev) { let d = Math.abs(j - p); d = Math.min(d, TILE_W - d); if (d < 0.17) score -= (0.17 - d) * 20; }
      for (const v of w) { const L = v * k; if (L < h * 0.85) score -= 1.2; if (L > 1.55) score -= 1; }
      if (c === COURSES - 1) for (const j of joints) for (const b of ROWS[0]) { let d = Math.abs(j - b.x0); d = Math.min(d, TILE_W - d); if (d < 0.15) score -= 2; }
      if (score > bestScore) { bestScore = score; best = joints; }
    }
    best.sort((a, b) => a - b); prev = best;
    ROWS.push(best.map((x0, i) => { const x1 = i + 1 < best.length ? best[i + 1] : best[0] + TILE_W; return { x0, x1, split: h > 0.55 && rng() < 0.09 ? 0.42 + rng() * 0.16 : 0, r: rng() }; }));
  }
}
export const MAX_BLOCKS = 16;
// rows packed for the bake shader: RGBA = x0, x1, split, rnd ; count per row in the uniform
export function rowsData() {
  const d = new Float32Array(MAX_BLOCKS * COURSES * 4).fill(-99);
  ROWS.forEach((r, c) => r.forEach((b, i) => { const o = (c * MAX_BLOCKS + i) * 4; d[o] = b.x0; d[o + 1] = b.x1; d[o + 2] = b.split; d[o + 3] = b.r; }));
  return d;
}
// biggest block: its interior is used as joint-free "dressed stone"
export const TRIM = (() => { let best = null; ROWS.forEach((r, c) => r.forEach((b) => { if (b.split || b.x1 > TILE_W) return; const w = b.x1 - b.x0, a = w * CH[c]; if (!best || a > best.a) best = { a, cx: (b.x0 + b.x1) / 2, cy: (COURSE_Y[c] + COURSE_Y[c + 1]) / 2, hw: w / 2 - 0.11, hh: CH[c] / 2 - 0.10 }; })); return best; })();

// course index range helpers (global course k: y = floor(k/8)*4.5 + COURSE_Y[k%8])
export const courseY = (k) => Math.floor(k / COURSES) * TILE_H + COURSE_Y[((k % COURSES) + COURSES) % COURSES];
// iterate blocks of global course k overlapping [u0,u1] (u in metres along the face): cb(ua, ub, y0, y1, rnd)
export function forBlocks(k, u0, u1, cb) {
  const c = ((k % COURSES) + COURSES) % COURSES, row = ROWS[c], y0 = courseY(k), y1 = courseY(k + 1);
  const t0 = Math.floor(u0 / TILE_W) - 1, t1 = Math.floor(u1 / TILE_W);
  for (let t = t0; t <= t1; t++) for (const b of row) {
    const a = b.x0 + t * TILE_W, e = b.x1 + t * TILE_W; if (e <= u0 + 1e-4 || a >= u1 - 1e-4) continue;
    if (b.split) { const ym = y0 + (y1 - y0) * b.split; cb(a, e, y0, ym, b.r); cb(a, e, ym, y1, (b.r * 7.31) % 1); } else cb(a, e, y0, y1, b.r);
  }
}
// joint of course k nearest to u
export function nearestJoint(k, u) {
  const row = ROWS[((k % COURSES) + COURSES) % COURSES]; let best = u, bd = 1e9; const t = Math.floor(u / TILE_W);
  for (let i = t - 1; i <= t + 1; i++) for (const b of row) { const x = b.x0 + i * TILE_W, d = Math.abs(x - u); if (d < bd) { bd = d; best = x; } }
  return best;
}
