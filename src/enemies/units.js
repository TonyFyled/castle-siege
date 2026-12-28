import * as THREE from 'three';
import { nextId, angleDelta } from '@core/utils.js';
import { EV } from '@core/events.js';
import { CLIPS } from './anim.js';
import { DYES, MAGE_DYES, BONE_DYES } from './roster.js';
// ============================================================================
// UNIT — one attacker: hit points, status effects, one-shot actions, reactions, death. Decisions live in brains.js / siege.js.
// A definition may say how the type behaves: `like` (the basic type whose rules it follows), big, mass, dyes, stagger, fearless, faction, resist and
//   hooks { init(u,o), tick(u,h), hurt(u,amount,info,source)→amount, wound(u,amount,source,info), death(u,source,info)→true when it handled the body, reset(u) }
// ============================================================================
const rnd = (a, b) => a + (b - a) * Math.random();
export const BIG = { ram: 1, catapult: 1, ogre: 1 }, isBig = (def, type) => !!(def.big ?? BIG[type]);
const MASS = { infantry: 1, archer: 1, mage: 1, skeleton: 0.8, brute: 2.2, ram: 30, catapult: 30, ogre: 40 }, CLOTH_SCALE = { ogre: 3.4, ram: 2.4, catapult: 2.2, brute: 1.25 };
export class Unit {
  constructor(sys, type, def, x, z, o, actor) {
    const L = o.level || 0, w = sys.game.world; this.sys = sys; this.uid = nextId(); this.kind = def.kind; this.type = type; this.like = def.like || type; this.team = 'attacker'; this.def = def; this.hooks = def.hooks || null; type = this.like; this.level = L; this.lane = o.lane || 'center'; this.boss = def.kind === 'boss';
    this.position = new THREE.Vector3(x, w.heightAt(x, z), z); this.velocity = new THREE.Vector3(); this.mid = new THREE.Vector3(x, this.position.y + def.height * 0.55, z); this.tip = new THREE.Vector3(); this.radius = def.radius; this.height = def.height; this.maxHp = this.hp = Math.round(def.hp * (1 + 0.085 * L) * (o.hp || 1) * sys.game.mods.mul('enemy.hp')); this.faction = o.faction || def.faction || null; this.resist = o.resist || def.resist || null; this.armor = def.armor; this.dmg = def.dmg * (1 + 0.045 * L); this.speed = def.speed * (isBig(def, type) ? 1 : rnd(0.94, 1.06)); this.alive = true; this.state = 'approaching'; this.mass = def.mass || MASS[type] || 1; this.big = isBig(def, type); this.fxScale = def.fxScale || CLOTH_SCALE[type] || 1; this.markT = 0; this.markK = 0; this.markBy = null; this.fearT = 0; this.fearX = 0; this.fearZ = 0; this.tauntT = 0; this.tauntBy = null; this.tempo = 1; this.fly = 0; this.ghost = 0;
    this.seed = Math.random(); this.yaw = o.yaw ?? Math.PI; this.look = o.look || null; this.actor = actor; this.squad = null; this.slot = 0;
    // timers & status
    this.ts = 1; this.snagT = 0; this.snagK = 1; this.frostT = 0; this.frostK = 1; this.burnT = 0; this.burnDps = 0; this.burnSrc = null; this.burnTick = 0; this.grudge = null; this.burnFx = null; this.frostFx = null; this.stunT = 0; this.dash = 0; this.dashX = this.dashZ = 0; this.hop = 0; this.hopT = 0; this.hopH = 0; this.hopY = 0; this.shield = 0; this.shieldMax = 0; this.shieldFx = null; this.rage = 0; this.riseT = 0; this.spawnT = 0.9; this.cool = rnd(0, 0.6); this.think = rnd(0, 0.35); this.kx = 0; this.kz = 0; this.vy = 0; this.air = false; this.fallY = 0;
    // action
    this.clip = null; this.ct = 0; this.clipDur = 1; this.hitAt = 0.5; this.fired = true; this.effect = null;
    // navigation
    this.mx = x; this.mz = z; this.going = false; this.face = null; this.fp = { x: 0, z: 0 }; this.marching = false; this.dvx = 0; this.dvz = 0; this.fyaw = this.yaw; this.queue = null; this.block = null; this.climbY = 0; this.aim = 0.2; this.retarget = 0; this.wardCd = rnd(2, 6); this.summonCd = rnd(5, 11); this.chargeFx = null; this.shieldT = 0; this.dead = false; this.dx = 0; this.dz = 1; this.nx = 0; this.nz = 0; this.atBase = false; this.solo = null; this.spot = null; this.tgt = null; this.route = null; this.ri = 0; this.ladder = null; this.carry = false; this.canCarry = def.ladder ?? type === 'infantry'; this.climber = Math.random() < 0.62; this.inside = false; this.stuckT = 0; this.sx = x; this.sz = z; this.stuckN = 0; this.nudge = 0; this.wait = 0; this.nav = 0; this.crew = null; this.sp = 0;
    if (actor) { actor.x = x; actor.y = this.position.y; actor.z = z; actor.yaw = this.yaw; actor.fade = 1; const D = def.dyes || (type === 'mage' ? MAGE_DYES : type === 'skeleton' ? BONE_DYES : DYES), dye = o.dye || D[Math.floor(Math.random() * Math.min(3, D.length))], k = rnd(0.88, 1.12); actor.look.crowd.setTint(actor.slot, dye[0] * k, dye[1] * k, dye[2] * k, actor.a.seed); actor.scale *= type === 'ogre' || this.big ? 1 : rnd(0.965, 1.035); }
    if (this.hooks && this.hooks.init) this.hooks.init(this, o);
  }
  aimPoint(o) { return o.set(this.position.x, this.position.y + this.height * (this.def.aim ?? (this.boss ? 0.52 : this.big ? 0.5 : 0.62)), this.position.z); }
  // ---- actions -------------------------------------------------------------------------------------------------------
  play(name, effect = null, rate = 1) { const c = CLIPS[name]; this.clip = name; this.ct = 0; this.clipDur = c[0] / rate; this.hitAt = c[1]; this.fired = !effect; this.effect = effect; if (this.actor) this.actor.key = this.actor.key === name ? name + '*' : this.actor.key; }
  get busy() { return this.clip !== null && !(this.clip === 'block' || this.clip === 'cheer'); }
  stop() { this.clip = null; this.effect = null; this.fired = true; }
  tick(h) { if (!this.clip) return; this.ct += (h * this.ts * this.tempo * (1 + Math.min(1.5, this.rage) * 0.25)) / this.clipDur; if (!this.fired && this.ct >= this.hitAt) { this.fired = true; const e = this.effect; this.effect = null; if (e) e(this); } if (this.ct >= 1) { this.clip = null; if (this.state === 'staggered' && this.stunT <= 0) this.state = 'approaching'; } }
  // ---- status --------------------------------------------------------------------------------------------------------
  status(h) {
    const A = this.actor; let ts = 1; if (this.frostT > 0) { this.frostT -= h; ts = this.frostK; if (this.frostT <= 0) { this.frostK = 1; if (this.frostFx) { this.frostFx.stop(); this.frostFx = null; } } } if (this.snagT > 0) { this.snagT -= h; ts = Math.min(ts, this.snagK); }
    if (A) { A.frost += ((this.frostT > 0 ? 0.55 + 0.45 * (1 - this.frostK) : 0) - A.frost) * Math.min(1, h * (this.frostT > 0 ? 9 : 2)); A.burn += ((this.burnT > 0 ? 0.8 : A.burn * 0.75) - A.burn) * Math.min(1, h * 1.4); }
    if (this.stunT > 0) { this.stunT -= h; ts = 0; if (this.stunT <= 0 && this.state === 'staggered') this.state = 'approaching'; }
    if (this.rage > 0) this.rage = Math.max(0, this.rage - h * 0.1);
    this.ts += (ts - this.ts) * Math.min(1, h * 12); if (this.spawnT > 0) { this.spawnT -= h; if (A) A.fade = Math.max(0, this.spawnT / 0.9); }
    if (this.burnT > 0) { this.burnT -= h; this.burnTick -= h; if (this.burnTick <= 0) { this.burnTick += 0.5; this.sys.game.damage.applyDamage(this, this.burnDps * 0.5, this.burnSrc, FIRE); if (!this.alive) return; } if (this.burnT <= 0) this.douse(); }
    if (this.markT > 0 && (this.markT -= h) <= 0) this.unmark(); if (this.fearT > 0) this.fearT -= h; if (this.tauntT > 0 && ((this.tauntT -= h) <= 0 || !this.tauntBy.alive)) { this.tauntT = 0; this.tauntBy = null; }
    if (this.shield > 0 && this.shieldT > 0) { this.shieldT -= h; if (this.shieldT <= 0) this.dropShield(false); }
  }
  frostBite(d, f, big) { this.frostK = Math.min(this.frostT > 0 ? this.frostK : 1, big ? 0.5 + 0.5 * f : f); this.frostT = Math.max(this.frostT, big ? d * 0.6 : d); if (!this.frostFx && this.sys.budget('frozen')) this.frostFx = this.sys.game.fx.attach('frozen', this.mid, { scale: this.fxScale }); this.douse(); }
  ignite(d, dps, src) { this.burnT = Math.max(this.burnT, d); this.burnDps = Math.max(this.burnDps, dps); this.burnSrc = src || null; if (!this.burnFx && this.sys.budget('burning')) this.burnFx = this.sys.game.fx.attach('burning', this.mid, { scale: this.fxScale }); if (this.frostT > 0) this.frostT = Math.min(this.frostT, 0.4); }
  douse() { this.burnT = 0; this.burnDps = 0; if (this.burnFx) { this.burnFx.stop(); this.burnFx = null; } }
  // runs from (x,z); the dead, the great and those on a ladder do not
  scare(d, x, z) { if (this.boss || this.big || this.def.fearless || this.route) return; this.fearT = Math.max(this.fearT, d); this.fearX = x; this.fearZ = z; this.release(); this.tgt = null; this.going = true; }
  provoke(d, by) { if (!by || !by.alive) return; if (this.boss) d *= 0.5; this.tauntT = d; this.tauntBy = by; this.grudge = by; this.think = 0; if (this.squad && this.squad.phase === 'march') this.sys.brains.assault(this.squad); }
  mark(d, bonus, by) { this.markT = Math.max(this.markT, d); this.markK = Math.max(this.markK, bonus); this.markBy = by || null; if (!this.markFx) this.markFx = this.sys.game.fx.attach('foeMark', this.mid, { up: this.height * 0.62 + 0.5, scale: Math.max(0.7, this.height * 0.28) }); }
  unmark() { this.markT = this.markK = 0; this.markBy = null; if (this.markFx) { this.markFx.stop(); this.markFx = null; } }
  // ends everything that hangs on this unit
  strip() { this.douse(); if (this.frostFx) { this.frostFx.stop(); this.frostFx = null; } if (this.shieldFx) { this.shieldFx.stop(); this.shieldFx = null; } if (this.chargeFx) { this.chargeFx.stop(); this.chargeFx = null; } this.unmark(); if (this.hooks && this.hooks.reset) this.hooks.reset(this); }
  stun(d) { if (this.boss) d *= 0.25; else d *= this.def.steady ?? 1; if (d <= 0) return; this.stunT = Math.max(this.stunT, d); if (!this.route) this.state = 'staggered'; }
  giveShield(v, d) { this.shield = Math.max(this.shield, v); this.shieldMax = this.shield; this.shieldT = d; if (!this.shieldFx) this.shieldFx = this.sys.game.fx.attach('shield', this.mid, { radius: Math.max(1.35, this.height * 0.62, this.big ? this.radius * 1.3 : 0), color: 0xa060ff }); }
  dropShield(broken) { this.shield = 0; if (this.shieldFx) { this.shieldFx.stop(); this.shieldFx = null; } if (broken) { this.sys.game.fx.spawn('magicBurst', this.mid, { color: 0xa060ff, scale: 0.7 }); } }
  // called by the DamageSystem before armour: ward first, then the raised shield
  modifyDamage(a, info, src) {
    if (this.markT > 0) a *= 1 + this.markK; if (this.hooks && this.hooks.hurt && a < 9000) a = this.hooks.hurt(this, a, info || FIRE, src);
    if (this.shield > 0 && a < 9000) { const s = Math.min(this.shield, a); this.shield -= s; a -= s; if (this.shield <= 0.01) this.dropShield(true); }
    if (this.like === 'infantry' && this.def.parry !== false && a > 0 && info && info.type === 'pierce' && src && src.position && !this.busy && this.stunT <= 0 && !this.route) { const dx = src.position.x - this.position.x, dz = src.position.z - this.position.z, l = Math.hypot(dx, dz) || 1; if ((dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / l > 0.35 && Math.random() < (this.def.parry || 0.24)) { a *= 0.3; this.play('block'); if (this.actor) { this.actor.a.hx = 0; this.actor.a.hz = -1; } this.sys.sound('shieldBlock', this.position, 0.08, 0.6); } }
    return a;
  }
  onDamage(a, src, info) {
    if (src && src.mob !== undefined && src.alive && !this.big) { this.grudge = src; if (this.squad && this.squad.phase === 'march' && Math.abs(src.position.y - this.position.y) < 4 && Math.hypot(src.position.x - this.position.x, src.position.z - this.position.z) < 12) this.sys.brains.assault(this.squad); }
    const A = this.actor; if (A) A.hit = Math.min(1, Math.max(A.hit, 0.35 + a / this.maxHp)); const t = info && info.type; if (this.hooks && this.hooks.wound) this.hooks.wound(this, a, src, info); if (info === FIRE) return;
    if (t === 'pierce' || t === 'blunt') this.sys.sound(this.def.hitSound || (this.like === 'skeleton' ? 'skeleton' : 'armorHit'), this.position, 0.07, this.big ? 0.8 : 0.5);
    if (this.like === 'ogre' && !this.def.control) { this.sys.siege.ogreHurt(this); return; } if (this.big) return;
    const heavy = a / this.maxHp, resist = this.def.stagger ?? (this.like === 'brute' ? 0.45 : 0.16); if (this.alive && this.hp > 0 && heavy > resist && !this.route && !this.riseT) { this.hitDir(src, info); if (!this.busy || this.ct < this.hitAt) { this.play('stagger'); this.state = 'staggered'; } if (heavy > 0.45 && info.area) this.shove(this.dx, this.dz, 4 + heavy * 4); }
  }
  // direction the blow travels, in world (dx,dz) and body space (actor.a.hx/hz)
  hitDir(src, info) { let dx = 0, dz = 1; const p = info && (info.area ? info.point : src && src.position); if (info && info.dir) { dx = info.dir.x; dz = info.dir.z; } else if (p) { dx = this.position.x - p.x; dz = this.position.z - p.z; } const l = Math.hypot(dx, dz) || 1; this.dx = dx / l; this.dz = dz / l; const s = Math.sin(this.yaw), c = Math.cos(this.yaw); if (this.actor) { this.actor.a.hx = this.dx * c - this.dz * s; this.actor.a.hz = this.dx * s + this.dz * c; } }
  shove(dx, dz, f) { if (this.route || this.boss) return; f /= this.mass; const l = Math.hypot(dx, dz) || 1; this.kx += (dx / l) * f; this.kz += (dz / l) * f; const k = Math.hypot(this.kx, this.kz); if (k > 13) { this.kx *= 13 / k; this.kz *= 13 / k; } if (f > 5.5) { this.vy = Math.max(this.vy, Math.min(7, f * 0.55)); this.air = true; this.fallY = this.position.y; } }
  // ladder pushed away or wall gone underfoot
  thrown(L) { const n = L ? this.sys.game.world.walls[L.seg].def.normal : { x: 0, z: 1 }; this.route = null; this.ladder = null; this.air = true; this.vy = 1.2; this.kx = n.x * rnd(3, 5); this.kz = n.z * rnd(3, 5); this.fallY = this.position.y; this.state = 'staggered'; this.stop(); this.release(); if (this.actor) this.actor.mode = 'move'; }
  release() { if (this.spot) { this.spot.set.occ[this.spot.i] = null; this.spot = null; } }
  // ---- death --------------------------------------------------------------------------------------------------------
  onDeath(src, info) {
    if (this.dead) return; this.dead = true; this.alive = false; const wasRoute = this.route, G = this.sys.game, A = this.actor; this.hitDir(src, info); this.state = 'dead'; this.release(); this.route = null; this.ladder = null; this.carry = false; this.strip(); this.shield = 0; this.stop(); this.velocity.set(0, 0, 0);
    this.sys.remove(this);
    if (this.hooks && this.hooks.death && this.hooks.death(this, src, info)) { /* the type looked after its own end */ }
    else if (this.big) this.sys.siege.wreck(this, src, info);
    else if (A) {
      const area = info && info.area && info.type !== 'frost', hz = A.a.hz, burnt = info && (info.type === 'fire' || info.type === 'lightning'), f = area ? rnd(4, 7) : rnd(0.4, 1.6); A.a.clip = null; A.char = burnt ? 0.85 : A.char; const kind = area ? (hz < 0 ? 'back' : 'front') : Math.random() < 0.28 ? 'side' : hz < 0.2 ? 'back' : 'front';
      this.sys.stage.corpse(A, { kind, vx: this.kx * 0.6 + this.dx * f, vz: this.kz * 0.6 + this.dz * f, vy: area ? rnd(3, 5.5) : wasRoute || this.air || this.fly > 0 || this.hopY > 0 ? 0.5 : 0, dur: this.def.fall || (this.like === 'brute' ? 1.6 : rnd(1.1, 1.4)), hold: this.like === 'skeleton' ? 1.5 : undefined, burn: burnt });
      if (this.like === 'skeleton') { G.fx.spawn('bonePuff', this.mid, {}); G.fx.debris('bone', this.mid, 7, { speed: 3, size: 0.16 }); this.sys.sound('skeleton', this.position, 0.1, 0.8); } else this.sys.sound(this.def.deathSound || 'death', this.position, 0.12, 0.7);
      if (this.like === 'mage') G.fx.spawn('magicBurst', this.mid, { color: 0x9a5cff });
    }
    G.bus.emit(EV.ENEMY_KILLED, { enemy: this, source: src }); if (this.boss) G.bus.emit(EV.BOSS_DEAD, { enemy: this, source: src });
  }
  turn(yaw, rate, h) { const d = angleDelta(this.yaw, yaw), m = rate * h * Math.max(0.15, this.ts); this.yaw += Math.max(-m, Math.min(m, d)); return Math.abs(d); }
}
export const FIRE = { type: 'fire', dot: true };
