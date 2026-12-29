import { PLATEAU_Y } from '@core/config.js';
import { nextId } from '@core/utils.js';
import { DEF, FORMATIONS, NAMES, RANKS } from './classes.js';
import { goalAt, layout } from './formation.js';
// ============================================================================
// SQUAD — what men do together: one order, one formation, one mood. Thinks three times a second.
//   order {type:'defend'|'move'|'attack'|'hold'|'follow'|'return'|'retreat'|'patrol', goal, target?, pts?}
// Tactics: the wounded change places with the fresh men behind them, squads near archers catch whoever goes for the archers, broken squads run to the keep and
// rally there, charges are ridden in three phases (gather, run, melee), and ladders or breaches near their post draw the defenders over.
// ============================================================================
const { min, max, hypot, abs, sin, cos } = Math, foes = [];
export class Squad {
  constructor(army, cls, name) { Object.assign(this, { army, game: army.game, id: nextId(), cls, def: DEF[cls], name: name || pickName(army, cls), units: [], strength: 0, order: { type: 'defend', goal: null }, formation: 'line', wide: 1, mood: 65, broken: false, brokenT: 0, target: null, spread: false, mean: 0, think: Math.random() * 0.3, relay: 0, sawFoe: -99, charge: null, chargeT: 0, mounted: false, temporary: false, left: Infinity, free: false, kills: 0, nights: 0, away: null, group: 0, prev: null, lost: 0, alarm: 0 }); }
  get F() { return FORMATIONS[this.formation]; }
  get alive() { return this.units.length > 0; }
  get hp() { let a = 0; for (const u of this.units) a += u.hp; return a; }
  get maxHp() { let a = 0; for (const u of this.units) a += u.maxHp; return a; }
  get level() { let a = 0; for (const u of this.units) a += u.level; return this.units.length ? Math.round(a / this.units.length) : 1; }
  get rank() { return RANKS[this.level - 1]; }
  center(out) { let x = 0, y = 0, z = 0; const n = this.units.length || 1; for (const u of this.units) { x += u.position.x; y += u.position.y; z += u.position.z; } return out.set(x / n, y / n, z / n); }
  add(u) { this.units.push(u); this.strength = max(this.strength, this.units.length); this.relay = 0.05; }
  remove(u) { const i = this.units.indexOf(u); if (i >= 0) this.units.splice(i, 1); this.relay = min(this.relay > 0 ? this.relay : 9, this.F.ring || this.F.wall || this.F.brace ? 0.5 : 1.4); if (i === 0 && this.units[0]) this.units[0].dress(); }
  set(type, goal, target = null) { this.order = { type, goal, target }; this.target = target && target.alive ? target : null; this.charge = null; for (const u of this.units) { u.work = null; u.kiteT = 0; if (type !== 'attack') u.tgt = null; } this.alarm = 0; this.place(); }
  setFormation(id) { if (!this.def.forms.includes(id)) id = 'line'; if (id === this.formation) return false; this.formation = id; this.charge = null; this.mount(); this.place(); return true; }
  // everybody gets a slot; nearest man to nearest slot, strong men in front
  place() {
    const g = this.order.goal; if (!g || !this.units.length) return; const taken = []; for (const s of this.army.squads) if (s !== this) for (const u of s.units) if (u.slot) taken.push(u.slot); const slots = layout(this.game, g, this.formation, this.units.length, taken, this.mounted ? 1.7 : this.wide); this.relay = 0; this.ver = this.game.paths.version;
    const left = [...this.units]; slots.sort((a, b) => a.rank - b.rank); for (const s of slots) { let b = 0, bd = 1e9; for (let i = 0; i < left.length; i++) { const u = left[i], p = u.position, d = hypot(p.x - s.x, p.z - s.z) + abs(p.y - s.y) * 2 + (s.rank === 0 && u.hp < u.maxHp * 0.4 ? 25 : 0); if (d < bd) { bd = d; b = i; } } const u = left.splice(b, 1)[0]; u.slot = s; u.think = min(u.think, 0.06 * Math.random()); }
  }
  // knights ride whenever there is ground for it
  mount() { const want = this.cls === 'knight' && this.army.horses && this.wantHorses !== false && (!this.order.goal || this.order.goal.kind === 'ground') && this.formation !== 'shieldwall' && this.formation !== 'circle'; if (want === this.mounted) return; if (want && this.units.some((u) => u.lv !== 'ground' || u.air || u.hideT > 0)) return; let ok = 0; for (const u of this.units) if (want ? this.army.saddle(u) : this.army.dismount(u)) ok++; this.mounted = want && ok > 0; if (ok) this.place(); }
  shaken(f) { this.mood = max(0, this.mood - f * 9 / max(1, this.units.length)); }
  lag(u) { const g = u.slot; return g ? max(0.82, min(1.2, 1 + (hypot(g.x - u.position.x, g.z - u.position.z) - this.mean) * 0.05)) : 1; }

