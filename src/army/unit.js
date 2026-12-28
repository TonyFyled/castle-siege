import * as THREE from 'three';
import { GATE, PLATEAU_Y, WALL_SEGMENTS } from '@core/config.js';
import { angleLerp, clamp, nextId } from '@core/utils.js';
import { DEF, RANKS, lookTier, rankOf, stats } from './classes.js';
import { CLIPS } from './clips.js';
import { turn } from './formation.js';
// ============================================================================
// SOLDIER — one man. His squad gives him a place (slot) and orders; he decides four times a second whom to fight and how to get there, and walks, fights, blocks,
// falls and dies on his own. States: idle moving forming defending attacking blocking retreating following repairing dead
// ============================================================================
const { sin, cos, min, max, abs, sqrt, hypot } = Math, rnd = (a, b) => a + Math.random() * (b - a), _p = new THREE.Vector3(), _q = new THREE.Vector3(), foes = [], _w = { x: 0, y: 0, z: 0, mode: 'stairs' }, G = 17;
// keeps a man on the wall walk, across the joints between its segments
function onWalk(p) {
  let b = null, bo = 1e9, x = 0, z = 0; for (const d of WALL_SEGMENTS) { const dx = p.x - d.x, dz = p.z - d.z, c = cos(d.yaw), s = sin(d.yaw), lz = dx * s + dz * c; if (abs(lz) > 3) continue; const lx = dx * c - dz * s, o = max(0, abs(lx) - d.length / 2); if (o < bo) { bo = o; b = d; x = lx; z = lz; } }
  if (!b || bo > 3) return; const cz = clamp(z, -1.15, 0.7), e = b.length / 2 + 0.6, cx = clamp(x, -e, e); if (cz === z && cx === x) return; const c = cos(b.yaw), s = sin(b.yaw); p.x = b.x + cx * c + cz * s; p.z = b.z - cx * s + cz * c;
}
const hitInfo = { type: 'slash', cls: undefined, point: _p, dir: null, pen: 0 };
export class Soldier {
  constructor(army, cls, squad, xp = 0) {
    const d = DEF[cls]; Object.assign(this, { army, game: army.game, uid: nextId(), kind: d.ally ? 'ally' : 'soldier', type: cls, team: 'defender', def: d, name: d.name, squad, position: new THREE.Vector3(), velocity: new THREE.Vector3(), radius: d.radius, height: 2.2, mass: d.mass, threat: d.threat, mob: 0, alive: true, selected: false, untouchable: false });
    this.xp = xp; this.level = rankOf(xp); this.kills = 0; this.dealt = 0; this.hp = this.maxHp = 1; this.dmg = this.rate = this.range = this.reach = this.speed = this.run = this.armor = this.block = this.repair = 0; this.refresh(); this.hp = this.maxHp;
    this.yaw = 0; this.state = 'idle'; this.slot = null; this.lv = 'ground'; this.actor = null; this.tgt = null; this.work = null; this.goal = { x: 0, y: 0, z: 0 }; this.going = false; this.direct = true; this.route = null; this.asked = false; this.rv = 0; this.fast = false; this.px = this.pz = 0; this.think = Math.random() * 0.25; this.cool = Math.random(); this.clip = null; this.ct = 0; this.cd = 1; this.hitAt = 2; this.fx = null; this.load = 1;
    this.stunT = this.frostT = this.burnT = this.burnD = this.burnN = this.snagT = this.windT = this.hideT = this.kiteT = this.holdT = this.sick = this.sickN = 0; this.frostK = this.snagK = 1; this.kx = this.kz = this.vy = 0; this.air = false; this.fallY = 0; this.hx = 0; this.hz = -1; this.hurtAt = -9; this.foughtAt = -99; this.stuck = 0; this.sx = this.sz = 0; this.flight = null; this.mounted = false; this.life = Infinity; this.fadeIn = 0.7; this.rise = 0; this.seed = Math.random(); this.aim = 0; this.hoof = 0;
  }
  get rank() { return RANKS[this.level - 1]; }
  aimPoint(o) { return o.set(this.position.x, this.position.y + (this.mounted ? 1.9 : 1.35), this.position.z); }
  refresh() { const f = this.maxHp > 0 ? this.hp / this.maxHp : 1; stats(this.army, this.type, this.level, this, this.mounted); this.hp = min(this.maxHp, max(0, f * this.maxHp)); }
  dress() { if (!this.actor) return; const l = this.level, t = lookTier(this.army, this.type, l); this.army.stage.dress(this.actor, t, { plume: this.type === 'knight' || l >= 4 || (l >= 3 && this.squad.units[0] === this), cloak: this.type === 'knight' || l >= 4, banner: this.squad.units[0] === this && this.squad.units.length > 1 && !this.def.ally, crown: this.type === 'knight' && l >= 5, lance: this.mounted }); }
  gain(xp) { if (this.def.ally || !(xp > 0)) return; this.xp += xp * this.game.mods.mul('soldier.xp'); const l = rankOf(this.xp); if (l > this.level) { this.level = l; const hp = this.maxHp; this.refresh(); this.hp = min(this.maxHp, this.hp + (this.maxHp - hp) + this.maxHp * 0.2); this.dress(); this.army.growth.levelled(this); } }

