import * as THREE from 'three';
import { EV } from '@core/events.js';
import { GATE, PLATEAU_Y } from '@core/config.js';
import { nextId, clamp } from '@core/utils.js';
import { HEROES, SLOTS, RANKS, MAX_LEVEL, LEVEL_GAIN, xpFor } from './data.js';
import { ABILITIES } from './abilities.js';
import { ATTACKS } from './strikes.js';
import { sample, wrap } from './rigging.js';
// ============================================================================
// HERO — the body of the hero in the field: progress and numbers, walking, blows and casts in time with the figure, wounds, falling and rising.
// A driver (the player in control.js or the hero's own head in ai.js) fills `wish` every step and asks for actions with act(); nothing else moves him.
// ============================================================================
const { sin, cos, min, max, abs, hypot, exp, atan2, PI, random } = Math, _v = new THREE.Vector3(), _w = new THREE.Vector3(), _hit = new THREE.Vector3(), _near = [], T1 = [0], NONE = {};
export const HOME = { x: 0, z: 6.5 }, REVIVE_AT = { x: 0, z: 3.4 };          // the foot of the keep stairs, looking at the gate
export class Hero {
  constructor(game, sys, id) {
    this.game = game; this.sys = sys; this.id = id; this.def = HEROES[id]; this.kit = ABILITIES[id]; this.moves = ATTACKS[id]; this.fig = null; this.sk = {}; const self = this;
    this.e = { uid: nextId(), kind: 'hero', type: id, name: this.def.name, team: 'defender', def: { name: this.def.name, note: this.def.line, title: this.def.title }, hero: this, position: new THREE.Vector3(), velocity: new THREE.Vector3(), radius: 0.75, height: 2.45, hp: 1, maxHp: 1, armor: this.def.stats.armor, alive: true, threat: 2, mass: 4, untouchable: false,
      aimPoint: (o) => o.set(self.pos.x, self.pos.y + 1.6, self.pos.z), onStatus: (n, o) => self.onStatus(n, o || NONE), onPush: (dx, dz, f) => self.onPush(dx, dz, f), modifyDamage: (a, info, src) => self.soften(a, info || NONE, src), onDamage: (a, src, info) => self.onHurt(a, src, info || NONE), onDeath: (src) => self.fall(src) };
    this.pos = this.e.position; this.vel = this.e.velocity; this.wish = { x: 0, z: 0, k: 1, run: 1, guard: false, aimYaw: null, look: null }; this.yaw = PI; this.vy = 0; this.push = new THREE.Vector3(); this.cd = { q: 0, e: 0, r: 0, f: 0 }; this.cdMax = { q: 1, e: 1, r: 1, f: 1 }; this.ult = 0; this.aim = { point: new THREE.Vector3(), ground: new THREE.Vector3(), target: null, dir: new THREE.Vector3(0, 0, 1) }; this.cast = { point: new THREE.Vector3(), target: null }; this.buffs = []; this.spawnState();
  }
  spawnState() { Object.assign(this, { action: null, queued: null, queueT: 0, combo: 0, comboT: 0, guardT: 0, guarding: false, iT: 0, dodgeCd: 0, calm: 9, poise: 100, slowT: 0, slowK: 1, burnT: 0, burnDps: 0, burnSrc: null, stop: 0, down: false, downT: 0, downMax: 0, downs: 0, downsTonight: 0, cost: 0, momentumN: 0, momentumT: 0, sure: false, fallen: 0, dawn: true, freshT: 0, returning: 0, tick: 0, stat: { kills: 0, damage: 0, healed: 0, downs: 0 } }); this.ult = 0; this.ultRest = 0; for (const s of SLOTS) this.cd[s] = 0; this.push.set(0, 0, 0); this.vel.set(0, 0, 0); this.buffs.length = 0; }

