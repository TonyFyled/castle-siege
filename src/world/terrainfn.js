import { PLATEAU_Y, CORNERS, LANES, ROAD, WORLD, WALL_SEGMENTS } from '@core/config.js';
import { fbm2, noise2, ridged2, smoothstep, clamp, lerp, distToPolyline, pointInPoly } from '@core/utils.js';
// ============================================================================
// GROUND — deterministic height function sampled ONCE onto a non-uniform tensor grid (1.25 m cells at the castle, 150 m at the horizon).
// heightAt() interpolates that grid with the same triangle split as the render mesh, so nothing ever floats or sinks.
// ============================================================================
export const CX = 0, CZ = 15, UNIT = 1.25;
const half = []; { const add = (to, st) => { let v = half.length ? half[half.length - 1] : 0; while (v < to - 1e-6) { v += st; half.push(v); } }; add(80, 1.25); add(160, 2.5); add(240, 5); add(400, 10); add(600, 25); add(1000, 50); add(2650, 150); }
export const EXT = half[half.length - 1], LINES = [...half.slice().reverse().map((v) => -v), 0, ...half], NL = LINES.length;
const LUT = new Int16Array(Math.round((EXT * 2) / UNIT) + 2); { let i = 0; for (let k = 0; k < LUT.length; k++) { const v = -EXT + (k + 0.5) * UNIT; while (i < NL - 2 && LINES[i + 1] <= v) i++; LUT[k] = i; } }
const H = new Float32Array(NL * NL);