  // ---- what others do to him ------------------------------------------------------------------------------------------
  // front, side or back: 1 = square in front, -1 = behind
  _face(source, info) { let dx, dz; if (source && source.position && !(info.area)) { dx = source.position.x - this.position.x; dz = source.position.z - this.position.z; } else if (info.dir) { dx = -info.dir.x; dz = -info.dir.z; } else if (info.point) { dx = info.point.x - this.position.x; dz = info.point.z - this.position.z; } else return 0; const l = hypot(dx, dz); return l < 1e-3 ? 0 : (dx * sin(this.yaw) + dz * cos(this.yaw)) / l; }
  modifyDamage(a, info, source) {
    const F = this.squad.F, t = info.type || 'blunt', steel = t === 'pierce' || t === 'slash' || t === 'blunt', f = this._face(source, info), front = f > 0.25, back = f < -0.35, shot = !!(info.dir && source && source.position && hypot(source.position.x - this.position.x, source.position.z - this.position.z) > 5);
    if (this.def.taken) a *= steel ? this.def.taken : 1; if (this.windT > 0) a *= 1.25; const set = this.inPlace();
    if (set) a *= back ? F.rear : front || F.ring ? (shot ? F.shot : F.front) : 1; else if (back) a *= 1.2;
    if (steel && front && !info.area && this.block > 0 && this.stunT <= 0 && !this.mounted && Math.random() < this.block * (F.wall && set ? 1.35 : 1) * (this.clip && this.ct < this.hitAt && this.clip !== 'block' ? 0.35 : 1)) { a *= t === 'blunt' ? 0.5 : 0.3; this.play('block', null, 1); this.state = 'blocking'; this.holdT = 0.4; this.army.sound('shieldBlock', this.position, 0.35); this.army.puff('sparks', _q.set(this.position.x + sin(this.yaw) * 0.6, this.position.y + 1.3, this.position.z + cos(this.yaw) * 0.6), 0.4); }
    return a;
  }
  inPlace() { const s = this.slot; return !!s && !this.squad.broken && (s.x - this.position.x) ** 2 + (s.z - this.position.z) ** 2 < 2.6 && abs(s.y - this.position.y) < 1.5; }
  onDamage(a, source, info) {
    if (this.actor) this.actor.hit = 1; this.hurtAt = this.game.time; this.foughtAt = this.game.time; let dx = 0, dz = 0; if (info.dir) { dx = info.dir.x; dz = info.dir.z; } else if (source && source.position) { dx = this.position.x - source.position.x; dz = this.position.z - source.position.z; } const l = hypot(dx, dz) || 1, c = cos(this.yaw), s = sin(this.yaw); dx /= l; dz /= l; this.hx = dx * c - dz * s; this.hz = dx * s + dz * c;
    if (info.type !== 'fire' || a > 8) { const big = a / this.maxHp; if (big > (this.squad.F.wall ? 0.34 : 0.2) || (info.type === 'blunt' && big > 0.12 && Math.random() < 0.6)) this.stun(0.45); else if (!this.clip && big > 0.05) this.play('stagger', null, 1.6); }
    if (source && source.team === 'attacker' && source.alive && !this.tgt && !this.def.ranged && abs((source.position?.y ?? 99) - this.position.y) < 2) this.think = 0; this.squad.shaken(a / this.maxHp);
    if (source && source.team === 'attacker' && source.alive && !source.big && source.position && hypot(source.position.x - this.position.x, source.position.z - this.position.z) > 9) { const q = this.squad.stung ||= { src: null, t: -99, n: 0 }; if (this.game.time - q.t > 6) q.n = 0; q.n++; q.t = this.game.time; if (!q.src || !q.src.alive) q.src = source; }
  }
  onDeath(source, info) { this.army.fallen(this, source, info || {}); }
  onStatus(n, o = {}) {
    if (n === 'frost') { this.frostT = max(this.frostT, o.duration ?? 3); this.frostK = clamp(o.factor ?? 0.55, 0.2, 1); } else if (n === 'burn') { this.burnT = max(this.burnT, o.duration ?? 3); this.burnD = max(this.burnT > 0 ? this.burnD : 0, o.dps ?? 5); this.burnBy = o.source || null; } else if (n === 'stun') this.stun(o.duration ?? 1); else if (n === 'snag') { this.snagT = o.duration ?? 0.4; this.snagK = clamp(o.factor ?? 0.5, 0.1, 1); }
  }
  onPush(dx, dz, f = 4) { if (this.hideT > 0) return; const l = hypot(dx, dz) || 1, k = f / this.mass * (this.squad.F.wall && this.inPlace() ? 0.45 : 1); this.kx += (dx / l) * k; this.kz += (dz / l) * k; if (k > 7 && !this.air) { this.air = true; this.vy = min(6, k * 0.45); this.fallY = this.position.y; } if (k > 3.5) this.stun(0.5); }
  stun(t) { this.stunT = max(this.stunT, t); if (this.clip !== 'stagger') this.play('stagger', null, 1 / max(0.6, t * 1.4)); this.fx = null; }
  heal(n) { return n > 0 ? this.game.damage.heal(this, n) : 0; }
  onHeal() {}

