import { GATE, KEEP, LANES, WALL_SEGMENTS, PLATEAU_Y, WORLD } from '@core/config.js';
import { EV } from '@core/events.js';
// ============================================================================
// NAVIGATION — 1.5 m grid with cost flow fields (Dial's bucket Dijkstra).
// Cells: SOLID never walkable · player towers are walkable "through" at a high price: when a path crosses one, the unit first tears it down.
// Fields are cached per goal, rebuilt lazily after the world changed, at most one per simulation step.
// ============================================================================
export const CELL = 1.5; const X0 = -180, Z0 = -78, NX = 240, NZ = 184, N = NX * NZ, INF = 1e9, PAD = 0.42;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [10, 10, 10, 10, 14, 14, 14, 14], DI = DX.map((x, i) => x + DZ[i] * NX), BUCKETS = 512;

export class Nav {
  constructor(game) {
    this.game = game; this.solid = new Uint8Array(N); this.base = new Uint8Array(N); this.cost = new Uint8Array(N); this.clear = new Uint8Array(N); this.owner = new Int16Array(N).fill(-1); this.fields = new Map(); this.version = 0; this.dirty = true; this.wait = 0; this.budget = 1; this.structs = []; this.buckets = Array.from({ length: BUCKETS }, () => []); this.steep = new Uint8Array(N); this._way = { x: 0, z: 0, block: null, ok: false };
    this.rects = []; this.inited = false;
  }
  init() {
    const W = this.game.world, H = new Float32Array(N); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[i + j * NX] = W.heightAt(this.cx(i), this.cz(j));
    for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const c = i + j * NX, g = Math.hypot(H[c + 1] - H[c - 1], H[c + NX] - H[c - NX]) / (2 * CELL); this.steep[c] = g > 1.15 ? 60 : g > 0.75 ? 16 : g > 0.5 ? 5 : g > 0.33 ? 1 : 0; if (H[c] < WORLD.waterLevel + 0.25) this.base[c] = 1; }
    for (let j = 0; j < NZ; j++) this.base[j * NX] = this.base[NX - 1 + j * NX] = 1; for (let i = 0; i < NX; i++) this.base[i] = this.base[i + (NZ - 1) * NX] = 1;
    // static castle: towers, keep, stair blocks, gatehouse flanks, whatever else the world declares
    this.shapes = []; for (const o of W.obstacles) this.shapes.push(o.type === 'circle' ? { x: o.x, z: o.z, r: o.r } : { x: o.x, z: o.z, hw: o.hw, hd: o.hd, c: Math.cos(o.yaw || 0), s: Math.sin(o.yaw || 0) });
    const gz = (GATE.passageZ0 + GATE.passageZ1) / 2, gd = (GATE.passageZ1 - GATE.passageZ0) / 2, gw = (GATE.towerOffsetX - GATE.halfWidth) / 2; for (const s of [1, -1]) this.shapes.push({ x: s * (GATE.halfWidth + gw), z: gz, hw: gw, hd: gd, c: 1, s: 0 });
    for (const s of this.shapes) this.stamp(s, PAD, (c) => { this.base[c] = 1; }); this.inited = true; this.rebuild();
  }
  cx(i) { return X0 + (i + 0.5) * CELL; } cz(j) { return Z0 + (j + 0.5) * CELL; }
  cell(x, z) { let i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL); i = i < 0 ? 0 : i >= NX ? NX - 1 : i; j = j < 0 ? 0 : j >= NZ ? NZ - 1 : j; return i + j * NX; }
  stamp(s, pad, fn) { const R = (s.r !== undefined ? s.r : Math.hypot(s.hw, s.hd)) + pad + CELL, i0 = Math.max(0, Math.floor((s.x - R - X0) / CELL)), i1 = Math.min(NX - 1, Math.floor((s.x + R - X0) / CELL)), j0 = Math.max(0, Math.floor((s.z - R - Z0) / CELL)), j1 = Math.min(NZ - 1, Math.floor((s.z + R - Z0) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (inside(s, this.cx(i), this.cz(j), pad)) fn(i + j * NX); }
  // wall segment i as local rectangle(s): solid box, or the two stumps beside a breach
  wallShapes(w, out) {
    const d = w.def, c = Math.cos(d.yaw), s = Math.sin(d.yaw), hd = d.thickness / 2, L = d.length / 2; if (!w.breached) { out.push({ x: d.x, z: d.z, hw: L, hd, c, s, wall: w }); return; }
    const g = Math.min(L - 0.4, Math.max(2.1, w.gapHalf || L * 0.6)), hw = (L - g) / 2; for (const k of [1, -1]) { const lx = k * (g + hw); out.push({ x: d.x + lx * c, z: d.z - lx * s, hw, hd, c, s, wall: w }); }
  }
  rebuild() {
    this.dirty = false; this.version++; const W = this.game.world, S = this.solid; S.set(this.base); this.cost.set(this.steep); this.owner.fill(-1); this.dyn = [];
    for (const w of W.walls) this.wallShapes(w, this.dyn); if (!W.gate.breached) this.dyn.push({ x: 0, z: GATE.passageZ1 - 1.4, hw: GATE.halfWidth, hd: 1.2, c: 1, s: 0, gate: true });
    for (const s of this.dyn) this.stamp(s, PAD, (c) => { S[c] = 1; }); for (const w of W.walls) if (w.breached) this.stamp({ x: w.def.x, z: w.def.z, hw: 2, hd: 2.6, c: Math.cos(w.def.yaw), s: Math.sin(w.def.yaw) }, 0, (c) => { this.cost[c] = Math.max(this.cost[c], 1); });
    this.structs.length = 0; const D = this.game.defense ? this.game.defense.structures : []; for (const s of D) { if (!s.alive) continue; const k = this.structs.length; this.structs.push(s); if (s.kind === 'trap') this.stamp({ x: s.position.x, z: s.position.z, r: s.radius }, 0, (c) => { this.cost[c] = Math.min(250, this.cost[c] + 5); }); else this.stamp({ x: s.position.x, z: s.position.z, r: s.radius * 0.92 }, 0.35, (c) => { this.owner[c] = k; this.cost[c] = Math.min(250, this.cost[c] + 9); }); }
    // coarse clearance (cells to the nearest solid, capped) for wide units
    const C = this.clear; for (let c = 0; c < N; c++) C[c] = S[c] ? 0 : 9; for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const c = i + j * NX; C[c] = Math.min(C[c], C[c - 1] + 1, C[c - NX] + 1, C[c - NX - 1] + 1, C[c - NX + 1] + 1); } for (let j = NZ - 2; j > 0; j--) for (let i = NX - 2; i > 0; i--) { const c = i + j * NX; C[c] = Math.min(C[c], C[c + 1] + 1, C[c + NX] + 1, C[c + NX + 1] + 1, C[c + NX - 1] + 1); }
  }
  goalCells(name) {
    const out = [], add = (x, z) => { const c = this.cell(x, z); if (!this.solid[c]) out.push(c); };
    if (name === 'keep') { const h = KEEP.half + 1.7; for (let t = -h; t <= h; t += CELL * 0.8) { add(KEEP.x + t, KEEP.z + h); add(KEEP.x + t, KEEP.z - h); add(KEEP.x + h, KEEP.z + t); add(KEEP.x - h, KEEP.z + t); } }
    else if (name === 'gate') { for (let x = -2.4; x <= 2.4; x += 1.2) add(x, GATE.passageZ1 + 1.4); }
    else if (name.startsWith('seg')) { const d = WALL_SEGMENTS[+name.slice(3)], c = Math.cos(d.yaw), s = Math.sin(d.yaw), o = d.thickness / 2 + 1.7; for (let x = -d.length / 2 + 0.8; x <= d.length / 2 - 0.8; x += 1.2) add(d.x + x * c + d.normal.x * o, d.z - x * s + d.normal.z * o); }
    else if (name.startsWith('pt')) { const [, x, z] = name.split(':'); add(+x, +z); if (!out.length) for (let k = 0; k < 8; k++) add(+x + DX[k] * 2, +z + DZ[k] * 2); }
    return out;
  }
  // field for a goal; `wide` prefers open ground. Returns a stale field while the budget is spent, null if none exists yet
  field(name, wide = false) {
    const key = wide ? name + '|w' : name; let f = this.fields.get(key); if (f && f.version === this.version) return f; if (this.budget <= 0 && f) return f; if (this.budget < -1) return f || null; this.budget--;
    if (!f) { f = { d: new Int32Array(N), version: 0 }; this.fields.set(key, f); if (this.fields.size > 26) { for (const k of this.fields.keys()) if (k.startsWith('pt')) { this.fields.delete(k); break; } } } this.solve(f, this.goalCells(name), wide); f.version = this.version; return f;
  }
  solve(f, goals, wide) {
    const d = f.d, S = this.solid, K = this.cost, C = this.clear, B = this.buckets; d.fill(INF); let left = 0; for (const g of goals) if (d[g] !== 0) { d[g] = 0; B[0].push(g); left++; }
    for (let cur = 0; left > 0; cur++) { const b = B[cur % BUCKETS]; for (let q = 0; q < b.length; q++) { const c = b[q]; left--; if (d[c] !== cur) continue; const x = c % NX; if (x === 0 || x === NX - 1 || c < NX || c >= N - NX) continue;
      for (let k = 0; k < 8; k++) { const n = c + DI[k]; if (S[n]) continue; if (k > 3 && (S[c + DX[k]] || S[c + DZ[k] * NX])) continue; let e = K[n]; if (wide && C[n] < 3) e += (3 - C[n]) * 7; const v = cur + DC[k] + Math.min(48, e) * 10; if (v < d[n]) { d[n] = v; B[v % BUCKETS].push(n); left++; } } } b.length = 0; }
  }
  distance(f, x, z) { const v = f ? f.d[this.cell(x, z)] : INF; return v >= INF ? Infinity : (v / 10) * CELL; }
  walkable(x, z) { return !this.solid[this.cell(x, z)]; }
  // straight line free of solids (and of player towers)
  lineFree(x0, z0, x1, z1) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 0.7); for (let i = 1; i <= n; i++) { const t = i / n, c = this.cell(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t); if (this.solid[c] || this.owner[c] >= 0) return false; } return true; }
  // next waypoint downhill along the field: the farthest cell still in line of sight. way.block = player tower standing on the best path
  way(f, x, z, look = 9) {
    const o = this._way; o.ok = false; o.block = null; if (!f) return o; let c = this.cell(x, z), d = f.d; if (d[c] >= INF) { let best = INF, bc = -1; for (let r = 1; r < 5 && bc < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const n = c + i + j * NX; if (n >= 0 && n < N && d[n] < best) { best = d[n]; bc = n; } } if (bc < 0) return o; c = bc; o.x = this.cx(c % NX); o.z = this.cz((c / NX) | 0); o.ok = true; return o; }
    let bx = x, bz = z, found = false; for (let s = 0; s < look; s++) { let best = d[c], bn = -1; for (let k = 0; k < 8; k++) { const n = c + DI[k]; if (n < 0 || n >= N || this.solid[n]) continue; if (k > 3 && (this.solid[c + DX[k]] || this.solid[c + DZ[k] * NX])) continue; if (d[n] < best) { best = d[n]; bn = n; } } if (bn < 0) break; c = bn; if (this.owner[c] >= 0) { const S = this.structs[this.owner[c]]; if (S && S.alive) { o.block = S; if (!found) { bx = S.position.x; bz = S.position.z; found = true; } break; } } const px = this.cx(c % NX), pz = this.cz((c / NX) | 0); if (found && !this.lineFree(x, z, px, pz)) break; bx = px; bz = pz; found = true; }
    if (!found) return o; o.x = bx; o.z = bz; o.ok = true; return o;
  }
  // pushes a disc out of every solid shape. Returns true when something was touched
  resolve(p, r) {
    let hit = false; for (let pass = 0; pass < 2; pass++) { let any = false; for (const list of [this.shapes, this.dyn]) for (let i = 0; i < list.length; i++) if (push(list[i], p, r)) any = true; for (const s of this.structs) if (s.alive && s.kind !== 'trap') { const dx = p.x - s.position.x, dz = p.z - s.position.z, R = s.radius * 0.86 + r, d2 = dx * dx + dz * dz; if (d2 < R * R) { const d = Math.sqrt(d2) || 1e-3; p.x = s.position.x + (dx / d) * R; p.z = s.position.z + (dz / d) * R; any = true; } } if (!any) break; hit = true; }
    return hit;
  }
  // analytic test used by QA: is the point inside masonry (no padding)?
  insideSolid(x, z, tol = 0.02) { for (const list of [this.shapes, this.dyn]) for (const s of list) if (inside(s, x, z, -tol)) return s; return null; }
  nearestFree(x, z) { let c = this.cell(x, z); if (!this.solid[c]) return [x, z]; for (let r = 1; r < 12; r++) { let b = null, bd = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const n = c + i + j * NX; if (n < 0 || n >= N || this.solid[n]) continue; const px = this.cx(n % NX), pz = this.cz((n / NX) | 0), dd = (px - x) ** 2 + (pz - z) ** 2; if (dd < bd) { bd = dd; b = [px, pz]; } } if (b) return b; } return [x, z]; }
  mark(now) { this.dirty = true; if (now) this.wait = 0; }
  listen() { const b = this.game.bus; for (const e of [EV.NAV_DIRTY, EV.STRUCT_PLACED, EV.STRUCT_DESTROYED, EV.STRUCT_SOLD]) b.on(e, () => this.mark(false)); for (const e of [EV.WALL_BREACH, EV.GATE_BREACH, EV.WALL_REPAIRED, EV.GATE_REPAIRED]) b.on(e, () => this.mark(true)); }
  tick(h) { this.budget = 1; this.wait -= h; if (this.dirty && this.wait <= 0) { this.wait = 0.35; this.rebuild(); } }
}
function inside(s, x, z, pad) { const dx = x - s.x, dz = z - s.z; if (s.r !== undefined) return dx * dx + dz * dz < (s.r + pad) * (s.r + pad); const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; return Math.abs(lx) < s.hw + pad && Math.abs(lz) < s.hd + pad; }
function push(s, p, r) {
  const dx = p.x - s.x, dz = p.z - s.z; if (s.r !== undefined) { const R = s.r + r, d2 = dx * dx + dz * dz; if (d2 >= R * R) return false; const d = Math.sqrt(d2) || 1e-3; p.x = s.x + (dx / d) * R; p.z = s.z + (dz / d) * R; return true; }
  if (dx * dx + dz * dz > (s.hw + s.hd + r) * (s.hw + s.hd + r)) return false; const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c, qx = lx < -s.hw ? -s.hw : lx > s.hw ? s.hw : lx, qz = lz < -s.hd ? -s.hd : lz > s.hd ? s.hd : lz; let ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez, nx, nz;
  if (d2 > 1e-9) { if (d2 >= r * r) return false; const d = Math.sqrt(d2); nx = qx + (ex / d) * r; nz = qz + (ez / d) * r; } else { const ox = s.hw + r - Math.abs(lx), oz = s.hd + r - Math.abs(lz); if (ox < oz && !s.wall) { nx = (lx < 0 ? -1 : 1) * (s.hw + r); nz = lz; } else { nx = lx; nz = (lz < 0 ? -1 : 1) * (s.hd + r); } }
  p.x = s.x + nx * s.c + nz * s.s; p.z = s.z - nx * s.s + nz * s.c; return true;
}
export { LANES, PLATEAU_Y };
