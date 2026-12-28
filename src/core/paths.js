import { GATE, KEEP, PLATEAU_Y, WALL, WALL_SEGMENTS, WORLD } from './config.js';
import { EV } from './events.js';
import { clamp } from './utils.js';
// ============================================================================
// FRIENDLY PATHS — how soldiers, the hero, allies and caravans get about. Enemies keep their own navigation (src/enemies/nav.js).
// Three kinds of ground, told apart by height:
//   'ground'      the terrain. The gate lets friends through; walls, towers, the keep, player towers and water do not.
//   'wall:<n>'    the wall walk of curtain n = 0..7 (three segments each), 9 m above the ward. One stair per curtain (none behind, on 5); a breached segment cuts the walk.
//   'tower:<id>'  the fighting floor of a castle tower, entered by the door on the wall walk.
//   const route = game.paths.find(pos, target)   → { pts: [{x, y, z, mode}], i: 0, level } or null when there is no way
//       mode of a point = how the leg that ENDS there is walked: 'walk' | 'wall' | 'stairs' | 'door' (climbs inside the tower: hide the unit for pt.time s)
//   game.paths.next(route, pos, reach)           → the point to walk to now (null once arrived); advances the route
//   game.paths.surfaceAt(x, z, y)                → height of whatever a walker near height y stands on
//   game.paths.resolve(pos, r, y)                → pushes a disc out of masonry (ground) or keeps it on the walk (wall, tower)
//   game.paths.version                           → changes when walls fall, towers rise… : look for a new route then
// ============================================================================
const CELL = 1.5, X0 = -151.5, Z0 = -78, NX = 202, NZ = 172, N = NX * NZ, PAD = 0.42;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [10, 10, 10, 10, 14, 14, 14, 14], DI = DX.map((x, i) => x + DZ[i] * NX);
const STAIR = { run: 10.4, land: 2, w: 1.7 }, WALK_Y = PLATEAU_Y + WALL.height, IN = -1.15, OUT = 0.7;      // usable width of the wall walk, local z

