import * as THREE from 'three';
import { STRUCTURES, PLATEAU_Y } from '@core/config.js';
import { EV } from '@core/events.js';
import { angleDelta, angleLerp, clamp, damp, nextId, rand, smoothstep } from '@core/utils.js';
import { RigType } from './rig.js';
import { archerTower, cannonTower, mageTower, spikeBarrier, CANNON, MAGE } from './towerGeo.js';
import { ballistaTower, beaconTower, BALLISTA, BEACON } from './towerGeo2.js';
import { GeoBuilder, limb } from '@core/geo.js';
// ============================================================================
// TOWERS — placement, construction, upgrades, targeting, firing, wounds and collapse of everything the player builds.
// ============================================================================
export const SPELL_COLOR = { idle: [0.30, 0.42, 1.0], lightning: [0.52, 0.62, 1.35], frost: [0.22, 0.95, 1.25], meteor: [1.5, 0.42, 0.10] };
const CAP = { archer: 20, cannon: 14, mage: 10, spikes: 32, ballista: 12, beacon: 7 }, BUILD = { archer: 1.7, cannon: 1.9, mage: 1.9, spikes: 0.9, ballista: 2.0, beacon: 2.2 }, MIN_RANGE = 11, DECK = 7.42, GUN_ARC = 0.13, GUN_SPEED = 62, ARROW_SPEED = 47, BOLT_SPEED = 78, BOLT_ARC = 0.05, GRACE = [1.55, 0.92, 0.34];
// which modifiers feed which stat
const KEY = Object.fromEntries(['archer', 'cannon', 'mage', 'repair', 'ballista', 'beacon'].map((t) => [t, { damage: ['tower.damage', `tower.${t}.damage`], rate: ['tower.rate', `tower.${t}.rate`], range: ['tower.range', `tower.${t}.range`], cooldown: ['spell.cooldown'], power: t === 'beacon' ? ['tower.damage', 'tower.beacon.damage'] : ['spell.damage', 'tower.mage.damage'], speed: ['repair.speed'] }]));
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _lay = { yaw: 0, pitch: 0, T: 0 };