  step(h) {
    if (this.temporary && (this.left -= h) <= 0) { this.army.dismiss(this, true); return; } if (this.chargeT > 0) this.chargeT -= h; if (this.relay > 0 && (this.relay -= h) <= 0) this.place(); if (this.charge) this.stepCharge(h);
    if ((this.think -= h) > 0) return; const dt = 0.33; this.think = 0.3 + Math.random() * 0.06; const o = this.order, E = this.game.enemies, A = this.army, U = this.units; if (!U.length) return;
    if (this.ver !== this.game.paths.version && o.goal) { if (o.goal.kind === 'wall' && this.game.world.walls[o.goal.seg].breached) { const g = goalAt(this.game, o.goal.x - sin(o.goal.yaw) * 5, PLATEAU_Y, o.goal.z - cos(o.goal.yaw) * 5, o.goal.yaw); o.goal = g; A.say(this, 'The wall is gone. Holding the breach!', 'warn'); } this.place(); }
    let m = 0; for (const u of U) if (u.slot) m += hypot(u.slot.x - u.position.x, u.slot.z - u.position.z); this.mean = m / U.length; this.spread = this.mean > 6 && U.length > 1;
    this.mount(); this.feel(dt); if (this.broken) return;
    if (o.type === 'follow') { const H = this.game.hero, e = H && H.active; if (!e || !e.alive) { if (!o.waited) { o.waited = true; o.goal = this.here(); this.place(); } } else { o.waited = false; const p = e.position, g = o.goal, yaw = e.yaw ?? 0, k = this.formation === 'circle' ? 0 : -3.2 - (o.rank || 0) * 2.4; const x = p.x + sin(yaw) * k + cos(yaw) * (o.side || 0), z = p.z + cos(yaw) * k - sin(yaw) * (o.side || 0); if (!g || hypot(g.x - x, g.z - z) > 1.6 || abs((g.y || 0) - p.y) > 2) { o.goal = goalAt(this.game, x, p.y, z, yaw); this.place(); } } }
    else if (o.type === 'attack') {
      if (this.target && !this.target.alive) this.target = null; const c = this.center(A.tmp); if (!this.target) { const g = o.goal, far = g && hypot(g.x - c.x, g.z - c.z) > 5 && !o.arrived; if (!far) o.arrived = true; this.target = far ? null : E.nearest(c.x, c.z, 18, (e) => abs(e.position.y - c.y) < 4); if (!this.target && !far) { this.order = { type: 'defend', goal: o.goal && !o.target ? o.goal : this.here() }; this.place(); return; } }
      const t = this.target; if (t && this.formation === 'charge' && !this.charge && this.chargeT <= 0 && c.y < PLATEAU_Y + 3) { const d = hypot(t.position.x - c.x, t.position.z - c.z); if (d > 8 && d < 60 && this.game.paths.lineFree(c.x, c.z, t.position.x, t.position.z)) this.startCharge(t.position.x, t.position.z, c); }
      if (t && (this.F.wall || this.F.brace) && !this.charge) { const d = hypot(t.position.x - c.x, t.position.z - c.z), g = o.goal; if (d > 4 && (!g || hypot(g.x - t.position.x, g.z - t.position.z) > 3)) { const yaw = Math.atan2(t.position.x - c.x, t.position.z - c.z), k = (t.radius || 0.5) + 1.7; o.goal = goalAt(this.game, t.position.x - sin(yaw) * k, t.position.y, t.position.z - cos(yaw) * k, yaw); this.place(); } }
    } else if (o.type === 'patrol') { if (this.mean < 1.4 && (o.wait = (o.wait || 0) + dt) > 1.5) { o.wait = 0; o.i = (o.i + 1) % o.pts.length; o.goal = o.pts[o.i]; this.place(); } }
    else if (o.type === 'move' && this.mean < 1.2) { if (o.queue && o.queue.length) { o.goal = o.queue.shift(); this.place(); } else o.type = 'defend'; } else if (o.type === 'return' && this.mean < 1.2) o.type = 'defend';
    else if (o.type === 'defend' && E.list.length && !this.def.ranged && this.cls !== 'engineer') this.watch(dt);
    if (this.prev && (this.prev.t -= dt) <= 0) { const q = this.prev; this.prev = null; this.set(q.type === 'attack' ? 'defend' : q.type, q.goal || this.here()); }
    if (this.away) this.errand(dt); this.relieve();
  }
  // the wounded step back, the fresh step up
  relieve() { if (this.units.length < 3 || this.F.ring) return; let a = null, b = null; for (const u of this.units) { if (!u.slot || u.air) continue; if (u.slot.rank === 0 && u.hp < u.maxHp * 0.38 && (!a || u.hp < a.hp)) a = u; else if (u.slot.rank > 0 && u.hp > u.maxHp * 0.65 && (!b || u.hp > b.hp)) b = u; } if (a && b && a.inPlace() && b.inPlace()) { const s = a.slot; a.slot = b.slot; b.slot = s; a.tgt = null; a.think = b.think = 0; } }
  // bowmen who shoot the squad from beyond its reach: run them down for a while if nobody guards them well, then back to the post
  sortie(g, c) {
    const q = this.stung, now = this.game.time, e = q && q.src; if (!e || !e.alive || q.n < 3 || now - q.t > 6 || now - (q.went || -99) < 24 || this.mood < 35 || c.y > PLATEAU_Y + 3) return false; const p = e.position;
    if (hypot(p.x - g.x, p.z - g.z) > 32 || this.game.world.isInsideCastle(p.x, p.z) !== this.game.world.isInsideCastle(c.x, c.z) || !this.game.paths.lineFree(c.x, c.z, p.x, p.z)) return false;
    let near = 0; for (const o of this.game.enemies.queryRadius(p.x, p.z, 8, foes) || foes) if (o.alive) near += o.big ? 4 : (o.def && o.def.range > 8) ? 0.5 : 1; if (near > this.units.length * 0.8 + 1) return false;
    q.went = now; q.n = 0; this.army.say(this, 'After their archers!', 'info'); this.set('attack', goalAt(this.game, p.x, p.y, p.z), e); this.prev = { t: 15, type: 'defend', goal: g }; return true;
  }
  // trouble close to the post: a breach, climbers, or the enemy among the archers
  watch(dt) {
    const g = this.order.goal; if (!g || g.kind !== 'ground' || this.F.leash < 5) return; this.alarm -= dt; if (this.alarm > 0) return; this.alarm = 0.8; const c = this.center(this.army.tmp); let best = null, bd = 1e9; for (const e of this.game.enemies.queryRadius(g.x, g.z, 16, foes) || foes) { if (!e.alive || abs(e.position.y - c.y) > 2.2 || e.fly > 1.5) continue; const v = hypot(e.position.x - g.x, e.position.z - g.z) - (e.tgt && e.tgt.kind === 'soldier' && e.tgt.def.ranged ? 7 : 0); if (v < bd && (e.inside || v < 9)) { bd = v; best = e; } } if (!best && this.sortie(g, c)) return; this.target = best && this.game.paths.lineFree(c.x, c.z, best.position.x, best.position.z) ? best : null;
  }
  // the order that outlasts the moment, as plain data: no chase, no errand, no flight. null = back to the ward
  standing() { let o = this.broken ? this.kept : this.order; if (this.prev) o = this.prev; if (!o || !o.goal || this.away) return null; const t = ['hold', 'patrol', 'follow', 'move'].includes(o.type) ? o.type : 'defend', q = { type: t, goal: o.goal }; if (o.type === 'retreat') return null; if (t === 'patrol') { if (!o.pts) q.type = 'defend'; else { q.pts = o.pts; q.i = o.i || 0; } } if (t === 'follow') { q.side = o.side || 0; q.rank = o.rank || 0; } if (t === 'move' && o.queue?.length) q.queue = o.queue; return q; }
  resume(o) { const ok = (g) => g && (g.kind === 'ground' || g.kind === 'tower' || (g.kind === 'wall' && this.game.world.walls[g.seg])) && Number.isFinite(g.x + g.y + g.z), pts = (L) => Array.isArray(L) && L.length > 1 && L.every(ok); if (!o || !ok(o.goal) || (o.type === 'patrol' && !pts(o.pts))) { this.set('move', this.army.home(this)); return; } this.order = structuredClone(o); this.place(); }
  here() { const c = this.center(this.army.tmp); return goalAt(this.game, c.x, c.y, c.z, this.units[0] ? this.units[0].yaw : 0); }

