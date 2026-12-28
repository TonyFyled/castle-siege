import * as THREE from 'three';
import { GATE, KEEP, PLATEAU_Y, WALL, WALL_SEGMENTS } from '@core/config.js';
import { SLOTS } from './data.js';
import { prey } from './abilities.js';
// ============================================================================
// HERO'S OWN HEAD — what the hero does while the player commands the castle: holds the post he was given, picks sensible fights near it, uses the three
// basic abilities when they pay, falls back to the keep when badly hurt. The ultimate stays with the player (panel button).
// ============================================================================
const { min, max, abs, hypot, random, sin, cos } = Math, near = [], WALK = PLATEAU_Y + WALL.height;
const STYLE = { warlord: { range: 0, reach: 3.0, aggro: 18, leash: 26 }, paladin: { range: 0, reach: 2.6, aggro: 17, leash: 24 }, archmage: { range: 34, keep: 9, aggro: 40, leash: 10, calm: 0.24, spare: 3.5 }, ranger: { range: 55, keep: 11, aggro: 62, leash: 10, calm: 0.36, spare: 5 } };      // calm: breath between two arrows, spare: seconds an ability waits after another. In the player's hands they know neither
const LEE = { x: 13.5, y: PLATEAU_Y, z: -19 };          // behind the corner of the keep, where no bolt through a broken gate can reach
const NOOK = { x: 9.5, y: PLATEAU_Y, z: 21.5 };      // beside the gateway, out of sight from the road
export class Brain {
  constructor(game, sys) { this.game = game; this.sys = sys; this.post = new THREE.Vector3(); this.goal = new THREE.Vector3(); this.focus = null; this.reset(); }
  get H() { return this.sys.hero; }
  reset() { this.off = false; this.think = 0; this.route = null; this.routeT = 0; this.target = null; this.focus = null; this.resting = false; this.guardT = 0; this.guardCd = 2; this.moving = false; this.lost = 0; this.ordered = false; this.hunt = false; this.wait = 0; this.shy = 0; this.sight = new WeakMap(); this.clock = 0; this.breath = 0; this.spare = 0; this.nest = null; }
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
    const H = this.H, w = H.wish; if (this.off || H.down) { return; } this.clock += h; if (this.breath > 0) this.breath -= h; if (this.spare > 0) this.spare -= h; if (this.routeT > 0) this.routeT -= h; if (this.guardCd > 0) this.guardCd -= h; if ((this.think -= h) <= 0) { this.think = 0.22 + random() * 0.08; this.decide(); }
    w.x = w.z = 0; w.k = 1; w.run = 1; w.strafe = false; w.aimYaw = null; w.faceYaw = null; w.alert = !!this.target; const st = STYLE[H.id], t = this.target && this.target.alive ? this.target : null;
    if (t) { H.aim.target = t; H.aim.point.set(t.position.x, t.position.y + t.height * 0.55, t.position.z); H.aim.ground.copy(t.position); w.aimYaw = H.yawTo(t); } else H.aim.target = null;
    if (this.route) { const q = this.game.paths.next(this.route, H.pos, 0.7); if (!q) this.route = null; else { const dx = q.x - H.pos.x, dz = q.z - H.pos.z, d = hypot(dx, dz) || 1, last = this.route.i >= this.route.pts.length - 1; w.x = dx / d; w.z = dz / d; if (last && d < 1.4 && !t) w.k = max(0.35, d / 1.4); if (H.calm > 4 && !t) w.run = hypot(this.goal.x - H.pos.x, this.goal.z - H.pos.z) > 14 ? 1.35 : 1; } }
    if (this.guardT > 0) { this.guardT -= h; w.guard = true; return; } w.guard = false; if (!t) { if (!this.route && !t && H.calm > 2 && hypot(H.pos.x - this.post.x, H.pos.z - this.post.z) < 3) w.faceYaw = H.pos.z > -4 ? 0 : null; return; }
    const d = hypot(t.position.x - H.pos.x, t.position.z - H.pos.z) - t.radius, flat = abs(t.position.y - H.pos.y) < 2.6; if (st.range) { if (d < st.range * (1 + H.bonus('range')) && !H.queued && !(H.action && H.action.kind === 'attack' && H.fig.ct < (H.action.clip.chain ?? 9))) { if (this.breath <= 0 && H.act('attack')) this.breath = st.calm ? (H.action ? H.action.clip.dur : 0.5) / H.rate + st.calm : 0; } w.strafe = d < st.range; } else if (flat && d < st.reach) { w.x *= 0.1; w.z *= 0.1; w.faceYaw = w.aimYaw; if (!H.queued) H.act('attack'); if (this.guardCd <= 0 && t.busy && t.ct < (t.hitAt ?? 0) && !H.action && random() < 0.4) { this.guardT = 0.7; this.guardCd = 4; } }
  }
  // ---- four times a second: whom, where, and is now the moment for something bigger
  decide() {
    const H = this.H, g = this.game, st = STYLE[H.id], E = g.enemies, hp = H.e.hp / H.e.maxHp; const last = g.world.keep.hp < g.world.keep.maxHp * 0.35; if (this.resting ? hp > (last ? 0.42 : 0.6) : hp < 0.25) this.resting = !this.resting; if (this.resting) { this.target = st.range ? null : E.nearest(H.pos.x, H.pos.z, 4, (e) => abs(e.position.y - H.pos.y) < 2.5) || null; if (this.target) this.route = null; else this.go(LEE); if (H.id === 'paladin' && H.ready('q')) H.act('q', { point: H.pos.clone(), target: null }); return; }
    if (this.focus && !this.focus.alive) this.focus = null; let best = this.focus, bs = 1e9; const list = E.queryRadius(H.pos.x, H.pos.z, st.range ? st.aggro * (1 + H.bonus('range')) : st.aggro, near);
    if (!best) for (let i = 0; i < list.length; i++) { const t = list[i]; if (!t.alive) continue; const dx = t.position.x - H.pos.x, dz = t.position.z - H.pos.z, d = hypot(dx, dz); let s = d; if (st.range) { if (d - t.radius > st.range * (1 + H.bonus('range')) * 0.96) continue; s += t.markT > 0 ? -40 : 0; s -= t.kind === 'siege' && H.id === 'archmage' ? 12 : 0; s += t.route ? -6 : 0; } else { if (hypot(t.position.x - this.post.x, t.position.z - this.post.z) > st.leash || abs(t.position.y - H.pos.y) > 5) continue; const out = t.position.z > GATE.passageZ1 - 2; if (out) { let crowd = 0; for (const o of list) if (o.alive && hypot(o.position.x - t.position.x, o.position.z - t.position.z) < 7) crowd++; if (H.pos.z < GATE.passageZ1 && (crowd > 7 || hp < 0.55) && !this.ordered) continue; } } if (t === this.target) s -= 4; if (s < bs && (!st.range || this.seen(t))) { bs = s; best = t; } }
    // Nobody at the post, and no order to hold it: hunt. Whoever got into the castle first, then whoever hacks at gate and walls outside.
    // A fighter sallies against as many as their health allows; when the same enemies stand there for long, patience runs out and only health counts.
    this.hunt = false; if (!best && !this.ordered) {
      const long = this.wait > 14, dare = long && hp > 0.7 ? 99 : hp > 0.8 ? 8 : hp > 0.6 ? 5 : 3; let any = false;
      for (const t of E.queryRadius(0, 6, long ? 110 : 66, near)) {
        if (!t.alive) continue; let s = hypot(t.position.x - H.pos.x, t.position.z - H.pos.z) + abs(t.position.y - H.pos.y);
        if (!t.inside && !g.world.isInsideCastle(t.position.x, t.position.z)) {
          const busy = t.state === 'attacking' || t.kind === 'siege'; if (busy) any = true;
          if (s > 66 && !busy) continue; if (!st.range && (t.route || hp < 0.45 || (t !== this.target && this.count(t.position, 7) > dare))) continue; s += 25;
        }
        if (st.range && this.seen(t)) s -= 15; if (t === this.target) s -= 24; if (s < bs) { bs = s; best = t; this.hunt = true; }
      }
      this.wait = best ? this.wait : any ? this.wait + 0.26 : 0;
    } else if (!this.hunt) this.wait = 0;
    if (!st.range && !best && !this.ordered && H.calm < 1.2) this.shy = 7; else if (this.shy > 0) this.shy -= 0.26;      // shot at through the gateway with nobody to strike: out of the line
    this.target = best; if (!best && this.shy > 0) this.go(NOOK); else if (!best) { if (hypot(H.pos.x - this.post.x, H.pos.z - this.post.z) > 1.2 || abs(H.pos.y - this.post.y) > 2) this.go(this.post); else this.route = null; }
    else { const d = hypot(best.position.x - H.pos.x, best.position.z - H.pos.z) - best.radius; if (!st.range) { if (d > st.reach * 0.8) this.go(best.position); else this.route = null; } else { const close = E.nearest(H.pos.x, H.pos.z, st.keep, (e) => abs(e.position.y - H.pos.y) < 3); if (close) { const dx = H.pos.x - close.position.x, dz = H.pos.z - close.position.z, n = hypot(dx, dz) || 1, away = { x: H.pos.x + (dx / n) * 6, y: H.pos.y, z: H.pos.z + (dz / n) * 6 }; if (g.paths.lineFree(H.pos.x, H.pos.z, away.x, away.z) || H.pos.y > WALK - 2) this.go(away); else this.go({ x: 0, y: PLATEAU_Y, z: 6 }); if (hypot(dx, dz) < 3 && H.dodgeCd <= 0 && random() < 0.5) { H.wish.x = dx / n; H.wish.z = dz / n; H.act('dodge'); } } else if ((d > st.range * 0.95 && this.focus) || (this.hunt && (d > st.range * 0.95 || !this.seen(best)))) this.go(this.hunt && !best.inside ? this.perch(best) : best.position); else if ((hypot(H.pos.x - this.post.x, H.pos.z - this.post.z) > 2 || abs(H.pos.y - this.post.y) > 2) && (this.ordered || (!this.hunt && this.clear(this.post, best)))) this.go(this.post); else this.route = null; } }
    if (this.spare > 0 || (H.action && H.action.kind !== 'attack')) return; for (const s of SLOTS) if (s !== 'f' && H.ready(s)) { const o = WANT[H.id][s](H, best, this); if (o) { if (H.act(s, o)) this.spare = st.spare || 0; break; } }
  }
  // Is the way of a shot from p to t open? Shots climb over the curtain wall by themselves, but not over towers, gatehouse, keep and the works of the castle.
  clear(p, t) {
    const W = this.game.world, tx = t.position.x - p.x, tz = t.position.z - p.z, y0 = p.y + 1.7, ty = t.position.y + t.height * 0.6 - y0, n = Math.ceil(hypot(tx, tz) / 0.9);
    for (let i = 1; i < n; i++) {
      const u = i / n, x = p.x + tx * u, z = p.z + tz * u, y = y0 + ty * u - PLATEAU_Y;
      if (abs(x - KEEP.x) < KEEP.half && abs(z - KEEP.z) < KEEP.half && y < KEEP.height) return false; if (abs(x) < 4.6 && z > GATE.passageZ0 && z < GATE.passageZ1 && y > GATE.height && y < 13) return false;
      for (const c of W.castleTowers) if (y < (c.height || 14) && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return false;
      for (const c of this.game.defense.structures) if (c.alive && c.kind !== 'trap' && y + PLATEAU_Y < c.position.y + c.height && (x - c.position.x) ** 2 + (z - c.position.z) ** 2 < (c.radius * 0.72) ** 2) return false;
    }
    return true;
  }
  // the same from where the hero stands, remembered for a moment
  seen(t) { const m = this.sight.get(t); if (m && m.till > this.clock) return m.v; const v = this.clear(this.H.pos, t); this.sight.set(t, { v, till: this.clock + 0.7 + random() * 0.4 }); return v; }
  // where to reach somebody outside from: the nearest piece of wall walk with an open shot; if no way leads there, a place in the yard to shoot over the wall
  perch(t) {
    const H = this.H, st = STYLE[H.id], n = this.nest; if (n && n.t === t && n.till > this.clock) return n.p; let b = null, bd = 1e9; for (const s of WALL_SEGMENTS) {
      const d = hypot(s.x - t.position.x, s.z - t.position.z); if (this.game.world.walls[s.index].breached || d > st.range * 0.9) continue; const p = { x: s.x - sin(s.yaw) * 0.2, y: WALK, z: s.z - cos(s.yaw) * 0.2 }, v = d + hypot(s.x - H.pos.x, s.z - H.pos.z) * 0.5 + (d < 6 ? 12 : 0);
      if (v < bd && this.clear(p, t)) { bd = v; b = p; }
    }
    if (!b || !this.game.paths.find(H.pos, b)) {
      const d = hypot(t.position.x, t.position.z - 4) || 1, k = min(1, (st.range * 0.8) / d), [x, z] = this.game.paths.nearestFree(t.position.x * (1 - k), t.position.z + (4 - t.position.z) * k); b = this.game.world.isInsideCastle(x, z) ? { x, y: PLATEAU_Y, z } : t.position;
    }
    this.nest = { t, p: b, till: this.clock + 2 }; return b;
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
