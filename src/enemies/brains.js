import * as THREE from 'three';
import { GATE, KEEP, LANES, WALL_SEGMENTS, PLATEAU_Y } from '@core/config.js';
import { angleLerp, angleDelta } from '@core/utils.js';
import { wallRoute } from './ladders.js';
import { CLIPS } from './anim.js';
// ============================================================================
// BRAINS — squads that march in ranks, melee / bow / mage decisions, movement, ladders. Everything runs on fixed steps; decisions are staggered.
// Hooks for other armies: roles[def.role] = (unit) => {}  replaces the decision of one man; strategist(sq, side) → target or null  chooses what a lane attacks;
//   squadStep(squad, h) runs for every squad. Definition fields read here: role, clips[], heavy, hitType, reach, cleave, onHit(u,target,dealt), ranged, shot{…}, range.
// ============================================================================
const rnd = (a, b) => a + (b - a) * Math.random(), hyp = Math.hypot, _p = new THREE.Vector3(), _q = new THREE.Vector3(), _t = new THREE.Vector3();
const P = { x: 0, z: 0, ax: 0, az: 0, fx: 0, fz: 0 }, NEAR = [], CUTS = [];
const MOB = { worker: 1, soldier: 1, hero: 1, ally: 1, cargo: 1 };
export const mobile = (t) => !t.kind || MOB[t.kind] === 1;               // walks: chase it instead of claiming a place around it
// ---------------------------------------------------------------- places to stand while hitting something
export class Spots {
  constructor() { this.map = new Map(); }
  of(t) {
    let s = this.map.get(t); if (s) return s; const k = t.kind; let n; if (k === 'wall') n = Math.floor((t.def.length - 1.2) / 1.18) + 1; else if (k === 'gate') n = 10; else if (k === 'keep') n = Math.floor((8 * (KEEP.half + 1.6)) / 1.2); else n = Math.max(5, Math.floor((6.283 * (t.radius * 0.92 + 0.9)) / 1.15));
    s = { t, n, occ: new Array(n).fill(null) }; this.map.set(t, s); return s;
  }
  place(s, i, r) {
    const t = s.t, k = t.kind; if (k === 'wall') { const d = t.def, c = Math.cos(d.yaw), q = Math.sin(d.yaw), lx = (i - (s.n - 1) / 2) * 1.18, o = d.thickness / 2; P.fx = d.x + lx * c + d.normal.x * o; P.fz = d.z - lx * q + d.normal.z * o; P.x = P.fx + d.normal.x * (r + 0.42); P.z = P.fz + d.normal.z * (r + 0.42); P.ax = P.x + d.normal.x * 1.7; P.az = P.z + d.normal.z * 1.7; }
    else if (k === 'gate') { const row = i > 4 ? 1 : 0, lx = ((i % 5) - 2) * 1.12 + row * 0.3; P.fx = lx; P.fz = GATE.passageZ1 - 0.2; P.x = lx; P.z = GATE.passageZ1 + r + 0.15 + row * 1.25; P.ax = lx; P.az = P.z + 1.6; }
    else if (k === 'keep') { const h = KEEP.half + 0.62 + r, side = Math.floor((i / s.n) * 4), u = ((i / s.n) * 4 - side) * 2 - 1, a = u * (h - 0.9), nx = side === 1 ? 1 : side === 3 ? -1 : 0, nz = side === 0 ? 1 : side === 2 ? -1 : 0; P.x = KEEP.x + (nx ? nx * h : a); P.z = KEEP.z + (nz ? nz * h : a); P.fx = P.x - nx * r * 2; P.fz = P.z - nz * r * 2; P.ax = P.x + nx * 1.6; P.az = P.z + nz * 1.6; }
    else { const a = (i / s.n) * 6.283 + t.uid, R = t.radius * 0.88 + r + 0.1; P.x = t.position.x + Math.cos(a) * R; P.z = t.position.z + Math.sin(a) * R; P.fx = t.position.x; P.fz = t.position.z; P.ax = P.x + Math.cos(a) * 1.5; P.az = P.z + Math.sin(a) * 1.5; } return P;
  }
  claim(u, t, nav) { if (u.spot && u.spot.set.t === t) return true; u.release(); const s = this.of(t); let best = -1, bd = 1e9; for (let i = 0; i < s.n; i++) { const o = s.occ[i]; if (o && o.alive && o.spot && o.spot.set === s) continue; const p = this.place(s, i, u.radius), d = (p.x - u.position.x) ** 2 + (p.z - u.position.z) ** 2 + (i > 4 && t.kind === 'gate' ? 9 : 0); if (d < bd && nav.insideSolid(p.x, p.z, 0) === null) { bd = d; best = i; } } if (best < 0) return false; s.occ[best] = u; u.spot = { set: s, i: best }; return true; }
  forget(t) { this.map.delete(t); }
  clear() { this.map.clear(); }
}
// ---------------------------------------------------------------- squads
export class Squad {
  constructor(id, type, lane, x, z, yaw) { this.id = id; this.type = type; this.lane = lane; this.members = []; this.phase = 'form'; this.like = type; this.ranged = type === 'archer' || type === 'mage'; this.faction = null; this.loose = 0; this.pace = 1; this.t = 0; this.x = x; this.z = z; this.yaw = yaw; this.wp = 1; this.cols = 1; this.gap = 1.75; this.size = 0; this.tgt = null; this.ladder = null; this.fled = false; this.v = 0; this.speed = 2.6; this.volley = 0; this.backT = 0; this.lag = 0; }
  slotOf(u, out) { const i = u.slot, L = this.ladder; if (u.carry && L && L.state === 'carried') { const lx = -(this.cols / 2 + 0.55) * this.gap, lz = L.bearers[0] === u ? 0.4 : -5.2; return this.toWorld(lx, lz, out); } const row = Math.floor(i / this.cols), n = Math.min(this.cols, this.size - row * this.cols), lx = ((i % this.cols) - (n - 1) / 2) * this.gap + (u.seed - 0.5) * (0.4 + this.loose), lz = -row * this.gap * 1.08 + (((u.seed * 7) % 1) - 0.5) * (0.35 + this.loose); return this.toWorld(lx, lz, out); }
  toWorld(lx, lz, out) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); out.x = this.x + lx * c + lz * s; out.z = this.z - lx * s + lz * c; return out; }
}
export class Brains {
  constructor(sys) { this.sys = sys; this.game = sys.game; this.nav = sys.nav; this.spots = new Spots(); this.squads = []; this.routers = []; this.fights = new Map(); this.roles = {}; this.strategist = null; this.squadStep = null; }
  reset() { this.squads.length = 0; this.routers.length = 0; this.spots.clear(); }
  // the fortification this lane goes for: weak, close and not yet crowded
  laneTarget(sq) {
    const W = this.game.world, side = LANES[sq.lane].side; if (sq.tgt && !sq.tgt.breached && sq.tgt.alive) return sq.tgt; if (this.strategist) { const t = this.strategist(sq, side); if (t) return (sq.tgt = t); } if (side === 'gate' && !W.gate.breached) return (sq.tgt = W.gate); const P0 = LANES[sq.lane].points, e = P0[P0.length - 1]; let best = null, bs = 1e9; for (const w of W.walls) { if (w.breached || (side !== 'gate' && w.def.side !== side) || w.def.attackable === false) continue; const s = hyp(w.def.x - e[0], w.def.z - e[1]) + (w.hp / w.maxHp) * 6 + this.targetLoad(w) * 0.5 + rnd(0, 4); if (s < bs) { bs = s; best = w; } } return (sq.tgt = best || W.keep);
  }
  targetLoad(t) { let n = 0; for (const s of this.squads) if (s.tgt === t) n += s.size; return n; }
  goalName(t) { return t.kind === 'gate' ? 'gate' : t.kind === 'wall' ? 'seg' + t.index : 'keep'; }
  // field through an open breach, when it is worth the walk
  through(u, max = 200) { const f = this.nav.field('keep', u.big); return f && this.nav.distance(f, u.position.x, u.position.z) < max ? f : null; }
  stepSquads(h) {
    const S = this.squads; for (let i = S.length - 1; i >= 0; i--) {
      const q = S[i]; if (!q.members.length) { S.splice(i, 1); continue; } q.t += h; q.size = q.members.length; if (this.squadStep) this.squadStep(q, h); if (q.phase === 'form') { if (q.t > 1.5) { q.phase = 'march'; q.t = 0; if (q.size > 4) this.sys.sound('warHorn', q.members[0].position, 6, 0.35); } }
      else if (q.phase === 'march') this.march(q, h); else if (q.phase === 'retreat') { q.backT -= h; if (q.backT <= 0) { q.phase = 'assault'; for (const m of q.members) if (m.state === 'retreating') m.state = 'approaching'; } }
      if (q.phase === 'form' || q.phase === 'march') this.ranks(q);
    }
  }
  march(q, h) {
    const pts = LANES[q.lane].points, ranged = q.ranged, nav = this.nav; if (q.wp >= pts.length) { this.assault(q); return; }
    const w = pts[q.wp]; let gx = w[0], gz = w[1]; const d = hyp(gx - q.x, gz - q.z); if (d < 2.5) { q.wp++; return; }
    if (!nav.lineFree(q.x, q.z, gx, gz) && (q.t * 60) % 20 < 1) { q.det = nav.field(`pt:${w[0]}:${w[1]}`); } else if (nav.lineFree(q.x, q.z, gx, gz)) q.det = null; if (q.det) { const o = nav.way(q.det, q.x, q.z, 7); if (o.block) { this.assault(q); return; } if (o.ok) { gx = o.x; gz = o.z; } }
    const yaw = Math.atan2(gx - q.x, gz - q.z), turn = Math.abs(angleDelta(q.yaw, yaw)); q.yaw = angleLerp(q.yaw, yaw, Math.min(1, h * 1.1)); const pace = q.speed * (q.pace || 1) * (q.lag > 5 ? 0.25 : q.lag > 2.6 ? 0.6 : 1) * (turn > 0.9 ? 0.45 : 1); q.v += (pace - q.v) * Math.min(1, h * 2); q.x += Math.sin(q.yaw) * q.v * h; q.z += Math.cos(q.yaw) * q.v * h;
    if ((q.poll = (q.poll || 0) - h) > 0) return; q.poll = 0.3; let lag = 0; for (const m of q.members) { q.slotOf(m, _q); lag = Math.max(lag, hyp(_q.x - m.position.x, _q.z - m.position.z)); } q.lag = lag;
    const T = this.laneTarget(q); if (hyp(T.position.x - q.x, T.position.z - q.z) < (ranged ? 40 : q.closeIn || 21)) { this.assault(q); return; } if (this.game.defenders.count) for (const e of this.game.defenders.query(q.x, q.z, ranged ? 32 : q.closeIn || 15, NEAR)) if (ranged || Math.abs(e.position.y - this.game.world.heightAt(q.x, q.z)) < 5) { this.assault(q); return; } for (const s of nav.structs) if (s.alive && s.kind !== 'trap' && hyp(s.position.x - q.x, s.position.z - q.z) - s.radius < (ranged ? 34 : 9)) { this.assault(q); return; }
  }
  // members hold their slot: match the anchor's velocity and correct the error
  ranks(q) {
    const s = Math.sin(q.yaw), c = Math.cos(q.yaw), mv = q.phase === 'march' ? q.v : 0, nav = this.nav; for (const u of q.members) { if (u.route || u.air) continue; q.slotOf(u, _q); const ex = _q.x - u.position.x, ez = _q.z - u.position.z, e = hyp(ex, ez); u.marching = true; u.state = q.phase === 'form' ? 'forming' : 'approaching';
      if (e > 7 || !nav.walkable(_q.x, _q.z)) { u.marching = false; if ((u.catchT = (u.catchT || 0) - 1 / 60) <= 0) { u.catchT = 0.3; const f = nav.field(`pt:${LANES[q.lane].points[Math.min(q.wp, LANES[q.lane].points.length - 1)].join(':')}`); this.follow(u, nav.lineFree(u.position.x, u.position.z, _q.x, _q.z) ? null : f, _q.x, _q.z); } continue; }
      let vx = s * mv + ex * 1.3, vz = c * mv + ez * 1.3; const v = hyp(vx, vz), m = u.speed * 1.3; if (v > m) { vx *= m / v; vz *= m / v; } if (e < 0.22 && mv < 0.1) vx = vz = 0; u.dvx = vx; u.dvz = vz; u.fyaw = q.yaw; }
  }
  assault(q) { q.phase = 'assault'; q.t = 0; const T = this.laneTarget(q); for (const u of q.members) { u.marching = false; u.think = rnd(0, 0.5); if (u.state !== 'staggered') u.state = 'approaching'; }
    const L = q.ladder; if (L && L.seg < 0) { let idx = T.kind === 'wall' ? T.index : -1; const near = [...WALL_SEGMENTS].filter((d) => !this.game.world.walls[d.index].breached && d.attackable !== false).sort((a, b) => hyp(a.x - q.x, a.z - q.z) + (a.index === idx ? -6 : 0) - hyp(b.x - q.x, b.z - q.z) - (b.index === idx ? -6 : 0)); for (const d of near.slice(0, 6)) if (this.sys.ladders.assign(L, d.index)) break; } }
  onLoss(u) { const q = u.squad; if (!q) return; const i = q.members.indexOf(u); if (i >= 0) q.members.splice(i, 1); q.members.forEach((m, k) => (m.slot = k)); q.size = q.members.length; if (q.phase === 'assault' && !q.fled && q.start >= 7 && q.size > 1 && q.size <= q.start * 0.28 && (q.like === 'infantry' || q.like === 'archer') && !q.steadfast) { q.fled = true; if (Math.random() < 0.55 && q.members.every((m) => !m.inside && !m.route)) { q.phase = 'retreat'; q.backT = rnd(6, 10); for (const m of q.members) { m.release(); m.tgt = null; if (!m.carry) m.state = 'retreating'; } } } }
  // ---- per unit ------------------------------------------------------------------------------------------------------
  // walk toward (x,z) directly or along a field. Returns the blocking player tower, if any
  follow(u, f, x, z) { u.going = true; if (!f) { u.mx = x; u.mz = z; return null; } const o = this.nav.way(f, u.position.x, u.position.z); if (!o.ok) { u.mx = x ?? u.position.x; u.mz = z ?? u.position.z; return null; } let ox = 0, oz = 0; const dx = o.x - u.position.x, dz = o.z - u.position.z, l = hyp(dx, dz); if (!o.block && l > 4) { const k = (u.seed - 0.5) * 2.6; ox = (-dz / l) * k; oz = (dx / l) * k; if (!this.nav.walkable(o.x + ox, o.z + oz)) ox = oz = 0; } u.mx = o.x + ox; u.mz = o.z + oz; return o.block; }
  // move to a spot on target t and swing. False when no room
  engage(u, t, f) {
    if (!this.spots.claim(u, t, this.nav)) return false; const s = u.spot, p = this.spots.place(s.set, s.i, u.radius), x = u.position.x, z = u.position.z, d = hyp(p.x - x, p.z - z); u.tgt = t;
    if (d < 0.5 || (d < 1.1 && u.state === 'attacking')) { u.fp.x = p.fx; u.fp.z = p.fz; u.face = u.fp; u.state = 'attacking'; u.going = d > 0.25; u.mx = p.x; u.mz = p.z; this.swing(u); return true; }
    if (u.state === 'attacking') u.state = 'approaching'; u.face = null; if (d < 2.4 || this.nav.lineFree(x, z, p.ax, p.az)) { u.going = true; if (d > 2.6) { u.mx = p.ax; u.mz = p.az; if (hyp(p.ax - x, p.az - z) < 1.2) { u.mx = p.x; u.mz = p.z; } } else { u.mx = p.x; u.mz = p.z; } }
    else { const b = this.follow(u, f, p.x, p.z); if (b && b !== t) u.block = b; } return true;
  }
  swing(u) {
    if (u.cool > 0 || u.busy || u.stunT > 0) return; const D = u.def, C = D.clips ? D.clips[Math.floor(Math.random() * D.clips.length)] : u.like === 'brute' ? (Math.random() < 0.6 ? 'smash' : 'sweep') : u.like === 'mage' || u.like === 'archer' ? 'thrust' : ['chop', 'slash', 'thrust'][Math.floor(Math.random() * 3)]; const pace = (1 + Math.min(0.12, u.level * 0.01)) * (D.clipRate || 1); u.cool = Math.max(D.rate, (CLIPS[C][0] / (D.clipRate || 1)) * 1.02) * rnd(0.92, 1.18); u.play(C, this.hitMelee, pace); if (u.like === 'brute') this.sys.sound('sword', u.position, 0.15, 0.3);
  }
  hitMelee = (u) => {
    const t = u.tgt, G = this.game; if (!t || !t.alive) return; const w = mobile(t); const s = Math.sin(u.yaw), c = Math.cos(u.yaw); _p.set(u.position.x + s * 1.25, u.position.y + 1.35, u.position.z + c * 1.25); if (w && hyp(t.position.x - u.position.x, t.position.z - u.position.z) > (u.def.reach || 2.6) + (t.radius || 0.45)) return;
    const D = u.def, heavy = D.heavy ?? u.like === 'brute', type = D.hitType || (heavy ? 'blunt' : 'pierce'), dmg = u.dmg * rnd(0.85, 1.15) * (1 + Math.min(1.5, u.rage) * 0.35), dealt = G.damage.applyDamage(t, dmg, u, { type, pen: D.pen, point: _p }); if (D.onHit) D.onHit(u, t, dealt);
    if (D.cleave && w) { let n = D.cleave; for (const e of G.defenders.query(u.position.x, u.position.z, (D.reach || 2.6) + 0.6, CUTS)) if (n > 0 && e !== t && Math.abs(e.position.y - u.position.y) < 2 && (e.position.x - u.position.x) * s + (e.position.z - u.position.z) * c > -0.2) { n--; G.damage.applyDamage(e, dmg * 0.7, u, { type, point: e.position }); if (D.onHit) D.onHit(u, e, dmg); } } const stone = t.kind === 'wall' || t.kind === 'keep', now = this.sys.sound(heavy ? (stone ? 'stoneHit' : 'woodHit') : 'sword', _p, 0.06, heavy ? 0.7 : 0.45); if (now) { if (stone) { G.fx.spawn('sparks', _p, { scale: heavy ? 0.8 : 0.45 }); if (heavy) G.fx.spawn('stoneHit', _p, { scale: 0.5 }); } else if (!w) G.fx.spawn('woodHit', _p, { scale: heavy ? 0.8 : 0.4 }); else G.fx.spawn('hit', _p, {}); }
  };
  // player towers, traps and work crews close enough to be worth a detour
  nearby(u) {
    const x = u.position.x, z = u.position.z; if (u.tauntT > 0 && u.tauntBy.alive && !u.tauntBy.untouchable && Math.abs(u.tauntBy.position.y - u.position.y) < 3) return u.tauntBy; if (u.tgt && u.tgt.alive && !u.tgt.untouchable && mobile(u.tgt) && hyp(u.tgt.position.x - x, u.tgt.position.z - z) < 7) return u.tgt; const foe = this.foeNear(u, u.inside ? 9 : 7); if (foe) return foe; let best = null, bd = u.inside ? 6 : 5; for (const c of this.game.defense.crews) if (c.members) for (const m of c.members) if (m.alive !== false) { const d = hyp(m.position.x - x, m.position.z - z); if (d < bd && Math.abs(m.position.y - u.position.y) < 2 && this.nav.lineFree(x, z, m.position.x, m.position.z)) { bd = d; best = m; } } if (best) return best;
    if (u.block && u.block.alive) return u.block; u.block = null; const keen = u.def.keen ?? (u.like === 'brute' ? 0.8 : 0.5); bd = 1e9; for (const s of this.nav.structs) { if (!s.alive) continue; const trap = s.kind === 'trap'; if (u.seed > (trap ? 0.3 : keen)) continue; const d = hyp(s.position.x - x, s.position.z - z) - s.radius; if (d < (trap ? 2.5 : 9) && d < bd) { bd = d; best = s; } } return best;
  }
  // a soldier, hero or ally worth fighting: close, on our level, reachable and not already mobbed. Whoever struck us last comes first
  foeNear(u, r) {
    const D = this.game.defenders; if (!D.count) return null; const p = u.position; let best = null, bs = 1e9; const g = u.grudge;
    for (const e of D.query(p.x, p.z, r + 3, NEAR)) { if (Math.abs(e.position.y - p.y) > 2.2) continue; const d = hyp(e.position.x - p.x, e.position.z - p.z) - (e.radius || 0.45), full = e.mob >= (e.kind === 'hero' ? 7 : 4); if (d > (e === g ? r + 3 : r) || (full && d > 1.6)) continue; const s = d + e.mob * 0.9 - (e.threat || 1) * 0.8 - (e === g ? 3 : 0); if (s < bs && this.nav.lineFree(p.x, p.z, e.position.x, e.position.z)) { bs = s; best = e; } }
    return best;
  }
  // how many enemies are on each defender (spreads the pressure)
  countMobs() { for (const e of this.game.defenders.list) e.mob = 0; for (const u of this.sys.list) if (u.tgt && u.tgt.alive && u.tgt.mob !== undefined && mobile(u.tgt)) u.tgt.mob++; }
  melee(u) {
    const nav = this.nav, q = u.squad; u.face = null; const near = this.nearby(u);
    if (near) { if (mobile(near)) { const d = hyp(near.position.x - u.position.x, near.position.z - u.position.z) - Math.max(0, (near.radius || 0.45) - 0.45); u.release(); u.tgt = near; if (d < (u.def.close || 1.9)) { u.going = false; u.state = 'attacking'; u.face = near.position; this.swing(u); } else { u.state = 'approaching'; u.going = true; u.mx = near.position.x; u.mz = near.position.z; } return; } if (this.engage(u, near, nav.field(`pt:${Math.round(near.position.x)}:${Math.round(near.position.z + near.radius + 1.8)}`))) return; }
    const K = this.through(u), keep = this.game.world.keep; if (K) { if (u.carry) this.dropLadder(u); if (nav.distance(K, u.position.x, u.position.z) < 26 || u.inside) { if (this.engage(u, keep, K)) return; } else { u.release(); u.tgt = null; } u.state = 'approaching'; const b = this.follow(u, K, KEEP.x, KEEP.z); if (b) u.block = b; return; }
    if (u.carry && u.ladder) { this.bear(u); return; } if (q && this.scale(u, q)) return;
    const T = this.laneTarget(q || this.alone(u)), f = nav.field(this.goalName(T)); if (this.engage(u, T, f)) return;
    // no elbow room: take the neighbouring section, else wait behind the front rank
    if (T.kind === 'wall' || T.kind === 'gate') { const W = this.game.world.walls; let alt = null, ad = 1e9; for (const w of W) { if (w.breached || w === T) continue; const d = hyp(w.def.x - T.position.x, w.def.z - T.position.z); if (d < 17 && d < ad && this.free(w)) { ad = d; alt = w; } } if (alt && this.engage(u, alt, nav.field('seg' + alt.index))) return; }
    const n = T.def && T.def.normal ? T.def.normal : { x: 0, z: 1 }, r = 4 + u.seed * 5, a = (((u.seed * 13) % 1) - 0.5) * 8; u.state = 'idle'; const px = T.position.x + n.x * (r + 1.6) + n.z * a, pz = (T.kind === 'gate' ? GATE.passageZ1 : T.position.z) + n.z * (r + 1.6) - n.x * a; if (hyp(px - u.position.x, pz - u.position.z) > 2) { u.state = 'approaching'; this.follow(u, nav.lineFree(u.position.x, u.position.z, px, pz) ? null : f, px, pz); } else { u.going = false; u.face = T.position; if (!u.clip && Math.random() < 0.06) u.play('cheer'); }
  }
  // a man without a squad still has a lane, a faction and a target of his own
  alone(u) { return (u.solo = u.solo || { lane: u.lane, tgt: null, faction: u.faction, type: u.type, like: u.like, solo: true }); }
  free(t) { const s = this.spots.of(t); let n = 0; for (const o of s.occ) if (!o || !o.alive || !o.spot || o.spot.set !== s) n++; return n > 1; }
  // ---- ladders ---------------------------------------------------------------------------------------------------------
  dropLadder(u) { const L = u.ladder; if (L && L.state === 'carried') { L.state = 'down'; L.t = 6; L.raises = 9; L.y = this.game.world.heightAt(L.x, L.z) + 0.12; for (const m of L.bearers) if (m) { m.carry = false; m.ladder = null; } } u.carry = false; }
  bear(u) {
    const L = u.ladder; if (L.state !== 'carried') { u.carry = false; if (L.state !== 'raising') u.ladder = null; u.going = false; u.face = L.seg >= 0 ? WALL_SEGMENTS[L.seg] : null; return; } if (L.seg < 0 || this.game.world.walls[L.seg].breached) { L.seg = -1; const T = this.laneTarget(u.squad); let ok = false; for (const k of [0, 1, -1, 2, -2]) { const i = (T.kind === 'wall' ? T.index : 0) + k; if (WALL_SEGMENTS[i] && !this.game.world.walls[i].breached && this.sys.ladders.assign(L, i)) { ok = true; break; } } if (!ok) { this.dropLadder(u); return; } }
    const n = WALL_SEGMENTS[L.seg].normal, back = L.bearers[1] === u && L.bearers[0] !== u ? 5.6 : 0.2, x = L.base.x + n.x * back, z = L.base.z + n.z * back, d = hyp(x - u.position.x, z - u.position.z); u.state = 'approaching'; u.release(); u.atBase = d < 1.4; if (u.atBase) { u.going = false; u.face = WALL_SEGMENTS[L.seg]; const [a, b] = L.bearers; if ((!a || a.atBase) && (!b || b.atBase)) this.sys.ladders.raise(L); } else this.follow(u, this.nav.lineFree(u.position.x, u.position.z, x, z) ? null : this.nav.field('seg' + L.seg), x, z);
  }
  scale(u, q) {
    if (!u.canCarry) return false; let L = null; for (const l of this.sys.ladders.list) if ((l.squad === q || l.seg >= 0) && (l.state === 'ready' || (l.state === 'raising' && l.squad === q)) && hyp(l.base.x - u.position.x, l.base.z - u.position.z) < (l.squad === q ? 40 : 13)) { L = l; if (l.squad === q) break; } if (!L || (!u.climber && L.squad !== q) || (!u.climber && u.seed > 0.3)) return false; let queue = 0; for (const m of this.sys.list) if (m.queue === L && m !== u) queue++; if (u.queue !== L && queue > 7) return false; u.queue = L; u.release(); u.tgt = null; u.face = null;
    this.sys.ladders.climbPoint(L, 0, _p); const n = WALL_SEGMENTS[L.seg].normal, d = hyp(_p.x - u.position.x, _p.z - u.position.z); u.state = 'approaching';
    if (d < 1.15 && this.sys.ladders.canStart(L)) { u.route = wallRoute(this.game, L); u.ri = 0; u.ladder = L; u.carry = false; u.queue = null; L.climbers.push(u); L.used++; u.climbY = 0; u.state = 'climbing'; u.going = false; u.stop(); this.routers.push(u); return true; }
    const wait = L.climbers.length >= 4 || L.state !== 'ready' ? 1.8 + u.seed * 2.4 : 0, a = (((u.seed * 17) % 1) - 0.5) * 2.4, x = _p.x + n.x * wait + n.z * (wait ? a : 0), z = _p.z + n.z * wait - n.x * (wait ? a : 0); this.follow(u, this.nav.lineFree(u.position.x, u.position.z, x, z) ? null : this.nav.field('seg' + L.seg), x, z); if (hyp(x - u.position.x, z - u.position.z) < 0.6 && wait) { u.going = false; u.face = WALL_SEGMENTS[L.seg]; } return true;
  }
  stepRoute(u, h) {
    const R = u.route, L = u.ladder, A = u.actor, p = u.position; const leg = R[u.ri]; let v = 0; if (u.stunT > 0) v = 0; else v = u.ts; u.velocity.set(0, 0, 0);
    if (leg.mode === 'climb') { if (!L || L.state !== 'ready') { u.thrown(L); return; } let gap = 9; for (const o of L.climbers) if (o !== u && o.climbY > u.climbY && o.route && o.ri === 0) gap = Math.min(gap, o.climbY - u.climbY); if (gap < 2.5) v = 0; u.climbY += 1.5 * v * h; const top = leg.p.y - L.base.y; this.sys.ladders.climbPoint(L, Math.min(u.climbY, top), _p); const k = Math.min(1, h * 9); p.x += (_p.x - p.x) * k; p.z += (_p.z - p.z) * k; p.y += (_p.y - p.y) * Math.min(1, h * 14); const d = WALL_SEGMENTS[L.seg].normal; u.turn(Math.atan2(-d.x, -d.z), 9, h); A.mode = 'climb'; u.state = 'climbing'; if (u.climbY >= top) { u.ri++; } return; }
    const speed = leg.mode === 'vault' ? 1.9 : leg.mode === 'rope' ? 3.2 : leg.mode === 'stairs' ? 2.1 : u.speed * 0.8; let dx = leg.p.x - p.x, dy = leg.p.y - p.y, dz = leg.p.z - p.z; const d = hyp(dx, dy, dz); if (u.ri > 1) for (const o of this.routers) if (o !== u && o.route && o.ri >= 1) { const ox = o.position.x - p.x, oz = o.position.z - p.z, q = hyp(ox, oz); if (q < 1.15 && Math.abs(o.position.y - p.y) < 1.5 && (ox * dx + oz * dz > 0.3 * q * hyp(dx, dz)) && (o.ri > u.ri || o.uid < u.uid || o.ri === u.ri)) { v = 0; break; } }
    const m = speed * v * h; if (d <= m + 0.02) { p.copy(leg.p); u.ri++; if (u.ri >= 3 && u.ladder) u.ladder = null; if (u.ri >= R.length) { u.route = null; u.ladder = null; u.inside = true; u.state = 'approaching'; A.mode = 'move'; A.lift = 0; u.think = 0; const i = this.routers.indexOf(u); if (i >= 0) this.routers.splice(i, 1); return; } } else if (d > 0) { p.x += (dx / d) * m; p.y += (dy / d) * m; p.z += (dz / d) * m; u.velocity.set((dx / d) * speed * v, 0, (dz / d) * speed * v); }
    A.mode = leg.mode === 'rope' ? 'climb' : 'move'; A.lift = 1; if (hyp(dx, dz) > 0.15) u.turn(Math.atan2(dx, dz) + (leg.mode === 'rope' ? Math.PI : 0), 8, h); u.state = 'climbing';
  }
  // ---- bows -----------------------------------------------------------------------------------------------------------
  pickShot(u, range) {
    const x = u.position.x, z = u.position.z, W = this.game.world; if (u.tauntT > 0 && u.tauntBy.alive && !u.tauntBy.untouchable && hyp(u.tauntBy.position.x - x, u.tauntBy.position.z - z) < range) return u.tauntBy; let best = null, bs = 1e9; for (const s of this.nav.structs) { if (!s.alive || s.kind === 'trap') continue; const d = hyp(s.position.x - x, s.position.z - z) - s.radius; if (d > range) continue; const k = d * (0.7 + 0.6 * ((u.seed * 31 + s.uid * 0.37) % 1)); if (k < bs) { bs = k; best = s; } } for (const c of this.game.defense.crews) if (c.members) for (const m of c.members) if (m.alive !== false) { const d = hyp(m.position.x - x, m.position.z - z); if (d < range && d * 0.55 < bs) { bs = d * 0.55; best = m; } } for (const e of this.game.defenders.list) if (e.alive && !e.untouchable) { const d = hyp(e.position.x - x, e.position.z - z), k = (d * (0.55 + 0.5 * ((u.seed * 17 + e.uid * 0.37) % 1)) + e.mob * 1.5) / (e.threat || 1); if (d < range && k < bs) { bs = k; best = e; } } if (best) return best;
    if (this.through(u)) { if (hyp(KEEP.x - x, KEEP.z - z) - KEEP.half < range * 0.9) return W.keep; return null; } const T = this.laneTarget(u.squad || this.alone(u)); return hyp(T.position.x - x, T.position.z - z) < range ? T : null;
  }
  shotPoint(u, t, out) { if (t.kind === 'wall') { const d = t.def, a = rnd(-0.42, 0.42) * d.length; return out.set(d.x + a * Math.cos(d.yaw) + d.normal.x * 1.2, PLATEAU_Y + rnd(8.6, 11.2), d.z - a * Math.sin(d.yaw) + d.normal.z * 1.2); } if (t.kind === 'gate') return out.set(rnd(-7, 7), PLATEAU_Y + rnd(4, 11.5), GATE.passageZ1 - 0.5); if (t.kind === 'keep') return out.set(KEEP.x + rnd(-6, 6), PLATEAU_Y + rnd(5, 18), KEEP.z + KEEP.half * Math.sign(u.position.z - KEEP.z || 1)); return out.set(t.position.x + rnd(-0.8, 0.8), t.position.y + (t.height || 2.2) * rnd(0.55, 0.92), t.position.z + rnd(-0.8, 0.8)); }
  ranged(u, range, act) {
    const hold = range * (0.70 + 0.22 * u.seed), x = u.position.x, z = u.position.z, nav = this.nav; if (!u.tgt || !u.tgt.alive || u.tgt.untouchable || u.retarget <= 0 || (u.tgt.breached && u.tgt.kind !== 'keep')) { u.tgt = this.pickShot(u, u.tgt ? range : hold); u.retarget = rnd(4, 8); } const t = u.tgt;
    if (t && hyp(t.position.x - x, t.position.z - z) - (t.kind === 'keep' ? KEEP.half : t.kind === 'wall' || t.kind === 'gate' || mobile(t) ? 0 : t.radius) < range + 1) { u.going = false; u.face = t.position; act(u, t); return; }
    u.tgt = null; u.state = 'approaching'; u.face = null; const K = this.through(u), T = K ? null : this.laneTarget(u.squad || this.alone(u)), b = this.follow(u, K || nav.field(this.goalName(T)), T ? T.position.x : KEEP.x, T ? T.position.z : KEEP.z); if (b) u.tgt = b;
  }
  archer(u) {
    // somebody right in front of the bow: use the knife
    const c = this.close(u); if (c) { u.tgt = c; u.face = c.position; u.going = false; u.state = 'attacking'; this.swing(u); return; } this.ranged(u, u.def.range * this.sys.rangeK, this.shoot);
  }
  close(u) { for (const c of this.game.defense.crews) if (c.members) for (const m of c.members) if (m.alive !== false && hyp(m.position.x - u.position.x, m.position.z - u.position.z) < 1.8 && Math.abs(m.position.y - u.position.y) < 1.5) return m; for (const e of this.game.defenders.query(u.position.x, u.position.z, 2.4, NEAR)) if (Math.abs(e.position.y - u.position.y) < 1.5) return e; return null; }
  shoot = (u, t) => { u.state = 'attacking'; this.shotPoint(u, t, _t); const d = hyp(_t.x - u.position.x, _t.z - u.position.z); u.aim = Math.atan2(_t.y - u.position.y - 1.8, d) + 0.004 * d; if (u.cool > 0 || u.busy || u.stunT > 0) return; const want = Math.atan2(_t.x - u.position.x, _t.z - u.position.z); if (Math.abs(angleDelta(u.yaw, want)) > 0.35) return; const q = u.squad; u.cool = u.def.rate * rnd(0.98, 1.2); if (q && q.volley > this.game.time) u.cool = 0.08; else if (q && Math.random() < 0.2) q.volley = this.game.time + 0.3; u.play(u.def.shootClip || 'shoot', this.loose); };
  loose = (u) => { const t = u.tgt; if (!t || !t.alive) return; if (u.def.letFly) { u.def.letFly(u, t); return; } if (!this.sys.stage.socket(u.actor, 'haL', _p)) _p.set(u.position.x, u.position.y + 1.8, u.position.z); this.shotPoint(u, t, _t); const d = _p.distanceTo(_t); this.game.projectiles.fire({ type: 'arrow', from: _p, to: _t, target: t, speed: 40 + d * 0.25, arc: 0.18 + d * 0.006, damage: u.dmg * (1 + u.rage * 0.3), damageType: 'pierce', team: 'attacker', source: u, inaccuracy: 0.6 + d * 0.022 }); this.sys.sound('bow', _p, 0.07, 0.4); };
  // ---- mages ----------------------------------------------------------------------------------------------------------
  mage(u) {
    if (u.busy) return; const G = this.game, S = this.sys; if (u.wardCd <= 0) { let n = 0; const pick = S.tmp; pick.length = 0; S.query(u.position.x, u.position.z, 15, pick); pick.sort((a, b) => b.maxHp * (b.hp / b.maxHp < 0.9 ? 1.4 : 1) - a.maxHp * (a.hp / a.maxHp < 0.9 ? 1.4 : 1)); u.wards = []; for (const e of pick) if (n < 3 && e.shield <= 0 && !e.route && e.type !== 'skeleton' && e.alive) { u.wards.push(e); n++; } if (n >= 2) { u.wardCd = rnd(13, 18); u.going = false; u.state = 'casting'; S.sound('magicCast', u.position, 0.1, 0.7); G.fx.spawn('runeCircle', u.position, { radius: 2.2, duration: 1.8, color: 0x9a5cff, kind: 'cast' }); u.play('ward', this.ward); return; } u.wardCd = 2; }
    if (u.squad && u.squad.phase !== 'assault') return;
    if (u.summonCd <= 0 && S.roomFor(4) >= 3 && S.stage.room('skeleton') > 4 && (u.squad ? u.squad.phase === 'assault' : true)) { const s = Math.sin(u.yaw), c = Math.cos(u.yaw); for (const r of [6, 4, 8]) { const x = u.position.x + s * r, z = u.position.z + c * r; if (!this.nav.walkable(x, z) || !this.nav.lineFree(u.position.x, u.position.z, x, z)) continue; u.summonCd = rnd(20, 27); u.sum = { x, z }; u.going = false; u.state = 'casting'; _p.set(x, G.world.heightAt(x, z), z); G.fx.spawn('runeCircle', _p, { radius: 3.2, duration: 4.2, color: 0x7bff6a, kind: 'summon' }); S.sound('summon', _p, 0.3, 0.9); u.play('summon', this.summon); return; } u.summonCd = 3; }
    this.ranged(u, u.def.range * this.sys.rangeK, this.bolt);
  }
  ward = (u) => { for (const e of u.wards) if (e.alive) { e.giveShield(e.big ? 260 : 45 + e.maxHp * 0.35, 14); } this.sys.sound('shieldUp', u.position, 0.1, 0.8); };
  summon = (u) => { const n = 3 + Math.floor(Math.random() * 3), G = this.game; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + u.seed * 6, r = 1.0 + 1.2 * ((i * 0.618) % 1), x = u.sum.x + Math.cos(a) * r, z = u.sum.z + Math.sin(a) * r; if (!this.nav.walkable(x, z)) continue; const e = this.sys.spawn('skeleton', { x, z }, { lane: u.lane, level: u.level, rise: true, yaw: u.yaw, faction: u.faction }); if (!e) break; _p.set(x, e.position.y, z); G.fx.spawn('summon', _p, { duration: 1.8, radius: 0.9 }); } };
  bolt = (u, t) => { u.state = 'attacking'; if (u.cool > 0 || u.busy || u.stunT > 0) return; const want = Math.atan2(t.position.x - u.position.x, t.position.z - u.position.z); if (Math.abs(angleDelta(u.yaw, want)) > 0.4) return; u.cool = u.def.rate * rnd(0.95, 1.2); u.state = 'casting'; u.play('cast', this.hurl); if (u.chargeFx) u.chargeFx.stop(); u.chargeFx = this.game.fx.attach('charge', u.tip, { color: 0xff7a2a, duration: 1.45, scale: 0.8 }); this.sys.sound('charge', u.position, 0.2, 0.5); };
  hurl = (u) => { if (u.chargeFx) { u.chargeFx.stop(); u.chargeFx = null; } const t = u.tgt; if (!t || !t.alive) return; _p.copy(u.tip); this.shotPoint(u, t, _t); if (t.kind === 'wall' || t.kind === 'gate') _t.y = Math.min(_t.y, PLATEAU_Y + 6); this.game.projectiles.fire({ type: 'fireball', from: _p, to: _t, target: t, speed: 27, damage: u.dmg, radius: 3.4, damageType: 'fire', team: 'attacker', source: u, inaccuracy: 0.9, scale: 1 }); this.sys.sound('fireWhoosh', _p, 0.1, 0.8); };
  // ---- movement ---------------------------------------------------------------------------------------------------------
  decide(u) {
    u.inside = this.game.world.isInsideCastle(u.position.x, u.position.z); if (u.riseT > 0) return; if (u.squad && (u.squad.phase === 'form' || u.squad.phase === 'march') && u.like !== 'mage' && !u.def.marches) return; if (u.squad && u.squad.phase === 'march') { if (u.like === 'mage' && !(u.wardCd <= 0)) return; }
    if (u.state === 'retreating' && u.squad.phase === 'retreat') { const pts = LANES[u.lane].points, w = pts[Math.max(0, pts.length - 2)]; const d = hyp(w[0] - u.position.x, w[1] - u.position.z); if (d > 5) this.follow(u, this.nav.field(`pt:${w[0]}:${w[1]}`), w[0], w[1]); else { u.going = false; u.face = this.laneTarget(u.squad).position; } return; }
    if (u.fearT > 0) return; const role = u.def.role && this.roles[u.def.role]; if (role) role(u); else if (u.like === 'archer') this.archer(u); else if (u.like === 'mage') this.mage(u); else { this.melee(u); u.retarget = 0; }
  }
  // wedged units re-plan, then step back onto free ground
  watch(u, h) { u.stuckT += h; if (u.stuckT < 3) return; const d = hyp(u.position.x - u.sx, u.position.z - u.sz); u.sx = u.position.x; u.sz = u.position.z; u.stuckT = 0; if (d > 0.6 || !u.going || u.busy || u.state === 'attacking' || u.stunT > 0 || u.ts < 0.6) { u.stuckN = 0; return; } u.stuckN++; u.release(); u.tgt = null; u.block = null; const a = Math.random() * 6.283, r = 1.5 + u.stuckN; const [x, z] = this.nav.nearestFree(u.position.x + Math.cos(a) * r, u.position.z + Math.sin(a) * r); u.nudge = 0.9; u.nx = x; u.nz = z; if (u.stuckN > 4) { const f = this.nav.nearestFree(u.position.x, u.position.z); u.position.x = f[0]; u.position.z = f[1]; u.stuckN = 0; if (u.queue) { u.climber = false; u.queue = null; } } }
}