  // ---- mood ---------------------------------------------------------------------------------------------------------------
  feel(dt) {
    const A = this.army, c = this.center(A.tmp), aura = this.game.auras.on(this.units[0], 'morale'), calm = this.game.time - this.sawFoe > 5, base = min(100, A.morale + aura), k = calm ? 0.14 : 0.035; if (!this.broken || base > this.mood) this.mood += (base - this.mood) * min(1, dt * k * (calm ? 2 : 1)); const full = this.units.length / max(1, this.strength); if (!calm && full < 0.5) this.mood -= dt * 2.2 * (1 - full);
    if (!this.broken) { if (this.mood < 16 && !this.def.ally && this.units.length && !calm && this.order.type !== 'hold') { this.broken = true; this.brokenT = 0; this.kept = this.order; this.order = { type: 'retreat', goal: A.refuge(this) }; this.charge = null; this.place(); A.say(this, `${this.name} break and run!`, 'danger'); A.sound('warHorn', c, 0.25, 0.7); } return; }
    this.brokenT += dt; this.mood += dt * 4.5; if (this.brokenT > 7 && this.mood > 40) { this.broken = false; this.order = this.kept && this.kept.type !== 'retreat' && this.kept.type !== 'attack' ? this.kept : { type: 'defend', goal: A.home(this) }; this.kept = null; this.place(); A.say(this, `${this.name} have rallied.`, 'info'); }
  }
  // ---- charge ----------------------------------------------------------------------------------------------------------------
  startCharge(x, z, c = this.center(this.army.tmp)) { const l = hypot(x - c.x, z - c.z) || 1; this.charge = { phase: 'gather', t: 0, dx: (x - c.x) / l, dz: (z - c.z) / l, v: 0, len: l + (this.mounted ? 9 : 3), gone: 0, hit: new Set(), n: 0 }; const yaw = Math.atan2(x - c.x, z - c.z); this.order.goal = { kind: 'ground', x: c.x, z: c.z, y: c.y, yaw }; this.place(); this.army.sound('warHorn', c, 0.4, 1.25); }
  stepCharge(h) {
    const C = this.charge; C.t += h; if (C.phase === 'gather') { if (C.t > 2.2 || (C.t > 0.5 && this.mean < 0.8)) { C.phase = 'run'; C.t = 0; for (const u of this.units) { u.route = null; u.tgt = null; u.going = false; } } return; }
    const top = this.mounted ? this.def.ride.charge : 5.8; C.v = min(top, C.v + h * (this.mounted ? 7 : 9)); C.gone += C.v * h; if (C.gone > C.len || C.t > 7 || (!this.mounted && C.n > this.units.length) || !this.game.paths.lineFree(...this.ahead(C))) this.endCharge();
  }
  ahead(C) { const c = this.center(this.army.tmp); return [c.x, c.z, c.x + C.dx * 2.5, c.z + C.dz * 2.5]; }
  endCharge() { const C = this.charge; this.charge = null; this.chargeT = 13; for (const u of this.units) { u.windT = C.n ? 5 : 1.5; u.think = 0; } this.order.goal = this.here(); this.place(); this.sawFoe = this.game.time; }
  // ---- errands beyond the walls (caravans, supplies) ------------------------------------------------------------------------------
  errand(dt) { const w = this.away; if (w.done) return; if (this.mean < 2.5) { w.left -= dt; w.at = true; if (w.left <= 0) { w.done = true; const f = w.onDone; this.away = null; this.set('return', this.army.home(this)); if (f) f(this); } } }
}
function pickName(army, cls) { const used = new Set(army.squads.map((s) => s.name)), L = NAMES[cls] || ['The Company']; for (const n of L) if (!used.has(n)) return n; for (let i = 2; ; i++) { const n = `${L[(army.serial = (army.serial || 0) + 1) % L.length]} ${roman(i)}`; if (!used.has(n)) return n; } }
const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n] || String(n);
