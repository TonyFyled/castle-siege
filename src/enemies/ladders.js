import * as THREE from 'three';
import { PLATEAU_Y, WALL_SEGMENTS, HUMAN_SCALE } from '@core/config.js';
import { easeInCubic, easeOutCubic, clamp } from '@core/utils.js';
// ============================================================================
// SIEGE LADDERS — carried by two bearers, raised against a wall section, climbed one after another, thrown down by the defenders.
// Life: carried -> raising -> ready -> falling -> down -> (raised again | gone)
// ============================================================================
export const LADDER_LEN = 11.1, LEAN = 0.292; const FOOT = 3.25, _v = new THREE.Vector3();
export class Ladders {
  constructor(game, look) { this.game = game; this.crowd = look.crowd; this.list = []; }
  create(squad, bearers) { const slot = this.crowd.alloc(); if (slot < 0) return null; const L = { slot, squad, bearers, state: 'carried', t: 0, seg: -1, x: 0, z: 0, y: 0, yaw: 0, pitch: 1.45, base: new THREE.Vector3(), wallX: 0, climbers: [], used: 0, hold: 0, raises: 0, fade: 0, seed: Math.random() }; this.crowd.setTint(slot, 1, 1, 1, L.seed); this.list.push(L); return L; }
  // choose where the ladder will stand on segment idx; false when that stretch is taken
  assign(L, idx) {
    const d = WALL_SEGMENTS[idx], c = Math.cos(d.yaw), s = Math.sin(d.yaw), span = d.length / 2 - 1.4; for (const k of [0, 0.62, -0.62, 0.31, -0.31]) { const lx = k * span; if (this.list.some((o) => o !== L && o.seg === idx && o.state !== 'gone' && Math.abs(o.wallX - lx) < 1.7)) continue; const o = d.thickness / 2 + FOOT + 0.12; if (this.occupied(d.x + lx * c + d.normal.x * o, d.z - lx * s + d.normal.z * o)) continue; L.seg = idx; L.wallX = lx; L.wallYaw = d.yaw; L.base.set(d.x + lx * c + d.normal.x * o, 0, d.z - lx * s + d.normal.z * o); L.base.y = this.game.world.heightAt(L.base.x, L.base.z); return true; } return false;
  }
  // fire baskets, solid scenery and player towers leave no room for a ladder foot
  occupied(x, z) {
    const W = this.game.world, near = (o, r) => Math.hypot(o.x - x, o.z - z) < r; if (W.fires.some((f) => near(f.position, 1.5) && f.position.y < W.heightAt(x, z) + 6)) return true;
    if (W.obstacles.some((o) => o.type === 'circle' && near(o, o.r + 0.5))) return true; return this.game.defense.structures.some((t) => t.alive && t.kind !== 'trap' && near(t.position, (t.radius || 2) + 0.7));
  }
  // point on the ladder at height y above its foot, on the climber's side
  climbPoint(L, y, out) { const d = WALL_SEGMENTS[L.seg], back = Math.tan(LEAN) * y - 0.44 * HUMAN_SCALE; return out.set(L.base.x - d.normal.x * back, L.base.y + y, L.base.z - d.normal.z * back); }
  raise(L) { L.state = 'raising'; L.t = 0; L.x = L.base.x; L.y = L.base.y; L.z = L.base.z; L.yaw = L.wallYaw; this.game.audio?.play('woodHit', L.base, { volume: 0.6, pitch: 0.8 }); }
  topple(L, side = 0) {
    if (L.state !== 'ready' && L.state !== 'raising') return; L.state = 'falling'; L.t = 0; L.side = side; for (const u of L.climbers.slice()) u.thrown(L); L.climbers.length = 0; this.game.audio?.play('woodBreak', L.base, { volume: 0.7, pitch: 1.1 });
  }
  onBreach(idx) { for (const L of this.list) if (L.seg === idx && (L.state === 'ready' || L.state === 'raising')) this.topple(L); }
  canStart(L) { if (L.state !== 'ready' || L.climbers.length >= 4) return false; for (const u of L.climbers) if (u.position.y - L.base.y < 2.6) return false; return true; }
  step(h) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const L = this.list[i]; L.t += h; for (let k = L.climbers.length - 1; k >= 0; k--) if (!L.climbers[k].alive || L.climbers[k].ladder !== L) L.climbers.splice(k, 1);
      switch (L.state) {
        case 'carried': { let [a, b] = L.bearers; if (a && !a.alive) a = null; if (b && !b.alive) b = null; if (!a || !b) { const spare = L.squad.members.filter((m) => m.alive && m.canCarry && !m.ladder && m !== a && m !== b && !m.inside); if (!a) a = spare.shift() || null; if (!b) b = spare.shift() || null; L.bearers = [a, b]; for (const m of L.bearers) if (m) { m.ladder = L; m.carry = true; } }
          if (!a && !b) { L.state = 'down'; L.t = 0; L.pitch = Math.PI / 2; L.y = this.game.world.heightAt(L.x, L.z) + 0.12; break; }
          const p = a || b, q = b || a; let yaw = p.yaw; if (p !== q) yaw = Math.atan2(p.position.x - q.position.x, p.position.z - q.position.z); const mx = (p.position.x + q.position.x) / 2, mz = (p.position.z + q.position.z) / 2, side = 0.36; L.yaw = yaw; L.x = mx - Math.sin(yaw) * LADDER_LEN * 0.5 - Math.cos(yaw) * side; L.z = mz - Math.cos(yaw) * LADDER_LEN * 0.5 + Math.sin(yaw) * side; const dy = p === q ? 0 : (p.position.y - q.position.y) / Math.max(1, Math.hypot(p.position.x - q.position.x, p.position.z - q.position.z)); L.pitch = Math.PI / 2 - Math.atan(dy); L.y = (p.position.y + q.position.y) / 2 + 1.52 * HUMAN_SCALE - dy * LADDER_LEN * 0.5; break; }
        case 'raising': { const q = clamp(L.t / 1.5); L.pitch = (1 - easeOutCubic(q)) * 1.45 - LEAN * q; if (q >= 1) { L.state = 'ready'; L.t = 0; L.hold = 15 + Math.random() * 13; L.raises++; this.game.audio?.play('woodHit', L.base, { volume: 0.9 }); _v.set(L.base.x, L.base.y + 10, L.base.z); this.game.fx?.spawn('dust', _v, { scale: 0.5 }); for (const m of L.bearers) if (m) { m.carry = false; } } break; }
        case 'ready': L.pitch = -LEAN; if (L.climbers.length || L.used) L.hold -= h; if (this.game.world.walls[L.seg].breached) this.topple(L); else if (L.hold <= 0) { if (L.climbers.length) this.topple(L, (Math.random() - 0.5) * 0.6); else L.hold = 2; } break;
        case 'falling': { const q = clamp(L.t / 1.25); L.pitch = -LEAN + easeInCubic(q) * (Math.PI / 2 + LEAN); if (q >= 1) { L.state = 'down'; L.t = 0; L.y = L.base.y + 0.1; this.game.fx?.spawn('dust', _v.set(L.x + Math.sin(L.yaw) * 5, L.y, L.z + Math.cos(L.yaw) * 5), { scale: 1.2 }); this.game.audio?.play('woodBreak', L.base, { volume: 0.6 }); } break; }
        case 'down': { L.pitch = Math.PI / 2 - 0.01; if (L.t > 4.5 && L.raises < 3 && L.seg >= 0 && !this.game.world.walls[L.seg].breached && L.squad.members.filter((m) => m.alive && m.canCarry && !m.inside && m.state !== 'climbing' && Math.hypot(m.position.x - L.base.x, m.position.z - L.base.z) < 12).length >= 2) this.raise(L); else if (L.t > 9) { L.state = 'gone'; L.t = 0; } break; }
        case 'gone': L.fade = clamp(L.t / 1.6); if (L.t > 1.6) { this.crowd.free(L.slot); this.list.splice(i, 1); } break;
      }
    }
  }
  draw() { const c = this.crowd; for (const L of this.list) { c.setRoot(L.slot, L.x, L.y, L.z, L.yaw, 1, L.pitch, L.side || 0); c.clearPose(); c.writePose(L.slot); c.setFx(L.slot, 0, 0, 0, L.fade); } c.commit(); }
  reset() { for (const L of this.list) this.crowd.free(L.slot); this.list.length = 0; this.crowd.commit(); }
}
// polyline from the ladder head over the parapet, along the wall walk, down the nearest stair into the ward. Points carry the animation mode of the leg that ENDS there.
export function wallRoute(game, L) {
  const seg = L.seg, d = WALL_SEGMENTS[seg], c = Math.cos(d.yaw), s = Math.sin(d.yaw), W = game.world, at = (lx, lz, y, mode) => ({ p: new THREE.Vector3(d.x + lx * c + lz * s, PLATEAU_Y + y, d.z - lx * s + lz * c), mode }), pts = [at(L.wallX, d.thickness / 2 + 0.55, 9.75, 'climb'), at(L.wallX, d.thickness / 2 - 0.35, 9.95, 'vault'), at(L.wallX, 0.15, 9, 'vault')];
  let best = null, bd = 1e9; for (const st of W.stairs) { let i = st.segIndex; if (i === undefined) { i = 0; let q = 1e9; for (const g of WALL_SEGMENTS) { const e = Math.hypot(g.x - st.top.x, g.z - st.top.z); if (e < q) { q = e; i = g.index; } } } const g = WALL_SEGMENTS[i]; if (g.side !== d.side) continue; let ok = true; for (let k = Math.min(seg, i); k <= Math.max(seg, i); k++) if (W.walls[k].breached) ok = false; if (!ok) continue; const e = Math.hypot(st.top.x - pts[2].p.x, st.top.z - pts[2].p.z); if (e < bd) { bd = e; best = { st, g }; } }
  if (best) { const { st, g } = best, gc = Math.cos(g.yaw), gs = Math.sin(g.yaw), loc = (v) => [(v.x - g.x) * gc - (v.z - g.z) * gs, (v.x - g.x) * gs + (v.z - g.z) * gc], T = loc(st.top), B = loc(st.bottom), w = (lx, lz, y) => new THREE.Vector3(g.x + lx * gc + lz * gs, y, g.z - lx * gs + lz * gc), dir = Math.sign(B[0] - T[0]) || 1; pts.push({ p: w(T[0], Math.max(-0.5, T[1]), PLATEAU_Y + 9), mode: 'walk' }, { p: w(T[0], B[1], PLATEAU_Y + 9), mode: 'walk' }, { p: w(T[0] + dir * 1.0, B[1], PLATEAU_Y + 9), mode: 'walk' }, { p: w(B[0], B[1], PLATEAU_Y), mode: 'stairs' }, { p: w(B[0] + dir * 1.2, B[1] - 0.3, PLATEAU_Y), mode: 'walk' }); }
  else { const y0 = W.heightAt(...[at(L.wallX, -d.thickness / 2 - 0.75, 0).p].flatMap((q) => [q.x, q.z])) - PLATEAU_Y; pts.push(at(L.wallX, -d.thickness / 2 - 0.55, 9.1, 'vault'), at(L.wallX, -d.thickness / 2 - 0.75, y0, 'rope'), at(L.wallX, -d.thickness / 2 - 2.2, y0, 'walk')); }
  return pts;
}