export class Paths {
  constructor(game) {
    this.game = game; this.version = 1; this.ready = false; this.dirty = true; this.wait = 0; this.solid = new Uint8Array(N); this.base = new Uint8Array(N); this.steep = new Uint8Array(N); this.cost = new Uint8Array(N); this.dyn = []; this.shapes = []; this.structs = [];
    this.g = new Int32Array(N); this.from = new Int32Array(N); this.seen = new Uint32Array(N); this.done = new Uint32Array(N); this.run = 0; this.heap = new Int32Array(N * 2); this.key = new Float64Array(N); this.hn = 0; this.searches = 0;
  }
  postInit() {
    const W = this.game.world, H = new Float32Array(N), B = this.base; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[i + j * NX] = W.heightAt(this.cx(i), this.cz(j));
    for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const c = i + j * NX, g = Math.hypot(H[c + 1] - H[c - 1], H[c + NX] - H[c - NX]) / (2 * CELL); this.steep[c] = g > 1.15 ? 60 : g > 0.75 ? 16 : g > 0.5 ? 5 : g > 0.33 ? 1 : 0; if (H[c] < WORLD.waterLevel + 0.25) B[c] = 1; }
    for (let j = 0; j < NZ; j++) B[j * NX] = B[NX - 1 + j * NX] = 1; for (let i = 0; i < NX; i++) B[i] = B[i + (NZ - 1) * NX] = 1;
    for (const o of W.obstacles) this.shapes.push(o.type === 'circle' ? { x: o.x, z: o.z, r: o.r } : { x: o.x, z: o.z, hw: o.hw, hd: o.hd, c: Math.cos(o.yaw || 0), s: Math.sin(o.yaw || 0) });
    const gz = (GATE.passageZ0 + GATE.passageZ1) / 2, gd = (GATE.passageZ1 - GATE.passageZ0) / 2, gw = (GATE.towerOffsetX - GATE.halfWidth) / 2; for (const s of [1, -1]) this.shapes.push({ x: s * (GATE.halfWidth + gw), z: gz, hw: gw, hd: gd, c: 1, s: 0 });
    for (const s of this.shapes) this._stamp(s, PAD, (c) => { B[c] = 1; });
    // stairs in the frame of their wall segment: q runs from 0 at the foot to run + land at the head
    this.stairs = W.stairs.map((st) => { const d = WALL_SEGMENTS[st.segIndex], T = toLocal(d, st.top), F = toLocal(d, st.bottom), dir = Math.sign(T.x - F.x) || 1; return { seg: st.segIndex, side: curtain(d), d, dir, z: F.z, foot: F.x + dir * 0.7, head: T.x, top: st.top, bottom: st.bottom }; });
    this.towers = W.castleTowers.map((t) => { const gate = t.id === 'GL' || t.id === 'GR', links = []; for (const d of WALL_SEGMENTS) for (const e of [d.a, d.b]) if (Math.hypot(e.x - t.x, e.z - t.z) < t.r + 0.6) links.push({ seg: d.index, x: toLocal(d, e).x }); return { id: t.id, x: gate ? Math.sign(t.x) * 7.75 : t.x, z: gate ? 34.5 : t.z, r: t.r - 0.75, y: PLATEAU_Y + (gate ? 13.9 : t.height - 2.6), links }; });
    const b = this.game.bus, soon = () => { this.dirty = true; }, now = () => { this.dirty = true; this.wait = 0; }; for (const e of [EV.NAV_DIRTY, EV.STRUCT_PLACED, EV.STRUCT_DESTROYED, EV.STRUCT_SOLD]) b.on(e, soon); for (const e of [EV.WALL_BREACH, EV.GATE_BREACH, EV.WALL_REPAIRED, EV.GATE_REPAIRED]) b.on(e, now);
    this.ready = true; this._rebuild();
  }
  cx(i) { return X0 + (i + 0.5) * CELL; } cz(j) { return Z0 + (j + 0.5) * CELL; }
  cell(x, z) { const i = clamp(Math.floor((x - X0) / CELL), 0, NX - 1), j = clamp(Math.floor((z - Z0) / CELL), 0, NZ - 1); return i + j * NX; }
  _stamp(s, pad, fn) { const R = (s.r !== undefined ? s.r : Math.hypot(s.hw, s.hd)) + pad + CELL, i0 = Math.max(0, Math.floor((s.x - R - X0) / CELL)), i1 = Math.min(NX - 1, Math.floor((s.x + R - X0) / CELL)), j0 = Math.max(0, Math.floor((s.z - R - Z0) / CELL)), j1 = Math.min(NZ - 1, Math.floor((s.z + R - Z0) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (inside(s, this.cx(i), this.cz(j), pad)) fn(i + j * NX); }
  _rebuild() {
    this.dirty = false; this.version++; const W = this.game.world, S = this.solid, K = this.cost; S.set(this.base); K.set(this.steep); this.dyn.length = 0; this.structs.length = 0;
    for (const w of W.walls) { const d = w.def, c = Math.cos(d.yaw), s = Math.sin(d.yaw), hd = d.thickness / 2, L = d.length / 2; if (!w.breached) { this.dyn.push({ x: d.x, z: d.z, hw: L, hd, c, s, wall: true }); continue; } const g = Math.min(L - 0.4, Math.max(2.1, w.gapHalf || L * 0.6)), hw = (L - g) / 2; for (const k of [1, -1]) { const lx = k * (g + hw); this.dyn.push({ x: d.x + lx * c, z: d.z - lx * s, hw, hd, c, s, wall: true }); } }
    for (const s of this.dyn) this._stamp(s, PAD, (c) => { S[c] = 1; });
    for (const s of this.game.defense ? this.game.defense.structures : []) { if (!s.alive) continue; if (s.kind === 'trap') { this._stamp({ x: s.position.x, z: s.position.z, r: s.radius }, 0, (c) => { K[c] = Math.min(250, K[c] + 40); }); continue; } this.structs.push(s); this._stamp({ x: s.position.x, z: s.position.z, r: s.radius * 0.92 }, 0.35, (c) => { S[c] = 1; }); }
    // walking along a wall face is allowed but not pretty: prefer a metre of air
    for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const c = i + j * NX; if (!S[c] && (S[c + 1] || S[c - 1] || S[c + NX] || S[c - NX])) K[c] = Math.min(250, K[c] + 1); }
  }
  fixedUpdate(h) { this.searches = 0; this.wait -= h; if (this.dirty && this.wait <= 0 && this.ready) { this.wait = 0.35; this._rebuild(); } }

  // ---------------------------------------------------------------- where is a point?
  walkable(x, z) { return !this.solid[this.cell(x, z)]; }
  nearestFree(x, z) { const c = this.cell(x, z); if (!this.solid[c]) return [x, z]; for (let r = 1; r < 14; r++) { let b = null, bd = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const n = c + i + j * NX; if (n < 0 || n >= N || this.solid[n]) continue; const px = this.cx(n % NX), pz = this.cz((n / NX) | 0), d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; b = [px, pz]; } } if (b) return b; } return [x, z]; }
  lineFree(x0, z0, x1, z1) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.6), K = this.cost; for (let i = 1; i <= n; i++) { const c = this.cell(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n); if (this.solid[c] || K[c] > 12) return false; } return true; }
  segAt(x, z, margin = 0) { for (const d of WALL_SEGMENTS) { const dx = x - d.x, dz = z - d.z; if (dx * dx + dz * dz > 90) continue; const c = Math.cos(d.yaw), s = Math.sin(d.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) <= d.length / 2 + 0.02 + margin && Math.abs(lz) <= d.thickness / 2 + margin) return d; } return null; }
  towerAt(x, z) { for (const t of this.towers) if ((x - t.x) ** 2 + (z - t.z) ** 2 < (t.r + 1.4) ** 2) return t; return null; }
  levelOf(x, y, z) {
    if (y > PLATEAU_Y + 5.5) { const t = y > PLATEAU_Y + 10.4 ? this.towerAt(x, z) : null; if (t) return 'tower:' + t.id; const d = this.segAt(x, z, 1.9) || nearestSeg(x, z); if (d && y < WALK_Y + 3) return 'wall:' + curtain(d); }
    return 'ground';
  }
  _stairQ(st, x, z) { const l = toLocal(st.d, { x, z }), q = (l.x - st.foot) * st.dir; return Math.abs(l.z - st.z) < STAIR.w / 2 + 0.25 && q > -0.05 && q < STAIR.run + STAIR.land + 0.2 ? q : -1; }
  // on a flight or just about to step on or off it (a body's width before the foot and after the landing): the stair's own masonry must not push him back
  _onFlight(st, x, z, y) { const l = toLocal(st.d, { x, z }), q = (l.x - st.foot) * st.dir; return Math.abs(l.z - st.z) < STAIR.w / 2 + (q > STAIR.run - 0.4 ? 0.65 : 0.25) && q > -0.6 && q < STAIR.run + STAIR.land + 0.6 && Math.abs(PLATEAU_Y + WALL.height * clamp(q / STAIR.run) - y) < 1.2; }
  surfaceAt(x, z, y = -1e9) {
    const g = this.game.world.heightAt(x, z); if (y < PLATEAU_Y - 0.6) return g; const t = y > PLATEAU_Y + 10.4 ? this.towerAt(x, z) : null; if (t) return t.y;
    for (const st of this.stairs) { const q = this._stairQ(st, x, z); if (q >= 0) { const h = PLATEAU_Y + WALL.height * clamp(q / STAIR.run); if (Math.abs(h - y) < 2.4) return h; } }
    if (y > PLATEAU_Y + 5.5) { const d = this.segAt(x, z, 0.12); if (d && !this.game.world.walls[d.index].breached) return WALK_Y; } return g;
  }
  // keeps a walker of radius r out of solid things. Returns true when it was moved
  resolve(p, r = 0.5, y = p.y) {
    const lv = this.levelOf(p.x, y, p.z);
    if (lv[0] === 't') { const t = this.towers.find((q) => 'tower:' + q.id === lv), dx = p.x - t.x, dz = p.z - t.z, R = t.r - r * 0.4, d = Math.hypot(dx, dz); if (d <= R) return false; p.x = t.x + (dx / d) * R; p.z = t.z + (dz / d) * R; return true; }
    if (lv[0] === 'w') {
      for (const st of this.stairs) if (this._onFlight(st, p.x, p.z, y)) return false;
      // near a corner two pieces of one wall share the ground: keep to the one that asks for the smaller step
      const side = lv.slice(5); let best = null, bm = 1e9, bx = 0, bz = 0; for (const d of WALL_SEGMENTS) { if (curtain(d) !== side) continue; const l = toLocal(d, p), z = clamp(l.z, IN, OUT), x = clamp(l.x, -d.length / 2 - (d.slot >= 0 ? 0.6 : 0), d.length / 2 + 0.6), m = Math.hypot(z - l.z, x - l.x); if (m < 1e-4) return false; if (m < bm) { bm = m; best = d; bx = x; bz = z; } }
      if (!best) return false; const w = toWorld(best, bx, bz); p.x = w.x; p.z = w.z; return true;
    }
    if (y > PLATEAU_Y - 0.3) for (const st of this.stairs) if (this._onFlight(st, p.x, p.z, y)) return false;
    let hit = false; for (let pass = 0; pass < 2; pass++) { let any = false; for (const list of [this.shapes, this.dyn]) for (let i = 0; i < list.length; i++) if (push(list[i], p, r)) any = true; for (const s of this.structs) { if (!s.alive) continue; const dx = p.x - s.position.x, dz = p.z - s.position.z, R = s.radius * 0.86 + r, d2 = dx * dx + dz * dz; if (d2 < R * R) { const d = Math.sqrt(d2) || 1e-3; p.x = s.position.x + (dx / d) * R; p.z = s.position.z + (dz / d) * R; any = true; } } if (!any) break; hit = true; } return hit;
  }
  insideSolid(x, z, tol = 0.02) { for (const list of [this.shapes, this.dyn]) for (const s of list) if (inside(s, x, z, -tol)) return s; return null; }

  // ---------------------------------------------------------------- routes
  find(a, b) {
    if (!this.ready) return null; const la = this.levelOf(a.x, a.y ?? -99, a.z), lb = this.levelOf(b.x, b.y ?? -99, b.z), pts = []; let p = { x: a.x, z: a.z };
    if (la === lb && la !== 'ground') { if (la[0] === 'w' && !this._along(pts, la.slice(5), p, b)) return null; push3(pts, b.x, this.surfaceAt(b.x, b.z, b.y), b.z, la[0] === 'w' ? 'wall' : 'walk'); return done(pts, lb); }
    // down to the ward (or as far as the shared wall side)
    let side = null; if (la[0] === 't') { const L = this._leaveTower(la.slice(6), lb[0] === 'w' ? lb.slice(5) : null); if (!L) return null; push3(pts, L.w.x, WALK_Y, L.w.z, 'door', L.time); p = L.w; side = L.side; } else if (la[0] === 'w') side = la.slice(5);
    let T = null; if (lb[0] === 't') T = this._leaveTower(lb.slice(6), side); const want = lb[0] === 'w' ? lb.slice(5) : T ? T.side : null; if (lb[0] === 't' && !T) return null;
    if (side && side !== want) { const st = this._stairOf(side, p); if (!st) return null; if (!this._along(pts, side, p, st.top)) return null; this._stairPts(pts, st, false); p = pts[pts.length - 1]; side = null; }
    if (want && side !== want) { const st = this._stairOf(want, lb[0] === 't' ? T.w : b); if (!st) return null; const foot = this._foot(st); if (!this._ground(pts, p, foot)) return null; this._stairPts(pts, st, true); p = pts[pts.length - 1]; side = want; }
    if (want) { const goal = T ? T.w : b; if (!this._along(pts, want, p, goal)) return null; push3(pts, goal.x, WALK_Y, goal.z, 'wall'); if (T) { push3(pts, T.t.x + (T.w.x - T.t.x) * 0.3, T.t.y, T.t.z + (T.w.z - T.t.z) * 0.3, 'door', T.time); push3(pts, b.x, T.t.y, b.z, 'walk'); } return done(pts, lb); }
    if (!this._ground(pts, p, b)) return null; return done(pts, 'ground');
  }
  next(route, pos, reach = 0.55) {
    const P = route.pts; while (route.i < P.length) { const q = P[route.i], last = route.i === P.length - 1, r = q.mode === 'walk' && !last ? Math.max(reach, 1.1) : last ? Math.min(reach, 0.35) : 0.35; if ((q.x - pos.x) ** 2 + (q.z - pos.z) ** 2 > r * r || Math.abs(q.y - pos.y) > 2.6) return q; route.i++; } return null;
  }
  length(route) { let L = 0; for (let i = 1; i < route.pts.length; i++) { const a = route.pts[i - 1], b = route.pts[i]; L += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); } return L; }
  _stairOf(side, near) { let b = null, bd = 1e9; for (const s of this.stairs) { if (s.side !== side || this.game.world.walls[s.seg].breached) continue; const d = Math.hypot(s.top.x - near.x, s.top.z - near.z); if (d < bd) { bd = d; b = s; } } return b; }
  _foot(st) { const w = toWorld(st.d, st.foot - st.dir * 0.9, st.z); return { x: w.x, z: w.z }; }
  _stairPts(pts, st, up) { const f = toWorld(st.d, st.foot, st.z), h = toWorld(st.d, st.foot + st.dir * STAIR.run, st.z), l = toWorld(st.d, st.head, st.z), t = toWorld(st.d, st.head, -0.4), o = this._foot(st); if (up) { push3(pts, f.x, PLATEAU_Y, f.z, 'walk'); push3(pts, h.x, WALK_Y, h.z, 'stairs'); push3(pts, l.x, WALK_Y, l.z, 'wall'); push3(pts, t.x, WALK_Y, t.z, 'wall'); } else { push3(pts, t.x, WALK_Y, t.z, 'wall'); push3(pts, l.x, WALK_Y, l.z, 'wall'); push3(pts, h.x, WALK_Y, h.z, 'wall'); push3(pts, f.x, PLATEAU_Y, f.z, 'stairs'); push3(pts, o.x, PLATEAU_Y, o.z, 'walk'); } }
  // along the walk between two points of one side; false when a breach lies between them
  _along(pts, side, a, b) {
    const S = WALL_SEGMENTS.filter((d) => curtain(d) === side), idx = (p) => { let k = 0, bd = 1e9; S.forEach((d, i) => { const l = toLocal(d, p), e = Math.max(0, Math.abs(l.x) - d.length / 2) + Math.abs(l.z) * 0.1; if (e < bd) { bd = e; k = i; } }); return k; }, i = idx(a), j = idx(b), W = this.game.world.walls;
    for (let k = Math.min(i, j); k <= Math.max(i, j); k++) if (W[S[k].index].breached) return false; const st = Math.sign(j - i); for (let k = i; k !== j; k += st) { const d = S[k], n = S[k + st], x = (d.x + n.x) / 2, z = (d.z + n.z) / 2, w = { x: x + d.normal.x * -0.3, z: z + d.normal.z * -0.3 }; push3(pts, w.x, WALK_Y, w.z, 'wall'); } return true;
  }
  _leaveTower(id, prefer) { const t = this.towers.find((q) => q.id === id); let b = null, bs = -1; for (const L of t.links) { const d = WALL_SEGMENTS[L.seg]; if (this.game.world.walls[L.seg].breached) continue; const st = this._stairOf(curtain(d), t); if (!st && curtain(d) !== prefer) continue; const s = curtain(d) === prefer ? 2 : 1; if (s > bs) { bs = s; b = { t, side: curtain(d), w: toWorld(d, L.x - Math.sign(L.x) * 1.3, -0.3), time: 1.5 + (t.y - WALK_Y) * 0.35 }; } } return b; }
  _ground(pts, a, b) {
    const [ax, az] = this.nearestFree(a.x, a.z), [bx, bz] = this.nearestFree(b.x, b.z), Y = (x, z) => this.game.world.heightAt(x, z), bfree = this.walkable(b.x, b.z);
    if (this.lineFree(ax, az, bx, bz)) { push3(pts, bfree ? b.x : bx, Y(bx, bz), bfree ? b.z : bz, 'walk'); return true; }
    const cells = this._astar(this.cell(ax, az), this.cell(bx, bz)); if (!cells) return false; if (!cells.length) { push3(pts, bfree ? b.x : bx, Y(bx, bz), bfree ? b.z : bz, 'walk'); return true; } /* both ends in one cell, a corner between them */ let px = ax, pz = az, k = 0;
    while (k < cells.length) { let m = k; for (let q = Math.min(cells.length - 1, k + 40); q > k; q--) { const c = cells[q]; if (this.lineFree(px, pz, this.cx(c % NX), this.cz((c / NX) | 0))) { m = q; break; } } const c = cells[m]; px = this.cx(c % NX); pz = this.cz((c / NX) | 0); push3(pts, px, Y(px, pz), pz, 'walk'); k = m + 1; }
    if (bfree) { const l = pts[pts.length - 1]; l.x = b.x; l.z = b.z; l.y = Y(b.x, b.z); } return true;
  }
  _astar(s, t) {
    const S = this.solid, K = this.cost, G = this.g, F = this.from, seen = this.seen, fin = this.done, run = ++this.run, H = this.heap, Q = this.key, tx = t % NX, tz = (t / NX) | 0; this.hn = 0; this.searches++; if (S[s] || S[t]) return null;
    const h = (c) => { const dx = Math.abs((c % NX) - tx), dz = Math.abs(((c / NX) | 0) - tz); return (10 * Math.max(dx, dz) + 4 * Math.min(dx, dz)) * 1.02; };
    const up = (i) => { const v = H[i]; while (i > 0) { const p = (i - 1) >> 1; if (Q[H[p]] <= Q[v]) break; H[i] = H[p]; i = p; } H[i] = v; }, down = () => { const v = H[0]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= this.hn) break; if (c + 1 < this.hn && Q[H[c + 1]] < Q[H[c]]) c++; if (Q[H[c]] >= Q[v]) break; H[i] = H[c]; i = c; } H[i] = v; };
    G[s] = 0; F[s] = -1; seen[s] = run; Q[s] = h(s); H[0] = s; this.hn = 1;
    while (this.hn) { const c = H[0]; H[0] = H[--this.hn]; if (this.hn) down(); if (fin[c] === run) continue; fin[c] = run; if (c === t) { const out = []; for (let q = t; q !== s && q >= 0; q = F[q]) out.push(q); return out.reverse(); }
      for (let k = 0; k < 8; k++) { const n = c + DI[k]; if (n < 0 || n >= N || S[n] || fin[n] === run) continue; if (k > 3 && (S[c + DX[k]] || S[c + DZ[k] * NX])) continue; const v = G[c] + DC[k] + K[n] * 5; if (seen[n] === run && G[n] <= v) continue; seen[n] = run; G[n] = v; F[n] = c; Q[n] = v + h(n); if (this.hn < H.length) { H[this.hn++] = n; up(this.hn - 1); } } }
    return null;
  }

  // ---------------------------------------------------------------- places worth standing on (all face outward)
  wallPosts(seg, n = 4, gap = 1.5) { const d = WALL_SEGMENTS[seg], out = []; for (let i = 0; i < n; i++) { const w = toWorld(d, (i - (n - 1) / 2) * Math.min(gap, (d.length - 1) / Math.max(1, n - 1)), 0.45); out.push({ x: w.x, y: WALK_Y, z: w.z, yaw: d.yaw, seg, level: 'wall:' + curtain(d) }); } return out; }
  towerPosts(id, n = 4) { const t = this.towers.find((q) => q.id === id); if (!t) return []; const a = t.id === 'GL' || t.id === 'GR' ? 0 : Math.atan2(t.x - KEEP.x, t.z - KEEP.z), out = []; for (let i = 0; i < n; i++) { const q = a + (i - (n - 1) / 2) * Math.min(0.62, 4.6 / n); out.push({ x: t.x + Math.sin(q) * (t.r - 0.45), y: t.y, z: t.z + Math.cos(q) * (t.r - 0.45), yaw: q, tower: id, level: 'tower:' + id }); } return out; }
  gatePosts(n = 6, outside = false) { const out = []; for (let i = 0; i < n; i++) { const row = (i / 4) | 0, k = i % 4, x = (k - 1.5) * 1.45, z = outside ? GATE.passageZ1 + 4 - row * 1.5 : GATE.passageZ0 - 2.2 - row * 1.5; out.push({ x, y: this.game.world.heightAt(x, z), z, yaw: 0, level: 'ground' }); } return out; }
  // the clicked thing → a place soldiers can hold: {kind:'wall'|'tower'|'gate'|'ground', ...}
  placeAt(x, y, z) { const lv = this.levelOf(x, y, z); if (lv[0] === 't') return { kind: 'tower', tower: lv.slice(6) }; if (lv[0] === 'w') return { kind: 'wall', seg: (this.segAt(x, z, 1.9) || nearestSeg(x, z)).index }; if (Math.abs(x) < GATE.halfWidth + 1 && z > GATE.passageZ0 - 4 && z < GATE.passageZ1 + 1) return { kind: 'gate' }; const [fx, fz] = this.nearestFree(x, z); return { kind: 'ground', x: fx, z: fz }; }
  reset() { this.dirty = true; this.wait = 0; }
}
const curtain = (d) => String((d.index / 3) | 0);
const push3 = (pts, x, y, z, mode, time = 0) => { pts.push({ x, y, z, mode, time }); };
const done = (pts, level) => ({ pts, i: 0, level });
const toLocal = (d, p) => { const c = Math.cos(d.yaw), s = Math.sin(d.yaw), dx = p.x - d.x, dz = p.z - d.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; };
const toWorld = (d, x, z) => { const c = Math.cos(d.yaw), s = Math.sin(d.yaw); return { x: d.x + x * c + z * s, z: d.z - x * s + z * c }; };
function nearestSeg(x, z) { let b = null, bd = 1e9; for (const d of WALL_SEGMENTS) { const l = toLocal(d, { x, z }), e = Math.hypot(Math.max(0, Math.abs(l.x) - d.length / 2), l.z); if (e < bd) { bd = e; b = d; } } return b; }
function inside(s, x, z, pad) { const dx = x - s.x, dz = z - s.z; if (s.r !== undefined) return dx * dx + dz * dz < (s.r + pad) * (s.r + pad); const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; return Math.abs(lx) < s.hw + pad && Math.abs(lz) < s.hd + pad; }
function push(s, p, r) {
  const dx = p.x - s.x, dz = p.z - s.z; if (s.r !== undefined) { const R = s.r + r, d2 = dx * dx + dz * dz; if (d2 >= R * R) return false; const d = Math.sqrt(d2) || 1e-3; p.x = s.x + (dx / d) * R; p.z = s.z + (dz / d) * R; return true; }
  if (dx * dx + dz * dz > (s.hw + s.hd + r) * (s.hw + s.hd + r)) return false; const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c, qx = clamp(lx, -s.hw, s.hw), qz = clamp(lz, -s.hd, s.hd), ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez; let nx, nz;
  if (d2 > 1e-9) { if (d2 >= r * r) return false; const d = Math.sqrt(d2); nx = qx + (ex / d) * r; nz = qz + (ez / d) * r; } else { const ox = s.hw + r - Math.abs(lx), oz = s.hd + r - Math.abs(lz); if (ox < oz && !s.wall) { nx = (lx < 0 ? -1 : 1) * (s.hw + r); nz = lz; } else { nx = lx; nz = (lz < 0 ? -1 : 1) * (s.hd + r); } }
  p.x = s.x + nx * s.c + nz * s.s; p.z = s.z - nx * s.s + nz * s.c; return true;
}