  // ---- actions --------------------------------------------------------------------------------------------------------
  play(clip, fx, pace = 1) { this.clip = clip; this.ct = 0; this.cd = CLIPS[clip][0] / pace; this.hitAt = CLIPS[clip][1]; this.fx = fx; }
  // the moment a blow lands
  blow = () => {
    const t = this.tgt, D = this.game.damage, F = this.squad.F; if (!t || !t.alive) return; const dx = t.position.x - this.position.x, dz = t.position.z - this.position.z, d = hypot(dx, dz) - (t.radius || 0.5); if (d > this.reach + 0.8 || abs(t.position.y - this.position.y) > 3) return; const l = hypot(dx, dz) || 1;
    _p.set(t.position.x - (dx / l) * (t.radius || 0.5) * 0.7, max(t.position.y + 0.9, this.position.y + 1.2), t.position.z - (dz / l) * (t.radius || 0.5) * 0.7); const big = t.big || t.boss || t.mass > 2, d0 = this.def; let a = this.dmg * this.army.fervour(this) * F.dealt * rnd(0.88, 1.12); if (big && d0.big) a *= d0.big; if (big && F.brace) a *= 1.6; if (this.mounted) a *= 1.2; const bash = this.clip === 'bash'; if (bash) a *= 0.7;
    hitInfo.type = bash ? 'blunt' : d0.dtype; hitInfo.cls = d0.cls; hitInfo.pen = d0.pen || 0; const got = D.applyDamage(t, a, this, hitInfo); this.dealt += got; this.foughtAt = this.game.time; this.army.sound(got > 0 && t.armor > 0.3 ? 'armorHit' : 'sword', _p, 0.5); this.army.puff('hit', _p, 1); if (bash && !t.big) this.game.enemies.knockback(t, dx, dz, 4.5);
  };
  shoot = () => {
    const t = this.tgt, g = this.game; if (!t || !t.alive || !this.actor) return; const xb = this.type === 'crossbow'; if (!this.army.stage.socket(this.actor, xb ? 'wpn' : 'haL', _p, 0, 0, xb ? 0.6 : 0.1)) _p.set(this.position.x, this.position.y + 1.6, this.position.z);
    const F = this.squad.F, up = clamp((this.position.y - g.world.heightAt(t.position.x, t.position.z)) / 9, 0, 1.4), dist = hypot(t.position.x - this.position.x, t.position.z - this.position.z), big = t.big || t.boss || t.armor > 0.3; let a = this.dmg * this.army.fervour(this) * (1 + 0.12 * up) * rnd(0.9, 1.1); if (big && this.def.big) a *= this.def.big;
    const fire = this.type === 'archer' && g.mods.flag('army.fireArrows'), miss = this.def.spread * (F.spread || 1) * (1 - 0.45 * min(1, up)) * (1 - 0.07 * (this.level - 1)) * clamp(dist / 26, 0.25, 1.3), kick = g.mods.mul('shot.kick') || 1;
    g.projectiles.fire({ type: 'arrow', from: _p, target: t, speed: this.def.shot, damage: a * kick, damageType: 'pierce', pen: this.def.pen || 0, team: 'defender', source: this, inaccuracy: miss, trail: fire ? 'armyFire' : undefined, scale: xb ? 0.8 : 1, onImpact: fire ? this.army.kindle : undefined }); this.foughtAt = g.time; this.army.sound('bow', _p, 0.4, xb ? 0.7 : 1); this.shots = (this.shots || 0) + 1; if (xb) this.load = 0;
  };

