import * as THREE from 'three';
import { GATE, KEEP, PLATEAU_Y, WALL, WALL_SEGMENTS } from '@core/config.js';
import { SLOTS } from './data.js';
import { prey } from './abilities.js';
// ============================================================================
// HERO'S OWN HEAD — what the hero does while the player commands the castle: holds the post he was given, picks sensible fights near it, uses the three
// basic abilities when they pay, falls back to the keep when badly hurt. The ultimate stays with the player (panel button).
// ============================================================================
const { max, abs, hypot, random, sin, cos } = Math, near = [], WALK = PLATEAU_Y + WALL.height;
const STYLE = { warlord: { range: 0, reach: 3.0, aggro: 18, leash: 26 }, paladin: { range: 0, reach: 2.6, aggro: 17, leash: 24 }, archmage: { range: 34, keep: 9, aggro: 40, leash: 10 }, ranger: { range: 55, keep: 11, aggro: 62, leash: 10 } };
export class Brain {
  constructor(game, sys) { this.game = game; this.sys = sys; this.post = new THREE.Vector3(); this.goal = new THREE.Vector3(); this.focus = null; this.reset(); }
  get H() { return this.sys.hero; }
  reset() { this.off = false; this.think = 0; this.route = null; this.routeT = 0; this.target = null; this.focus = null; this.resting = false; this.guardT = 0; this.guardCd = 2; this.moving = false; this.lost = 0; this.ordered = false; }
  // the first post: fighters behind the gate, shooters on the wall beside it
  station() { const H = this.H, st = STYLE[H.id]; if (!st.range) this.post.set(1.6, PLATEAU_Y, 23.5); else { let b = null, bd = 1e9; for (const s of WALL_SEGMENTS) { const d = hypot(s.x - 13, s.z - 34); if (d < bd) { bd = d; b = s; } } const n = b.yaw; this.post.set(b.x - sin(n) * 0.2, WALK, b.z - cos(n) * 0.2); } this.goal.copy(H.pos); this.route = null; }
  pause() { this.off = true; this.target = null; this.route = null; this.guardT = 0; const w = this.H?.wish; if (w) { w.x = w.z = 0; w.k = w.run = 1; w.aimYaw = w.faceYaw = null; w.guard = w.strafe = false; } }
  // after the player let go he stays where he was left; after his film he walks to his post
  resume(stay = true) { this.off = false; this.think = 0; this.route = null; const H = this.H; if (H && stay) { this.post.copy(H.pos); this.ordered = true; } }
  // y says whether the place is on the wall or on the ground
  orderTo(x, z, y) { const P = this.game.paths, H = this.H; if (!H) return false; let yy = y ?? P.surfaceAt(x, z, H.pos.y); if (yy > PLATEAU_Y + 10.6) yy = WALK; if (yy < PLATEAU_Y + 5.5) { const [fx, fz] = P.nearestFree(x, z); x = fx; z = fz; yy = P.surfaceAt(x, z, yy); } const to = { x, y: yy, z }, r = P.find(H.pos, to); if (!r) return false; this.post.set(x, yy, z); this.focus = null; this.target = null; this.resting = false; this.ordered = true; this.go(this.post, r); return true; }
  attack(t) { this.focus = t; this.target = t; this.think = 0; }
  go(p, route = null) { if (!route && this.route && hypot(this.goal.x - p.x, this.goal.z - p.z) < 1.6 && abs(this.goal.y - p.y) < 2 && this.routeV === this.game.paths.version && this.routeT > 0) return; const H = this.H; this.goal.copy(p); this.routeT = 2.5; this.routeV = this.game.paths.version; this.route = route || this.game.paths.find(H.pos, p); if (!this.route && ++this.lost > 4) { this.lost = 0; this.post.copy(H.pos); } }
  halt() { this.route = null; const w = this.H.wish; w.x = w.z = 0; }
  // ---- 60 times a second: follow the way, strike when in reach
  step(h) {
    const H = this.H, w = H.wish; if (this.off || H.down) { return; } if (this.routeT > 0) this.routeT -= h; if (this.guardCd > 0) this.guardCd -= h; if ((this.think -= h) <= 0) { this.think = 0.22 + random() * 0.08; this.decide(); }
    w.x = w.z = 0; w.k = 1; w.run = 1; w.strafe = false; w.aimYaw = null; w.faceYaw = null; w.alert = !!this.target; const st = STYLE[H.id], t = this.target && this.target.alive ? this.target : null;
    if (t) { H.aim.target = t; H.aim.point.set(t.position.x, t.position.y + t.height * 0.55, t.position.z); H.aim.ground.copy(t.position); w.aimYaw = H.yawTo(t); } else H.aim.target = null;
    if (this.route) { const q = this.game.paths.next(this.route, H.pos, 0.7); if (!q) this.route = null; else { const dx = q.x - H.pos.x, dz = q.z - H.pos.z, d = hypot(dx, dz) || 1, last = this.route.i >= this.route.pts.length - 1; w.x = dx / d; w.z = dz / d; if (last && d < 1.4 && !t) w.k = max(0.35, d / 1.4); if (H.calm > 4 && !t) w.run = hypot(this.goal.x - H.pos.x, this.goal.z - H.pos.z) > 14 ? 1.35 : 1; } }
    if (this.guardT > 0) { this.guardT -= h; w.guard = true; return; } w.guard = false; if (!t || this.resting) { if (!this.route && !t && H.calm > 2 && hypot(H.pos.x - this.post.x, H.pos.z - this.post.z) < 3) w.faceYaw = H.pos.z > -4 ? 0 : null; return; }
    const d = hypot(t.position.x - H.pos.x, t.position.z - H.pos.z) - t.radius, flat = abs(t.position.y - H.pos.y) < 2.6; if (st.range) { if (d < st.range * (1 + H.bonus('range')) && !H.queued && !(H.action && H.action.kind === 'attack' && H.fig.ct < (H.action.clip.chain ?? 9))) { H.act('attack'); } w.strafe = d < st.range; } else if (flat && d < st.reach) { w.x *= 0.1; w.z *= 0.1; w.faceYaw = w.aimYaw; if (!H.queued) H.act('attack'); if (this.guardCd <= 0 && t.busy && t.ct < (t.hitAt ?? 0) && !H.action && random() < 0.4) { this.guardT = 0.7; this.guardCd = 4; } }
  }
  // ---- four times a second: whom, where, and is now the moment for something bigger
  decide() {
    const H = this.H, g = this.game, st = STYLE[H.id], E = g.enemies, hp = H.e.hp / H.e.maxHp; if (this.resting ? hp > 0.65 : hp < 0.25) this.resting = !this.resting; if (this.resting) { this.target = null; this.go({ x: 2.4, y: PLATEAU_Y, z: 1.5 }); if (H.id === 'paladin' && H.ready('q')) H.act('q', { point: H.pos.clone(), target: null }); return; }
    if (this.focus && !this.focus.alive) this.focus = null; let best = this.focus, bs = 1e9; const list = E.queryRadius(H.pos.x, H.pos.z, st.range ? st.aggro * (1 + H.bonus('range')) : st.aggro, near);
    if (!best) for (let i = 0; i < list.length; i++) { const t = list[i]; if (!t.alive) continue; const dx = t.position.x - H.pos.x, dz = t.position.z - H.pos.z, d = hypot(dx, dz); let s = d; if (st.range) { s += t.markT > 0 ? -40 : 0; s -= t.kind === 'siege' && H.id === 'archmage' ? 12 : 0; s += t.route ? -6 : 0; } else { if (hypot(t.position.x - this.post.x, t.position.z - this.post.z) > st.leash || abs(t.position.y - H.pos.y) > 5) continue; const out = t.position.z > GATE.passageZ1 - 2; if (out) { let crowd = 0; for (const o of list) if (o.alive && hypot(o.position.x - t.position.x, o.position.z - t.position.z) < 7) crowd++; if (H.pos.z < GATE.passageZ1 && (crowd > 7 || hp < 0.55) && !this.ordered) continue; } } if (t === this.target) s -= 4; if (s < bs) { bs = s; best = t; } }
    this.target = best; if (!best) { if (hypot(H.pos.x - this.post.x, H.pos.z - this.post.z) > 1.2 || abs(H.pos.y - this.post.y) > 2) this.go(this.post); else this.route = null; }
    else { const d = hypot(best.position.x - H.pos.x, best.position.z - H.pos.z) - best.radius; if (!st.range) { if (d > st.reach * 0.8) this.go(best.position); else this.route = null; } else { const close = E.nearest(H.pos.x, H.pos.z, st.keep, (e) => abs(e.position.y - H.pos.y) < 3); if (close) { const dx = H.pos.x - close.position.x, dz = H.pos.z - close.position.z, n = hypot(dx, dz) || 1, away = { x: H.pos.x + (dx / n) * 6, y: H.pos.y, z: H.pos.z + (dz / n) * 6 }; if (g.paths.lineFree(H.pos.x, H.pos.z, away.x, away.z) || H.pos.y > WALK - 2) this.go(away); else this.go({ x: 0, y: PLATEAU_Y, z: 6 }); if (hypot(dx, dz) < 3 && H.dodgeCd <= 0 && random() < 0.5) { H.wish.x = dx / n; H.wish.z = dz / n; H.act('dodge'); } } else if (d > st.range * 0.95 && this.focus) this.go(best.position); else if (hypot(H.pos.x - this.post.x, H.pos.z - this.post.z) > 2 || abs(H.pos.y - this.post.y) > 2) this.go(this.post); else this.route = null; } }
    if (H.action && H.action.kind !== 'attack') return; for (const s of SLOTS) if (s !== 'f' && H.ready(s)) { const o = WANT[H.id][s](H, best, this); if (o) { H.act(s, o); break; } }
  }
  count(p, r) { let n = 0; for (const e of this.game.enemies.queryRadius(p.x, p.z, r, [])) if (e.alive && abs(e.position.y - p.y) < 7) n += e.big ? 3 : 1; return n; }
  friends(p, r, f) { let n = 0; for (const e of this.game.defenders.query(p.x, p.z, r, [])) if (e.alive && e !== this.H.e && (!f || f(e))) n++; return n; }
  // the thickest knot of enemies in reach: where an area ability pays most
  knot(r, reach) { const H = this.H, L = this.game.enemies.queryRadius(H.pos.x, H.pos.z, reach, []); let b = null, bn = 0; for (let i = 0; i < L.length; i += max(1, Math.floor(L.length / 14))) { const t = L[i]; if (!t.alive) continue; const n = this.count(t.position, r) + (t.boss ? 6 : 0); if (n > bn) { bn = n; b = t; } } return { t: b, n: bn }; }
  // the player asked for the ultimate from the castle: put it where it does most
  ultimate() { const H = this.H; if (!H.ready('f')) return false; if (H.id === 'paladin') return H.act('f', { point: H.pos.clone(), target: null }); const k = this.knot(H.id === 'warlord' ? 6 : H.num('f', 'radius'), H.id === 'warlord' ? 14 : H.num('f', 'range')); if (!k.t) return false; H.yaw = H.yawTo(k.t); H.wish.aimYaw = H.yaw; return H.act('f', { point: k.t.position.clone(), target: k.t }); }
}
const at = (t) => ({ point: t.position.clone(), target: t });
const WANT = {
  warlord: { q: (H, t, B) => t && B.count(H.pos, 4.2) >= 3 && at(t), e: (H, t, B) => t && hypot(t.position.x - H.pos.x, t.position.z - H.pos.z) < 7 && (B.count(t.position, 5.5) >= 4 || t.big) && at(t), r: (H, t, B) => t && B.friends(H.pos, 18) >= 3 && B.count(H.pos, 26) >= 4 && at(t) },
  archmage: { q: (H, t) => t && t.hp > 90 && at(t), e: (H, t, B) => { const k = B.knot(H.num('e', 'radius'), H.num('e', 'range')); return k.n >= 4 && at(k.t); }, r: (H, t, B) => { const E = H.game.enemies; if (E.queryRadius(GATE.x, GATE.z + 6, 11, []).length >= 5) return { point: new THREE.Vector3(GATE.x, PLATEAU_Y, GATE.z), target: null }; if (E.queryRadius(KEEP.x, KEEP.z, 17, []).length >= 3) return { point: new THREE.Vector3(KEEP.x, PLATEAU_Y, KEEP.z), target: null }; for (const e of H.game.defenders.list) if (e.alive && e !== H.e && e.hp < e.maxHp * 0.6 && hypot(e.position.x - H.pos.x, e.position.z - H.pos.z) < 40 && B.friends(e.position, 6) >= 3) return { point: e.position.clone(), target: null }; return null; } },
  ranger: { q: (H, t, B) => t && (t.big || B.count(t.position, 4) >= 3) && at(t), e: (H, t, B) => { const k = B.knot(H.num('e', 'radius'), H.num('e', 'range')); return k.n >= 3 && at(k.t); }, r: (H) => { const t = prey(H, H.num('r', 'range')); return t && (t.big || t.boss) && !(t.markT > 0) && at(t); } },
  paladin: { q: (H, t, B) => (B.friends(H.pos, H.num('q', 'radius'), (e) => e.hp < e.maxHp * 0.7) >= 2 || H.e.hp < H.e.maxHp * 0.5) && { point: H.pos.clone(), target: t }, e: (H, t, B) => t && B.count(H.pos, 12) >= 5 && (B.friends(H.pos, 7) >= 3 || H.e.hp < H.e.maxHp * 0.6) && { point: H.pos.clone(), target: t }, r: (H, t, B) => t && B.count(H.pos, 20) >= 5 && { point: H.pos.clone(), target: t } },
};