  // ---------------------------------------------------------------- progress and numbers
  load() { const p = this.game.progress, d = (p && p.heroData && p.heroData(this.id)) || this.sys.local(this.id); d.level = clamp(d.level || 1, 1, MAX_LEVEL); d.xp = d.xp || 0; d.points = d.points || 0; d.skills = d.skills || {}; this.data = d; this.learn(); return this; }
  save() { this.game.progress?.saveHero?.(this.id); }
  get level() { return this.data.level; }
  rank(slot) { return clamp(1 + (this.data.skills['rank:' + slot] || 0), 1, RANKS); }
  skill(id) { return this.data.skills[id] || 0; }
  // skills are sums of plain effects: sk.melee, sk['area.e'] …
  learn() { const s = (this.sk = {}); for (const b of this.def.tree) for (const n of b.nodes) { const r = this.data.skills[n.id] || 0; if (r) for (const k in n.fx) s[k] = (s[k] || 0) + n.fx[k] * r; } this.refresh(); }
  bonus(k) { return this.sk[k] || 0; }
  mul(k) { return this.game.mods.mul(k); }
  refresh() { const e = this.e, S = this.def.stats, m = S.hp * (1 + LEVEL_GAIN.hp * (this.level - 1)) * (1 + this.bonus('hp')) * this.mul('hero.hp'); if (abs(m - e.maxHp) > 0.01) this.game.damage.setMaxHp(e, m); this.passives(); }
  get power() { return (1 + LEVEL_GAIN.damage * (this.level - 1)) * this.mul('hero.damage'); }
  get rate() { return (1 + this.bonus('rate') + this.momentumN * this.bonus('momentum')) * this.mul('hero.rate') * (this.game.auras.list.length ? this.game.auras.on(this.e, 'rate') : 1); }
  get weapon() { return this.def.stats.damage * this.power * (1 + this.bonus('melee')); }
  // every number of an ability as the player really gets it
  num(slot, key) {
    const a = this.def.abilities[slot], v = a[key]; let x = Array.isArray(v) ? v[this.rank(slot) - 1] : v ?? 0; const M = `hero.${slot}.`;
    switch (key) {
      case 'damage': return x * this.power * (1 + this.bonus('spell')) * this.mul(M + 'damage');
      case 'absorb': return x * this.power * (1 + this.bonus('absorb')) * this.mul(M + 'damage');
      case 'heal': return (x > 1 ? x * this.power : min(1, x * this.mul(M + 'damage'))) * (x > 1 ? this.mul(M + 'damage') : 1) * (1 + (x > 1 ? this.bonus('heal') : 0));
      case 'mend': case 'self': return x * (1 + this.bonus('heal')) * this.mul(M + 'damage');
      case 'radius': return x * (1 + this.bonus('area.' + slot)) * this.mul(M + 'radius');
      case 'duration': return x * (1 + this.bonus('dur.' + slot)) * this.mul(M + 'duration');
      case 'stun': return x * (1 + this.bonus('stun')) * this.mul(M + 'duration');
      case 'cut': return slot === 'r' ? min(0.7, x + this.bonus('bulwark')) : x;
      case 'cd': return x * max(0.4, 1 - this.bonus('cdr')) * this.mul('hero.cooldown') * this.mul(M + 'cooldown');
      case 'range': return x * (1 + this.bonus('range')); case 'hits': return x + this.bonus('spin'); case 'waves': return x + this.bonus('waves'); case 'pierce': return x + this.bonus('pierce'); default: return x;
    }
  }
  // skills that work all the time
  passives() {
    const g = this.game; if (this.sys.active && this.sys.active !== this.e) return;                 // only read on the heroes' page while another one fights
    const live = this.sys.active === this.e && !this.down, A = g.auras, pr = this.bonus('presence'), md = this.bonus('mend'), cr = this.bonus('crews');
    if (live && pr) { if (this.prK !== pr || !A.has('hero:presence')) { this.prK = pr; A.add({ id: 'hero:presence', team: 'defender', center: this.pos, radius: 12, kinds: ['soldier', 'ally'], effects: { damage: 1 + pr } }); } } else if (A.has('hero:presence')) A.stop('hero:presence');
    if (live && md) { if (this.mdK !== md || !A.has('hero:mend')) { this.mdK = md; A.add({ id: 'hero:mend', team: 'defender', center: this.pos, radius: 14, kinds: ['wall', 'gate', 'keep', 'tower'], effects: { mend: md } }); } } else if (A.has('hero:mend')) A.stop('hero:mend');
    if (live && cr) g.mods.put('hero:works', { 'repair.speed': 1 + cr }); else if (g.mods.has('hero:works')) g.mods.clear('hero:works');
  }
  gainXp(n) {
    if (!(n > 0) || this.level >= MAX_LEVEL) return; const d = this.data; d.xp += n * this.mul('hero.xp'); let up = 0; while (d.level < MAX_LEVEL && d.xp >= xpFor(d.level)) { d.xp -= xpFor(d.level); d.level++; d.points++; up++; } if (d.level >= MAX_LEVEL) d.xp = 0; if (!up) return;
    this.refresh(); if (this.e.alive) this.game.damage.heal(this.e, this.e.maxHp * 0.3); this.game.fx.spawn('heroLevel', this.pos, { color: this.def.glow }); this.game.audio.play('heroLevel', this.pos); this.game.bus.emit(EV.HERO_LEVEL, { hero: this.id, level: d.level }); this.save();
  }
  // skill points: a node wants its elder sister first, a fork excludes the other branch
  canLearn(node, branch) { const s = this.data.skills, i = branch.nodes.indexOf(node); if ((s[node.id] || 0) >= node.ranks) return 'Mastered'; if (node.fork) { const other = branch.nodes.find((n) => n !== node && n.fork === node.fork); if (s[other.id]) return `You chose ${other.name}`; } const need = node.fork ? branch.nodes[1] : i > 0 ? branch.nodes[i - 1] : null; if (need && !s[need.id]) return `Needs ${need.name}`; if (this.data.points < 1) return 'No skill point left'; return null; }
  learnNode(node, branch) { if (this.canLearn(node, branch)) return false; this.data.skills[node.id] = (this.data.skills[node.id] || 0) + 1; this.data.points--; this.learn(); this.save(); return true; }
  canRank(slot) { return this.rank(slot) >= RANKS ? 'Mastered' : this.level < (this.rank(slot) - 1) * 3 + 2 ? `Needs level ${(this.rank(slot) - 1) * 3 + 2}` : this.data.points < 1 ? 'No skill point left' : null; }
  rankUp(slot) { if (this.canRank(slot)) return false; const k = 'rank:' + slot; this.data.skills[k] = (this.data.skills[k] || 0) + 1; this.data.points--; this.learn(); this.save(); return true; }
  respec() { let n = 0; for (const k in this.data.skills) n += this.data.skills[k]; if (!n) return false; this.data.skills = {}; this.data.points += n; this.learn(); this.save(); return true; }