  // ---- decisions, about four times a second -----------------------------------------------------------------------------
  decide() {
    const p = this.position, S = this.squad, P = this.game.paths, o = S.order, s = this.slot; this.lv = P.levelOf(p.x, p.y, p.z); this.goalLv = s ? s.level : 'ground'; if (!s) return; let t = null; const E = this.game.enemies;
    if (S.charge && S.charge.phase === 'run') { this.tgt = null; return; }
    if (E.list.length && !(S.broken && !this.cornered())) t = this.pick(); this.tgt = t; if (this.work && t && !this.def.ranged) this.work = null; const F = S.F;
    if (t) {
      const dx = p.x - t.position.x, dz = p.z - t.position.z, d = hypot(dx, dz) || 1, R = (t.radius || 0.5);
      if (this.def.ranged) { const hold = o.type === 'hold' || F.id === 'archerline' || this.lv !== 'ground'; if (d < 4.2 && !hold && this.kiteT <= 0 && abs(dz) + abs(dx) > 0 && abs(t.position.y - p.y) < 2) { const x = p.x + (dx / d) * 5, z = p.z + (dz / d) * 5; if (P.walkable(x, z)) { this.kiteT = 3; this.to(x, p.y, z, 'ground', true); this.state = 'retreating'; return; } } if (this.kiteT > 2 && this.going) return; if (d <= this.range * this.rangeK(t) || o.type !== 'attack') { this.toSlot(o.type === 'attack' ? 9 : 0.5); if (!this.going) this.state = 'attacking'; return; } this.to(t.position.x + (dx / d) * this.range * 0.8, p.y, t.position.z + (dz / d) * this.range * 0.8, 'ground', false); this.state = 'attacking'; return; }
      const want = R + this.reach * 0.78; if (d - R <= this.reach) { this.going = false; this.route = null; this.state = 'attacking'; return; } this.to(t.position.x + (dx / d) * want, t.position.y, t.position.z + (dz / d) * want, 'ground', true); this.state = 'attacking'; return;
    }
    if (this.work) { const w = this.work; if (this.to(w.x, w.y ?? p.y, w.z, w.level || 'ground', false)) this.state = 'moving'; else this.state = 'repairing'; return; }
    const mv = this.toSlot(0.32); this.state = S.broken || o.type === 'retreat' ? 'retreating' : mv ? (o.type === 'follow' ? 'following' : hypot(s.x - p.x, s.z - p.z) < 7 && this.direct ? 'forming' : 'moving') : o.type === 'follow' ? 'following' : E.list.length && this.game.time - S.sawFoe < 4 ? 'defending' : 'idle';
  }
  cornered() { const p = this.position; for (const e of this.game.enemies.queryRadius(p.x, p.z, 2, foes) || foes) if (e.alive && abs(e.position.y - p.y) < 2) return !this.going; return false; }
  toSlot(slack) { const s = this.slot, o = this.squad.order, d = hypot(s.x - this.position.x, s.z - this.position.z) + abs(s.y - this.position.y) * 2; if (d < slack && (this.lv === s.level || s.level === 'ground')) { this.going = false; this.route = null; return false; } return this.to(s.x, s.y, s.z, s.level, this.squad.broken || o.type === 'retreat' || o.type === 'return' || o.type === 'follow' ? d > 3 : d > 9 && !this.squad.F.wall && !this.squad.F.brace); }
  // head for a point; true while on the way
  to(x, y, z, level, fast) {
    const p = this.position, g = this.goal, P = this.game.paths, moved = (g.x - x) ** 2 + (g.z - z) ** 2 > 0.5 || g.level !== level; g.x = x; g.y = y; g.z = z; g.level = level; this.fast = fast; const d = hypot(x - p.x, z - p.z); if (d < 0.25 && abs(y - p.y) < 1.6) { this.going = false; this.route = null; return false; } this.going = true;
    const same = this.lv === level, near = same && (level === 'ground' ? d < 60 && P.lineFree(p.x, p.z, x, z) : level[0] === 't' || d < 3.5); if (near) { this.direct = true; this.route = null; return true; }
    this.direct = false; if (!this.route || moved || this.rv !== P.version) this.army.askRoute(this); return true;
  }
  // archers in the ward cannot use their full range over the wall
  rangeK(t) { const W = this.game.world; return this.lv === 'ground' && !t.inside && W.isInsideCastle(this.position.x, this.position.z) && !W.isInsideCastle(t.position.x, t.position.z) ? 0.72 : this.lv === 'ground' ? 1 : 1.18; }
  pick() {
    const p = this.position, S = this.squad, o = S.order, E = this.game.enemies, F = S.F, rng = this.def.ranged, s = this.slot, walking = this.going && !this.tgt && (o.type === 'move' || o.type === 'return' || o.type === 'retreat');
    let leash = o.type === 'hold' ? 0 : walking ? 0.5 : o.type === 'attack' ? 17 : o.type === 'follow' ? 8 : F.leash; if (o.type === 'attack' && (F.wall || F.brace)) leash = 5; const R = rng ? this.range * 1.18 : this.reach + leash + 2.5; let best = null, bs = 1e9; const L = E.queryRadius(p.x, p.z, R, foes) || foes, mine = S.target && S.target.alive ? S.target : null;
    for (let i = 0; i <= L.length; i++) {
      const e = i < L.length ? L[i] : mine && !L.includes(mine) ? mine : null; if (!e || !e.alive || e.ghost > 1 || e.riseT > 1) continue; const dx = e.position.x - p.x, dz = e.position.z - p.z, d = hypot(dx, dz) - (e.radius || 0.5), dy = abs(e.position.y - p.y), told = e === mine;
      if (rng) { if (d > this.range * this.rangeK(e) && !told) continue; let v = d * 0.5 + (e.armyN || 0) * 2.4 - (e.markT > 0 ? 14 : 0) - (told ? 60 : 0) - (e === this.tgt ? 3 : 0) - (d < 7 ? 8 : 0); const plate = e.big || e.boss || e.armor > 0.3; v += this.type === 'crossbow' ? (plate ? -16 : 4) : plate ? 7 : e.type === 'mage' || (e.def && e.def.range > 8) ? -5 : 0; if (v < bs) { bs = v; best = e; } continue; }
      if (dy > 2.2 || (e.fly > 0 && e.fly > 1.5)) continue; if (d > this.reach + 0.3) { if (leash <= 0.5 && !told) continue; if (s && !told && o.type !== 'attack' && hypot(e.position.x - s.x, e.position.z - s.z) - (e.radius || 0.5) > this.reach + leash) continue; if (this.lv !== 'ground' || !this.game.paths.lineFree(p.x, p.z, e.position.x, e.position.z)) continue; }
      let v = d + (e.armyN || 0) * (e.big ? 0.25 : 1.1) - (told ? 30 : 0) - (e === this.tgt ? 1.2 : 0) - (e.markT > 0 ? 3 : 0); if (e.tgt === this) v -= 1.5; else if (e.tgt && e.tgt.def && e.tgt.def.ranged && e.tgt.kind === 'soldier') v -= 3.5; if (this.def.big && (e.big || e.mass > 2)) v -= 3; if (v < bs) { bs = v; best = e; }
    }
    if (best) S.sawFoe = this.game.time; return best;
  }

