import { GATE, PLATEAU_Y, WALL, WALL_SEGMENTS } from '@core/config.js';
import { FORMATIONS } from './classes.js';
// ============================================================================
// PLACES TO STAND. layout() turns "this squad, there, facing that way" into one slot per man: ranks on open ground, posts along a wall walk, the floor of a tower.
// Slots of other squads are respected, so two squads share a wall instead of standing in each other.
// ============================================================================
export const WALK_Y = PLATEAU_Y + WALL.height, { sin, cos, PI, max, min, hypot, abs, floor, ceil } = Math;
const place = (x, y, z, yaw, level, rank) => ({ x, y, z, yaw, level, rank });
// offsets [right, forward, yaw, rank] of n men, the front rank at 0
export function offsets(form, n, wide = 1) {
  const F = FORMATIONS[form], out = [];
  if (F.ring) { const r = max(1.1, (n * 1.12 * wide) / (2 * PI)); for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI; out.push([sin(a) * r, cos(a) * r, a, 0]); } return out; }
  if (F.wedge) { let row = 0, i = 0; while (i < n) { const m = row === 0 ? 1 : 2; for (let k = 0; k < m && i < n; k++, i++) out.push([(m === 1 ? 0 : (k ? 1 : -1) * row) * F.gapX * wide, -row * F.gapZ * wide, 0, row]); row++; } return out; }
  const ranks = F.ranks === 1 ? (n > 9 ? 2 : 1) : n > 3 ? min(3, max(2, ceil(n / 7))) : 1, per = ceil(n / ranks);
  for (let i = 0; i < n; i++) { const row = floor(i / per), inRow = min(per, n - row * per), k = i - row * per, x = (k - (inRow - 1) / 2) * F.gapX * wide; out.push([x + (F.leash > 5 ? (((i * 37) % 11) / 11 - 0.5) * 0.35 : 0), -row * F.gapZ * wide - (F.stagger && k % 2 ? 0.5 : 0) - (F.leash > 5 ? ((i * 53) % 7) / 7 * 0.3 : 0), 0, row]); } return out;
}
export const widthOf = (form, n, wide = 1) => { let a = 0, b = 0, d = 0; for (const o of offsets(form, n, wide)) { a = min(a, o[0]); b = max(b, o[0]); d = min(d, o[1]); } return { w: b - a, d: -d }; };
const local = (d, x, z) => { const c = cos(d.yaw), s = sin(d.yaw), dx = x - d.x, dz = z - d.z; return [dx * c - dz * s, dx * s + dz * c]; }, world = (d, x, z) => { const c = cos(d.yaw), s = sin(d.yaw); return [d.x + x * c + z * s, d.z - x * s + z * c]; };