function smoothPath(pts, step = 3) {     // Catmull-Rom resample
  const out = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)], L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(1, Math.round(L / step)); for (let k = 0; k < n; k++) { const t = k / n, a = t * t, b = a * t, f = (q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * a + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * b); out.push([f(0), f(1)]); } } out.push(pts[pts.length - 1]); return out;
}
export const ROAD_S = smoothPath(ROAD, 4), RIVER_S = smoothPath(WORLD.river, 8), LANES_S = Object.fromEntries(Object.entries(LANES).map(([k, l]) => [k, smoothPath(l.points, 5)]));
const _d = { d: 0, t: 0, seg: 0 };
export const riverDist = (x, z) => distToPolyline(x, z, RIVER_S, _d).d;
export function laneDist(x, z) { let m = 1e9; for (const k in LANES_S) { const d = distToPolyline(x, z, LANES_S[k], _d).d; if (d < m) m = d; } return m; }
export const isInsideCastle = (x, z) => pointInPoly(x, z, CORNERS);
export function castleDist(x, z) { let m = 1e9; for (let i = 0, j = CORNERS.length - 1; i < CORNERS.length; j = i++) { const a = CORNERS[j], b = CORNERS[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t); if (d < m) m = d; } return isInsideCastle(x, z) ? -m : m; }
// signed lateral offset and distance along the road
export function roadCoord(x, z, out) { const q = distToPolyline(x, z, ROAD_S, _d), i = q.seg, a = ROAD_S[i], b = ROAD_S[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; const s = (x - a[0]) * -dz + (z - a[1]) * dx; out[0] = (s < 0 ? -1 : 1) * q.d; out[1] = i * 4 + ((x - a[0]) * dx + (z - a[1]) * dz) / L; return out; }
// 1 where the hill falls away as crags (behind the castle and on the back flanks), 0 where attackers walk
export function cliffMask(x, z, d, ld) { const n = (fbm2(x * 0.045 + 9, z * 0.045 + 3, 3) - 0.5) * 26; let m = 1 - smoothstep(-22, 6, z + n); m = Math.max(m, 0.5 * (1 - smoothstep(4, 26, z + n * 0.6)) * smoothstep(0, 1, Math.abs(x) / 60)); m *= smoothstep(9, 24, ld); return m; }

// ridge value -> height: shoulders stay, single-vertex needles are pressed down into broad summits
const massif = (r) => { const q = Math.pow(r, 1.7); return q < 0.42 ? q : 0.42 + (q - 0.42) / (1 + 1.6 * (q - 0.42)); };
function rawHeight(x, z) {
  const r = Math.hypot(x, z - 10), rd = riverDist(x, z);
  // rolling country, calmer over the battlefield
  const calm = smoothstep(150, 330, r); let y = (fbm2(x * 0.0105 + 3.1, z * 0.0105 - 1.7, 4) - 0.46) * lerp(9, 34, calm) + (fbm2(x * 0.05, z * 0.05, 3) - 0.5) * 1.8; y = Math.max(y, -1.9 + 0.35 * y * (y < 0 ? 0.25 : 0));
  if (r > 260) { const f = smoothstep(260, 900, r); y += f * (18 + 70 * fbm2(x * 0.0031 + 11, z * 0.0031 + 5, 4) * f); }
  if (r > 700) { const f = smoothstep(750, 1900, r), a = Math.atan2(x, z); const band = 0.55 + 0.45 * Math.sin(a * 2.3 + 1.2) * Math.sin(a * 1.1 + 0.4); y += f * band * (90 + 520 * massif(ridged2(x * 0.00125 + 2.3, z * 0.00125 + 7.7, 5))); }
  if (r < 330) {
    const ld = laneDist(x, z), d = castleDist(x, z);
    if (ld < 30) { const s = (fbm2(x * 0.0105 + 3.1, z * 0.0105 - 1.7, 2) - 0.46) * 8; y = lerp(Math.max(-1.6, s) + (noise2(x * 0.22, z * 0.22) - 0.5) * 0.35, y, smoothstep(7, 28, ld)); }
    const flat = 9.2; if (d < 110) {
      const walk = 1 - smoothstep(flat, 74, d), c = cliffMask(x, z, d, ld); let k = walk;
      if (c > 0.001) { const w = (fbm2(x * 0.07 + 40, z * 0.07 + 13, 4) - 0.5) * 15, e = d + w * smoothstep(flat, flat + 8, d); const s1 = 1 - smoothstep(flat + 1, flat + 9, e), s2 = 1 - smoothstep(flat + 13, flat + 24, e), s3 = 1 - smoothstep(flat + 28, flat + 58, e); k = lerp(walk, d < flat ? 1 : s1 * 0.46 + s2 * 0.34 + s3 * 0.20, c); y += c * (ridged2(x * 0.09, z * 0.09, 4) - 0.45) * 4.4 * smoothstep(flat, flat + 7, d) * (1 - smoothstep(40, 72, d)); }
      const bump = (fbm2(x * 0.09 + 7, z * 0.09, 3) - 0.5) * 1.5 * smoothstep(flat, flat + 12, d) * (1 - walk) * smoothstep(3, 14, ld); y = lerp(y, PLATEAU_Y, k) + bump; if (d < flat) y = PLATEAU_Y;
    }
  }
  const end = 1 - smoothstep(300, 345, Math.abs(z)); if (rd < 80 && end > 0) { const valley = 1 - smoothstep(16, 74, rd); let t = lerp(y, -2.1 + (noise2(x * 0.12, z * 0.12) - 0.5) * 0.9, valley * 0.95); t = lerp(t, -7.2, 1 - smoothstep(7.5, 16.5, rd + (noise2(x * 0.1 + 5, z * 0.1) - 0.5) * 4)); y = lerp(y, t, end); }
  return y;
}
let ready = false;
export function initHeights() { if (ready) return; ready = true; for (let j = 0; j < NL; j++) for (let i = 0; i < NL; i++) H[i + j * NL] = rawHeight(LINES[i] + CX, LINES[j] + CZ); }
export const gridHeight = (i, j) => H[i + j * NL];
export function heightAt(x, z) {
  x -= CX; z -= CZ; const L = EXT - 0.01; if (x < -L) x = -L; else if (x > L) x = L; if (z < -L) z = -L; else if (z > L) z = L;
  const i = LUT[((x + EXT) / UNIT) | 0], j = LUT[((z + EXT) / UNIT) | 0], x0 = LINES[i], z0 = LINES[j], fx = (x - x0) / (LINES[i + 1] - x0), fz = (z - z0) / (LINES[j + 1] - z0), o = i + j * NL, b = H[o + 1], c = H[o + NL];
  if (fx + fz < 1) { const a = H[o]; return a + fx * (b - a) + fz * (c - a); } const d = H[o + NL + 1]; return d + (1 - fx) * (c - d) + (1 - fz) * (b - d);
}
export function normalAt(x, z, o) { const e = 0.8; return o.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); }
export function raycastGround(ray, out) {
  const o = ray.origin, d = ray.direction; let t = 0, pt = 0; if (d.y > 0.25 && o.y > 80) return null;
  for (let i = 0; i < 500; i++) { const h = o.y + d.y * t - heightAt(o.x + d.x * t, o.z + d.z * t); if (h < 0) { let a = pt, b = t; for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (o.y + d.y * m - heightAt(o.x + d.x * m, o.z + d.z * m) < 0) b = m; else a = m; } const x = o.x + d.x * b, z = o.z + d.z * b; return out.set(x, heightAt(x, z), z); } pt = t; t += Math.max(0.12, h * 0.4); if (t > 2400) return null; }
  return null;
}
// ---------------------------------------------------------------- painted masks (terrain vertices, vegetation)
// woods: broad masses with ragged edges and open glades; GROVES are hand placed stands that frame the castle
const GROVES = [[-75, 65, 17], [-99, 18, 13], [82, -26, 17], [96, 4, 12], [33, 125, 11], [-35, 130, 10], [76, 72, 12], [-64, -52, 16], [58, -66, 15], [-118, 96, 14], [118, 104, 14]];
const woodNoise = (x, z) => fbm2(x * 0.0135 + 5.3, z * 0.0135 + 1.9, 4) - Math.max(0, fbm2(x * 0.041 + 60, z * 0.041 + 22, 2) - 0.60) * 0.8;
export function forestDensity(x, z, ld = laneDist(x, z), d = castleDist(x, z), rd = riverDist(x, z)) {
  if (ld < 11 || d < 17 || rd < 19) return 0; let g = 0; const e = (fbm2(x * 0.09 + 3, z * 0.09 + 8, 2) - 0.5) * 9; for (const [gx, gz, gr] of GROVES) { const q = Math.hypot(x - gx, z - gz) + e; if (q < gr) g = Math.max(g, smoothstep(gr, gr * 0.62, q)); } g *= smoothstep(11, 15, ld);
  if (ld < 20 || d < 34) return g; const n = woodNoise(x, z), back = smoothstep(-10, -60, z) * 0.05, front = Math.abs(x) < 80 && z > 0 && z < 150 ? -0.30 : 0;
  return Math.max(g, smoothstep(0.495, 0.545, n + back + front + smoothstep(120, 260, Math.hypot(x, z)) * 0.03) * smoothstep(20, 28, ld) * smoothstep(34, 46, d) * smoothstep(19, 27, rd));
}
const _rc = [0, 0], ASSEMBLY = [[0, 54, 13], [-26, 51, 10], [26, 51, 10], [-64, 17, 9], [64, 17, 9], [2, 92, 14]];
export function masks(x, z, m) {          // m = [road, mud, court, cobble, forest, trampled, lateral, along]
  const rc = roadCoord(x, z, _rc), lat = rc[0], al = Math.abs(lat), d = castleDist(x, z), ld = laneDist(x, z), n = fbm2(x * 0.06 + 31, z * 0.06 + 17, 3), inside = d < 1.6;
  m[0] = inside ? 0 : 1 - smoothstep(2.3, 4.6, al + (n - 0.5) * 2.2); m[6] = clamp(lat, -14, 14); m[7] = rc[1];
  let battle = 0; for (const [ax, az, ar] of ASSEMBLY) battle = Math.max(battle, Math.exp(-(((x - ax) / ar) ** 2) - (((z - az) / (ar * 0.8)) ** 2))); const foot = Math.exp(-((Math.max(0, d - 6) / 9) ** 2)) * smoothstep(12, 34, z);
  m[1] = inside ? 0 : clamp(smoothstep(0.50, 0.66, n + battle * 0.22 - 0.05) * (0.18 * foot + battle * 1.15) + (1 - smoothstep(2.5, 7, ld)) * 0.40 * smoothstep(0.42, 0.62, n) * (1 - smoothstep(130, 180, z)));
  m[5] = inside ? 0 : clamp((1 - smoothstep(3, 11, ld + (n - 0.5) * 6)) * 0.62 + foot * 0.42 + battle * 0.55 * smoothstep(0.4, 0.6, n));
  m[4] = r2(x, z) < 330 * 330 ? forestDensity(x, z, ld, d) : smoothstep(0.465, 0.515, woodNoise(x, z));
  const kd = Math.max(Math.abs(x) - 10, Math.abs(z + 13) - 10.5), plaza = 1 - smoothstep(1, 7, kd + (n - 0.5) * 5), way = Math.abs(x + (n - 0.5) * 2) < 4.2 && z > -4 && z < 44 ? 1 - smoothstep(2.6, 4.4, Math.abs(x)) : 0;
  m[3] = Math.max(inside ? Math.max(plaza, way) : 0, way * smoothstep(48, 40, z) * (z > 28 ? 1 : 0)); m[2] = inside ? clamp(0.45 + (n - 0.42) * 2.2 + smoothstep(-9, -2, d) * -0.25) : 0; return m;
}
const r2 = (x, z) => x * x + z * z;
export { WALL_SEGMENTS };