  // ---- one simulation step ------------------------------------------------------------------------------------------------
  step(h) {
    const p = this.position, g = this.game, S = this.squad, F = S.F; if (this.fadeIn > 0) this.fadeIn -= h; if (this.rise > 0) { this.rise -= h; return; }
    if (this.life < Infinity && (this.life -= h) <= 0) { this.army.vanish(this); return; }
    this.cool -= h * this.pace; if (this.stunT > 0) this.stunT -= h; if (this.kiteT > 0) this.kiteT -= h; if (this.windT > 0) this.windT -= h; if (this.snagT > 0) this.snagT -= h; if (this.frostT > 0) this.frostT -= h; if (this.holdT > 0) this.holdT -= h;
    if (this.burnT > 0) { this.burnT -= h; if ((this.burnN -= h) <= 0) { this.burnN = 0.5; g.damage.applyDamage(this, this.burnD * 0.5, this.burnBy, { type: 'fire' }); if (!this.alive) return; } }
    if (this.sick > 0 && (this.sickN -= h) <= 0) { this.sickN = 1; if (this.hp > this.maxHp * 0.12) { this.hp = max(this.maxHp * 0.1, this.hp - this.sick); this.army.puff('dust', _q.set(p.x, p.y + 1.6, p.z), 0.25); } }
    if (this.clip) { const a = this.ct; this.ct += (h / this.cd) * (this.clip === 'span' || this.fx ? this.pace : 1); if (this.fx && a < this.hitAt && this.ct >= this.hitAt) { const f = this.fx; this.fx = null; f(); if (!this.alive) return; } if (this.ct >= 1) { if (this.clip === 'span') this.load = 1; this.clip = null; this.fx = null; } }
    if (this.hideT > 0) { this.hideT -= h; if (this.hideT <= 0) { this.untouchable = false; this.think = 0; this.lv = g.paths.levelOf(p.x, p.y, p.z); } return; }
    if (this.air) { this.vy -= G * h; p.x += this.kx * h; p.z += this.kz * h; p.y += this.vy * h; g.paths.resolve(p, this.radius, p.y); const y = this.floor(); if (p.y <= y) { p.y = y; this.air = false; const drop = this.fallY - y; this.vy = 0; this.kx *= 0.3; this.kz *= 0.3; this.army.puff('footDust', p, 1.4); if (drop > 3) g.damage.applyDamage(this, this.maxHp * min(0.9, (drop - 2) * 0.055), null, { type: 'blunt' }); if (!this.alive) return; this.stun(0.8); this.route = null; this.think = 0; } return; }
    if ((this.think -= h) <= 0) { this.think = 0.2 + 0.09 * this.seed; if (this.stunT <= 0) this.decide(); this.pace = this.army.paceOf(this); }
    const run = S.charge && S.charge.phase === 'run'; let vx = 0, vz = 0, want = null; const busy = this.clip && this.fx, still = this.stunT > 0 || (this.clip === 'span' && !this.fast);
    const t = this.tgt && this.tgt.alive ? this.tgt : null, tx = t ? t.position.x - p.x : 0, tz = t ? t.position.z - p.z : 0, td = t ? hypot(tx, tz) - (t.radius || 0.5) : 99;
    if (run) { const C = S.charge; vx = C.dx * C.v; vz = C.dz * C.v; want = Math.atan2(C.dx, C.dz); }
    else if (!still && !busy && this.going) {
      const w = this.way(h); if (w) { const dx = w.x - p.x, dz = w.z - p.z, d = hypot(dx, dz); let v = (this.fast ? this.run : this.speed) * F.speed * this.pace2; if (this.lv !== 'ground' || w.mode === 'stairs') v = min(v, 3); if (!t && S.spread) v *= S.lag(this); if (this.snagT > 0) v *= this.snagK; if (this.frostT > 0) v *= this.frostK; if (this.sick > 0) v *= 0.75; if (this.windT > 0) v *= 0.8; const end = w === this.goal || !w.mode; v *= end ? min(1, 0.22 + d * (this.mounted ? 0.35 : 0.8)) : 1; if (d > 0.02) { vx = (dx / d) * v; vz = (dz / d) * v; } }
    }
    const k = min(1, h * (this.mounted ? 4 : 9)), V = this.velocity; V.x += (vx - V.x) * k; V.z += (vz - V.z) * k; const sp = hypot(V.x, V.z), moving = sp > 0.05 || abs(this.kx) + abs(this.kz) > 0.05; let ox = this.px, oz = this.pz; const pl = hypot(ox, oz), dead = this.going || t ? 0 : 0.07; if (pl <= dead) ox = oz = 0; else { const m = min(0.05, pl * (this.going ? 0.22 : 0.14)) / pl; ox *= m; oz *= m; } if (!this.going || this.direct) this.flight = null; if (this.flight) { const f = this.flight, k = ox * f.x + oz * f.z; ox = f.x * k; oz = f.z * k; this.kx = this.kz = 0; }
    if (moving || ox || oz) { const x0 = p.x, z0 = p.z; p.x += (V.x + this.kx) * h + ox; p.z += (V.z + this.kz) * h + oz; if (!this.flight) if (p.y > PLATEAU_Y + 8 && this.lv[0] === 'w') onWalk(p); else g.paths.resolve(p, this.radius * 0.8, p.y); const f = max(0, 1 - h * 6); this.kx *= f; this.kz *= f; const y = this.floor(); if (p.y > y + 1.5) { this.air = true; this.fallY = p.y; this.vy = 0; this.kx = V.x; this.kz = V.z; } else p.y += (y - p.y) * min(1, h * 16); if (run) this.army.trample(this, S.charge); this.unstick(h, hypot(p.x - x0, p.z - z0), sp); }
    // facing: the foe, the place in the line, or the way he walks
    if (want === null) { if (t && (this.def.ranged ? !this.going : td < this.reach + 2.4)) want = Math.atan2(tx, tz); else if (this.work && !this.going) want = Math.atan2(this.work.fx - p.x, this.work.fz - p.z); else if (sp > 0.45 && !((F.wall || F.brace) && this.slot && !this.fast && hypot(this.slot.x - p.x, this.slot.z - p.z) < 1.6)) want = Math.atan2(V.x, V.z); else if (this.slot && !this.going) want = this.slot.yaw; }
    if (want !== null && this.stunT <= 0) this.yaw = angleLerp(this.yaw, want, min(1, h * (this.mounted ? 3.6 : 8)));
    if (this.stunT > 0 || this.clip === 'span' || (this.clip && this.fx) || run) return;
    // attack
    if (t && this.cool <= 0) {
      const off = abs(turn(Math.atan2(tx, tz) - this.yaw)); if (this.def.ranged) { if (this.going || off > 0.5 || td > this.range * this.rangeK(t) + 1.5) return; const dy = t.position.y + 1 - p.y - 1.5; this.aim = clamp(Math.atan2(dy, td + 0.5) + 0.05 + td * 0.0035, -0.8, 0.7); if (this.type === 'crossbow') { if (this.load < 1) { this.play('span', null, 2.9 / max(1.6, this.rate - 0.9)); return; } this.cool = this.rate * (F.rate > 1 ? 1 / F.rate : 1) * rnd(0.92, 1.1); this.play('loose', this.shoot, 1); } else { this.cool = this.rate / F.rate * rnd(0.92, 1.12); this.play('shoot', this.shoot, max(1, 1.95 / this.rate)); } }
      else if (td <= this.reach + 0.25 && off < 0.9) { this.cool = this.rate / F.rate * rnd(0.9, 1.15); const C = this.mounted ? (turn(Math.atan2(tx, tz) - this.yaw) > 0 ? 'mowL' : 'mowR') : S.F.wall && this.type === 'sword' ? 'thrust' : this.def.clips[Math.floor(Math.random() * this.def.clips.length)]; this.play(C, this.blow, max(1, 0.98 / this.rate)); }
    } else if (this.work && !this.going && this.cool <= 0 && !t) { this.cool = 1.02; this.play('hammer', this.army.works.hit.bind(this.army.works, this), 1); }
    else if (this.type === 'crossbow' && this.load < 1 && !this.going) this.play('span', null, 1.15);
  }
  floor() { const p = this.position, y = this.game.paths.surfaceAt(p.x, p.z, p.y + 0.35); return y < PLATEAU_Y + 0.6 ? y + this.game.defense.groundLift(p.x, p.z) : y; }
  // the point to walk to right now
  way() {
    const p = this.position, g = this.game; if (this.direct) return this.gate(this.goal); const r = this.route; if (!r) return null; const up = this.stair(r, p); if (up) return up; const q = g.paths.next(r, p, r.pts[r.i + 1] && r.pts[r.i + 1].mode === 'stairs' ? 0.2 : 0.7); if (!q) { this.route = null; this.think = 0; return this.goal; }
    const n1 = r.pts[r.i + 1], n2 = r.pts[r.i + 2]; if (q.mode === 'wall' && ((n1 && n1.mode === 'stairs') || (n2 && n2.mode === 'stairs'))) { const dx = q.x - p.x, dz = q.z - p.z, d = hypot(dx, dz) || 1, F = (this.dir ||= { x: 0, z: 0 }); F.x = dx / d; F.z = dz / d; this.flight = F; } if (q.mode === 'door') { this.hideT = max(0.6, q.time); this.untouchable = true; p.set(q.x, q.y, q.z); r.i++; this.velocity.set(0, 0, 0); return null; } return this.gate(q);
  }
  // a flight of stairs and its landing are barely two men wide: step onto it at the foot, keep to its middle, and start again at the foot if the crowd pushed him off the side
  stair(r, p) {
    this.flight = null; let a = r.pts[r.i], b = r.pts[r.i + 1]; const on = a && a.mode === 'stairs' && r.i > 0; if (on) { b = a; a = r.pts[r.i - 1]; } if (!b || b.mode !== 'stairs') return null; const lx = b.x - a.x, lz = b.z - a.z, l = hypot(lx, lz) || 1, ux = lx / l, uz = lz / l, q = (p.x - a.x) * ux + (p.z - a.z) * uz, off = abs((p.x - a.x) * uz - (p.z - a.z) * ux);
    if (!on) { if (q < -1.1 || q > 1.2 || off > 0.5 || abs(p.y - a.y) > 1.6) return null; r.i++; } else if (q > l - 0.5) return null; else if (abs(p.y - a.y - (b.y - a.y) * clamp(q / l, 0, 1)) > 1.3) { r.i--; return a; }
    const F = (this.dir ||= { x: 0, z: 0 }); F.x = ux; F.z = uz; this.flight = F; const k = clamp(q + 1.3, 0, l); _w.x = a.x + ux * k; _w.y = a.y; _w.z = a.z + uz * k; _w.mode = 'stairs'; return _w;
  }
  // the gate opens for friends; nobody walks through closed oak
  gate(q) { const p = this.position; if (abs(p.x) > 4.6 || p.z < 25 || p.z > 45) return q; const out = q.z > GATE.passageZ1 - 1.4, here = p.z > GATE.passageZ1 - 0.8; if (out === here) return q; const open = this.game.defense.passGate(); if (!open && abs(p.z - (GATE.passageZ1 - 0.8)) < 2.4) return null; return q; }
  unstick(h, moved, sp) { if (!this.going) { this.stuck = 0; return; } this.stuck += h; this.sx += moved; if (this.stuck < 1.1) return; if (this.sx < 0.45 && this.stunT <= 0) { const a = Math.random() * 6.28; this.kx += sin(a) * 2.2; this.kz += cos(a) * 2.2; if (!this.direct) { this.route = null; this.army.askRoute(this); } } this.stuck = 0; this.sx = 0; }

