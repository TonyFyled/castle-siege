import * as THREE from 'three';
import { wrap } from './rigging.js';
// ============================================================================
// STRIKES — basic and heavy attacks. A melee blow hurts whoever the weapon passes in its swing window: the arc is swept a little further every step and each
// enemy is struck once, at the moment the steel is where they stand. Shots leave the hand on the hit frame and carry their damage with them.
// ============================================================================
const { sin, cos, min, max, abs, hypot, atan2, random } = Math, _v = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), list = [];
const COMBO_KEEP = 0.95;                             // seconds the next blow of a chain waits for the player
// how far to step into a blow so that it lands: the clip's own step is scaled to the distance that is really there
function lunge(H, clip, reach) { const t = H.aim.target && H.aim.target.alive && hypot(H.aim.target.position.x - H.pos.x, H.aim.target.position.z - H.pos.z) < 7 ? H.aim.target : H.soft(5.5, 1.0); if (!t) return { k: 0.55, yaw: H.wish.aimYaw ?? H.yaw }; const d = hypot(t.position.x - H.pos.x, t.position.z - H.pos.z) - t.radius, full = clip.move ? clip.move.rows[clip.move.rows.length - 1][1] : 1; return { k: max(-0.25, min(2.4, (d - reach * 0.62) / (full || 1))), yaw: H.yawTo(t) }; }
// arc: from a0 to a1 (radians, + = his left) around his facing
function sweeper(H, A, { reach, a0, a1, dmg, type, push = 1.5, stun = 0, heavy = false, holy = false, keep = null, sound = 'heroImpact' }) {
  const S = (A.swept = new Set()); let k = 1, stopped = false; const keepK = keep ?? min(1, 0.7 + H.bonus('cleave'));
  return (u0, u1) => {
    const lo = min(a0 + (a1 - a0) * u0, a0 + (a1 - a0) * u1), hi = max(a0 + (a1 - a0) * u0, a0 + (a1 - a0) * u1), L = H.game.enemies.queryRadius(H.pos.x, H.pos.z, reach + 2.5, list).slice();
    for (const t of L) {
      if (!t.alive || S.has(t) || abs(t.position.y - H.pos.y) > 2.6) continue; const dx = t.position.x - H.pos.x, dz = t.position.z - H.pos.z, d = hypot(dx, dz); if (d - t.radius > reach) continue; const half = Math.asin(min(0.98, (t.radius + 0.25) / max(d, 0.3))), a = wrap(atan2(dx, dz) - A.yaw); if (a < lo - half || a > hi + half) continue;
      S.add(t); const crit = H.roll(), got = H.strike(t, dmg * k * crit, { type, melee: true, crit: crit > 1, dir: _d.set(cos(A.yaw) * (a1 > a0 ? 1 : -1), 0.1, -sin(A.yaw) * (a1 > a0 ? 1 : -1)) }); k = max(0.35, k * keepK); _p.set(t.position.x - (dx / d) * t.radius * 0.8, t.position.y + min(t.height * 0.62, 1.5), t.position.z - (dz / d) * t.radius * 0.8); H.game.fx.spawn('heroImpact', _p, { dir: _d.set(dx / d, 0.4, dz / d), scale: heavy ? 1.3 : 0.9, heavy, holy }); if (holy && got > 0 && t.alive) H.strike(t, got * 0.25, { type: 'holy', quiet: true });
      if (t.alive && !(t.big && !heavy)) H.shove(t, t.big ? push * 0.5 : push); if (stun && t.alive) H.game.enemies.applyStatus(t, 'stun', { duration: t.big ? stun * 0.4 : stun });
      if (!stopped) { stopped = true; H.hold(heavy ? 0.085 : 0.05); H.game.audio.play(sound, _p, { pitch: 0.92 + random() * 0.16, volume: heavy ? 1 : 0.8 }); H.sys.feel(heavy ? 0.3 : 0.14, _p); }
    }
  };
}
// ---- melee chains: [clip, arc, share of weapon damage, options]
const swordChain = [['attack1', -1.25, 1.35, 1, { push: 1.6 }], ['attack2', 1.35, -1.25, 1, { push: 1.6 }], ['attack3', -0.42, 0.42, 1.7, { push: 4.5, stun: 0.4, heavy: true, keep: 0.9 }]];
const maceChain = [['attack1', -1.0, 1.0, 1, { push: 1.4 }], ['attack2', 1.0, -1.0, 1, { push: 1.4 }], ['attack3', -0.75, 0.75, 1.55, { push: 6, stun: 0.7, heavy: true, sound: 'heroBash' }]];
function melee(chain, reach, type, holy, tint, heavyBlow) {
  return { start(H, what) {
    if (what === 'heavy') return heavyBlow(H, reach, type, holy, tint); const i = H.combo % chain.length, [name, a0, a1, share, o] = chain[i], clip = H.fig.clips[name], g = lunge(H, clip, reach); H.yaw = wrap(H.yaw + max(-1.2, min(1.2, wrap(g.yaw - H.yaw)))); H.combo = i + 1;
    const A = H.run(name, { kind: 'attack', rate: H.rate, move: 0.16, turn: 0.35, blade: { tint, hot: o.heavy ? 0.35 : 0 }, onEnd: () => { H.comboT = COMBO_KEEP; if (H.combo >= chain.length) H.combo = 0; } }); A.lunge = g.k; A.sweep = sweeper(H, A, { reach, a0, a1, dmg: H.weapon * share, type, holy, ...o }); H.game.audio.play(o.heavy ? 'heroSwingHeavy' : 'heroSwing', H.pos, { pitch: 0.95 + 0.06 * i }); return true;
  }, muzzle: (H, out) => H.fig.socket('wpn', out, 0, 0, 0.9) };
}
function fell(H, reach, type) { const clip = H.fig.clips.heavy, g = lunge(H, clip, reach + 0.3); H.yaw = wrap(H.yaw + max(-1.4, min(1.4, wrap(g.yaw - H.yaw)))); H.combo = 0; const A = H.run('heavy', { kind: 'attack', rate: 0.5 + 0.5 * H.rate, move: 0, turn: 0.4, armor: true, blade: { tint: 0xffb070, hot: 0.7 } }); A.lunge = g.k; A.sweep = sweeper(H, A, { reach: reach + 0.4, a0: -1.65, a1: 1.65, dmg: H.weapon * 1.9, type, push: 5.5, stun: 0.5, heavy: true, keep: 0.95 }); H.game.audio.play('heroSwingHeavy', H.pos, { pitch: 0.86 }); return true; }
function smite(H) { const clip = H.fig.clips.heavy, g = lunge(H, clip, 2.6); H.yaw = wrap(H.yaw + max(-1.4, min(1.4, wrap(g.yaw - H.yaw)))); H.combo = 0; const A = H.run('heavy', { kind: 'attack', rate: 0.5 + 0.5 * H.rate, move: 0, turn: 0.4, armor: true, blade: { tint: 0xffd98a, hot: 0.4 }, onHit() { _p.set(H.pos.x + sin(H.yaw) * 1.9, H.pos.y, H.pos.z + cos(H.yaw) * 1.9); H.game.fx.spawn('heroSmite', _p); H.game.fx.spawn('heroQuake', _p, { radius: 2.8, scale: 0.45 }); H.game.audio.play('heroSmite', _p); H.sys.feel(0.35, _p); const n = H.area(_p, 2.9, H.weapon * 1.8, { type: 'holy', melee: true, falloff: 0.25, each: (t) => { H.shove(t, 4, _p); H.game.enemies.applyStatus(t, 'stun', { duration: t.big ? 0.2 : 0.6 }); } }); if (n) H.hold(0.08); } }); A.lunge = g.k; H.game.audio.play('heroSwingHeavy', H.pos); return true; }
// ---------------------------------------------------------------- shots
// one shot toward what the hero aims at. o: {type, speed, damage, spread (rad), pierce, keep, pen, scale, arc, hit(pt, ent, mult)}
export function shoot(H, o) {
  const g = H.game, from = H.muzzle(new THREE.Vector3()), t = o.target !== undefined ? o.target : H.aim.target || (H.action && H.action.kind === 'cast' ? H.cast.target : null), /* under the crosshair now, else whom the cast began with */ live = t && t.alive ? t : null, to = live ? (live.aimPoint ? live.aimPoint(_v) : _v.set(live.position.x, live.position.y + live.height * 0.6, live.position.z)) : _v.copy(o.to || H.aim.point);
  _d.copy(to).sub(from); const far = _d.length(); if (far < 2.5) { _d.set(sin(H.yaw), -0.05, cos(H.yaw)); to.copy(from).addScaledVector(_d, 8); } else if (!live) to.copy(from).addScaledVector(_d.normalize(), max(far, 12)); if (o.spread) { const s = o.spread, x = to.x - from.x, z = to.z - from.z; to.x = from.x + x * cos(s) + z * sin(s); to.z = from.z - x * sin(s) + z * cos(s); }
  const through = o.pierce > 0 && live; if (through) {                             // the flight ends well behind the first body, at chest height there, so it stays level through the whole file
    const v = live.velocity, lead = far / (o.speed || 60); if (v) { to.x += v.x * lead; to.z += v.z * lead; } const k = max(far + 16, 26) / far; to.sub(from).multiplyScalar(k).add(from); to.y = max(to.y, g.world.heightAt(to.x, to.z) + 0.9); }
  const crit = o.noCrit ? 1 : H.roll(), high = H.bonus('far') && (H.pos.y > 17.5 || far > 30) ? 1 + H.bonus('far') : 1, dealt = (pt, ent, k = 1) => ent && ent.alive ? H.strike(ent, o.damage * crit * high * k, { type: o.dtype || 'pierce', pen: o.pen || 0, crit: crit > 1, dir: _d, point: pt, spell: !!o.spell, melee: false }) : 0; let n = 0;
  g.projectiles.fire({ type: o.type, from, ...(live && !o.spread && !through ? { target: live } : { to }), speed: (o.speed || 60) * (1 + H.bonus('velocity')), arc: o.arc, damage: 0, team: 'defender', source: H.e, scale: o.scale ?? 1, pierce: o.pierce, pierceKeep: 1, steady: true, onImpact(pt, ent) { const k = Math.pow(o.keep ?? 1, n++); if (o.hit) o.hit(pt, ent, k, dealt); else { dealt(pt, ent, k); if (ent && H.bonus('barbed')) g.enemies.applyStatus(ent, 'snag', { duration: 1, factor: 1 - H.bonus('barbed') }); } } }); return crit > 1;
}
// ---- Archmage: two motes from the staff, then a burst from the open hand
const mage = { muzzle: (H, out) => H.fig.socket(H.action && H.action.hand ? 'haL' : 'wpn', out, 0, 0, H.action && H.action.hand ? 0.12 : 1.02), start(H, what) {
  const orb = what === 'heavy', i = H.combo % 3, name = orb ? 'heavy' : ['attack1', 'attack2', 'attack3'][i], burst = i === 2 && !orb; H.combo = orb ? 0 : i + 1; const rate = H.rate;
  const A = H.run(name, { kind: 'attack', rate: orb ? 0.5 + 0.5 * rate : rate, move: orb ? 0.35 : 0.62, turn: 1, hand: i === 1 && !orb, onEnd: () => { H.comboT = 1.3; if (H.combo >= 3) H.combo = 0; }, onHit() {
    const w = H.weapon, c = H.sys.tone(H), flow = (ent) => { if (ent && H.bonus('refund')) for (const s of ['q', 'e', 'r']) if (H.cd[s] > 0) H.cd[s] = max(0, H.cd[s] - H.bonus('refund')); }; H.muzzle(_p); H.game.fx.spawn('heroCast', _p, { color: c }); H.game.audio.play(orb || burst ? 'heroOrb' : 'heroMote', _p, { pitch: 0.94 + random() * 0.12 });
    if (!orb && !burst) shoot(H, { type: 'heroMote', speed: 46, damage: w, dtype: 'arcane', hit: (pt, ent, k, deal) => { deal(pt, ent); flow(ent); } }); else { const r = (orb ? 2.9 : 2.3) * (1 + H.bonus('burst')), dmg = w * (orb ? 2.1 : 1.45) * (1 + H.bonus('burst') * 0.5); shoot(H, { type: 'heroOrb', speed: orb ? 40 : 44, damage: dmg, dtype: 'arcane', scale: orb ? 1.25 : 0.85, hit: (pt, ent) => { H.area(pt, r, dmg, { type: 'arcane', falloff: 0.4, each: (t) => { H.shove(t, orb ? 4 : 1.6, pt); flow(t); } }); H.game.audio.play('heroPop', pt); if (orb) H.sys.feel(0.2, pt); } }); }
  } }); return !!A;
} };
// ---- Ranger: quick shots on the move; at full draw one that counts; a tap for the fan
const bowman = { muzzle: (H, out) => H.fig.socket('shd', out, 0, 0, 0.30), start(H, what, o) {
  const aimed = o && o.aimed, fan = what === 'heavy' && !aimed, name = aimed ? 'aimed' : fan ? 'heavy' : H.combo++ % 2 ? 'attack2' : 'attack1';
  const A = H.run(name, { kind: 'attack', rate: aimed ? 1 : H.rate, move: aimed ? 0.5 : 0.72, turn: 1.3, onHit() {
    const w = H.weapon, heavy = aimed || fan; H.fig.A.twangT = 0.35; H.muzzle(_p); H.game.fx.spawn('heroLoose', _p, { heavy: aimed, color: H.sys.tone(H), yaw: H.yaw }); H.game.audio.play(heavy ? 'heroBowHeavy' : 'heroBow', _p, { pitch: 0.95 + random() * 0.1 }); if (aimed) H.sys.feel(0.12, _p);
    if (fan) for (const s of [-0.11, 0, 0.11]) shoot(H, { type: 'heroArrow', speed: 58, damage: w * 0.8, spread: s || 0.0001, pen: 0 }); else if (aimed) shoot(H, { type: 'heroShaft', speed: 88, damage: w * 2.05, pen: 0.25, pierce: H.bonus('skewer') ? 2 : undefined, keep: 0.8 }); else { shoot(H, { type: 'heroArrow', speed: 64, damage: w }); if (random() < H.bonus('twin')) shoot(H, { type: 'heroArrow', speed: 58, damage: w * 0.7, spread: 0.012 }); }
  } }); return !!A;
} };
export const ATTACKS = { warlord: melee(swordChain, 3.3, 'slash', false, 0xffd9b0, fell), paladin: melee(maceChain, 2.9, 'blunt', true, 0xffe0a0, smite), archmage: mage, ranger: bowman };
