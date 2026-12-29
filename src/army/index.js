import * as THREE from 'three';
import { KEEP, PLATEAU_Y } from '@core/config.js';
import { EV } from '@core/events.js';
import { clamp } from '@core/utils.js';
import { ALLIES, CLASSES, DEF, FORMATIONS, ORDER, XP } from './classes.js';
import { goalAt } from './formation.js';
import { Growth } from './growth.js';
import { Orders } from './orders.js';
import { registerSounds } from './sfx.js';
import { Soldier } from './unit.js';
import { Squad } from './squad.js';
import { Stage } from './stage.js';
import { TRIM } from './livery.js';
import { Works } from './works.js';
import { ArmyUI } from './ui.js';
// ============================================================================
// THE GARRISON — game.army. API for the others in docs/expansion/CONTRACTS.md §4; numbers in classes.js; one man in unit.js, what men do together in squad.js.
// Every step: muster, squads, separation, men, routes (two searches at most), then the slow things once a second (healing, knights' aura, capacity).
// ============================================================================
const HOMES = [[8, 21], [-8, 21], [15, 19.5], [-15, 19.5], [8, 15.5], [-8, 15.5], [15, 14], [-15, 14], [8, 10], [-8, 10], [15, 9], [-15, 9], [22, 17], [-22, 17], [0, 12], [22, 11], [-22, 11]], DOOR = [4.5, 2.6], HARD = 48, foes = [];
const { hypot, abs, min, max, random } = Math, _v = new THREE.Vector3(), r3 = (v) => Math.round(v * 1e3) / 1e3;
export async function createArmy(game) {
  const { bus, mods } = game, units = [], squads = [], routes = [], last = new Map(); let slow = 0, budget = 0, spirit = 0, sickness = null, unpaid = 0, nightCalls = 0;
  const army = {
    game, units, squads, selection: [], classes: CLASSES, formations: FORMATIONS, muster: [], gear: null, horses: false, tmp: new THREE.Vector3(), kills: 0, fallenCount: 0, rallyPoint: null, stats: { stepMs: 0, drawMs: 0 },
    // ---- numbers ----
    get capacity() { const U = game.defense.upgrades || {}; return clamp(Math.round((18 + (U.oil || 0) + (U.walls || 0) + (U.gate || 0) + mods.add('army.capacity')) * mods.mul('army.capacity')), 4, HARD); },
    get used() { let n = 0; for (const u of units) if (u.kind === 'soldier' && !u.squad.leaving) n++; for (const m of army.muster) n += m.n; return n; },
    get morale() { return clamp(60 + mods.add('soldier.morale') + spirit, 0, 100); },
    get upkeep() { let n = 0; for (const s of squads) if (!s.free && !s.temporary && !s.def.ally) n += s.def.upkeep * s.units.length; return Math.round(n * mods.mul('army.upkeep')); },
    price(cls, n = CLASSES[cls].n) { return Math.max(5, Math.round((CLASSES[cls].cost * n / CLASSES[cls].n * mods.mul('soldier.cost') * mods.mul(`soldier.${cls}.cost`) * (game.state.building ? 1 : 1.35)) / 5) * 5); },
    time(cls, n = CLASSES[cls].n) { return (game.state.building ? 3 + n * 0.5 : 11 + n) * mods.mul('army.muster'); },
    unlocked: (cls) => { const P = game.progress; return !P || !P.isUnlocked || P.isUnlocked('class', cls); }, knows: (form) => { const P = game.progress; return !P || !P.isUnlocked || P.isUnlocked('formation', form); },
    hint: (kind, id) => (game.progress && game.progress.unlockHint && game.progress.unlockHint(kind, id)) || 'Not yet known in this kingdom.',
    // why a squad cannot be called right now ('' = it can)
    obstacle(cls, n = CLASSES[cls].n) {
      if (!game.state.playing) return 'There is no siege to fight.'; if (!army.unlocked(cls)) return army.hint('class', cls); if (!game.state.building) { if (!mods.flag('army.nightRecruit')) return 'Nobody musters at night without the war horns of the royal muster (research).'; if (nightCalls >= 2) return 'Two squads a night is all the horns can call.'; }
      const room = army.capacity - army.used; if (room < 1) return `The barracks are full: ${army.used} of ${army.capacity}. Castle works and research add room.`; const c = army.price(cls, min(n, room)); if (!game.economy.canAfford(c)) return `${CLASSES[cls].plural} cost ${c} gold. You are ${game.economy.lacking(c)} short.`; return '';
    },
    recruit(cls, n = CLASSES[cls] && CLASSES[cls].n) {
      if (!CLASSES[cls]) return { ok: false, reason: 'Unknown class.' }; const no = army.obstacle(cls, n); if (no) return { ok: false, reason: no }; n = min(n, army.capacity - army.used); const c = army.price(cls, n), t = army.time(cls, n); game.economy.spend(c, 'army'); if (!game.state.building) nightCalls++; army.muster.push({ cls, n, t, total: t, cost: c, squad: null }); army.changed(); return { ok: true, cost: c, seconds: t };
    },
    // brings a squad back to full strength; new men are recruits
    reinforce(s) { const n = min(s.def.n - s.units.length - army.muster.filter((m) => m.squad === s).reduce((a, m) => a + m.n, 0), army.capacity - army.used); if (n <= 0) return { ok: false, reason: s.units.length >= s.def.n ? 'The squad is at full strength.' : 'No room in the barracks.' }; const no = army.obstacle(s.cls, n); if (no) return { ok: false, reason: no }; const c = army.price(s.cls, n), t = army.time(s.cls, n) * 0.7; game.economy.spend(c, 'army'); if (!game.state.building) nightCalls++; army.muster.push({ cls: s.cls, n, t, total: t, cost: c, squad: s }); army.changed(); return { ok: true, cost: c }; },
    // ---- men appear ----
    enlist(squad, n, { pos, xp = 0, rise = 0, spread = 1.1 } = {}) {
      if (!army.stage.R) game.jobs.flush('army'); let made = 0; const P = game.paths, x0 = pos ? pos.x : DOOR[0], z0 = pos ? pos.z : DOOR[1], y0 = pos ? pos.y ?? -99 : -99; for (let i = 0; i < n; i++) { const A = army.stage.spawn(squad.cls); if (!A) break; const u = new Soldier(army, squad.cls, squad, xp), a = i * 2.4, r = spread * Math.sqrt(i) * 0.75; let x = x0 + Math.sin(a) * r, z = z0 + Math.cos(a) * r; const high = y0 > PLATEAU_Y + 5; if (!high && !P.walkable(x, z)) [x, z] = P.nearestFree(x, z); u.position.set(x, high ? P.surfaceAt(x, z, y0) : game.world.heightAt(x, z), z); u.yaw = pos && pos.yaw !== undefined ? pos.yaw : 0; u.actor = A; u.fadeIn = 0.6 + i * 0.22; if (rise) { u.rise = 1.8 + random() * 0.5; u.fadeIn = 0; } squad.add(u); units.push(u); game.defenders.add(u); if (squad.mounted) army.saddle(u); u.dress(); made++; if (u.kind === 'soldier') bus.emit(EV.UNIT_RECRUITED, { unit: u }); } return made;
    },
    spawnSquad(cls, n, { free = false, pos = null, level = 1, temporary = false, seconds = 0, name = null } = {}) {
      if (!DEF[cls]) return null; const s = new Squad(army, cls, name); s.free = free; s.temporary = temporary; if (temporary) s.left = seconds || 60; squads.push(s); if (!army.enlist(s, max(1, n | 0), { pos, xp: XP[clamp(level, 1, 5) - 1] })) { squads.splice(squads.indexOf(s), 1); return null; } s.mood = army.morale; if (pos && !pos.march) { s.order = { type: 'defend', goal: goalAt(game, pos.x, pos.y ?? game.world.heightAt(pos.x, pos.z), pos.z, pos.yaw ?? null) }; s.place(); } else s.set('move', army.home(s)); army.changed(); return s;
    },
    spawnAlly(kind, pos, { life = 40, level = 1 } = {}) {
      if (!ALLIES[kind]) return null; let s = squads.find((q) => q.cls === kind && q.units.length < 8 && hypot(q.at.x - pos.x, q.at.z - pos.z) < 14); const fresh = !s; if (fresh) { s = new Squad(army, kind); s.at = { x: pos.x, z: pos.z }; squads.push(s); } if (!army.enlist(s, 1, { pos: { x: pos.x + (random() - 0.5) * 2, y: pos.y, z: pos.z + (random() - 0.5) * 2, yaw: random() * 6 }, xp: 0, rise: 1 })) { if (fresh) squads.splice(squads.indexOf(s), 1); return null; }
      const u = s.units[s.units.length - 1]; u.life = life; u.level = clamp(level, 1, 9); u.refresh(); u.maxHp = Math.round(u.maxHp * (1 + 0.12 * (level - 1))); u.dmg *= 1 + 0.1 * (level - 1); u.hp = u.maxHp; if (fresh) { s.order = { type: 'attack', goal: goalAt(game, pos.x, pos.y ?? game.world.heightAt(pos.x, pos.z), pos.z) }; } s.place(); army.puff(kind === 'spirit' ? 'magicBurst' : 'bonePuff', u.position, 0.9); army.sound(kind === 'spirit' ? 'summon' : 'skeleton', u.position, 0.5); return u;
    },
    vanish(u) { const spiritish = u.type === 'spirit'; army.puff(u.def.ally ? (spiritish ? 'magicBurst' : 'bonePuff') : 'dust', u.position, 0.7); drop(u); if (u.actor) { army.stage.drop(u.actor); u.actor = null; } },
    // a squad leaves for good (temporary help, disbanded men, deserters): they fade out where they stand
    dismiss(s) { s.temporary = false; s.leaving = true; for (const u of s.units) u.life = 1.2 + random() * 0.6; army.deselect(s); army.changed(); },
    fallen(u, source, info) {
      u.state = 'dead'; army.fallenCount++; const s = u.squad, f = info.dir ? { x: info.dir.x, z: info.dir.z } : source && source.position ? { x: u.position.x - source.position.x, z: u.position.z - source.position.z } : { x: random() - 0.5, z: random() - 0.5 }, l = hypot(f.x, f.z) || 1, facing = (f.x * Math.sin(u.yaw) + f.z * Math.cos(u.yaw)) / l, k = info.type === 'siege' || info.area ? 5 : info.type === 'blunt' ? 3 : 1.2; if (u.actor) { u.draw(); u.actor.fade = 0; army.stage.corpse(u.actor, { kind: facing > 0.5 ? 'front' : facing < -0.3 ? 'back' : 'side', vx: (f.x / l) * k + u.kx * 0.4, vz: (f.z / l) * k + u.kz * 0.4, vy: k > 4 ? 4 : 0, char: info.type === 'fire' ? 0.7 : 0, hold: u.def.ally ? 2 : undefined }); u.actor = null; }
      drop(u); army.sound(u.type === 'skeleton' ? 'skeleton' : 'death', u.position, 0.5); if (u.kind === 'soldier') { s.mood = max(0, s.mood - 16 / max(2, s.strength) * 3); s.lost++; army.setMorale(-1.1); bus.emit(EV.UNIT_DIED, { unit: u, source }); }
      if (!s.units.length && u.kind === 'soldier' && !s.leaving) { army.setMorale(-5); bus.emit(EV.SQUAD_DEFEATED, { squad: s }); bus.emit(EV.TOAST, { text: `${s.name} are no more.`, tone: 'danger' }); if (s.away && s.away.onLost) { const fn = s.away.onLost; s.away = null; fn(s); } }
    },
    saddle(u) { if (u.mounted || !u.actor || !army.stage.mount(u.actor)) return false; const r = u.def.ride; u.mounted = true; u.radius = r.radius; u.mass = r.mass; u.height = 3; u.refresh(); u.dress(); army.puff('footDust', u.position, 1.2); return true; },
    dismount(u) { if (!u.mounted) return false; army.stage.unmount(u.actor); u.mounted = false; u.radius = u.def.radius; u.mass = u.def.mass; u.height = 2.2; u.refresh(); u.dress(); army.puff('footDust', u.position, 1.2); return true; },
    // ---- orders ----
    home(s) { const taken = squads.filter((q) => q !== s && q.order.goal).map((q) => q.order.goal), R = army.rallyPoint; if (R) { for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 2.2 + i * 1.1 : 0, x = R.x + Math.sin(a) * r, z = R.z + Math.cos(a) * r; if (!taken.some((t) => hypot(t.x - x, t.z - z) < 4)) return goalAt(game, x, R.y, z, R.yaw); } } for (const [x, z] of HOMES) if (!taken.some((t) => hypot(t.x - x, t.z - z) < 4) && game.paths.walkable(x, z)) return goalAt(game, x, PLATEAU_Y, z, 0); return goalAt(game, (random() - 0.5) * 30, PLATEAU_Y, 12 + random() * 8, 0); },
    refuge(s) { const i = squads.indexOf(s), k = i % 6; return goalAt(game, (k % 2 ? 1 : -1) * (6 + (k >> 1) * 3.4), PLATEAU_Y, 1.5, 0); },
    squadsOf(list) { if (list instanceof Squad) return [list]; if (list instanceof Soldier) return [list.squad]; const out = []; for (const e of list || []) { const s = e instanceof Squad ? e : e.squad; if (s && s.units.length && !out.includes(s)) out.push(s); } return out; },
    order(list, o) { return army.orders.issue(army.squadsOf(list), o); },
    formation(list, id) { let n = 0; for (const s of army.squadsOf(list)) if (s.def.forms.includes(id) && army.knows(id)) { if (s.setFormation(id)) n++; } if (n) army.changed(); return n; },
    dispatch(s, { to, work = 6, onDone = null, onLost = null }) { if (!s || !s.units.length || s.away) return false; s.set('move', goalAt(game, to.x, to.y ?? game.world.heightAt(to.x, to.z), to.z)); s.away = { left: work, total: work, onDone, onLost, at: false, done: false }; army.changed(); return true; },
    rally(pos, r = 20, duration = 12) { let n = 0; for (const s of squads) { if (!s.units.length || s.away) continue; const c = s.center(_v), d = hypot(c.x - pos.x, c.z - pos.z); if (d > r) continue; s.mood = min(100, s.mood + 25); if (s.broken) { s.broken = false; s.order = s.kept || s.order; s.kept = null; } if (s.order.type !== 'hold') { const o = s.prev || { type: s.order.type, goal: s.order.goal }, a = n * 2.1; s.set('defend', goalAt(game, pos.x + Math.sin(a) * (2.5 + n), pos.y ?? c.y, pos.z + Math.cos(a) * (2.5 + n))); s.prev = { type: o.type, goal: o.goal, t: duration }; } n++; } return n; },
    // ---- mood, sickness, gifts ----
    setMorale(d, why) { spirit = clamp(spirit + d, -60, 40); if (abs(d) >= 4) for (const s of squads) s.mood = clamp(s.mood + d * 0.6, 0, 100); if (why && units.length && abs(d) >= 4) bus.emit(EV.TOAST, { text: `${why}: morale ${d > 0 ? '+' : ''}${Math.round(d)}.`, tone: d > 0 ? 'info' : 'warn' }); return army.morale; },
    desert(n = 1) { const L = units.filter((u) => u.kind === 'soldier' && !u.squad.leaving && !u.squad.away && !u.selected).sort((a, b) => a.level - b.level || a.squad.mood - b.squad.mood).slice(0, n); if (!L.length) return 0; const s = new Squad(army, L[0].type, 'Deserters'); s.leaving = true; squads.push(s); for (const u of L) { u.squad.remove(u); u.squad.strength = max(1, u.squad.strength - 1); u.squad = s; s.units.push(u); u.dress(); u.life = 22; } s.set('move', goalAt(game, (random() - 0.5) * 10, game.world.heightAt(0, 62), 62)); army.changed(); return L.length; },
    afflict(kind, { share = 0.4, dps = 1.2, slow: k = 0.75 } = {}) { void k; sickness = { kind }; let n = 0; for (const u of units) if (u.kind === 'soldier' && random() < share) { u.sick = dps; n++; } army.changed(); return n; },
    cure() { let n = 0; for (const u of units) if (u.sick > 0) { u.sick = 0; n++; army.puff('armyHeal', u.position, 0.6); } sickness = null; army.changed(); return n; }, get sickness() { return sickness; },
    heal(share) { let n = 0; for (const u of units) n += u.heal(u.maxHp * share); return n; }, equip(n = 1) { return army.growth.gift(n); }, each(fn) { for (const u of [...units]) if (u.alive) fn(u); },
    fervour: (u) => 1 + (u.squad.mood - 60) * 0.004, paceOf(u) { const near = game.auras.list.length; u.pace2 = (near ? game.auras.on(u, 'speed') : 1); return (near ? game.auras.on(u, 'rate') : 1) * (1 + (u.squad.mood - 60) * 0.002) * (u.frostT > 0 ? 0.7 : 1) * (u.sick > 0 ? 0.8 : 1); },
    kindle(pt, ent) { if (ent && ent.alive) game.enemies.applyStatus(ent, 'burn', { duration: 3, dps: 5 }); army.puff('sparks', pt, 0.5); },
    // ---- charge contact: every foe in the way is struck once ----
    trample(u, C) { const p = u.position, L = game.enemies.queryRadius(p.x + C.dx * 0.9, p.z + C.dz * 0.9, u.mounted ? 1.9 : 1.4, foes) || foes; for (const e of [...L]) { if (!e.alive || C.hit.has(e.uid) || abs(e.position.y - p.y) > 2.2 || e.fly > 2) continue; C.hit.add(e.uid); C.n++; const pt = { x: e.position.x, y: e.position.y + 1.2, z: e.position.z }; u.dealt += game.damage.applyDamage(e, u.dmg * army.fervour(u) * (u.mounted ? 3.4 : 2.6) * (e.big ? 1.3 : 1), u, { type: 'pierce', pen: u.mounted ? 0.35 : 0.1, point: pt, dir: { x: C.dx, y: 0, z: C.dz } }); if (e.alive) { if (e.big) { C.gone = C.len; } else game.enemies.knockback(e, C.dx + (e.position.x - p.x) * 0.5, C.dz + (e.position.z - p.z) * 0.5, u.mounted ? 9 : 5); game.enemies.applyStatus(e, 'stun', { duration: 0.8 }); } u.foughtAt = game.time; army.puff('hit', pt, 1.3); army.sound('armorHit', pt, 0.8, 0.8); if (u.mounted) game.cameraCtl?.shake?.(0.08, p); } },
    // ---- routes: at most two searches a step; squad mates copy each other's ----
    askRoute(u) { if (!u.asked) { u.asked = true; routes.push(u); } },
    // ---- feedback, throttled ----
    sound(n, pos, volume = 0.5, pitch = 1) { const t = game.realTime || game.time, l = last.get(n) || -1; if (t - l < 0.07) return; last.set(n, t); game.audio.play(n, pos, { volume, pitch: pitch * (0.93 + random() * 0.14) }); },
    puff(n, pos, scale = 1) { if (budget > 14) return; budget++; game.fx.spawn(n, _v.set(pos.x, pos.y, pos.z), { scale }); },
    say(s, text, tone) { if (s.def.ally) return; const now = game.time; if (tone === 'danger' || now - (s.said || -9) > 6) { s.said = now; bus.emit(EV.TOAST, { text, tone }); } },
    changed() { if (army.ui) army.ui.dirty = true; }, deselect(s) { if (army.selection.some((u) => u.squad === s)) army.orders.select(army.selection.filter((u) => u.squad !== s)); },
    // ---- a siege that is closed and continued: every man with his record, on the spot where he stood ----
    keep() {
      const L = squads.filter((s) => s.units.length && !s.def.ally && !s.leaving);
      return {
        spirit: r3(spirit), unpaid, kills: army.kills, fallen: army.fallenCount, serial: army.serial || 0, rally: army.rallyPoint, gear: army.gear, horses: army.horses, muster: army.muster.map((m) => ({ cls: m.cls, n: m.n, t: r3(m.t), total: m.total, cost: m.cost, squad: L.indexOf(m.squad) })), stakes: army.works.keep(L),
        squads: L.map((s) => ({ cls: s.cls, name: s.name, free: s.free, left: s.temporary ? r3(s.left) : 0, form: s.formation, wide: r3(s.wide), mood: r3(s.mood), mounted: s.mounted, ride: s.wantHorses !== false, group: s.group, kills: s.kills, nights: s.nights, lost: s.lost, strength: s.strength, order: s.standing(), men: s.units.map((u) => [r3(u.xp), r3(u.hp / u.maxHp), u.kills, Math.round(u.dealt), Math.round(u.mended || 0), r3(u.position.x), r3(u.position.y), r3(u.position.z), r3(u.yaw)]) })),
      };
    },
    restore(o) {
      if (!o) return; for (const c in army.gear) for (const k in army.gear[c]) army.gear[c][k] = clamp(Math.floor(o.gear?.[c]?.[k]) || 0, 0, 3); army.horses = !!o.horses; if (o.squads?.length && !army.stage.R) game.jobs.flush('army');
      const back = (o.squads || []).map((q) => {
        if (!CLASSES[q.cls] || !q.men?.length) return null; const s = new Squad(army, q.cls, String(q.name || '') || null); s.free = !!q.free; if (q.left > 0) { s.temporary = true; s.left = q.left; } if (s.def.forms.includes(q.form)) s.formation = q.form; s.wide = q.wide || 1; s.wantHorses = q.ride !== false; s.mounted = !!q.mounted; squads.push(s);
        for (const [xp, hp, kills, dealt, mended, x, y, z, yaw] of q.men) { if (!Number.isFinite(x + y + z) || !army.enlist(s, 1, { pos: { x, y, z, yaw: yaw || 0 }, xp: xp || 0, spread: 0 })) continue; const u = s.units[s.units.length - 1]; u.hp = clamp(hp || 0.05, 0.05, 1) * u.maxHp; u.kills = kills || 0; u.dealt = dealt || 0; u.mended = mended || 0; u.fadeIn = 0; u.lv = game.paths.levelOf(u.position.x, u.position.y, u.position.z); }
        if (!s.units.length) { squads.splice(squads.indexOf(s), 1); return null; } s.mood = clamp(q.mood ?? 65, 0, 100); s.kills = q.kills || 0; s.nights = q.nights || 0; s.lost = q.lost || 0; s.strength = max(s.units.length, q.strength || 0); if (q.group >= 1 && q.group <= 3) { s.group = q.group; army.orders.groups[q.group].push(s); } return s;
      });
      back.forEach((s, i) => { if (s) s.resume(o.squads[i].order); });
      for (const m of o.muster || []) if (CLASSES[m.cls] && m.n > 0) army.muster.push({ cls: m.cls, n: m.n, t: m.t || 0, total: m.total || 1, cost: m.cost || 0, squad: back[m.squad] || null });
      army.works.restore(o.stakes, back); spirit = clamp(o.spirit || 0, -60, 40); unpaid = o.unpaid || 0; army.kills = o.kills || 0; army.fallenCount = o.fallen || 0; army.serial = o.serial || 0; army.rallyPoint = o.rally && Number.isFinite(o.rally.x) ? { ...o.rally } : null; army.changed();
    },
    // ---- loop ----
    postInit() { army.growth.listen(); army.works.init(); listen(); army.orders.init(); army.ui.init(); },
    fixedUpdate(h) {
      const t0 = performance.now(); budget = max(0, budget - h * 30); if (army.muster.length) mustering(h); if (!units.length) { army.works.step(h); if ((slow -= h) <= 0) { slow = 1; spirit *= 0.994; } army.stats.stepMs *= 0.95; return; }
      for (let i = squads.length - 1; i >= 0; i--) { const s = squads[i]; if (!s.units.length) { if (!army.muster.some((m) => m.squad === s)) { squads.splice(i, 1); army.changed(); } continue; } s.step(h); }
      apart(); for (let i = units.length - 1; i >= 0; i--) { const u = units[i]; if (u && u.alive) u.step(h); } army.works.step(h); find(); if ((slow -= h) <= 0) { slow = 1; second(); } army.stats.stepMs += (performance.now() - t0 - army.stats.stepMs) * 0.05;
    },
    update(dt, real) { const t0 = performance.now(); for (let i = 0; i < units.length; i++) units[i].draw(); army.stage.update(dt); army.works.draw(dt); army.orders.update(dt, real); army.ui.update(dt, real); army.stats.drawMs += (performance.now() - t0 - army.stats.drawMs) * 0.05; },
    reset() { for (const u of units) { u.alive = false; u.selected = false; u.actor = null; } units.length = 0; squads.length = 0; routes.length = 0; army.muster.length = 0; army.selection.length = 0; army.gear = blank(); army.horses = false; army.kills = 0; army.fallenCount = 0; army.rallyPoint = null; army.serial = 0; spirit = 0; sickness = null; unpaid = 0; nightCalls = 0; slow = 0; last.clear(); army.stage.reset(); army.works.reset(); army.orders.reset(); army.ui.reset(); },
  };
  const blank = () => Object.fromEntries(ORDER.map((c) => [c, { arms: 0, guard: 0 }])); army.gear = blank();
  army.stage = new Stage(game); army.growth = new Growth(army); army.works = new Works(army); army.orders = new Orders(army); army.ui = new ArmyUI(army); registerSounds(game); game.jobs.add('army', army.stage.build.bind(army.stage));

  function drop(u) { u.alive = false; game.defenders.remove(u); const i = units.indexOf(u); if (i >= 0) units.splice(i, 1); u.squad.remove(u); if (u.selected) { u.selected = false; const j = army.selection.indexOf(u); if (j >= 0) army.selection.splice(j, 1); } army.changed(); }
  function mustering(h) { for (let i = 0; i < army.muster.length; i++) { const m = army.muster[i]; if (i > 1) break; if ((m.t -= h) > 0) continue; army.muster.splice(i--, 1); if (m.squad && m.squad.units.length) { const s = m.squad; army.enlist(s, m.n); s.place(); } else army.spawnSquad(m.cls, m.n); army.sound('muster', null, 0.35); army.changed(); } }
  // nobody stands in anybody: friends share the way, the enemy pushes. Walls and stairs are narrow: there a man on the move squeezes past the ones on their posts
  function apart() {
    const n = units.length; for (let i = 0; i < n; i++) units[i].px = units[i].pz = 0; for (let i = 0; i < n; i++) { const a = units[i], p = a.position; if (a.hideT > 0) continue; for (let j = i + 1; j < n; j++) { const b = units[j], high = a.lv !== 'ground' || b.lv !== 'ground' || a.flight || b.flight; if (high && a.going !== b.going) continue; const dx = p.x - b.position.x, R = high ? 0.62 : a.radius + b.radius + 0.06; if (dx > R || dx < -R) continue; const dz = p.z - b.position.z; if (dz > R || dz < -R || b.hideT > 0 || abs(p.y - b.position.y) > 1.8) continue; const d2 = dx * dx + dz * dz; if (d2 >= R * R) continue; const d = Math.sqrt(d2) || 0.01, k = (R - d) / d, wa = (a.going ? 1 : 0.25) / a.mass, wb = (b.going ? 1 : 0.25) / b.mass, s = 1 / (wa + wb), sx = d2 < 1e-4 ? 0.1 : dx, sz = d2 < 1e-4 ? 0.1 * ((i % 3) - 1) : dz; a.px += sx * k * wa * s; a.pz += sz * k * wa * s; b.px -= sx * k * wb * s; b.pz -= sz * k * wb * s; if (a.going && b.going) { a.px -= dz * k * 0.12; a.pz += dx * k * 0.12; b.px += dz * k * 0.12; b.pz -= dx * k * 0.12; } } }
    const H = game.hero && game.hero.active; if (H && H.alive) for (let i = 0; i < n; i++) shove(units[i], H, 0.6); army.works.push(shove); if (game.enemies.list.length) for (let i = 0; i < n; i++) { const u = units[i], L = game.enemies.queryRadius(u.position.x, u.position.z, u.radius + 1.6, foes) || foes; for (let j = 0; j < L.length; j++) if (L[j].alive && !(L[j].fly > 0) && !(L[j].ghost > 0)) shove(u, L[j], L[j].mass / (L[j].mass + u.mass)); }
  }
  function shove(u, e, w) { if (abs(e.position.y - u.position.y) > 2) return; const dx = u.position.x - e.position.x, dz = u.position.z - e.position.z, R = u.radius + (e.radius || 0.5) * 0.92, d2 = dx * dx + dz * dz; if (d2 >= R * R) return; const d = Math.sqrt(d2) || 0.01, k = ((R - d) / d) * w; u.px += dx * k; u.pz += dz * k; }
  function find() {
    let n = 0; while (routes.length && n < 2 && game.paths.searches < 4) {
      const u = routes.shift(); u.asked = false; if (!u.alive || !u.going || u.direct) continue; const g = u.goal, r = game.paths.find(u.position, g); n++; u.rv = game.paths.version; if (!r) { u.route = null; u.lostWay = (u.lostWay || 0) + 1; if (u.lostWay > 3 && u.slot) { u.lostWay = 0; const S = u.squad; if (!S.def.ally && S.order.goal && S.order.goal.kind !== 'ground') { S.order.goal = army.home(S); S.place(); army.say(S, `${S.name} cannot get there.`, 'warn'); } } continue; } u.lostWay = 0; u.route = r;
      for (let i = routes.length - 1; i >= 0; i--) { const v = routes[i]; if (v.squad !== u.squad || v.lv !== u.lv || v.goal.level !== g.level || hypot(v.position.x - u.position.x, v.position.z - u.position.z) > 7 || hypot(v.goal.x - g.x, v.goal.z - g.z) > 9) continue; const f = r.pts[0]; if (u.lv === 'ground' && f.mode === 'walk' && !game.paths.lineFree(v.position.x, v.position.z, f.x, f.z)) continue; const pts = r.pts.slice(), e = pts[pts.length - 1]; if (g.level === 'ground' && pts.length > 1 && !game.paths.lineFree(pts[pts.length - 2].x, pts[pts.length - 2].z, v.goal.x, v.goal.z)) continue; pts[pts.length - 1] = { x: v.goal.x, y: v.goal.y, z: v.goal.z, mode: e.mode, time: e.time }; v.route = { pts, i: 0, level: r.level }; v.rv = u.rv; v.asked = false; routes.splice(i, 1); }
    }
  }
  function second() {
    spirit *= 0.994; const day = !!game.state.building, rec = mods.mul('soldier.recovery'); for (const e of game.enemies.list) e.armyN = 0; for (const u of units) { if (u.tgt) u.tgt.armyN = (u.tgt.armyN || 0) + 1; if (u.hp < u.maxHp && !u.sick && game.time - u.foughtAt > 6 && u.kind === 'soldier') { const keep = hypot(u.position.x - KEEP.x, u.position.z - KEEP.z) < 24; u.heal(u.maxHp * (day ? 0.035 : keep ? 0.02 : 0.006) * rec); } }
    for (const s of squads) { if (s.cls !== 'knight' || !s.units.length) continue; const id = 'army:knights:' + s.id, l = s.units[0]; if (s.banner !== l || !game.auras.has(id)) { s.banner = l; game.auras.add({ id, team: 'defender', center: l.position, radius: 9, duration: 2.5, group: 'army:knights', kinds: ['soldier', 'hero', 'ally'], effects: { taken: 0.88, morale: 8 } }); } }
  }
  function listen() {
    bus.on(EV.MODS, () => { for (const u of units) u.refresh(); army.changed(); }); bus.on(EV.RUN_START, () => { nightCalls = 0; const H = game.progress && game.progress.heraldry; if (H && H.cloth !== undefined) { army.stage.cloth.setHex(H.cloth); TRIM.value.setHex(H.trim ?? 0xd9a02b); } army.changed(); }); bus.on(EV.NIGHT, () => { nightCalls = 0; army.changed(); });
    bus.on(EV.DAY, ({ day, resumed }) => { army.changed(); const c = army.upkeep; if (!c || day <= 1 || resumed) return; const e = game.economy; if (e.canAfford(c)) { e.spend(c, 'upkeep'); unpaid = 0; bus.emit(EV.TOAST, { text: `The garrison was paid ${c} gold.`, tone: 'gold' }); return; } const had = e.gold; if (had > 0) e.spend(had, 'upkeep'); unpaid++; army.setMorale(-14, 'The men were not paid'); if (unpaid > 1) { const n = army.desert(1 + Math.floor(army.used / 14)); if (n) bus.emit(EV.TOAST, { text: `${n} unpaid ${n === 1 ? 'man has' : 'men have'} left the walls.`, tone: 'danger' }); } });
    bus.on(EV.WALL_BREACH, ({ wall }) => { const d = wall.def; for (const u of units) { if (u.position.y < PLATEAU_Y + 5 || u.hideT > 0) continue; const dx = u.position.x - d.x, dz = u.position.z - d.z, c = Math.cos(d.yaw), s = Math.sin(d.yaw); if (abs(dx * c - dz * s) < d.length / 2 + 0.3 && abs(dx * s + dz * c) < 3) { u.air = true; u.fallY = u.position.y; u.vy = 1.5; const k = random() < 0.7 ? -1 : 1; u.kx = d.normal.x * 2.6 * k; u.kz = d.normal.z * 2.6 * k; } } army.setMorale(-4); });
    bus.on(EV.GATE_BREACH, () => army.setMorale(-5)); bus.on(EV.BOSS_SPAWN, () => army.setMorale(-5)); bus.on(EV.RUN_ENDED, () => { for (const s of squads) s.away = null; });
  }
  return army;
}