  // ---- picture ----------------------------------------------------------------------------------------------------------------
  draw() {
    const A = this.actor; if (!A) return; const S = this.squad, a = A.a, F = S.F, p = this.position, fight = this.game.time - this.foughtAt < 3.5 || !!this.tgt; A.x = p.x; A.y = p.y; A.z = p.z; A.yaw = this.yaw; A.lift = this.air || this.lv !== 'ground' ? 1 : 0; A.hidden = this.hideT > 0; A.fade = this.fadeIn > 0 ? min(1, this.fadeIn / 0.6) : this.life < 1.2 ? 1 - max(0, this.life / 1.2) : 0; a.clip = this.clip; a.ct = min(1, this.ct); a.hx = this.hx; a.hz = this.hz; a.aim = this.aim;
    const near = this.inPlace(), run = S.charge && S.charge.phase === 'run'; A.guard = this.state === 'attacking' || this.state === 'blocking' || (this.state === 'defending' && !this.def.ranged) ? 1 : run ? 1 : fight && !this.def.ranged ? 0.8 : this.def.ranged && this.tgt && !this.going ? 1 : 0; A.wall = F.wall && near && (this.type === 'sword' || this.type === 'spear' || this.type === 'knight') && !(this.type === 'spear' && this.clip) ? (this.type === 'spear' ? 0.8 : 1) : 0; A.brace = (F.brace && near) || (run && this.mounted) || (run && this.type === 'spear') ? 1 : 0; A.kneel = near && this.slot.rank === 0 && ((F.brace && !this.clip && !this.tgt) || (F.id === 'archerline' && this.type === 'crossbow' && this.clip !== 'span' && S.units.length > 5)) ? 1 : 0; A.load = this.load;
    A.frost = this.frostT > 0 ? 0.6 : 0; A.burn = this.burnT > 0 ? 0.55 : 0; if (this.rise > 0) { A.mode = 'rise'; A.t = 1 - this.rise / 1.8; } else A.mode = 'move';
  }
}
Soldier.prototype.pace = 1; Soldier.prototype.pace2 = 1;