  // ---------------------------------------------------------------- arriving and leaving
  enter() { const p = this.pos; p.set(HOME.x, PLATEAU_Y, HOME.z); p.y = this.game.paths.surfaceAt(p.x, p.z, PLATEAU_Y); this.yaw = 0; this.spawnState(); this.e.alive = true; this.e.untouchable = false; this.refresh(); this.e.hp = this.e.maxHp; this.game.defenders.add(this.e); this.fig.place(p.x, p.y, p.z, this.yaw); this.fig.stop(0.01); this.fig.show(true); this.passives(); }
  leave() { this.e.alive = false; this.game.defenders.remove(this.e); this.cancel(); for (const b of this.buffs) b.end?.(); this.buffs.length = 0; this.fig?.show(false); }

  // ---------------------------------------------------------------- striking
  // everything a hero does to an enemy goes through here: talents, criticals, life drain, momentum
  strike(t, amount, { type = 'slash', pen = 0, crit = false, melee = false, spell = false, dir = null, point = null, quiet = false, mult = 1 } = NONE) {
    if (!t || !t.alive || !(amount > 0)) return 0; const S = this.sk; let a = amount * mult; const bulky = t.big || t.kind === 'siege';
    if (bulky && S.siegebane) a *= 1 + S.siegebane; if (melee && S.execute && t.hp < t.maxHp * 0.3) a *= 1 + S.execute; if (S.resonance && t.frostT > 0) a *= 1 + S.resonance; if (S.headhunter && t.markT > 0) a *= 1 + S.headhunter;
    const got = this.game.damage.applyDamage(t, a, this.e, { type, pen: min(0.9, pen + (melee || type === 'pierce' || type === 'shaft' ? S.pen || 0 : 0)), crit, dir, point: point || _hit.set(t.position.x, t.position.y + t.height * 0.6, t.position.z) });
    if (melee && got > 0) { if (S.leech) this.game.damage.heal(this.e, got * S.leech); if (S.momentum) { this.momentumN = min(5, this.momentumN + 1); this.momentumT = 3; } } if (!quiet && crit && t.alive === false && S.streak) this.sure = true; if (S.streak && !t.alive) this.sure = true; return got;
  }
  // rolls a critical; returns the multiplier
  roll() { const base = this.id === 'ranger' ? 0.15 : 0.05, sure = this.sure; if (sure || random() < base + this.bonus('crit')) { this.sure = false; this.wasCrit = true; return 2 + this.bonus('critX'); } this.wasCrit = false; return 1; }
  area(p, r, amount, o = NONE) { const L = this.game.enemies.queryRadius(p.x, p.z, r + 2.5, []); let n = 0; for (const t of L) { const d = max(0, hypot(t.position.x - p.x, t.position.z - p.z) - t.radius); if (d > r || !t.alive || abs(t.position.y - p.y) > (o.tall ?? 7) || (o.skip && o.skip.has(t))) continue; const k = 1 - (o.falloff ?? 0.35) * (d / r); if (this.strike(t, amount * k * (o.big && (t.big || t.kind === 'siege') ? 1 + o.big : 1), o) >= 0) n++; o.each?.(t, d); } return n; }
  shove(t, f, from = this.pos) { const dx = t.position.x - from.x, dz = t.position.z - from.z, d = hypot(dx, dz) || 1; this.game.enemies.knockback?.(t, dx / d, dz / d, f); }
  hold(s) { this.stop = max(this.stop, s); }                     // hit-stop: the figure hangs in the blow for a moment

