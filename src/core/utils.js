export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const TAU = Math.PI * 2;
export function angleLerp(a, b, t) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * t; }
export function angleDelta(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t) => t * t * t;
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

// deterministic RNG (mulberry32)
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  const r = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * r());
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}
export const rand = (lo = 0, hi = 1) => lo + (hi - lo) * Math.random();

// CPU value-noise / fbm (deterministic)
function h2(ix, iz) { let h = (ix * 374761393 + iz * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = h2(ix, iz), b = h2(ix + 1, iz), c = h2(ix, iz + 1), d = h2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm2(x, z, oct = 5, lac = 2.03, gain = 0.5) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x, z); n += a; x = x * lac + 17.3; z = z * lac - 9.1; a *= gain; } return s / n; }
export function ridged2(x, z, oct = 5) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(noise2(x, z) * 2 - 1); s += a * v * v; n += a; x = x * 2.07 + 5.1; z = z * 2.07 + 13.7; a *= 0.5; } return s / n; }

// distance from point to polyline [[x,z],...]; returns {d, t(0..1 along), seg}
const _pl = { d: 0, t: 0, seg: 0 };
export function distToPolyline(x, z, pts, out = _pl) {
  let best = 1e9, bt = 0, bs = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0] - ax, bz = pts[i + 1][1] - az;
    const L = bx * bx + bz * bz; let t = ((x - ax) * bx + (z - az) * bz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - ax - bx * t, dz = z - az - bz * t, d = dx * dx + dz * dz;
    if (d < best) { best = d; bt = (i + t) / (pts.length - 1); bs = i; }
  }
  out.d = Math.sqrt(best); out.t = bt; out.seg = bs; return out;
}
export function pointInPoly(x, z, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; }

// Uniform-grid spatial hash for entities with .position. Rebuild each fixed step.
export class SpatialGrid {
  constructor(size = 400, cell = 6) { this.cell = cell; this.half = size / 2; this.n = Math.ceil(size / cell); this.cells = Array.from({ length: this.n * this.n }, () => []); this.used = []; }
  _i(v) { const i = Math.floor((v + this.half) / this.cell); return i < 0 ? 0 : i >= this.n ? this.n - 1 : i; }
  clear() { for (const c of this.used) c.length = 0; this.used.length = 0; }
  insert(e) { const c = this.cells[this._i(e.position.x) + this._i(e.position.z) * this.n]; if (!c.length) this.used.push(c); c.push(e); }
  // calls fn(entity, distSq); return true from fn to stop
  query(x, z, r, fn) {
    const x0 = this._i(x - r), x1 = this._i(x + r), z0 = this._i(z - r), z1 = this._i(z + r), r2 = r * r;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const c = this.cells[i + j * this.n]; for (let k = 0; k < c.length; k++) { const e = c[k], dx = e.position.x - x, dz = e.position.z - z, d = dx * dx + dz * dz; if (d <= r2 && fn(e, d)) return; } }
  }
}
export class Pool { constructor(make) { this.make = make; this.free = []; } get() { return this.free.pop() || this.make(); } put(o) { this.free.push(o); } }
let _id = 1; export const nextId = () => _id++;
