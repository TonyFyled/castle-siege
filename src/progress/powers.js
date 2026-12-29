import * as THREE from 'three';
import { EV } from '@core/events.js';
// ============================================================================
// POWERS — what the named pieces and relics do besides changing numbers. Each one is switched on by its flag in game.mods,
// so it works exactly while the piece is worn, and stops with it.
// ============================================================================
const REACH = { guardianShield: 9, guard: 8, dragonhide: 3.5, fallenKing: 6, oathkeeper: 10, arcaneCrystal: 14 };
const GOLD = 0xffe39a, STEEL = 0xcfd8e6, PALE = 0x7dffb0;
const _v = new THREE.Vector3(), _l = [];

export function createPowers(game, kingdom, notes) {
  const { bus, mods, auras } = game, on = (p) => mods.flag('hero.' + p), hero = () => { const h = game.hero?.active; return h && h.alive ? h : null; };
  const own = (s) => !!s && (s === game.hero?.active || s.kind === 'hero');
  let kills = 0, wave = false, prayed = false, risen = false, down = -1, stir = 0, beat = 0, raised = 0; const graves = [], shields = {};
  const say = (text, tone = 'gold') => game.ui?.toast?.(text, tone);

  // an aura that walks with the hero while the condition holds
  function walk(id, want, h, o) { const s = shields[id]; if (s && (!want || !h || s.center !== h.position || !s.live)) { s.stop(); delete shields[id]; } if (want && h && !shields[id]) shields[id] = auras.add({ id: 'power:' + id, team: 'defender', center: h.position, kinds: ['soldier', 'ally'], duration: Infinity, ...o }); }
  function near(p, r, n = 1e9) { const L = game.enemies.queryRadius(p.x, p.z, r, _l).filter((e) => e.alive); return L.sort((a, b) => a.position.distanceToSquared(p) - b.position.distanceToSquared(p)).slice(0, n); }
  // the dead king's anger: a ring of cold steel around the hero
  function anger(h) { game.fx.spawn('shockwave', h.position, { radius: REACH.fallenKing, color: STEEL }); game.fx.spawn('sparks', _v.copy(h.position).setY(h.position.y + 1.2), { scale: 1.6 }); game.audio?.play('sword', h.position, { pitch: 0.7, volume: 1 }); game.damage.applyArea(h.position, REACH.fallenKing, 90, h, { type: 'slash', cls: 'physical', falloff: 0.3 }); }
  function crystal(h) { for (const e of near(h.position, REACH.arcaneCrystal, 3)) { const a = h.position.clone().setY(h.position.y + 1.8), b = e.position.clone().setY(e.position.y + e.height * 0.6); game.fx.lightning([a, b], { width: 0.12, duration: 0.3, branches: 2 }); game.fx.spawn('lightningImpact', b, { scale: 0.5 }); game.damage.applyDamage(e, 45, h, { type: 'lightning', cls: 'lightning', point: b }); } game.audio?.play('lightning', h.position, { volume: 0.5, pitch: 1.4 }); }
  function vow(h) { let n = 0; for (const s of game.defenders.query(h.position.x, h.position.z, REACH.oathkeeper, _l)) if (s !== h && s.kind === 'soldier') n += game.damage.heal(s, s.maxHp * 0.12) > 0 ? 1 : 0; game.fx.spawn('shockwave', h.position, { radius: REACH.oathkeeper, color: GOLD }); return n; }
  function prayer(h) { prayed = true; game.damage.heal(h, h.maxHp * 0.35); game.fx.spawn('magicBurst', _v.copy(h.position).setY(h.position.y + 1.2), { color: GOLD, scale: 1.4 }); game.fx.spawn('shockwave', h.position, { radius: 7, color: GOLD }); game.fx.flash(_v, GOLD, 30, 18, 0.5); game.audio?.play('shieldUp', h.position, { volume: 1 }); for (const e of near(h.position, 7)) game.enemies.knockback(e, e.position.x - h.position.x, e.position.z - h.position.z, 7); say('The Nameless Saint answers. The hero stands.'); }
  function rise() {
    const H = game.hero; if (!H?.revive || risen) return; risen = true; const p = (H.active?.position || H.position || game.world.keep.position).clone(); H.revive(0.6);
    game.fx.spawn('fireburst', p, { scale: 1.6 }); game.fx.spawn('embers', p, { scale: 2 }); game.fx.flash(_v.copy(p).setY(p.y + 2), 0xff9a4a, 60, 30, 0.9); game.audio?.play('fireWhoosh', p, { volume: 1, pitch: 0.8 }); game.damage.applyArea(p, 7, 60, H.active || null, { type: 'fire', cls: 'fire', falloff: 0.4 }); say('The Phoenix Feather burns away to nothing. The hero rises.');
  }
  // ---- the Grimoire: the fallen of tonight get up again, on the right side this time
  const most = () => Math.round(mods.add('realm.raise')), left = () => Math.max(0, most() - raised);
  function raise() {
    if (!left()) return { ok: false, reason: 'The book is silent until tomorrow night.' }; if (game.state.phase !== 'night') return { ok: false, reason: 'The dead only listen at night.' };
    const c = hero()?.position || game.world.gate.position, spots = graves.slice().sort((a, b) => a.distanceToSquared(c) - b.distanceToSquared(c)).slice(0, 5); if (!spots.length) return { ok: false, reason: 'Nobody has fallen yet.' };
    let n = 0; for (const p of spots) { const u = game.army?.spawnAlly?.('skeleton', p, { life: 40, level: Math.max(1, Math.round(game.waves.wave / 2)) }); if (!u) continue; n++; graves.splice(graves.indexOf(p), 1); game.fx.spawn('summon', p, { duration: 1.2, color: PALE }); }
    if (!n) return { ok: false, reason: 'There is no room for the dead among the living.' }; raised++; kingdom.count('raised', n); game.audio?.play('summon', c, { volume: 1 }); say(`${n === 1 ? 'One of the fallen rises' : `${n} of the fallen rise`} for you.`); notes('raise', { n }); return { ok: true, n };
  }
  const P = {
    raise, get raisesLeft() { return left(); }, get raisesMost() { return most(); }, get graves() { return graves.length; }, get risen() { return risen; },
    listen() {
      bus.on(EV.ENEMY_KILLED, ({ enemy, source }) => {
        if (most() > 0 && enemy?.position) { graves.push(enemy.position.clone()); if (graves.length > 14) graves.shift(); }
        if (on('fallenKing') && own(source) && !wave && ++kills >= 6) { kills = 0; wave = true; }
      });
      bus.on(EV.UNIT_DIED, ({ unit }) => { if (most() > 0 && unit?.position && unit.kind === 'soldier') { graves.push(unit.position.clone()); if (graves.length > 14) graves.shift(); } });
      bus.on(EV.DAMAGE, ({ target, source, cls }) => {
        if (on('emberstring') && cls !== 'fire' && target.team === 'attacker' && target.alive && own(source)) game.enemies.applyStatus(target, 'burn', { duration: 4, dps: 6, source });
        if (target.kind === 'hero' && !prayed && target.alive && target.hp > 0 && target.hp < target.maxHp * 0.3 && on('lastPrayer')) prayer(target);
      });
      bus.on(EV.HERO_ABILITY, ({ slot }) => { const h = hero(); if (!h) return; if (on('arcaneCrystal')) crystal(h); if (on('oathkeeper')) vow(h); if (slot === 'f' && on('crownShard')) { stir = 10; mods.set('power:shard', { 'tower.rate': 1.25 }); game.fx.flash(_v.copy(h.position).setY(h.position.y + 3), GOLD, 40, 30, 0.6); } });
      bus.on(EV.HERO_DOWN, () => { if (on('rebirth') && !risen) down = 1.5; }); bus.on(EV.NIGHT, () => { prayed = false; raised = 0; graves.length = 0; });
    },
    fixedUpdate(h) {
      if (stir > 0 && (stir -= h) <= 0) mods.clear('power:shard'); if (down > 0 && (down -= h) <= 0) { down = -1; if (game.state.playing) rise(); }
      const a = hero(); if (wave) { wave = false; if (a) anger(a); } if ((beat -= h) > 0) return; beat = 0.5;
      walk('guardianShield', on('guardianShield'), a, { radius: REACH.guardianShield, effects: { taken: 0.85 } }); walk('guard', mods.add('realm.guard') > 0, a, { radius: REACH.guard, effects: { taken: 0.9 } });
      if (a && on('dragonhide')) for (const e of near(a.position, REACH.dragonhide)) game.enemies.applyStatus(e, 'burn', { duration: 1.2, dps: 8, source: a });
    },
    keep: () => ({ risen, kills }), restore(o) { risen = !!o?.risen; kills = Math.min(5, Math.max(0, o?.kills || 0)); },
    reset() { kills = 0; wave = false; prayed = false; risen = false; down = -1; stir = 0; beat = 0; raised = 0; graves.length = 0; for (const k in shields) delete shields[k]; },
  };
  return P;
}