export function createTowers(game, dmg, garrison) {
  const { bus } = game, structures = [], leaving = [], found = [], near = [];
  const mk = (type, kit, o) => new RigType(game, dmg, kit, { name: type, capacity: CAP[type], height: STRUCTURES[type].height, ...o });
  const rigs = { archer: mk('archer', archerTower(), {}), cannon: mk('cannon', cannonTower(), { pivot: [0, CANNON.pivotY, 0], shadowIron: true }), mage: mk('mage', mageTower(), { pivot: [0, MAGE.crystalY, 0] }), spikes: mk('spikes', spikeBarrier(), { height: 2 }) };
  // structures that research unlocks are modelled in the background once they are known
  const LATE = {
    ballista: function* () { const kit = ballistaTower(); yield; boltShot(); yield; rigs.ballista = mk('ballista', kit, { pivot: [0, BALLISTA.pivotY, 0], shadowIron: true }); },
    beacon: function* () { const kit = beaconTower(); yield; rigs.beacon = mk('beacon', kit, { pivot: [0, BEACON.flameY, 0], shadowIron: true }); },
  };
  function boltShot() {
    const b = new GeoBuilder(), X = [Math.PI / 2, 0, 0]; b.add(limb(2.3, [[0, 0.05], [0.5, 0.06], [1, 0.055]], 7), { rot: X, pos: [0, 0, -2.3], color: 0x8a6a42, mat: 0 }); b.add(limb(0.55, [[0, 0.06], [0.25, 0.14], [1, 0.004]], 4), { rot: X, pos: [0, 0, -0.1], color: 0x9095a0, mat: 1 }); b.add(limb(0.2, [[0, 0.075], [1, 0.07]], 7), { rot: X, pos: [0, 0, -0.28], color: 0x5a5c62, mat: 1 });
    for (let i = 0; i < 3; i++) for (const f of [1, -1]) { const v = new THREE.PlaneGeometry(0.5, 0.2); v.rotateY(Math.PI / 2 * f); v.translate(0, 0.14, -2.0); b.add(v, { rot: [0, 0, (i / 3) * Math.PI * 2], color: i ? 0xd8d2c2 : 0x9c2f26, mat: 2 }); }
    game.projectiles.register('bolt', { geometry: b.build(), material: game.projectiles.meshes.arrow.material, capacity: 24, shadow: true, arc: BOLT_ARC, rad: 0.4, trail: 'arrowTrail', steer: 1.2, dtype: 'pierce', impact(pt, ent, surf) { const F = game.fx; if (surf === 'flesh' || surf === 'wood') { F.spawn(surf === 'wood' ? 'woodHit' : 'hit', pt, { scale: 1.5 }); game.audio.play(surf === 'wood' ? 'woodBreak' : 'armorHit', pt, { volume: 0.7, pitch: 0.8 }); } else { F.spawn('stoneHit', pt, { scale: 0.7 }); game.audio.play('arrowHit', pt, { volume: 0.8, pitch: 0.6 }); } } });
  }
  const toWorld = (s, x, y, z, out) => { const c = Math.cos(s.yaw), n = Math.sin(s.yaw); return out.set(s.position.x + x * c + z * n, s.position.y + y, s.position.z - x * n + z * c); };
  const toLocal = (s, p, out) => { const dx = p.x - s.position.x, dz = p.z - s.position.z, c = Math.cos(s.yaw), n = Math.sin(s.yaw); return out.set(dx * c - dz * n, p.y - s.position.y, dx * n + dz * c); };
  const live = (e) => e && e.alive && e.state !== 'dead';

  function wound(s) { const f = s.hp / s.maxHp; dmg.set(s.row, s.type === 'spikes' ? 1 - (s.uses / s.def.uses) * f : 1 - f, f < 0.4 ? (0.4 - f) * 1.6 : 0, f < 0.3 ? 1 : 0); }
  function setBurning(s, on) {
    if (on === !!s.burn) return; if (!on) { for (const h of s.burn) h?.stop?.(); s.burn = null; return; }
    const y = { archer: 8.2, cannon: 7.3, ballista: 6.9, beacon: 8.2 }[s.type] || 9.3; toWorld(s, rand(-1.2, 1.2), y, rand(-1.2, 1.2), _v);
    s.burn = [game.fx.fire?.(_v.clone(), { scale: 1.25, kind: 'burning' }), game.fx.fire?.(toWorld(s, 1.7, y - 2.6, 1.9, _w).clone(), { scale: 0.8, kind: 'burning' }), game.fx.spawn('smokeColumn', _v.clone(), { duration: 9999, scale: 1 })];
  }
  function onDamage(s, amount, source, info) {
    const before = (s.hp + amount) / s.maxHp, f = s.hp / s.maxHp; wound(s); s.lastHit = game.time;
    if (info && info.point && s.kind === 'tower') { toLocal(s, info.point, _v); const r = Math.hypot(_v.x, _v.z); if (r > 0.1) { const k = Math.min(1.6, 2.4 / r); _v.x *= k; _v.z *= k; } _v.y = clamp(_v.y, 0.5, s.height - 2); if (amount > 8) dmg.addHit(s.row, _v.x, _v.y, _v.z, clamp(0.8 + amount * 0.012, 0.8, 2.6)); if (info.type === 'fire' || info.type === 'magic') dmg.addBurn(s.row, _v.x, _v.y, _v.z, 1.6); }
    for (const t of [0.7, 0.4]) if (before > t && f <= t && f > 0) { toWorld(s, 0, s.height * 0.55, 1.5, _v); game.fx.debris?.(s.type === 'archer' || s.type === 'ballista' ? 'wood' : 'stone', _v, 12, { dir: _w.set(0, 0.6, 0), speed: 5, spread: 1, size: 0.28 }); game.fx.spawn('dust', _v, { scale: 1.6 }); game.audio.play(s.type === 'archer' ? 'woodBreak' : 'stoneHit', s.position, { volume: 0.7 }); }
    if (s.kind === 'tower') setBurning(s, f > 0 && f < 0.35);
  }
  function collapse(s) {
    const i = structures.indexOf(s); if (i >= 0) structures.splice(i, 1); setBurning(s, false); s.dead = 1e-3; s.st = 'collapse'; leaving.push(s); if (s.men) for (const m of s.men) { m.fall = 0.01; m.vy = 2 + Math.random() * 2; }
    const F = game.fx, A = game.audio, p = s.position; dmg.set(s.row, 1, 0.35, 0);
    if (s.kind === 'trap') { F.spawn('woodBurst', p, { scale: 1.2 }); F.debris?.('wood', _v.copy(p).setY(p.y + 0.8), 14, { dir: _w.set(0, 1, 0), speed: 5, spread: 1, size: 0.3 }); A.play('woodBreak', p, { volume: 0.7 }); }
    else { for (let k = 0; k < 3; k++) F.spawn('dustBig', toWorld(s, rand(-2, 2), 1 + k * 3, rand(-2, 2), _v).clone(), { scale: 1.4 }); F.spawn('stoneBurst', _v.copy(p).setY(p.y + 4), { scale: 1.6 }); F.debris?.('stone', _v, 22, { dir: _w.set(0, 0.8, 0), speed: 8, spread: 1, size: 0.4 }); F.debris?.('wood', _v, 14, { dir: _w, speed: 9, spread: 1, size: 0.4 }); A.play('stoneCollapse', p, { volume: 1 }); game.cameraCtl?.shake?.(0.5, p); if (s.type === 'mage') { F.spawn('magicBurst', toWorld(s, 0, MAGE.crystalY, 0, _v).clone(), { color: 0x6f8cff, scale: 2 }); F.flash?.(_v, 0x7f9cff, 120, 40, 0.5); } if (s.type === 'beacon') { quench(s); F.spawn('magicBurst', toWorld(s, 0, BEACON.flameY, 0, _v).clone(), { color: 0xffd890, scale: 1.8 }); F.flash?.(_v, 0xffd890, 110, 36, 0.5); } if (s.type === 'cannon') F.spawn('explosion', toWorld(s, -2, 7.6, -1, _v).clone(), { scale: 1 }); }
    bus.emit(EV.STRUCT_DESTROYED, { structure: s }); bus.emit(EV.NAV_DIRTY, {});
  }
  function drop(s) { quench(s); rigs[s.type].free(s.slot); dmg.free(s.row); setBurning(s, false); if (s.men) for (const m of s.men) garrison.free(m.id); s.men = null; s.slot = -1; }

  // ------------------------------------------------------------------------------------------------------------------ archers
  function syncMen(s) {
    const want = s.type === 'archer' ? [2, 3, 3, 4][s.levels.rate] : 2;
    while (s.men.length < want) { const id = garrison.alloc(s.type === 'archer' ? 'archer' : 'gunner'); const j = s.men.length; s.men.push({ id, a: j * 1.9, r: 1.5, u: 0, ready: 0, yaw: s.yaw, pitch: 0, target: null, fired: false, x: j ? 1 : -1, z: 1, fall: 0, vy: 0 }); }
  }
  function archerTargets(s) {
    const R = T.stat(s, 'range'), list = game.enemies.queryRadius(s.position.x, s.position.z, R, found) || found; s.targets.length = 0;
    for (let n = 0; n < s.men.length; n++) { let best = null, bs = 1e9; for (const e of list) { if (!live(e) || s.targets.includes(e)) continue; const k = Math.hypot(e.position.x, e.position.z - 14) + e.armor * 34 + (e.kind === 'siege' ? 26 : 0) + (e.type === 'mage' ? -10 : 0) - (e.markT > 0 ? 70 : 0) + Math.hypot(e.position.x - s.position.x, e.position.z - s.position.z) * 0.25; if (k < bs) { bs = k; best = e; } } if (!best) break; s.targets.push(best); }
    found.length = 0;
  }
  function stepArchers(s, h) {
    s.scan -= h; if (s.scan <= 0) { s.scan = 0.3; archerTargets(s); } const n = s.men.length, cyc = n / (T.stat(s, 'rate') * 1.5), R = T.stat(s, 'range');
    for (let j = 0; j < n; j++) {
      const m = s.men[j]; if (!live(m.target) || Math.hypot(m.target.position.x - s.position.x, m.target.position.z - s.position.z) > R + 2 || (m.u < 0.1 && s.targets.length)) m.target = s.targets.length ? s.targets[j % s.targets.length] : null;
      if (!m.target) { if (m.u > 0 && m.u < 0.5) m.u = Math.max(0, m.u - h * 2); else if (m.u >= 0.5) m.u = 0.7; continue; }
      if (m.ready < 0.6) continue; const u0 = m.u; m.u += h / cyc;
      if (u0 < 0.86 && m.u >= 0.86) { // loose
        if (m.id >= 0) garrison.grip(m.id, _v); else toWorld(s, 0, DECK + 1.7, 0, _v); if (_v.lengthSq() < 1) toWorld(s, 0, DECK + 1.7, 0, _v);
        game.projectiles.fire({ type: 'arrow', from: _v, target: m.target, speed: ARROW_SPEED, damage: T.stat(s, 'damage'), damageType: 'pierce', team: 'defender', source: s, inaccuracy: 0.18 }); game.audio.play('bow', _v, { volume: 0.45, pitch: rand(0.92, 1.1) }); s.shots++;
      }
      if (m.u >= 1) m.u -= 1;
    }
  }
  function drawArchers(s, dt) {
    const n = s.men.length, t = game.shared.uTime.value;
    for (let j = 0; j < n; j++) {
      const m = s.men[j]; if (m.id < 0) continue; const tg = m.target; m.ready = damp(m.ready, tg && s.build >= 1 ? 1 : 0, 4.5, dt);
      let want = s.yaw + (j / n) * Math.PI * 2 + Math.sin(t * 0.13 + j * 2 + s.seed * 9) * 0.6, pitch = 0; if (tg) { want = Math.atan2(tg.position.x - s.position.x, tg.position.z - s.position.z); pitch = clamp(Math.atan2(tg.position.y + 1.2 - s.position.y - DECK - 1.6, Math.hypot(tg.position.x - s.position.x, tg.position.z - s.position.z)) + 0.09, -0.7, 0.3); }
      m.yaw = angleLerp(m.yaw, want, 1 - Math.exp(-6 * dt)); m.pitch = damp(m.pitch, pitch, 6, dt);
      const a = (tg ? want + (j - (n - 1) / 2) * 0.62 : want) - s.yaw, tx = clamp(Math.sin(a) * 2.4, -1.75, 1.75), tz = clamp(Math.cos(a) * 2.4, -1.75, 1.75), dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz), st = Math.min(d, 1.3 * dt); if (d > 0.25) { m.x += (dx / d) * st; m.z += (dz / d) * st; }
      toWorld(s, m.x, DECK, m.z, _v); if (s.dead) { m.fall += dt; m.vy -= 12 * dt; m.off = (m.off || 0) + m.vy * dt; _v.y += m.off; garrison.fx(m.id, 0, clamp(m.fall / 1.3)); } else garrison.fx(m.id, 0, s.build < 1 ? 1 - smoothstep(0.86, 1, s.build) : s.sell ? 1 : 0);
      if (s.dead) garrison.fallen(m.id, _v.x, _v.y, _v.z, m.yaw, t, m.fall, j % 2 ? 'side' : 'back', 1.6); else garrison.archer(m.id, _v.x, _v.y, _v.z, m.yaw, m.u, m.ready, m.pitch, t);
    }
  }
  // ------------------------------------------------------------------------------------------------------------------ bombard
  function cannonTarget(s) {
    const R = T.stat(s, 'range'), splash = s.def.splash, list = game.enemies.queryRadius(s.position.x, s.position.z, R, found) || found; let best = null, bs = 0;
    const step = Math.max(1, Math.floor(list.length / 24)); for (let i = 0; i < list.length; i += step) { const e = list[i]; if (!live(e)) continue; const d = Math.hypot(e.position.x - s.position.x, e.position.z - s.position.z); if (d < MIN_RANGE) continue; const c = game.enemies.queryRadius(e.position.x, e.position.z, splash, near) || near; let k = e.kind === 'siege' ? 4.5 : e.kind === 'boss' ? 5 : 0; for (const o of c) if (live(o)) k += o.def?.threat ? 0.6 + Math.min(2, o.def.threat) * 0.4 : 1; k *= 1 - (d / R) * 0.25; if (e.markT > 0) k *= 2; if (e === s.target) k *= 1.25; if (k > bs) { bs = k; best = e; } }
    found.length = near.length = 0; return best;
  }
  function stepCannon(s, h) {
    const g = s.gun; s.cd = Math.max(0, s.cd - h); s.scan -= h; if (s.scan <= 0 && g.fuse <= 0) { s.scan = 0.35; s.target = cannonTarget(s); }
    g.vel += (-95 * g.recoil - 9 * g.vel) * h; g.recoil += g.vel * h; if (g.recoil < 0) { g.recoil = 0; g.vel = 0; }
    if (g.fuse > 0) { g.fuse -= h; if (g.fuse <= 0) fireGun(s); }
    if (live(s.target)) { toWorld(s, 0, CANNON.pivotY, 0, _v); game.projectiles.lay(_v, s.target, GUN_SPEED, GUN_ARC, _lay); g.wantYaw = _lay.yaw - s.yaw; g.wantPitch = clamp(_lay.pitch, -0.42, 0.75); } else { s.target = null; g.wantPitch = 0.12; }
    const dy = angleDelta(g.yaw, g.wantYaw), dp = g.wantPitch - g.pitch, ys = (s.target ? 1.5 : 0.4) * h; g.yaw += clamp(dy, -ys, ys); g.pitch += clamp(dp, -0.8 * h, 0.8 * h);
    if (s.target && s.cd <= 0 && g.fuse <= 0 && Math.abs(dy) < 0.05 && Math.abs(dp) < 0.06) { g.fuse = 0.32; muzzle(s, -1.05, 0.55, _v); game.fx.spawn('sparks', _v, { scale: 0.6, count: 8 }); }
  }
  function muzzle(s, along, up, out) { const g = s.gun, a = s.yaw + g.yaw, c = Math.cos(g.pitch), n = Math.sin(g.pitch), z = along - g.recoil; return out.set(s.position.x + Math.sin(a) * (c * z - n * up), s.position.y + CANNON.pivotY + n * z + c * up, s.position.z + Math.cos(a) * (c * z - n * up)); }
  function fireGun(s) {
    const g = s.gun, F = game.fx; if (!live(s.target)) { s.target = cannonTarget(s); if (!s.target) { s.cd = 0.4; return; } }
    muzzle(s, CANNON.muzzle, 0, _v); const p = game.projectiles.fire({ type: 'cannonball', from: _v, target: s.target, speed: GUN_SPEED, arc: GUN_ARC, damage: T.stat(s, 'damage'), damageType: 'siege', radius: s.def.splash, falloff: 0.55, team: 'defender', source: s });
    const dir = _w.copy(p.vel).normalize().clone(); s.cd = 1 / T.stat(s, 'rate'); s.shots++; g.vel = 8.5; F.spawn('muzzle', _v.clone(), { dir, scale: 1.25 }); F.spawn('cannonSmoke', _v.clone(), { dir }); F.flash?.(_v, 0xffb060, 90, 30, 0.14); game.audio.play('cannon', _v, { volume: 1, pitch: rand(0.94, 1.06) }); game.cameraCtl?.shake?.(0.1, _v);
  }
  function drawGunners(s) {
    const g = s.gun, a = s.yaw + g.yaw, t = game.shared.uTime.value, cyc = 1 / T.stat(s, 'rate'), u = clamp(1 - s.cd / cyc), busy = s.cd > 0;
    for (let j = 0; j < s.men.length; j++) { const m = s.men[j]; if (m.id < 0) continue; const front = j === 0; const ang = a + (front ? 0.62 : Math.PI - 0.75), r = front ? 2.45 : 2.2; _v.set(s.position.x + Math.sin(ang) * r, s.position.y + 7.12, s.position.z + Math.cos(ang) * r); if (s.dead) { m.vy -= 12 / 60; m.off = (m.off || 0) + m.vy / 60; m.fall += 1 / 60; _v.y += m.off; }
      garrison.fx(m.id, 0, s.dead ? clamp(m.fall / 1.3) : s.build < 1 ? 1 - smoothstep(0.86, 1, s.build) : s.sell ? 1 : 0); garrison.gunner(m.id, _v.x, _v.y, _v.z, front ? a + Math.PI + 0.5 : a - 0.35, front ? u : 0.95, front && busy && !s.dead, t); }
  }

  // ------------------------------------------------------------------------------------------------------------------ great crossbow
  const heavy = (e) => e.kind === 'siege' || e.kind === 'boss' || !!e.big;
  function ballistaTarget(s) {
    const R = T.stat(s, 'range'), list = game.enemies.queryRadius(s.position.x, s.position.z, R, found) || found; let best = null, bs = -1e9;
    for (const e of list) { if (!live(e)) continue; const d = Math.hypot(e.position.x - s.position.x, e.position.z - s.position.z); if (d < 6) continue; const k = Math.min(e.hp, 900) * (heavy(e) ? 1.5 : 1) * (1 + e.armor) + (e.markT > 0 ? 900 : 0) - d * 2.2 - Math.hypot(e.position.x, e.position.z - 14) * 1.4 + (e === s.target ? 60 : 0); if (k > bs) { bs = k; best = e; } }
    found.length = 0; return best;
  }
  function nose(s, along, up, out) { const g = s.gun, a = s.yaw + g.yaw, c = Math.cos(g.pitch), n = Math.sin(g.pitch), z = along - g.recoil; return out.set(s.position.x + Math.sin(a) * (c * z - n * up), s.position.y + BALLISTA.pivotY + n * z + c * up, s.position.z + Math.cos(a) * (c * z - n * up)); }
  function stepBallista(s, h) {
    const g = s.gun, cyc = 1 / T.stat(s, 'rate'); s.cd = Math.max(0, s.cd - h); s.scan -= h; if (s.scan <= 0) { s.scan = 0.3; s.target = ballistaTarget(s); }
    g.vel += (-160 * g.recoil - 12 * g.vel) * h; g.recoil += g.vel * h; if (g.recoil < 0) { g.recoil = 0; g.vel = 0; }
    const u = clamp(1 - s.cd / cyc); g.draw = s.cd > 0 && u < 0.05 ? Math.max(0, g.draw - h * 26) : Math.max(g.draw, smoothstep(0.14, 0.86, u));
    if (live(s.target)) { nose(s, 0, 0.2, _v); game.projectiles.lay(_v, s.target, BOLT_SPEED, BOLT_ARC, _lay); g.wantYaw = _lay.yaw - s.yaw; g.wantPitch = clamp(_lay.pitch, -0.5, 0.5); } else { s.target = null; g.wantPitch = 0.04; }
    const dy = angleDelta(g.yaw, g.wantYaw), dp = g.wantPitch - g.pitch, ys = (s.target ? 1.7 : 0.4) * h; g.yaw += clamp(dy, -ys, ys); g.pitch += clamp(dp, -0.8 * h, 0.8 * h);
    if (!s.target || s.cd > 0 || g.draw < 0.97 || Math.abs(dy) > 0.04 || Math.abs(dp) > 0.05) return;
    nose(s, BALLISTA.nose, 0.22, _v); const top = s.levels.damage; const p = game.projectiles.fire({ type: 'bolt', from: _v, target: s.target, speed: BOLT_SPEED, arc: BOLT_ARC, damage: T.stat(s, 'damage') * (heavy(s.target) ? s.def.bigGame : 1), damageType: 'pierce', pen: s.def.pen, pierce: s.def.pierce + (top > 1 ? 1 : 0) + (top > 2 ? 1 : 0), pierceKeep: 0.75, team: 'defender', source: s });
    if (p) game.fx.spawn('woodHit', _v, { scale: 0.4 }); s.cd = cyc; s.shots++; g.vel = 3.4; game.audio.play('bow', _v, { volume: 0.9, pitch: rand(0.5, 0.56) }); game.audio.play('woodHit', _v, { volume: 0.35, pitch: 0.7 }); game.cameraCtl?.shake?.(0.05, _v);
  }
  function drawCrew(s) {
    const g = s.gun, a = s.yaw + g.yaw, t = game.shared.uTime.value, cyc = 1 / T.stat(s, 'rate'), u = clamp(1 - s.cd / cyc), busy = s.cd > 0;
    for (let j = 0; j < s.men.length; j++) { const m = s.men[j]; if (m.id < 0) continue; const sd = j ? 1 : -1, x = sd * 1.0, z = -2.0; _v.set(s.position.x + Math.cos(a) * x + Math.sin(a) * z, s.position.y + 6.62, s.position.z - Math.sin(a) * x + Math.cos(a) * z); if (s.dead) { m.vy -= 12 / 60; m.off = (m.off || 0) + m.vy / 60; m.fall += 1 / 60; _v.y += m.off; }
      garrison.fx(m.id, 0, s.dead ? clamp(m.fall / 1.3) : s.build < 1 ? 1 - smoothstep(0.86, 1, s.build) : s.sell ? 1 : 0); garrison.gunner(m.id, _v.x, _v.y, _v.z, a - sd * 0.75 + (busy ? 0 : 0.2 * Math.sin(t * 0.4 + j)), 0.1 + u * 0.55, busy && !s.dead, t); }
  }
  // ------------------------------------------------------------------------------------------------------------------ beacon: a sacred flame that mends friends and burns the unholy
  const blessing = (s) => T.stat(s, 'range') * s.def.blessing;
  function bless(s) { const k = T.stat(s, 'power'), r = blessing(s); if (s.aura && s.aura.live && s.auraK === k && s.auraR === r) return; s.auraK = k; s.auraR = r; s.aura = game.auras.add({ id: 'beacon:' + s.uid, team: 'defender', center: s.position, radius: r, group: 'beacon', effects: { heal: s.def.heal * k, mend: s.def.mend * k, morale: 6 } }); }
  function quench(s) { if (s.aura) { s.aura.stop(); s.aura = null; } if (s.fire) { s.fire.stop?.(); s.fire = null; } }
  function beaconTarget(s) {
    const R = T.stat(s, 'range'), list = game.enemies.queryRadius(s.position.x, s.position.z, R, found) || found; let best = null, bs = -1e9;
    for (const e of list) { if (!live(e)) continue; const holy = e.resist ? e.resist.holy ?? 1 : 1, k = Math.min(e.hp, 260) * holy * holy + (e.markT > 0 ? 300 : 0) - Math.hypot(e.position.x - s.position.x, e.position.z - s.position.z); if (k > bs) { bs = k; best = e; } }
    found.length = 0; return best;
  }
  function stepBeacon(s, h) {
    if (!s.fire) { s.fire = game.fx.fire?.(toWorld(s, 0, 9.5, 0, _v).clone(), { scale: 1.15, kind: 'brazier' }); } s.scan -= h; if (s.scan <= 0) { s.scan = 0.4; bless(s); if (s.cd <= 0.5) s.target = beaconTarget(s); }
    s.cd = Math.max(0, s.cd - h); s.glow = Math.max(live(s.target) && s.cd < 0.5 ? 1 - s.cd * 2 : 0, s.glow - h * 1.6); if (s.cd > 0 || !live(s.target)) return;
    const e = s.target, F = game.fx, k = T.stat(s, 'power'), from = toWorld(s, 0, BEACON.flameY, 0, _v).clone(), to = e.position.clone(); to.y += 0.1; s.cd = 1 / T.stat(s, 'rate'); s.glow = 1.3; s.shots++;
    F.beam(from, _w.copy(e.position).setY(e.position.y + e.height * 0.6).clone(), { color: 0xffdf9a, width: 0.3, duration: 0.4, gain: 3 }); F.beam(new THREE.Vector3(to.x, to.y + 26, to.z), to, { color: 0xffe6b0, width: 1.5, duration: 0.6, gain: 2.2 }); F.flash?.(_w, 0xffdc96, 70, 24, 0.35); F.spawn('runeCircle', to, { kind: 'cast', radius: 2.6, duration: 0.9, color: 0xffc860 }); F.spawn('embers', _w, { scale: 0.8 });
    game.damage.applyArea(to, 2.6, s.def.smite * k, s, { team: 'attacker', type: 'holy', falloff: 0.4 }); game.audio.play('smite', to, { volume: 0.8, pitch: rand(0.96, 1.04) });
  }
  game.audio.define?.('smite', (k) => { const d = k.buf(2.4); k.modes(d, 0.03, [[523, 0.5, 0.5], [785, 0.42, 0.42], [1047, 0.3, 0.3], [1319, 0.24, 0.2], [2093, 0.12, 0.12]], 0.6, 0.004); k.burst(d, { at: 0, dur: 0.5, type: 'bp', f0: 3200, f1: 900, q: 0.8, g: 0.5, a: 0.004, decay: 0.12 }); k.tone(d, { at: 0, dur: 0.5, f0: 150, f1: 62, g: 0.5, a: 0.003, decay: 0.14 }); return k.finish(d, 0.85); }, { gain: 0.5, gap: 0.08, variants: 1, ref: 26, reverb: 0.5 });

  const r3 = (v) => Math.round(v * 1e3) / 1e3;
  function again(s, o) {
    s.build = 1; s.tracks.forEach((k, i) => { s.levels[k] = s.lv[i] = clamp(Math.floor(o.lv?.[i]) || 0, 0, s.def.tracks[k].values.length - 1); }); if (s.men) syncMen(s); s.kills = o.kills || 0; s.shots = o.shots || 0; s.invested = o.paid || s.invested; if (s.def.uses) s.uses = clamp(Math.floor(o.uses) || 1, 1, s.def.uses); if (s.mage && o.cds) ['lightning', 'frost', 'meteor'].forEach((k, i) => { s.mage.cds[k] = Math.max(0, o.cds[i] || 0); });
    const f = clamp(Number(o.hp) || 0.01, 0.01, 1); s.hp = f * s.maxHp; wound(s); if (s.kind === 'tower') setBurning(s, f < 0.35); bus.emit(EV.STRUCT_PLACED, { structure: s });
  }
  const T = {
    structures, rigs, toWorld, toLocal, muzzle, blessing,
    // models a researched structure ahead of time; `now` finishes it at once
    prepare(type, now = false) { if (!LATE[type] || rigs[type]) return; const n = 'rig:' + type; if (!game.jobs.get(n)) game.jobs.add(n, LATE[type]).then(() => { if (!now) game.renderer.compileAsync(game.scene, game.camera).catch(() => {}); }); if (now) game.jobs.flush(n); },
    // the single place a tower's numbers come from: its own level, then research, relics and the weather
    stat: (s, track) => { let v = s.def.tracks[track].values[s.levels[track]]; const K = KEY[s.type]; if (K && K[track]) for (const k of K[track]) v *= game.mods.mul(k); if (track === 'rate') v *= game.auras.on(s, 'rate'); return v; },
    range: (s) => (s.def.tracks && s.def.tracks.range ? T.stat(s, 'range') : 0),
    canPlace(type, x, z) {
      const d = STRUCTURES[type]; if (!d.radius) return { ok: true }; if (!rigs[type]) T.prepare(type, true); const w = game.world.canBuildAt(x, z, type === 'spikes' ? 1.6 : d.radius); if (!w.ok && !(type === 'spikes' && /road|lane|path/i.test(w.reason || ''))) return w;
      let n = 0; for (const s of structures) { if (s.type === type) n++; const gap = type === 'spikes' && s.type === 'spikes' ? 2.6 : (s.radius + d.radius) * 0.96; if (Math.hypot(s.position.x - x, s.position.z - z) < gap) return { ok: false, reason: 'Too close to another structure' }; } if (n >= CAP[type] - 2) return { ok: false, reason: `No more than ${CAP[type] - 2} of these` };
      const h = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => game.world.heightAt(x + a * d.radius * 0.8, z + b * d.radius * 0.8)); if (Math.max(...h) - Math.min(...h) > (type === 'spikes' ? 2.2 : 2.6)) return { ok: false, reason: 'The ground is too steep' };
      if (type !== 'spikes') { const e = game.enemies.nearest(x, z, d.radius + 2.5); if (e) return { ok: false, reason: 'The enemy is standing there' }; } return { ok: true };
    },
    // from = a tower written down by keep(): it simply stands there again, with its levels, wounds and record
    place(type, pos, yaw = 0, from = null) {
      if (!rigs[type]) T.prepare(type, true); const d = STRUCTURES[type], y = game.world.heightAt(pos.x, pos.z), row = dmg.alloc(), seed = Math.random(), position = new THREE.Vector3(pos.x, y, pos.z), slot = rigs[type].alloc(position, yaw, row, seed); if (slot < 0) { dmg.free(row); return null; }
      const s = { uid: nextId(), kind: d.category === 'trap' ? 'trap' : 'tower', type, team: 'defender', def: d, name: d.name, position, yaw, radius: d.radius, height: d.height, hp: T.maxHpOf(type), maxHp: T.maxHpOf(type), armor: 0, alive: true, levels: d.tracks ? Object.fromEntries(Object.keys(d.tracks).map((k) => [k, 0])) : {}, tracks: d.tracks ? Object.keys(d.tracks) : [], lv: [0, 0, 0], cd: 0.6, kills: 0, shots: 0, invested: d.cost, build: 0, slot, row, seed, scan: Math.random() * 0.3, target: null, targets: [], men: null, burn: null, dead: 0, sell: 0, lastHit: -99, uses: d.uses || 0, bt: 0 };
      if (type === 'archer' || type === 'cannon' || type === 'ballista') { s.men = []; syncMen(s); } if (type === 'beacon') { s.glow = 0; s.aura = s.fire = null; } if (type === 'cannon' || type === 'ballista') s.gun = { yaw: 0, pitch: 0.1, wantYaw: 0, wantPitch: 0.12, recoil: 0, vel: 0, fuse: 0, draw: 0 }; if (type === 'mage') s.mage = { cds: { lightning: 0, frost: 0, meteor: 0 }, charge: 0, wantCharge: 0, color: [...SPELL_COLOR.idle], want: SPELL_COLOR.idle, busy: 0 };
      s.onDamage = (a, src, info) => onDamage(s, a, src, info); s.onDeath = () => collapse(s); s.onHeal = () => { wound(s); dmg.shrink(s.row, 0.985); if (s.hp / s.maxHp >= 0.35) setBurning(s, false); }; s.aimPoint = (o) => o.set(position.x, position.y + (s.kind === 'trap' ? 0.8 : s.height * 0.55), position.z);
      rigs[type].state.setXYZW(slot, 0, 0, seed, 0); structures.push(s); if (from) { again(s, from); return s; } game.audio.play('build', position, { volume: 0.8 }); game.fx.spawn('buildDust', position.clone(), { scale: d.radius / 2.5 }); bus.emit(EV.STRUCT_PLACED, { structure: s }); bus.emit(EV.NAV_DIRTY, {}); return s;
    },
    // ---- a siege that is closed and continued
    keep: () => structures.filter((s) => s.alive).map((s) => ({ t: s.type, x: r3(s.position.x), z: r3(s.position.z), yaw: r3(s.yaw), hp: r3(s.hp / s.maxHp), lv: s.tracks.map((k) => s.levels[k]), kills: s.kills, shots: s.shots, paid: s.invested, uses: s.uses, cds: s.mage ? [s.mage.cds.lightning, s.mage.cds.frost, s.mage.cds.meteor].map(r3) : undefined })),
    restore(list) { for (const o of list || []) if (STRUCTURES[o.t] && STRUCTURES[o.t].radius && Number.isFinite(o.x) && Number.isFinite(o.z)) T.place(o.t, o, Number(o.yaw) || 0, o); },
    remove(s) { const i = structures.indexOf(s); if (i < 0) return false; structures.splice(i, 1); s.alive = false; quench(s); s.sell = 1e-3; setBurning(s, false); leaving.push(s); game.fx.spawn('buildDust', s.position.clone(), { scale: 1.2 }); bus.emit(EV.NAV_DIRTY, {}); return true; },
    upgrade(s, track) {
      const d = s.def.tracks?.[track]; if (!d || !s.alive || s.levels[track] >= d.values.length - 1) return false; s.invested += d.cost[s.levels[track]]; s.levels[track]++; if (s.men) syncMen(s);
      const f = s.hp / s.maxHp; void f; toWorld(s, 0, s.height * 0.6, 0, _v); game.fx.spawn('buildDust', _v.clone(), { scale: 1 }); game.fx.spawn('embers', _v.clone(), { scale: 1 }); bus.emit(EV.STRUCT_UPGRADED, { structure: s, track, level: s.levels[track] }); return true;
    },
    wound,
    // base strength times the realm's modifiers, keeping the wounded fraction
    maxHpOf: (type) => STRUCTURES[type].hp * game.mods.mul('structure.hp') * game.mods.mul(type === 'spikes' ? 'trap.hp' : 'tower.hp'),
    refreshHp() { for (const s of structures) { const m = T.maxHpOf(s.type); if (Math.abs(m - s.maxHp) > 0.5) game.damage.setMaxHp(s, m); } },
    fixedUpdate(h) {
      for (let i = 0; i < structures.length; i++) { const s = structures[i];
        if (s.build < 1) { s.build = Math.min(1, s.build + h / BUILD[s.type]); s.bt -= h; if (s.bt <= 0) { s.bt = 0.3; toWorld(s, rand(-1.8, 1.8), s.height * s.build * 0.8, rand(-1.8, 1.8), _v); game.fx.spawn('dust', _v, { scale: 0.9 }); game.audio.play('hammer', _v, { volume: 0.35, pitch: rand(0.85, 1.2) }); } continue; }
        if (s.type === 'archer') stepArchers(s, h); else if (s.type === 'cannon') stepCannon(s, h); else if (s.type === 'ballista') stepBallista(s, h); else if (s.type === 'beacon') stepBeacon(s, h); }
      for (let i = leaving.length - 1; i >= 0; i--) { const s = leaving[i]; if (s.dead) s.dead += h; else s.sell += h / 0.8; if (s.dead > 10 || s.sell >= 1) { leaving.splice(i, 1); drop(s); } }
    },
    draw(s, dt) {
      const r = rigs[s.type], i = s.slot; if (i < 0) return; for (let k = 0; k < 3; k++) { const want = s.tracks[k] ? s.levels[s.tracks[k]] : 0; if (s.lv[k] < want) s.lv[k] = Math.min(want, s.lv[k] + dt * 1.8); }
      r.state.setXYZW(i, s.sell ? 1 - s.sell : s.build, s.dead, s.seed, 0); r.lvl.setXYZW(i, s.lv[0], s.lv[1], s.lv[2], s.row);
      if (s.type === 'cannon') { r.aux.setXYZW(i, s.gun.yaw, s.gun.pitch, s.gun.recoil, 0); if (s.men) drawGunners(s); } else if (s.type === 'archer') { if (s.men) drawArchers(s, dt); }
      else if (s.type === 'ballista') { r.aux.setXYZW(i, s.gun.yaw, s.gun.pitch, s.gun.recoil, s.gun.draw); if (s.men) drawCrew(s); }
      else if (s.type === 'beacon') r.aux.setXYZW(i, GRACE[0], GRACE[1], GRACE[2], s.dead ? 0 : s.glow || 0);
      else if (s.type === 'mage') { const m = s.mage; m.charge = damp(m.charge, m.wantCharge, m.wantCharge > m.charge ? 5 : 2.2, dt); for (let k = 0; k < 3; k++) m.color[k] = damp(m.color[k], m.want[k], 4, dt); r.aux.setXYZW(i, m.color[0], m.color[1], m.color[2], s.dead ? Math.max(0, m.charge - s.dead) : m.charge); }
      if (s.dead > 0.2 && !s.boomed) { s.boomed = true; } if (s.dead > 0.75 && !s.thud && s.kind === 'tower') { s.thud = true; for (let k = 0; k < 4; k++) { const a = k * 1.57 + s.seed; game.fx.spawn('dustBig', _v.set(s.position.x + Math.sin(a) * 3, s.position.y + 0.5, s.position.z + Math.cos(a) * 3).clone(), { scale: 1.5 }); } game.cameraCtl?.shake?.(0.35, s.position); game.audio.play('stoneHit', s.position, { volume: 0.9, pitch: 0.7 }); }
    },
    update(dt) { for (const s of structures) T.draw(s, dt); for (const s of leaving) T.draw(s, dt); for (const k in rigs) if (rigs[k].high > 0) rigs[k].touch(); },
    creditKill(src) { if (src && src.kills !== undefined) src.kills++; },
    reset() { for (const s of structures) { s.alive = false; drop(s); } for (const s of leaving) drop(s); structures.length = leaving.length = 0; for (const k in rigs) rigs[k].touch(); },
    leaving, plateau: PLATEAU_Y,
  };
  return T;
}