  // ---------------------------------------------------------------- actions
  ready(slot) { return !this.down && this.e.alive && (slot === 'f' ? this.ult >= 1 : this.cd[slot] <= 0); }
  // what: attack | heavy | dodge | q e r f. Returns true when it starts, 'queued' when it waits for the blow in hand
  act(what, o = NONE) {
    if (this.down || !this.e.alive || this.returning) return false; if (what === 'dodge') return this.dodge(); if (SLOTS.includes(what) && !this.ready(what)) { return false; }
    const A = this.action, f = this.fig; if (A && !(f.ct >= (A.clip.chain ?? A.clip.cancel ?? A.clip.dur) && !A.locked)) { if (A.kind === 'hit' ) this.action = null; else if (!A.locked || A.kind !== 'rise') { this.queued = what; this.queueO = o; this.queueT = what === 'attack' ? 0.28 : 0.6; return 'queued'; } else return false; }
    return this.start(what, o);
  }
  start(what, o = NONE) {
    this.queued = null; this.guardOff(); if (what === 'attack' || what === 'heavy') return this.moves.start(this, what, o); const ab = this.kit[what]; this.point(what, o); if (ab.when && !ab.when(this, o)) return false;
    if (what === 'f') { this.ult = 0; this.ultRest = 5; } else { this.cdMax[what] = this.num(what, 'cd'); this.cd[what] = random() < this.bonus('echo') ? 0.6 : this.cdMax[what]; }
    this.run(ab.clip || what, { kind: 'cast', slot: what, rate: ab.rate || 1, armor: true, move: ab.move ?? 0, turn: ab.turn ?? 1, onHit: (i) => ab.hit(this, i, this.action || this.lastAction), onStart: ab.start, onEnd: ab.end, onStep: ab.step }); this.game.bus.emit(EV.HERO_ABILITY, { hero: this.id, ability: this.def.abilities[what].id, slot: what }); return true;
  }
  // where a cast goes: the asked place, pulled back to the reach of the ability
  point(slot, o) { const c = this.cast, p = c.point.copy(o.point || (this.aim.target ? this.aim.target.position : this.aim.ground)); c.target = o.target !== undefined ? o.target : this.aim.target; const R = this.num(slot, 'range'); if (R > 0) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = hypot(dx, dz); if (d > R) { p.x = this.pos.x + (dx / d) * R; p.z = this.pos.z + (dz / d) * R; } } p.y = this.game.paths.surfaceAt(p.x, p.z, p.y + 0.6); if (this.kit[slot].ground && hypot(p.x - this.pos.x, p.z - this.pos.z) > 1) this.castYaw = atan2(p.x - this.pos.x, p.z - this.pos.z); else this.castYaw = null; }
  healed(n) { this.stat.healed += n; if (n > 0) this.gainXp(min(12, n * 0.03)); this.charge(n / 4200); }
  get fx() { return this.sys.fx; }
  get recipes() { return this.sys.recipes; }
  // plays a clip and keeps the body with it. o: {kind, rate, armor (no flinching), move (share of walking speed), turn, onHit(i), sweep, locked, lunge, dirYaw}
  run(name, o) { this.endAction(); const clip = this.fig.play(name, { rate: o.rate ?? 1, blend: o.blend }); if (!clip) { console.warn('hero: no clip ' + name); return null; } const A = (this.action = this.lastAction = { name, clip, hi: 0, moved: 0, yaw: o.dirYaw ?? this.yaw, lunge: 1, swept: null, u: -1, ...o }); if (o.onStart) o.onStart(this, A); return A; }
  endAction() { const A = this.action; if (!A) return; this.action = null; if (A.onEnd) A.onEnd(this, A); }
  cancel() { this.endAction(); this.queued = null; this.fig?.stop(0.12); }
  dodge() {
    if (this.dodgeCd > 0 || (this.action && this.action.locked)) return false; const w = this.wish, m = hypot(w.x, w.z), yaw = m > 0.2 ? atan2(w.x, w.z) : this.yaw + (this.fig.clips.dodge.back ? PI : 0); this.guardOff(); this.queued = null; if (m > 0.2 || !this.fig.clips.dodge.back) this.yaw = yaw;
    this.run('dodge', { kind: 'dodge', move: 0, turn: 0, dirYaw: yaw, armor: true }); this.iT = 0.38; this.dodgeCd = 0.85 * (1 - this.bonus('dodge')); this.slowT = min(this.slowT, 0.1); const b = 11.5 * (1 + this.bonus('move')); this.vel.set(sin(yaw) * b, 0, cos(yaw) * b); this.game.fx.spawn('heroDodge', this.pos, { color: this.id === 'warlord' ? undefined : this.def.glow }); this.game.audio.play('heroDodge', this.pos); return true;
  }
  guardOff() { if (this.guarding) { this.guarding = false; if (this.fig.cname === 'block') this.fig.stop(0.14); } }

  // ---------------------------------------------------------------- one step
  step(h) {
    const e = this.e, g = this.game, f = this.fig, w = this.wish; for (const s of SLOTS) if (s !== 'f' && this.cd[s] > 0) this.cd[s] -= h; if (this.iT > 0) this.iT -= h; if (this.dodgeCd > 0) this.dodgeCd -= h; if (this.ultRest > 0) this.ultRest -= h; if (this.queueT > 0 && (this.queueT -= h) <= 0) this.queued = null; if (this.momentumT > 0 && (this.momentumT -= h) <= 0) this.momentumN = 0; if (this.slowT > 0) this.slowT -= h; this.calm += h; if (this.comboT > 0 && (this.comboT -= h) <= 0) this.combo = 0; this.poise = min(100, this.poise + 22 * h);
    if (this.burnT > 0) { this.burnT -= h; g.damage.applyDamage(e, this.burnDps * h, this.burnSrc, { type: 'fire', dot: true }); if (!e.alive) return; }
    for (let i = this.buffs.length - 1; i >= 0; i--) { const b = this.buffs[i]; if ((b.t -= h) <= 0) { this.buffs.splice(i, 1); b.end?.(); } else b.step?.(h, b); }
    if (this.down) return this.waitUp(h); if (this.returning > 0) this.returning = max(0, this.returning - h);
    if (this.calm > 6 && e.hp < e.maxHp) g.damage.heal(e, e.maxHp * (g.state.phase === 'night' ? 0.012 : 0.05) * h); if (g.state.phase === 'night') this.charge(0.0022 * h);
    // ---- the blow in hand
    const A = this.action; let walk = 1, turn = 1; if (this.stop > 0) { this.stop -= h; f.tick(h * 0.06); } else f.tick(h);
    if (A) {
      const C = A.clip, t = f.cname === A.name ? f.ct : C.dur + 1; walk = A.move; turn = A.turn; while (C.hits && A.hi < C.hits.length && t >= C.hits[A.hi] && this.action === A) { const n = A.hi++; A.onHit?.(n); } if (A.sweep && C.swing && this.action === A) { const u = clamp((t - C.swing[0]) / (C.swing[1] - C.swing[0])); if (u > 0 && A.u < 1) { A.sweep(max(0, A.u), u); A.u = u; } } if (this.action === A) A.onStep?.(this, A, h, t);
      if (C.move && this.stop <= 0) { sample(C.move, min(t, C.dur), T1); const d = (T1[0] - A.moved) * A.lunge; A.moved = T1[0]; this.slide(sin(A.yaw) * d, cos(A.yaw) * d); }
      if (this.action === A && (t > C.dur || (f.cname !== A.name && !C.hold))) this.endAction(); else if (this.action === A && this.queued && t >= (C.chain ?? C.cancel ?? C.dur) && !A.locked) this.start(this.queued, this.queueO); else if (this.action === A && !A.locked && A.kind !== 'dodge' && t >= (C.cancel ?? C.chain ?? C.dur) && hypot(w.x, w.z) > 0.3) { this.endAction(); f.stop(0.2); }
    } else if (this.queued) this.start(this.queued, this.queueO);
    // ---- guarding
    const wantGuard = w.guard && !this.action && !this.returning; if (wantGuard && !this.guarding) { this.guarding = true; this.guardT = 0; if (this.id !== 'ranger') f.play('block'); } else if (!wantGuard && this.guarding) this.guardOff(); if (this.guarding) { this.guardT += h; walk = this.id === 'ranger' ? 0.5 : 0.42; }
    // ---- walking
    const aura = g.auras.list.length ? g.auras.on(e, 'speed') : 1, sp = this.def.stats.speed * (1 + this.bonus('move')) * this.mul('hero.speed') * aura * (this.slowT > 0 ? this.slowK : 1) * walk * w.k * (w.run > 1 ? w.run : 1) * (this.returning ? 0 : 1), tx = w.x * sp, tz = w.z * sp, dx = tx - this.vel.x, dz = tz - this.vel.z, d = hypot(dx, dz), acc = (tx * this.vel.x + tz * this.vel.z < 0 || hypot(tx, tz) < 0.1 ? 40 : 30) * (A && A.kind === 'dodge' ? (f.ct < 0.30 ? 0 : 0.8) : 1) * h; if (d <= acc) { this.vel.x = tx; this.vel.z = tz; } else { this.vel.x += (dx / d) * acc; this.vel.z += (dz / d) * acc; }
    this.push.multiplyScalar(exp(-h * 5.5)); this.slide((this.vel.x + this.push.x) * h, (this.vel.z + this.push.z) * h); this.crowd(h); this.ground(h);
    // ---- turning: toward the aim while fighting, along the way otherwise
    const face = A && A.kind === 'cast' && this.castYaw !== null && A.turn > 0 ? this.castYaw : w.aimYaw !== null && (this.guarding || (A && A.turn > 0 && A.kind !== 'dodge') || w.strafe) ? w.aimYaw : hypot(this.vel.x, this.vel.z) > 0.6 && !(A && A.turn === 0) ? atan2(this.vel.x, this.vel.z) : w.faceYaw ?? null; if (face !== null && !this.down) { const q = wrap(face - this.yaw), r = (A ? 9 * turn : 12.5) * h; this.yaw = wrap(this.yaw + (abs(q) < r ? q : Math.sign(q) * max(min(r, abs(q)), min(abs(q), abs(q) * h * 11 * (A ? turn : 1))))); if (A && A.turn > 0 && (!A.clip.swing || f.ct < A.clip.swing[0])) A.yaw = this.yaw; }
    f.guard += ((this.calm < 4 || w.alert || this.guarding ? 1 : 0) - f.guard) * min(1, h * 7); f.pos.copy(this.pos); f.yaw = this.yaw; f.vy = this.vy; if ((this.tick -= h) <= 0) { this.tick = 0.5; this.refresh(); }
  }
  slide(dx, dz) { const p = this.pos, ox = p.x, oz = p.z; p.x = clamp(p.x + dx, -146, 146); p.z = clamp(p.z + dz, -72, 176); this.gate(oz); this.game.paths.resolve(p, 0.55, p.y); if (this.game.world.heightAt(p.x, p.z) < -3.1) { p.x = ox; p.z = oz; } }
  // the portcullis lifts for him; until it has, it is a wall
  gate(oz) { const G = this.game.world.gate, p = this.pos, z = GATE.passageZ1 - 0.8; if (abs(p.x) > GATE.halfWidth + 1.6 || p.z < GATE.passageZ0 - 4 || p.z > GATE.passageZ1 + 4 || p.y > PLATEAU_Y + 5) return; const open = this.game.defense.passGate?.() ?? true; if (!open && !G.breached && (oz - z) * (p.z - z) < 0.6 * abs(oz - z)) { if ((oz < z && p.z > z - 1.1) || (oz >= z && p.z < z + 1.1)) p.z = oz < z ? min(p.z, max(oz, z - 1.1)) : max(p.z, min(oz, z + 1.1)); } }
  crowd() { if (this.iT > 0) return; const L = this.game.enemies.queryRadius(this.pos.x, this.pos.z, 3.4, _near); for (let i = 0; i < L.length; i++) { const t = L[i]; if (!t.alive || abs(t.position.y - this.pos.y) > 2.4) continue; const dx = this.pos.x - t.position.x, dz = this.pos.z - t.position.z, R = t.radius + 0.5, d = hypot(dx, dz) || 0.01; if (d < R) { const k = min(0.12, (R - d) * 0.35); this.slide((dx / d) * k, (dz / d) * k); } } }
  ground(h) { const p = this.pos, y = this.game.paths.surfaceAt(p.x, p.z, p.y + 0.3); if (y >= p.y - 0.45) { p.y += clamp(y - p.y, -7 * h, 9 * h); if (abs(y - p.y) < 0.02) p.y = y; if (this.vy < -7) { this.game.fx.spawn('dust', p, { scale: 1.6 }); this.game.audio.play('heroLand', p); } this.vy = 0; } else { this.vy = max(-24, this.vy - 24 * h); p.y = max(y, p.y + this.vy * h); } }

  // ---------------------------------------------------------------- wounds
  charge(x) { if (!this.e.alive || this.ultRest > 0) return; const was = this.ult; this.ult = clamp(this.ult + x * this.mul('hero.ult') * (1 + this.bonus('ult'))); if (was < 1 && this.ult >= 1) this.sys.onUltReady(this); }
  facing(src) { if (!src || !src.position) return 0; return cos(wrap(atan2(src.position.x - this.pos.x, src.position.z - this.pos.z) - this.yaw)); }
  soften(a, info, src) {
    if (this.iT > 0 && !info.dot) { this.sys.onEvade(this); return 0; } a *= 1 - min(0.6, this.bonus('taken')); if (this.guarding && this.guardT > 0.05 && !info.dot && this.id !== 'ranger' && this.facing(src) > 0.25) { const k = this.id === 'paladin' ? 0.14 : 0.32, perfect = this.guardT < 0.28; a *= perfect ? 0.04 : k; this.onGuard(src, info, perfect); }
    if (this.action && this.action.armor) a *= 0.85; return a;
  }
  onGuard(src, info, perfect) { const p = _v.set(this.pos.x + sin(this.yaw) * 0.9, this.pos.y + 1.7, this.pos.z + cos(this.yaw) * 0.9); this.game.fx.spawn('heroGuard', p, { color: this.id === 'warlord' ? undefined : this.def.glow }); this.game.audio.play('heroBlock', p, { pitch: perfect ? 1.25 : 1 }); this.sys.feel(0.16, p); if (src && src.alive && !info.ranged && hypot(src.position.x - this.pos.x, src.position.z - this.pos.z) < 5) { if (perfect && !src.big) this.game.enemies.applyStatus(src, 'stun', { duration: 0.9 }); const r = this.bonus('riposte'); if (r) this.strike(src, this.weapon * r, { type: 'blunt', melee: true }); } }
  onHurt(a, src, info) {
    this.calm = 0; const f = this.fig; if (info.dot) return; f.hit = min(1, f.hit + 0.35 + a / this.e.maxHp * 2); this.charge(a / this.e.maxHp * 0.42); this.sys.onHurt(this, a, src); if (!this.e.alive) return; const share = a / this.e.maxHp; this.poise -= share * 230;
    if (this.guarding || (this.action && (this.action.armor || this.action.locked))) return; if (share > 0.17 && src && src.big) return this.knockDown(src); if (this.poise <= 0) { this.poise = 100; this.queued = null; this.run('stagger', { kind: 'stagger', move: 0, turn: 0, dirYaw: src && src.position ? atan2(src.position.x - this.pos.x, src.position.z - this.pos.z) : this.yaw, locked: true }); this.game.audio.play('heroHurt_' + this.voice, this.pos, { volume: 0.8 }); } else if (!this.action && share > 0.02) { f.play('hit'); this.game.audio.play('heroHurt_' + this.voice, this.pos, { volume: 0.45 }); }
  }
  get voice() { return this.id === 'archmage' ? 'high' : 'low'; }
  knockDown(src) { this.queued = null; this.guardOff(); if (src && src.position) this.yaw = atan2(src.position.x - this.pos.x, src.position.z - this.pos.z); this.run('fall', { kind: 'fall', move: 0, turn: 0, dirYaw: this.yaw, locked: true, onStep: (H, A, h, t) => { if (t > 0.63 && !A.hitGround) { A.hitGround = true; this.game.fx.spawn('dust', this.pos, { scale: 1.8 }); this.game.audio.play('heroLand', this.pos); this.sys.feel(0.3, this.pos); } A.lie = (A.lie || 0) + h; if (A.lie > 1.45) { this.iT = 0.6; this.run('rise', { kind: 'rise', move: 0, turn: 0, locked: true }); } } }); this.iT = max(this.iT, 0.25); }
  onStatus(n, o) { if (this.iT > 0 || this.down) return; if (n === 'frost' || n === 'snag') { this.slowT = max(this.slowT, o.duration ?? 2); this.slowK = clamp(o.factor ?? 0.6, 0.35, 1); } else if (n === 'burn') { this.burnT = max(this.burnT, (o.duration ?? 3) * 0.8); this.burnDps = max(this.burnT > 0 ? this.burnDps : 0, o.dps ?? 6); this.burnSrc = o.source || null; } else if (n === 'stun' && !(this.action && this.action.armor) && !(this.action && this.action.locked)) { this.run('stagger', { kind: 'stagger', move: 0, turn: 0, locked: true }); } }
  onPush(dx, dz, f) { if (this.iT > 0 || this.down) return; const k = this.guarding ? 0.35 : this.action && this.action.armor ? 0.4 : 1, d = hypot(dx, dz) || 1; this.push.x += (dx / d) * f * k; this.push.z += (dz / d) * f * k; if (f * k > 8 && !(this.action && this.action.locked)) this.knockDown({ position: { x: this.pos.x - dx, z: this.pos.z - dz } }); }

  // ---------------------------------------------------------------- falling and rising
  fall(src) {
    const g = this.game; if (this.bonus('secondDawn') && this.dawn && !this.down) { this.dawn = false; this.e.alive = true; this.e.hp = this.e.maxHp * 0.35; this.iT = 1.6; g.fx.spawn('heroReturn', this.pos, { color: this.def.glow }); g.audio.play('heroRevive', this.pos); this.area(this.pos, 6, 60, { type: 'holy', each: (t) => this.shove(t, 6) }); g.bus.emit(EV.TOAST, { text: `${this.def.name} refuses to fall.`, tone: 'gold' }); return; }
    this.cancel(); this.down = true; this.downsTonight++; this.downs++; this.stat.downs++; this.downMax = this.downT = (15 + 6 * min(6, this.downsTonight - 1)) * this.mul('hero.recovery'); this.cost = 70 + 55 * (this.downs - 1); for (const b of this.buffs) b.end?.(); this.buffs.length = 0; this.burnT = 0; this.vel.set(0, 0, 0); this.run('down', { kind: 'down', move: 0, turn: 0, locked: true }); g.fx.spawn('heroFall', this.pos, { color: this.def.glow }); g.audio.play('heroDown', this.pos); g.bus.emit(EV.HERO_DOWN, { hero: this.id, source: src || null }); this.passives(); this.sys.onDown(this);
  }
  // friends who stand around him bring him round twice as fast
  waitUp(h) { const g = this.game, f = this.fig; f.tick(h); this.push.set(0, 0, 0); this.ground(h); f.pos.copy(this.pos); f.yaw = this.yaw; f.guard = 0; let helpers = 0; const L = g.defenders.query(this.pos.x, this.pos.z, 5, _near); for (let i = 0; i < L.length; i++) if (L[i] !== this.e) helpers++; this.helped = helpers > 0; if (g.state.phase === 'gameover') return; this.downT -= h * (this.helped ? 2 : 1) * (g.state.phase === 'day' ? 2.5 : 1); if (this.downT <= 0) this.revive(0.6); }
  payUp() { const g = this.game; if (!this.down || !g.economy.spend(this.cost, 'hero')) return false; this.revive(1); return true; }
  revive(share = 0.6) {
    if (!this.down) { if (this.e.alive) this.game.damage.heal(this.e, this.e.maxHp * share); return false; } const g = this.game, e = this.e, p = this.pos, friendsHere = this.helped && this.downT > -1e9 && share < 1; this.down = false; this.downT = 0; g.fx.spawn('heroFall', p, { color: this.def.glow });
    if (!friendsHere) { p.set(REVIVE_AT.x, PLATEAU_Y, REVIVE_AT.z); const [fx, fz] = g.paths.nearestFree(p.x, p.z); p.x = fx; p.z = fz; p.y = g.paths.surfaceAt(fx, fz, PLATEAU_Y); this.yaw = 0; this.fig.place(p.x, p.y, p.z, 0); }
    e.alive = true; e.hp = max(1, e.maxHp * clamp(share, 0.05, 1)); this.poise = 100; this.calm = 5; this.iT = 2.6; this.returning = 1.75; this.run('revive', { kind: 'rise', move: 0, turn: 0, locked: true, armor: true }); g.fx.spawn('heroReturn', p, { color: this.def.glow }); g.audio.play('heroRevive', p); g.bus.emit(EV.HERO_REVIVED, { hero: this.id }); this.passives(); this.sys.onUp(this); return true;
  }
  buff(id, t, o = NONE) { const old = this.buffs.find((b) => b.id === id); if (old) { this.buffs.splice(this.buffs.indexOf(old), 1); old.end?.(); } const b = { id, t, max: t, ...o }; this.buffs.push(b); return b; }
  // the best enemy to strike without asking: close to the way he looks, close to him
  soft(range, cone, yaw = this.wish.aimYaw ?? this.yaw) { let b = null, bs = 1e9; const L = this.game.enemies.queryRadius(this.pos.x, this.pos.z, range + 2, _near); for (let i = 0; i < L.length; i++) { const t = L[i]; if (!t.alive || abs(t.position.y - this.pos.y) > 3.2) continue; const dx = t.position.x - this.pos.x, dz = t.position.z - this.pos.z, d = hypot(dx, dz) - t.radius, a = abs(wrap(atan2(dx, dz) - yaw)); if (d > range || (a > cone && d > 1.2)) continue; const s = d + a * 3; if (s < bs) { bs = s; b = t; } } return b; }
  yawTo(t) { return atan2(t.position.x - this.pos.x, t.position.z - this.pos.z); }
  muzzle(out) { return this.moves.muzzle(this, out); }
  sock(bone, x = 0, y = 0, z = 0, out = _w) { return this.fig.socket(bone, out, x, y, z); }
}
