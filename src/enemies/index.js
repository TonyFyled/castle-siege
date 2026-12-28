import * as THREE from 'three';
import { ENEMIES, LANES, LIMITS, KEEP, PLATEAU_Y } from '@core/config.js';
import { SpatialGrid, clamp } from '@core/utils.js';
import { EV } from '@core/events.js';
import { Nav } from './nav.js';
import { buildRoster, addLook, TYPE_LOOKS, DYES } from './roster.js';
import { Stage } from './stage.js';
import { Ladders } from './ladders.js';
import { Unit, isBig } from './units.js';
import { Brains, Squad } from './brains.js';
import { Siege } from './siege.js';
// ============================================================================
// ENEMIES — the attacking army. Public API in CONTRACTS.md §4. Extra: spawn opts {rise, yaw, dye, hp, phases, rank}, `nav`, `stats`.
// Other systems add armies: put definitions into ENEMIES (fields in units.js), describe their bodies with `defineLooks` (roster.js), their minds with
// `brains.roles[name]` (men) and `siege.controllers[name]` (big ones). A look is built when `lookSteps` is run by a job, or on the spot if it is spawned first.
// ============================================================================
const hyp = Math.hypot, _p = new THREE.Vector3(), _o = new THREE.Vector3();
export async function createEnemies(game) {
  const roster = buildRoster(game.scene), stage = new Stage(game, roster), nav = new Nav(game), grid = new SpatialGrid(420, 5), list = [], bigs = [], timers = [], lastSound = new Map(), counts = { burning: 0, frozen: 0 };
  const E = {
    game, list, grid, nav, stage, tmp: [], stats: { stepMs: 0, drawMs: 0 }, getActiveEnemies: () => list, lookBook: {},
    // ---- bodies that arrive after boot ----
    defineLooks(table) { Object.assign(E.lookBook, table); },
    // generator for game.jobs: builds one look in slices, then lets the renderer compile it before anyone wears it
    *lookSteps(name) {
      const L = E.lookBook[name]; if (roster[name] || !L) return; let m = L.build(); yield; if (m && typeof m.next === 'function') { const it = m; let r = it.next(); while (!r.done) { yield; r = it.next(); } m = r.value; }
      if (roster[name]) return; const R = addLook(roster, game.scene, name, L, m); stage.adopt(name); yield; if (!game.params.has('nocompile') && game.renderer.compileAsync) { R.crowd.mesh.visible = true; game.renderer.compileAsync(R.crowd.mesh, game.camera, game.scene).catch(() => {}); R.crowd.mesh.visible = false; }
    },
    need(name) { if (!roster[name] && E.lookBook[name]) for (const _ of E.lookSteps(name)) void _; return roster[name]; },
    // ---- spawning ----
    roomFor(n) { return Math.max(0, Math.min(n, LIMITS.enemies - list.length)); },
    spawn(type, pos, opts = {}) {
      const def = ENEMIES[type]; if (!def) { console.warn('unknown enemy', type); return null; } if (list.length >= LIMITS.enemies + (def.kind === 'boss' ? 4 : 0)) return null; let { x, z } = pos; if (!nav.walkable(x, z)) [x, z] = nav.nearestFree(x, z);
      let actor = null; const looks = def.looks || TYPE_LOOKS[type]; for (const l of looks) E.need(l); if (def.crew) E.need(def.crew); const k = opts.look ?? Math.floor(Math.random() * looks.length); for (let i = 0; i < looks.length && !actor; i++) actor = stage.spawn(looks[(k + i) % looks.length]); if (!actor) return null;
      const o = opts.yaw === undefined ? { ...opts, yaw: heading(x, z, opts.lane || 'center') } : opts; if (def.kind === 'boss' && opts.rank) o.hp = (o.hp || 1) * (1 + 0.12 * opts.rank); const u = new Unit(E, type, def, x, z, o, actor);
      if (u.big) { bigs.push(u); siege.init(u, o); u.crew0 = u.crew.length; } if (opts.rise) { u.riseT = 1.9; u.spawnT = 0; actor.fade = 0; actor.mode = 'rise'; actor.t = 0; u.state = 'forming'; E.sound('skeleton', u.position, 0.15, 0.6); }
      list.push(u); grid.insert(u); game.bus.emit(EV.ENEMY_SPAWN, { enemy: u }); if (u.boss) game.bus.emit(EV.BOSS_SPAWN, { enemy: u }); return u;
    },
    spawnGroup(type, n, lane, opts = {}) {
      const L = LANES[lane] || LANES.center, laneId = LANES[lane] ? lane : 'center', a = L.points[0], b = L.points[1], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), s = Math.sin(yaw), c = Math.cos(yaw), out = [], def = ENEMIES[type]; if (!def) return out; const big = isBig(def, type), like = def.like || type; n = E.roomFor(n); if (n <= 0) return out;
      // step back / aside until the parade ground is clear
      let x = a[0], z = a[1]; const need = big ? 6 : 5; for (let t = 0; t < 14; t++) { const side = [0, 1, -1][t % 3] * (big ? 8 : 12), back = Math.floor(t / 3) * 8; x = a[0] - s * back + c * side; z = a[1] - c * back - s * side; let busy = !nav.walkable(x, z); grid.query(x, z, need, () => { busy = true; return true; }); if (!busy) break; }
      const dye = def.dyes ? def.dyes[Math.floor(Math.random() * def.dyes.length)] : like === 'infantry' || like === 'archer' || like === 'brute' ? DYES[Math.floor(Math.random() * DYES.length)] : undefined;
      if (big) { for (let i = 0; i < n; i++) { const w = (i - (n - 1) / 2) * 9, u = E.spawn(type, { x: x + c * w, z: z - s * w }, { ...opts, lane: laneId, yaw }); if (u) out.push(u); } return out; }
      const q = new Squad(opts.squad || 'q' + game.frames, type, laneId, x, z, yaw); q.like = like; q.ranged = def.ranged ?? (like === 'archer' || like === 'mage'); q.faction = opts.faction || def.faction || null; q.loose = def.loose || 0; q.gap = def.gap || (like === 'brute' ? 2.25 : like === 'mage' ? 3.2 : like === 'archer' ? 2.0 : 1.75); q.cols = q.ranged ? Math.min(7, Math.max(2, Math.ceil(n / 2))) : Math.min(def.cols || 5, Math.max(2, Math.ceil(Math.sqrt(n * 1.3)))); q.speed = def.speed * 0.88; q.start = q.size = n;
      const look = like === 'infantry' && !def.looks ? undefined : 0; for (let i = 0; i < n; i++) { const row = Math.floor(i / q.cols); _p.set(x + (((i % q.cols) - (q.cols - 1) / 2) * c * q.gap - row * q.gap * s), 0, z - (((i % q.cols) - (q.cols - 1) / 2) * s * q.gap) - row * q.gap * c); const u = E.spawn(type, _p, { ...opts, lane: laneId, yaw, dye, look }); if (!u) break; u.squad = q; u.slot = q.members.length; u.state = 'forming'; q.members.push(u); out.push(u); }
      if (!q.members.length) return out; if (def.flies) q.phase = 'assault'; brains.squads.push(q); if ((def.ladder ?? like === 'infantry') && q.members.length >= 6 && opts.ladder !== false && ladders.list.length < 10 && (laneId !== 'center' || opts.ladder || Math.random() < 0.5)) { const m = q.members, L2 = ladders.create(q, [m[0], m[m.length - 1]]); if (L2) { q.ladder = L2; for (const u of L2.bearers) { u.ladder = L2; u.carry = true; } } } return out;
    },
    remove(u) { const i = list.indexOf(u); if (i >= 0) list.splice(i, 1); const b = bigs.indexOf(u); if (b >= 0) bigs.splice(b, 1); const r = brains.routers.indexOf(u); if (r >= 0) brains.routers.splice(r, 1); brains.onLoss(u); },
    // ---- queries ----
    queryRadius(x, z, r, out = []) { out.length = 0; return E.query(x, z, r, out); },
    query(x, z, r, out) { _out = out; grid.query(x, z, r, collect); return out; },
    nearest(x, z, r, f) { let b = null, bd = r * r; for (let i = 0; i < list.length; i++) { const e = list[i], d = (e.position.x - x) ** 2 + (e.position.z - z) ** 2; if (d < bd && e.alive && (!f || f(e))) { bd = d; b = e; } } return b; },
    pick(ray) { const o = ray.origin, d = ray.direction; let b = null, bt = 1e9; for (const e of list) { const h = e.height, r = Math.max(e.radius * 1.15, h * 0.24), n = e.big ? 2 : 1; for (let i = -n; i <= n; i++) { _o.set(e.position.x, e.position.y + h * (0.5 + (i / n) * 0.34), e.position.z).sub(o); const t = _o.dot(d); if (t < 0) continue; const q = _o.lengthSq() - t * t; if (q < r * r && t < bt) { bt = t; b = e; } } } return b; },
    applyStatus(e, s, o = {}) { if (!e || !e.alive) return; if (s === 'frost') e.frostBite(o.duration ?? 3, clamp(o.factor ?? 0.5, 0.05, 1), e.big); else if (s === 'burn') e.ignite(o.duration ?? 3, o.dps ?? 6, o.source); else if (s === 'stun') e.stun(o.duration ?? 1); else if (s === 'snag') { e.snagT = o.duration ?? 0.4; e.snagK = clamp(o.factor ?? 0.5, 0.05, 1); } else if (s === 'fear') { const p = o.from || (o.source && o.source.position) || KEEP; e.scare(o.duration ?? 2.5, p.x, p.z); } else if (s === 'taunt') e.provoke(o.duration ?? 4, o.source || o.by); else if (s === 'mark') e.mark(o.duration ?? 6, o.bonus ?? 0.2, o.source); },
    mark(e, o = {}) { E.applyStatus(e, 'mark', o); },
    knockback(e, dx, dz, f = 4) { if (e && e.alive) { e.shove(dx, dz, f); if (!e.big && !e.route && f > 3 && !e.riseT) { e.hitDir(null, { dir: { x: dx, z: dz } }); if (!e.busy || e.ct < e.hitAt) { e.play('stagger'); e.state = 'staggered'; } } } },
    // ---- shared helpers for the other files in this folder ----
    sound(name, p, gap, vol) { const t = game.time, l = lastSound.get(name); if (l !== undefined && t - l < gap && t >= l) return false; lastSound.set(name, t); if (game.audio) game.audio.play(name, p, { volume: vol, pitch: 0.92 + Math.random() * 0.16 }); return true; },
    later(t, fn) { timers.push({ t, fn }); },
    budget(kind) { let n = 0; for (let i = 0; i < list.length; i++) if (kind === 'burning' ? list[i].burnFx : list[i].frostFx) n++; counts[kind] = n; return n < 26; },
    postInit() { nav.init(); nav.listen(); game.bus.on(EV.WALL_BREACH, ({ wall }) => { ladders.onBreach(wall.index); for (const u of brains.routers.slice()) { const d = wall.def, dx = u.position.x - d.x, dz = u.position.z - d.z, lx = dx * Math.cos(d.yaw) - dz * Math.sin(d.yaw), lz = dx * Math.sin(d.yaw) + dz * Math.cos(d.yaw); if (Math.abs(lx) < d.length / 2 + 0.4 && Math.abs(lz) < 4.5) { u.thrown(null); drop(u); } } }); game.bus.on(EV.STRUCT_DESTROYED, ({ structure }) => brains.spots.forget(structure)); game.bus.on(EV.STRUCT_SOLD, ({ structure }) => brains.spots.forget(structure)); },
    // ---- simulation ----
    fixedUpdate(h) {
      const t0 = performance.now(); nav.tick(h); for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= h) <= 0) timers.splice(i, 1)[0].fn(); grid.clear(); for (let i = 0; i < list.length; i++) grid.insert(list[i]); if (!list.length && !ladders.list.length) { E.stats.stepMs *= 0.95; return; }
      brains.stepSquads(h); ladders.step(h); if ((mobT -= h) <= 0) { mobT = 0.25; brains.countMobs(); } spdAll = game.mods.mul('enemy.speed'); rteAll = game.mods.mul('enemy.rate'); E.rangeK = game.mods.mul('enemy.range'); for (const k in facSpeed) facSpeed[k] = game.mods.mul(SPEED_KEY[k]);
      for (let i = list.length - 1; i >= 0; i--) { const u = list[i]; if (!u) continue; u.status(h); if (!u.alive) continue; u.tick(h); if (!u.alive) continue; step(u, h); }
      feet(h); E.stats.stepMs += (performance.now() - t0 - E.stats.stepMs) * 0.05;
    },
    update(dt) { const t0 = performance.now(); for (let i = 0; i < list.length; i++) present(list[i], dt); stage.update(dt); ladders.draw(); for (let i = 0; i < list.length; i++) { const u = list[i]; const T = u.def.tip || (u.like === 'mage' ? STAFF : null); if (T && !stage.socket(u.actor, T[0], u.tip, T[1], T[2], T[3])) u.tip.set(u.position.x, u.position.y + u.height, u.position.z); } E.stats.drawMs += (performance.now() - t0 - E.stats.drawMs) * 0.05; },
    reset() { for (const u of list) { u.dead = true; u.alive = false; u.strip(); } list.length = 0; bigs.length = 0; timers.length = 0; lastSound.clear(); grid.clear(); brains.reset(); ladders.reset(); stage.reset(); nav.mark(true); },
  };
  const STAFF = ['wpn', 0, 0, 1.02], SPEED_KEY = { iron: 'enemy.iron.speed', undead: 'enemy.undead.speed', orc: 'enemy.orc.speed', infernal: 'enemy.infernal.speed' }, facSpeed = { iron: 1, undead: 1, orc: 1, infernal: 1 }; E.rangeK = 1; let mobT = 0, spd = 1, rte = 1, spdAll = 1, rteAll = 1; let _out = null; const collect = (e) => { if (e.alive) _out.push(e); }; let footT = 0;
  const ladders = (E.ladders = new Ladders(game, roster.ladder)), brains = (E.brains = new Brains(E)), siege = (E.siege = new Siege(E));
  const drop = (u) => { const i = brains.routers.indexOf(u); if (i >= 0) brains.routers.splice(i, 1); };
  function heading(x, z, lane) { const pts = (LANES[lane] || LANES.center).points; let b = pts[pts.length - 1], bd = 1e9; for (const p of pts) { const d = hyp(p[0] - x, p[1] - z); if (d < bd && d > 4 && hyp(p[0] - KEEP.x, p[1] - KEEP.z) < hyp(x - KEEP.x, z - KEEP.z)) { bd = d; b = p; } } return Math.atan2(b[0] - x, b[1] - z); }
  // ---- separation: callback over the grid without closures per unit ----
  let U = null, px = 0, pz = 0; const sep = (e) => { if (e === U || e.big || e.route || e.ghost > 0 || Math.abs(e.position.y - U.position.y) > 2) return; const dx = U.position.x - e.position.x, dz = U.position.z - e.position.z, R = U.radius + e.radius + 0.12, d2 = dx * dx + dz * dz; if (d2 >= R * R) return; if (d2 < 1e-6) { px += (U.uid % 7) * 0.05 - 0.15; pz += 0.1; return; } const d = Math.sqrt(d2), k = ((R - d) / d) * (e.mass / (e.mass + U.mass)); px += dx * k; pz += dz * k; };
  // soldiers and heroes are solid: nobody walks through a shield wall (mass decides who gives way)
  const body = (e) => { if (!e.alive || Math.abs(e.position.y - U.position.y) > 2) return; const dx = U.position.x - e.position.x, dz = U.position.z - e.position.z, R = U.radius + (e.radius || 0.45) + 0.1, d2 = dx * dx + dz * dz; if (d2 >= R * R || d2 < 1e-6) return; const d = Math.sqrt(d2), m = e.mass || 1, k = ((R - d) / d) * (m / (m + U.mass)) * 1.6; px += dx * k; pz += dz * k; };
  const bigPush = (u) => { for (const b of bigs) { if (b === u) continue; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), n = b.boss ? 1 : 2, r = b.boss ? 1.75 : 1.85; for (let i = 0; i < n; i++) { const o = n === 1 ? 0 : i ? 1.75 : -1.75, dx = u.position.x - b.position.x - s * o, dz = u.position.z - b.position.z - c * o, R = r + u.radius, d2 = dx * dx + dz * dz; if (d2 < R * R) { const d = Math.sqrt(d2) || 1e-3, k = ((R - d) / d) * (u.big ? 0.5 : 1); px += dx * k; pz += dz * k; } } } };
  function step(u, h) {
    const p = u.position, W = game.world, near = game.auras.list.length > 0; spd = spdAll * (facSpeed[u.faction] || 1); rte = rteAll; if (u.hooks && u.hooks.tick) { u.hooks.tick(u, h); if (!u.alive) return; } if (near) { spd *= game.auras.on(u, 'speed'); rte *= game.auras.on(u, 'rate'); } if (u.cool > 0) u.cool -= h * u.ts * rte; u.retarget -= h; if (u.like === 'mage') { u.wardCd -= h * u.ts; u.summonCd -= h * u.ts; }
    if (u.riseT > 0) { u.riseT -= h; u.actor.t = Math.min(1, 1 - u.riseT / 1.9); if (u.riseT <= 0) { u.riseT = 0; u.actor.mode = 'move'; u.state = 'approaching'; } u.velocity.set(0, 0, 0); return; }
    if (u.air) { // thrown through the air
      u.vy -= 17 * h; p.x += u.kx * h; p.z += u.kz * h; p.y += u.vy * h; nav.resolve(p, u.radius * 0.8); const g = W.heightAt(p.x, p.z); if (p.y <= g && u.vy < 0) { p.y = g; u.air = false; const fall = Math.max(0, u.fallY - g); u.kx *= 0.4; u.kz *= 0.4; game.fx.spawn('footDust', p, { scale: 1.3 }); if (fall > 3) { game.damage.applyDamage(u, fall * 7, null, { type: 'blunt' }); if (!u.alive) return; } u.stun(0.7); u.play('stagger'); } u.velocity.set(0, 0, 0); u.actor.lift = 1; return; }
    if (u.route) { brains.stepRoute(u, h); return; } u.actor.lift = 0;
    if (u.fly > 0) { hover(u, h); return; }
    let vx = 0, vz = 0;
    if (u.big) { if (u.stunT <= 0) siege.step(u, h); else { u.velocity.set(0, 0, 0); if (u.crew) siege.crewStep(u, h); } vx = u.velocity.x * spd; vz = u.velocity.z * spd; px = pz = 0; bigPush(u); p.x += vx * h + px * 0.2; p.z += vz * h + pz * 0.2; if (!(u.ghost > 0)) nav.resolve(p, u.boss ? Math.min(1.7, u.radius) : 1.75); p.y += (W.heightAt(p.x, p.z) + sill(p) - p.y) * Math.min(1, h * 10); return; }
    u.think -= h * (u.ts < 0.3 ? 0.5 : 1); if (u.think <= 0 && u.stunT <= 0) { u.think = 0.22 + 0.16 * u.seed; brains.decide(u); }
    if (u.fearT > 0) { const dx = p.x - u.fearX, dz = p.z - u.fearZ, l = hyp(dx, dz) || 1; u.mx = p.x + (dx / l) * 5; u.mz = p.z + (dz / l) * 5; if (!nav.walkable(u.mx, u.mz)) { u.mx = p.x - (dz / l) * 4; u.mz = p.z + (dx / l) * 4; } u.going = true; u.marching = false; u.face = null; u.state = 'approaching'; }
    if (u.nudge > 0) { u.nudge -= h; u.mx = u.nx; u.mz = u.nz; u.going = true; u.marching = false; }
    const free = !u.busy && u.stunT <= 0; if (free) { if (u.marching) { vx = u.dvx * u.ts * spd; vz = u.dvz * u.ts * spd; } else if (u.going) { const dx = u.mx - p.x, dz = u.mz - p.z, d = hyp(dx, dz); if (d > 0.12) { const v = u.speed * spd * u.ts * (u.carry ? 0.8 : 1) * (1 + 0.15 * u.rage) * (u.quick || 1) * Math.min(1, 0.25 + d * 0.9); vx = (dx / d) * v; vz = (dz / d) * v; } } }
    const dash = u.dash > 0; if (dash) { u.dash -= h; vx = u.dashX * u.ts; vz = u.dashZ * u.ts; if (u.hopT > 0) { u.hop += h; const j = Math.min(1, u.hop / u.hopT); u.hopY = u.hopH * 4 * j * (1 - j); } if (u.dash <= 0) { u.hopT = 0; u.hopY = 0; } } const k = dash ? 1 : Math.min(1, h * 9); u.velocity.x += (vx - u.velocity.x) * k; u.velocity.z += (vz - u.velocity.z) * k; px = pz = 0; U = u; if (!(u.ghost > 0) && !dash) grid.query(p.x, p.z, u.radius + 0.95, sep); if (game.defenders.count && !(u.ghost > 0) && !dash) game.defenders.grid.query(p.x, p.z, u.radius + 1.4, body); if (bigs.length && !(u.ghost > 0)) bigPush(u); const pl = hyp(px, pz), still = !u.going && !u.marching; let pk = still && pl < 0.12 ? 0 : 0.22; if (pl * pk > 0.055) pk = 0.055 / pl;
    p.x += (u.velocity.x + u.kx) * h + px * pk; p.z += (u.velocity.z + u.kz) * h + pz * pk; const f = Math.max(0, 1 - h * 6); u.kx *= f; u.kz *= f; if (!(u.ghost > 0)) nav.resolve(p, u.radius * 0.82); const g = W.heightAt(p.x, p.z) + sill(p); p.y += (g - p.y) * Math.min(1, h * 16);
    // facing
    const sp = hyp(u.velocity.x, u.velocity.z); if (dash) { /* committed: no steering in a leap or a charge */ } else if (u.face && (still || sp < 1.2)) u.turn(Math.atan2(u.face.x - p.x, u.face.z - p.z), 6, h); else if (sp > 0.35) u.turn(Math.atan2(u.velocity.x, u.velocity.z), u.def.turn || (u.like === 'brute' ? 4.5 : 7), h); else if (u.marching) u.turn(u.fyaw, 3, h); brains.watch(u, h);
  }
  // winged ones steer in the open air: a brain sets u.mx, u.mz and the height above ground u.fly; walls and crowds do not concern them, only each other
  function hover(u, h) {
    const p = u.position; u.think -= h; if (u.think <= 0 && u.stunT <= 0) { u.think = 0.2 + 0.1 * u.seed; brains.decide(u); if (!u.alive || u.fly <= 0) return; }
    const dx = u.mx - p.x, dz = u.mz - p.z, d = hyp(dx, dz), v = u.stunT > 0 ? 0 : u.speed * spd * u.ts * (u.quick || 1) * Math.min(1, 0.15 + d * 0.25), k = Math.min(1, h * 2.6); u.velocity.x += ((dx / (d || 1)) * v - u.velocity.x) * k; u.velocity.z += ((dz / (d || 1)) * v - u.velocity.z) * k;
    px = pz = 0; for (const e of list) if (e !== u && e.fly > 0) { const ex = p.x - e.position.x, ez = p.z - e.position.z, q = hyp(ex, ez), R = u.radius + e.radius + 1.4; if (q < R && q > 1e-3) { px += (ex / q) * (R - q); pz += (ez / q) * (R - q); } }
    p.x += (u.velocity.x + u.kx + px * 1.5) * h; p.z += (u.velocity.z + u.kz + pz * 1.5) * h; const f = Math.max(0, 1 - h * 4); u.kx *= f; u.kz *= f; const drop = u.stunT > 0 || u.frostT > 0 ? 0.45 : 1, y = W0.heightAt(p.x, p.z) + u.fly * drop + Math.sin(game.time * 1.9 + u.seed * 9) * 0.35; u.vy += ((y - p.y) * 1.6 - u.vy) * Math.min(1, h * 3); p.y = Math.max(p.y + u.vy * h, W0.heightAt(p.x, p.z) + 0.2); u.actor.lift = 1;
    const sp = hyp(u.velocity.x, u.velocity.z); if (u.face && sp < 3) u.turn(Math.atan2(u.face.x - p.x, u.face.z - p.z), 5, h); else if (sp > 0.5) u.turn(Math.atan2(u.velocity.x, u.velocity.z), u.def.turn || 3.2, h);
  }
  const W0 = game.world;
  // rubble ramp inside a breach
  function sill(p) { if (p.y > PLATEAU_Y + 4 || Math.abs(p.x) > 60) return 0; const W = game.world.walls; let y = 0; for (let i = 0; i < W.length; i++) { const w = W[i]; if (!w.breached) continue; const d = w.def, dx = p.x - d.x, dz = p.z - d.z; if (dx * dx + dz * dz > 30) continue; const lz = Math.abs(dx * d.normal.x + dz * d.normal.z), lx = Math.abs(dx * d.normal.z - dz * d.normal.x); if (lz < 3.6 && lx < d.length / 2) y = Math.max(y, (w.sill || 1.0) * 0.85 * (1 - (lz / 3.6) ** 2)); } return y; }
  // marching feet: a few sounds and puffs for the whole army
  function feet(h) { footT -= h; if (footT > 0 || !list.length) return; footT = 0.13; const u = list[Math.floor(Math.random() * list.length)]; if (u.big || u.fly > 0 || u.def.silent || u.route || hyp(u.velocity.x, u.velocity.z) < 1) return; E.sound('footstep', u.position, 0.1, 0.22); if (Math.random() < 0.5) game.fx.spawn('footDust', u.position, { scale: 0.7 }); }
  function present(u) { const A = u.actor, p = u.position; A.x = p.x; A.y = p.y + u.hopY; A.z = p.z; if (u.hopY > 0) A.lift = 1; A.yaw = u.yaw; A.ts = u.big ? u.ts : Math.max(0, u.ts); A.guard = u.state === 'attacking' || u.state === 'casting' || u.ready > 0 ? 1 : 0; const a = A.a; a.clip = u.clip; a.ct = Math.min(1, u.ct); a.aim = u.aim; u.mid.set(p.x, p.y + u.height * (u.big && !u.boss ? 0.42 : 0.5), p.z); }
  return E;
}