// goal = {kind:'ground'|'wall'|'tower', x, z, yaw, seg?, tower?}; taken = slots already promised to others
export function layout(game, goal, form, n, taken, wide = 1) {
  const P = game.paths, out = [], free = (x, z, y, r) => { for (const s of taken) if (abs(s.y - y) < 2 && (s.x - x) ** 2 + (s.z - z) ** 2 < r * r) return false; for (const s of out) if ((s.x - x) ** 2 + (s.z - z) ** 2 < r * r) return false; return true; };
  if (goal.kind === 'wall') {
    const side = floor(goal.seg / 3), level = 'wall:' + side, cand = [], c0 = WALL_SEGMENTS[goal.seg], [cx] = local(c0, goal.x, goal.z);
    for (const d of WALL_SEGMENTS) { if (floor(d.index / 3) !== side || game.world.walls[d.index].breached) continue; const L = d.length / 2 - 0.5, m = max(1, floor((L * 2) / 1.3)); for (let i = 0; i <= m; i++) { const lx = -L + (i / m) * L * 2, off = d.index === c0.index ? abs(lx - cx) : hypot(...world(d, lx, 0).map((v, k) => v - (k ? goal.z : goal.x))); for (const [row, lz] of [[0, 0.42], [1, -0.72]]) { const [x, z] = world(d, lx + (row ? 0.6 : 0) * (lx > 0 ? -1 : 1), lz); cand.push([off + row * 3.2, x, z, d.yaw, row]); } } }
    cand.sort((a, b) => a[0] - b[0]); for (const c of cand) { if (out.length >= n) break; if (free(c[1], c[2], WALK_Y, 1.02)) out.push(place(c[1], WALK_Y, c[2], c[3], level, c[4])); }
    if (out.length < n) { const q = [...out]; for (let i = out.length; i < n; i++) { const s = q.length ? q[i % q.length] : place(goal.x, WALK_Y, goal.z, c0.yaw, level, 1); out.push({ ...s, rank: 2 }); } } return out;
  }
  if (goal.kind === 'tower') {
    const t = P.towers.find((q) => q.id === goal.tower), level = 'tower:' + goal.tower, front = P.towerPosts(goal.tower, 7).sort((a, b) => abs(turn(a.yaw - goal.yaw)) - abs(turn(b.yaw - goal.yaw))); for (const p of front) { if (out.length >= n) break; if (free(p.x, p.z, p.y, 0.95)) out.push(place(p.x, p.y, p.z, p.yaw, level, 0)); }
    for (let i = 0; out.length < n && i < 14; i++) { const a = goal.yaw + (i % 7 - 3) * 0.75, r = i < 7 ? t.r * 0.42 : t.r * 0.72, x = t.x + sin(a + (i < 7 ? 0 : PI)) * r, z = t.z + cos(a + (i < 7 ? 0 : PI)) * r; if (free(x, z, t.y, 0.8)) out.push(place(x, t.y, z, a, level, 1)); }
    while (out.length < n) { const a = out.length * 2.4; out.push(place(t.x + sin(a) * 0.9, t.y, t.z + cos(a) * 0.9, goal.yaw, level, 2)); } return out;
  }
  const c = cos(goal.yaw), s = sin(goal.yaw), F = FORMATIONS[form], O = offsets(form, n, wide);
  for (const o of O) {
    let x = goal.x + o[0] * c + o[1] * s, z = goal.z - o[0] * s + o[1] * c; if (!P.walkable(x, z)) { const q = P.nearestFree(x, z); x = q[0]; z = q[1]; }
    if (!free(x, z, PLATEAU_Y, 0.8)) for (let r = 1; r < 26; r++) { const a = r * 2.4, d = 0.45 * Math.sqrt(r) + 0.5, X = x + sin(a) * d, Z = z + cos(a) * d; if (P.walkable(X, Z) && free(X, Z, PLATEAU_Y, 0.8)) { x = X; z = Z; break; } }
    out.push(place(x, game.world.heightAt(x, z), z, F.ring ? goal.yaw + o[2] : goal.yaw, 'ground', o[3]));
  }
  return out;
}
export const turn = (d) => (d > PI ? d - 2 * PI * ceil((d - PI) / (2 * PI)) : d < -PI ? d + 2 * PI * ceil((-d - PI) / (2 * PI)) : d);
// what the player pointed at → a goal. facing: explicit yaw, or outward
export function goalAt(game, x, y, z, yaw = null) {
  const q = game.paths.placeAt(x, y, z); if (q.kind === 'wall') { const d = WALL_SEGMENTS[q.seg]; return { kind: 'wall', x, z, y: WALK_Y, seg: q.seg, yaw: d.yaw }; } if (q.kind === 'tower') { const t = game.paths.towers.find((p) => p.id === q.tower); return { kind: 'tower', tower: q.tower, x: t.x, z: t.z, y: t.y, yaw: yaw ?? Math.atan2(t.x, t.z + 13) }; }
  if (q.kind === 'gate') return { kind: 'ground', gate: true, x: 0, z: GATE.passageZ0 - 2.6, y: PLATEAU_Y, yaw: yaw ?? 0 }; return { kind: 'ground', x: q.x, z: q.z, y: game.world.heightAt(q.x, q.z), yaw: yaw ?? Math.atan2(q.x, q.z + 13) };
}
