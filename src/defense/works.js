import * as THREE from 'three';
import { CASTLE_UPGRADES, GATE, KEEP, PLATEAU_Y, STRUCTURES } from '@core/config.js';
import { EV } from '@core/events.js';
import { GeoBuilder, limb, bevelBox } from '@core/geo.js';
import { createSurfaceMaterial } from '@core/surface.js';
import { angleLerp, clamp, nextId } from '@core/utils.js';
// ============================================================================
// WORKS — the garrison's labour: repair crews, spike barriers and boiling oil.
//  · crews: two masons walk the ward along the nav grid, hammer on damaged walls, gate, keep and towers; every blow restores hit points. They run from
//    attackers inside the walls, can be killed, and are replaced from the keep after a while.
//  · spikes: wound and slow whoever pushes through; each wound uses up the barrier, heavy engines crush it.
//  · oil: two spouts over the gate. Falling oil scalds in ticks, then the pool burns.
// ============================================================================
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), hyp = Math.hypot, rand = (a, b) => a + Math.random() * (b - a);
const SWING = 1.05, RESPAWN = 22, MASON_HP = 70, POUR = 2.3, FALL = 1.42, OILZ = 41.4, SPOUT = [1.55, PLATEAU_Y + 12.35, 39.62], VEL = [0.12, -1.6, 1.25], G = 9.4;

export function createWorks(game, garrison, towers) {
  const { bus } = game, crews = [], world = game.world, nav = () => game.enemies.nav, homes = [];
  let time = 0;
  const home = (k) => { if (!homes[k]) { const n = nav(), x = KEEP.x - 5 - (k % 4) * 1.5, z = KEEP.z + KEEP.half + 4.2 + Math.floor(k / 4) * 1.6; homes[k] = n && n.inited ? n.nearestFree(x, z) : [x, z]; } return homes[k]; };

  // ------------------------------------------------------------------ crews
  function hire() {
    const def = STRUCTURES.repair, k = crews.length, c = { uid: nextId(), kind: 'worker', type: 'repair', team: 'defender', name: def.name, def, levels: { speed: 0 }, invested: def.cost, alive: true, hp: MASON_HP * 2, maxHp: MASON_HP * 2, position: new THREE.Vector3(), height: 2.2, radius: 0.9, members: [], target: null, spots: null, plan: rand(0, 0.4), repaired: 0 };
    for (let i = 0; i < 2; i++) { const slot = garrison.alloc('mason'), m = { uid: nextId(), kind: 'worker', type: 'mason', team: 'defender', crew: c, slot, i, position: new THREE.Vector3(), hp: MASON_HP, maxHp: MASON_HP, armor: 0, radius: 0.45, height: 2.1, alive: true, yaw: 0, v: 0, work: 0, cyc: i * 0.5, vx: 0, vz: 0, tx: 0, tz: 0, think: 0, dead: 0, hurt: 0 };
      m.aimPoint = (o) => o.set(m.position.x, m.position.y + 1.3, m.position.z); m.onDamage = () => { m.hurt = 1; }; m.onDeath = () => { m.dead = 1e-3; game.audio.play('death', m.position, { volume: 0.7 }); game.fx.spawn('hit', _p.copy(m.position).setY(m.position.y + 1.2), {}); }; spawnAt(m, k * 2 + i); c.members.push(m); }
    c.position.copy(c.members[0].position); crews.push(c); bus.emit(EV.STRUCT_PLACED, { structure: c }); return c;
  }
  function spawnAt(m, k) { const h = home(k); m.home = h; m.position.set(h[0], world.heightAt(h[0], h[1]), h[1]); m.hp = MASON_HP; m.alive = true; m.dead = 0; m.work = 0; if (m.slot >= 0) garrison.fx(m.slot, 0, 0); }
  // where two masons stand to work on t (inside the walls, on free ground)
  function spotsFor(t) {
    const n = nav(), out = []; const at = (x, z, fx, fz) => { const [a, b] = n.nearestFree(x, z); out.push({ x: a, z: b, fx, fz }); };
    if (t.kind === 'wall') { const d = t.def, c = Math.cos(d.yaw), s = Math.sin(d.yaw), o = d.thickness / 2 + 1.15; for (const k of [-0.9, 0.9]) { const x = d.x + k * c, z = d.z - k * s; at(x - d.normal.x * o, z - d.normal.z * o, x, z); } }
    else if (t.kind === 'gate') for (const k of [-1.15, 1.15]) at(k, GATE.passageZ1 - 3.7, k, GATE.passageZ1);
    else if (t.kind === 'keep') for (const k of [-3, 1.5]) at(KEEP.x - KEEP.half - 1.9, KEEP.z + k, KEEP.x, KEEP.z + k);
    else { const a = Math.atan2(KEEP.x - t.position.x, KEEP.z + 12 - t.position.z); for (const k of [-0.35, 0.35]) at(t.position.x + Math.sin(a + k) * (t.radius + 1), t.position.z + Math.cos(a + k) * (t.radius + 1), t.position.x, t.position.z); }
    return out;
  }
  const foes = [];
  // an attacker who can actually reach (x,z): inside the ward, or anywhere when the section is open
  function danger(x, z, r, open) { foes.length = 0; const L = game.enemies.queryRadius(x, z, r, foes) || foes; for (const e of L) if (e.alive && Math.abs(e.position.y - PLATEAU_Y) < 3.5 && (open || e.inside || world.isInsideCastle(e.position.x, e.position.z))) return e; return null; }
  function choose(c) {
    let best = null, bs = 0; const m = c.members.find((q) => q.alive); if (!m) return null;
    const rate = (t, weight, x, z, open) => { const f = t.hp / t.maxHp; if (f > 0.995 || !(t.maxHp > 0)) return; let s = weight * (0.25 + 1 - f) + (open ? 1.1 : 0) - hyp(x - m.position.x, z - m.position.z) * 0.012; for (const o of crews) if (o !== c && o.target === t) s -= 1.3; if (t === c.target) s += 0.35; if (s > bs && !danger(x, z, 7, open)) { bs = s; best = t; } };
    for (const w of world.walls) rate(w, 1.3, w.def.x - w.def.normal.x * 3, w.def.z - w.def.normal.z * 3, w.breached);
    rate(world.gate, 1.7, 0, GATE.passageZ1 - 4, world.gate.breached); if (world.keep.alive) rate(world.keep, 1.5, KEEP.x - KEEP.half - 2, KEEP.z, false);
    for (const s of game.defense.structures) if (s.alive && s.kind === 'tower' && s.build >= 1 && world.isInsideCastle(s.position.x, s.position.z)) rate(s, 1.1, s.position.x, s.position.z, false); return best;
  }
  const _w = { x: 0, z: 0 };
  function route(m, x, z) {   // next point toward (x,z) through the ward
    const n = nav(), p = m.position; if (!n || !n.inited || n.lineFree(p.x, p.z, x, z)) { _w.x = x; _w.z = z; return _w; } const o = n.way(n.field(`pt:${Math.round(x * 2) / 2}:${Math.round(z * 2) / 2}`), p.x, p.z); _w.x = o.ok ? o.x : x; _w.z = o.ok ? o.z : z; return _w;
  }
  function strike(c, m) {
    const t = c.target; if (!t || !(t.hp < t.maxHp)) return; const mates = c.members.reduce((n, q) => n + (q.alive && q.work > 0.5 ? 1 : 0), 0); void mates;
    const got = game.damage.heal(t, (c.def.tracks.speed.values[c.levels.speed] * game.mods.mul('repair.speed') * SWING) / 2); c.repaired += got; const s = m.spot; _p.set(m.position.x + (s.fx - m.position.x) * 0.0, m.position.y + 1.35, m.position.z); const dx = s.fx - m.position.x, dz = s.fz - m.position.z, l = hyp(dx, dz) || 1; _p.x += (dx / l) * 1.0; _p.z += (dz / l) * 1.0;
    game.audio.play('hammer', _p, { volume: 0.5, pitch: rand(0.86, 1.16) }); game.fx.spawn('repairDust', _p, { scale: 0.45 });
  }
  function stepCrew(c, h, ci) {
    if ((c.plan -= h) <= 0) { c.plan = 0.9 + Math.random() * 0.3; const t = choose(c); if (t !== c.target) { c.target = t; c.spots = t ? spotsFor(t) : null; } }
    if (c.target && (c.target.hp >= c.target.maxHp || (c.target.kind === 'tower' && !c.target.alive))) { c.target = null; c.spots = null; c.plan = Math.min(c.plan, 0.15); }
    let hp = 0; for (const m of c.members) {
      const p = m.position; m.hurt = Math.max(0, m.hurt - h * 4); if (!m.alive) { m.dead += h; if (m.dead > RESPAWN) spawnAt(m, ci * 2 + m.i); continue; } hp += m.hp;
      if ((m.think -= h) <= 0) { m.think = 0.25; const e = danger(p.x, p.z, m.fleeing ? 8 : 5, false); m.fleeing = !!e; m.spot = c.spots && !e ? c.spots[m.i] : null; if (e && hyp(m.home[0] - p.x, m.home[1] - p.z) < 3) { const dx = p.x - e.position.x, dz = p.z - e.position.z, l = hyp(dx, dz) || 1, q = nav().nearestFree(p.x + (dx / l) * 7, p.z + (dz / l) * 7); m.gx = q[0]; m.gz = q[1]; } else { m.gx = m.spot ? m.spot.x : m.home[0]; m.gz = m.spot ? m.spot.z : m.home[1]; } const w = route(m, m.gx, m.gz); m.tx = w.x; m.tz = w.z; }
      const gd = hyp(m.gx - p.x, m.gz - p.z), arrived = gd < 0.45, dx = m.tx - p.x, dz = m.tz - p.z, d = hyp(dx, dz), sp = arrived || d < 0.05 ? 0 : (m.fleeing ? 4.7 : 3.1) * Math.min(1, 0.35 + d * 0.8);
      const k = Math.min(1, h * 9); m.vx += ((d > 0.05 ? (dx / d) * sp : 0) - m.vx) * k; m.vz += ((d > 0.05 ? (dz / d) * sp : 0) - m.vz) * k; p.x += m.vx * h; p.z += m.vz * h; const n = nav(); if (n && n.inited && !arrived) n.resolve(p, 0.36); p.y += (world.heightAt(p.x, p.z) - p.y) * Math.min(1, h * 14);
      const v = hyp(m.vx, m.vz); m.v = v; if (arrived && m.spot) m.yaw = angleLerp(m.yaw, Math.atan2(m.spot.fx - p.x, m.spot.fz - p.z), Math.min(1, h * 7)); else if (v > 0.3) m.yaw = angleLerp(m.yaw, Math.atan2(m.vx, m.vz), Math.min(1, h * 9));
      const busy = arrived && m.spot && c.target; m.work += ((busy ? 1 : 0) - m.work) * Math.min(1, h * 7); if (busy && m.work > 0.5) { const a = m.cyc; m.cyc = (m.cyc + h / SWING) % 1; if (a < 0.62 && m.cyc >= 0.62) strike(c, m); }
    }
    c.hp = hp; const a = c.members[0].alive ? c.members[0] : c.members[1]; c.position.copy(a.position);
  }
  function drawMason(m) {
    if (m.slot < 0) return; const p = m.position; if (m.alive) { garrison.mason(m.slot, p.x, p.y, p.z, m.yaw, m.work, m.cyc, time); garrison.fx(m.slot, m.hurt, 0); return; }
    garrison.fallen(m.slot, p.x, p.y, p.z, m.yaw, time, m.dead, m.i ? 'front' : 'back'); garrison.fx(m.slot, 0, clamp((m.dead - 4) / 2));
  }

  // ------------------------------------------------------------------ spikes
  function stepSpikes(s, h) {
    s.snag = s.snag || new Map(); if ((s.poke = (s.poke || 0) - h) > 0) return; s.poke = 0.12; const c = Math.cos(s.yaw), n = Math.sin(s.yaw); foes.length = 0; const L = game.enemies.queryRadius(s.position.x, s.position.z, s.radius + 2, foes) || foes, now = time; if (L.length === 0) { if (s.snag.size) s.snag.clear(); return; }
    for (const e of L.slice()) {
      if (!s.alive) return; if (!e.alive || e.route || e.air || Math.abs(e.position.y - s.position.y) > 1.8) continue; const dx = e.position.x - s.position.x, dz = e.position.z - s.position.z, lx = dx * c - dz * n, lz = dx * n + dz * c; if (Math.abs(lx) > 2.35 + e.radius || Math.abs(lz) > 1.05 + e.radius) continue;
      game.enemies.applyStatus(e, 'snag', { duration: 0.35, factor: e.big ? 0.7 : 0.38 }); const next = s.snag.get(e.uid) || 0; if (now < next) continue; s.snag.set(e.uid, now + 0.95);
      _p.set(e.position.x, e.position.y + 0.9, e.position.z); game.damage.applyDamage(e, s.def.contactDamage * game.mods.mul('trap.damage'), s, { type: 'pierce', point: _p }); game.fx.spawn('woodHit', _p, { scale: 0.5 }); game.audio.play('spikes', _p, { volume: 0.6 }); s.uses -= e.big ? 3 : 1; towers.wound(s);
      if (s.uses <= 0) { game.damage.applyDamage(s, s.hp + 1, e, { type: 'blunt', point: _p }); return; }
    }
  }

  // ------------------------------------------------------------------ oil
  const U = CASTLE_UPGRADES.oil, oil = { cd: 0, t: -1, burn: 0, tick: 0, hold: 0, fire: null, dmg: 0, landed: false, source: { kind: 'oil', type: 'oil', name: U.name, team: 'defender', kills: 0 } };
  const streamU = { uHead: { value: 0 }, uTail: { value: 0 } }, stream = new THREE.Mesh(streamGeometry(), createSurfaceMaterial({ name: 'oilStream', base: { transparent: true, side: THREE.DoubleSide, roughness: 0.12, metalness: 0 }, layers: [{
    uniforms: streamU, varyings: 'varying vec2 vS;', vertexPars: 'attribute vec2 aS; attribute vec3 aAx; uniform float uHead; uniform float uTail;', vertexMain: 'vS=aS;',
    vertexPosition: 'float wob=sin(aS.x*17.-uTime*21.)*.35+sin(aS.x*41.+uTime*33.+aS.y*6.28)*.3; float fr=smoothstep(uHead,uHead-.09,aS.x)*smoothstep(uTail-.02,uTail+.07,aS.x); transformed=aAx+(transformed-aAx)*(fr*(1.+wob*(.15+aS.x*.75))); transformed.x+=sin(aS.x*9.-uTime*13.)*.05*aS.x;',
    fragmentPars: 'uniform float uHead; uniform float uTail;',
    fragment: 'vec2 q=vec2(vS.y*2.,vS.x*2.6-uTime*1.9); float n=texture2D(uNoiseTex,q*vec2(1.,.35)).r,m=texture2D(uNoiseTex,q*vec2(2.7,.9)+.37).g; float brk=smoothstep(.55,1.05,vS.x)*.56; if(vS.x>uHead||vS.x<uTail||n*.6+m*.4<brk*.72) discard; float rim=pow(max(1.-abs(dot(s.normal,s.V)),0.),2.); s.albedo=mix(vec3(.022,.010,.004),vec3(.15,.058,.012),rim*.7+m*.14); s.roughness=.1+.18*m; s.normal=perturbNormal(s.normal,s.P,(n+m)*.05); s.emissive=vec3(1.,.30,.05)*(.012+.05*rim)*(.5+n); s.alpha=.94;' }] }));
  stream.name = 'oilStream'; stream.visible = false; stream.frustumCulled = false; stream.castShadow = false; game.scene.add(stream);
  const spouts = new THREE.Mesh(spoutGeometry(), createSurfaceMaterial({ name: 'oilSpouts', layers: [{ varyings: 'varying vec3 vC;', vertexPars: 'attribute vec3 color; attribute float aMat;', vertexMain: 'vC=color;', fragment: 'vec3 w=triWeights(s.ON,4.); vec4 n=triTex(uNoiseTex,s.O*.9,w); float r=smoothstep(.45,.75,n.r); s.albedo=mix(vC*(.6+.6*n.b),vec3(.17,.075,.03),r*.7); s.metalness=mix(.8,.1,r); s.roughness=mix(.42,.88,r); s.normal=perturbNormal(s.normal,s.P,n.b*.012);' }] })); spouts.name = 'oilSpouts'; spouts.visible = false; spouts.castShadow = true; game.scene.add(spouts);
  const crowd = () => { foes.length = 0; const L = game.enemies.queryRadius(0, OILZ, U.radius - 0.6, foes) || foes; let n = 0; for (const e of L) if (e.alive && !e.route && e.position.z > GATE.passageZ1 - 1) n += e.big ? 4 : 1; return n; };
  const status = () => { const level = game.defense.upgrades.oil; return { level, ready: level > 0 && oil.cd <= 0 && oil.t < 0, remaining: Math.max(0, oil.cd), cooldown: U.cooldown, pouring: oil.t >= 0 }; };
  function pour() { if (!status().ready) return false; oil.t = 0; oil.cd = U.cooldown; oil.tick = 0; oil.landed = false; oil.hold = 0; oil.dmg = U.values[game.defense.upgrades.oil]; stream.visible = true; game.audio.play('oilPour', _p.set(0, SPOUT[1], SPOUT[2]), { volume: 1 }); game.fx.spawn('steam', _p, { scale: 0.9, duration: 1.6 }); return true; }
  function stepOil(h) {
    if (oil.cd > 0) oil.cd -= h; if (game.defense.upgrades.oil > 0 && oil.cd <= 0 && oil.t < 0 && game.state.phase === 'night') { if ((oil.tick -= h) <= 0) { oil.tick = 0.3; oil.hold = crowd() >= 4 ? oil.hold + 0.3 : 0; if (oil.hold > 0.8) pour(); } }
    if (oil.t >= 0) {
      oil.t += h; streamU.uHead.value = clamp(oil.t / FALL) * 1.12; streamU.uTail.value = clamp((oil.t - POUR) / FALL) * 1.12 - 0.05;
      if (oil.t > FALL && oil.t < POUR + FALL * 0.8 && (oil.tick -= h) <= 0) {
        oil.tick = 0.35; const first = !oil.landed; oil.landed = true; for (const s of [-1, 1]) { _q.set(s * 1.8, 0, land.z); _q.y = world.heightAt(_q.x, _q.z); game.fx.spawn('oilSplash', _q, { scale: 0.85, radius: 4.2 }); } if (first) game.audio.play('sizzle', _q, { volume: 1 });
        _q.set(0, world.heightAt(0, OILZ), OILZ); game.damage.applyArea(_q, U.radius, oil.dmg / 5, oil.source, { team: 'attacker', type: 'fire', falloff: 0.35, onHit: (e) => { if (first && !e.big) game.enemies.applyStatus(e, 'stun', { duration: 0.55 }); game.enemies.applyStatus(e, 'burn', { duration: 2.2, dps: oil.dmg * 0.07, source: oil.source }); } });
      }
      if (oil.t > POUR + FALL) { oil.t = -1; oil.tick = 0; stream.visible = false; oil.burn = 5; oil.btick = 0; _q.set(0, world.heightAt(0, OILZ), OILZ); oil.fire = game.fx.spawn('groundFire', _q, { radius: 4.6, duration: 5, scale: 1.25 }); game.fx.spawn('fireburst', _q, { scale: 1.3 }); game.fx.flash?.(_p.copy(_q).setY(_q.y + 2), 0xff8a3a, 220, 40, 0.6); game.audio.play('fireWhoosh', _q, { volume: 1 }); }
    }
    if (oil.burn > 0) { oil.burn -= h; if ((oil.btick -= h) <= 0) { oil.btick = 0.5; _q.set(0, world.heightAt(0, OILZ), OILZ); game.damage.applyArea(_q, 4.8, oil.dmg * 0.09, oil.source, { team: 'attacker', type: 'fire', falloff: 0.3, onHit: (e) => game.enemies.applyStatus(e, 'burn', { duration: 1.6, dps: oil.dmg * 0.06, source: oil.source }) }); } }
  }

  return {
    crews, hire, pourOil: pour, oilStatus: status, oil,
    // ---- a siege that is closed and continued
    keep: () => ({ crews: crews.map((c) => ({ speed: c.levels.speed, paid: c.invested, done: Math.round(c.repaired) })), oil: Math.max(0, Math.round(oil.cd * 10) / 10), scalded: oil.source.kills }),
    restore(o) { for (const q of o.crews || []) { const c = hire(); c.levels.speed = clamp(Math.floor(q.speed) || 0, 0, c.def.tracks.speed.values.length - 1); c.invested = q.paid || c.invested; c.repaired = q.done || 0; } oil.cd = Math.max(0, o.oil || 0); oil.source.kills = o.scalded || 0; },
    upgradeCrew(c, track) { const d = c.def.tracks[track]; if (!d || c.levels[track] >= d.values.length - 1) return false; c.invested += d.cost[c.levels[track]]; c.levels[track]++; for (const m of c.members) if (m.alive) game.fx.spawn('embers', _p.copy(m.position).setY(m.position.y + 1.6), { scale: 0.6 }); bus.emit(EV.STRUCT_UPGRADED, { structure: c, track, level: c.levels[track] }); return true; },
    fixedUpdate(h) { time += h; for (let i = 0; i < crews.length; i++) stepCrew(crews[i], h, i); const S = game.defense.structures; for (let i = S.length - 1; i >= 0; i--) if (S[i].kind === 'trap' && S[i].alive && S[i].build >= 1) stepSpikes(S[i], h); stepOil(h); },
    update() { for (const c of crews) for (const m of c.members) drawMason(m); spouts.visible = game.defense.upgrades.oil > 0; },
    reset() { crews.length = 0; homes.length = 0; Object.assign(oil, { cd: 0, t: -1, burn: 0, tick: 0, hold: 0, landed: false }); if (oil.fire) { oil.fire.stop?.(); oil.fire = null; } oil.source.kills = 0; stream.visible = spouts.visible = false; },
  };
}
const pathAt = (u, o) => { const t = u * FALL; return o.set(SPOUT[0] + VEL[0] * t, SPOUT[1] + VEL[1] * t - 0.5 * G * t * t, SPOUT[2] + VEL[2] * t); }, land = pathAt(1, new THREE.Vector3());
// two falling ropes of oil: aS = (0..1 along, 0..1 around), aAx = centre line
function streamGeometry() {
  const P = [], S = [], A = [], N = [], I = [], rows = 36, seg = 9, a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(1, 0, 0), v = new THREE.Vector3(); let base = 0;
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { base = P.length / 3; for (let r = 0; r <= rows; r++) { const f = r / rows; pathAt(f, a); pathAt(Math.min(1, f + 0.01), b); if (f >= 1) pathAt(0.99, t), t.subVectors(a, t).normalize(); else t.subVectors(b, a).normalize(); v.crossVectors(u, t).normalize(); const R = (k ? 0.10 : 0.21) * (1 + f * 0.75) + (f < 0.06 ? 0.05 : 0), ox = k ? Math.sin(f * 5) * 0.28 * f : 0, oz = k ? 0.22 * f : 0; for (let i = 0; i <= seg; i++) { const w = (i / seg) * 6.2832, c = Math.cos(w), n = Math.sin(w), nx = c, ny = v.y * n, nz = v.z * n; P.push(s * (a.x + ox + nx * R), a.y + ny * R, a.z + oz + nz * R); N.push(s * nx, ny, nz); A.push(s * (a.x + ox), a.y, a.z + oz); S.push(f, i / seg); } }
    for (let r = 0; r < rows; r++) for (let i = 0; i < seg; i++) { const q = base + r * (seg + 1) + i; if (s < 0) I.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); else I.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2)); g.setAttribute('aAx', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I); return g;
}
// riveted iron gutters that carry the oil from the roof cauldrons over the parapet
function spoutGeometry() {
  const b = new GeoBuilder(), [X, Y, Z] = SPOUT, IRON = 0x4c4d52; for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) { const a = -Math.PI * 0.5 + (i - 2) * 0.62; b.add(bevelBox(0.17, 0.05, 1.5, 0.012), { pos: [s * X + Math.cos(a) * 0.21, Y + 0.16 + Math.sin(a) * 0.21 + 0.09, Z - 0.62], rot: [0.17, 0, a + Math.PI / 2], color: IRON, mat: 1 }); }
    for (const z of [-0.08, -0.7]) b.add(new THREE.TorusGeometry(0.235, 0.035, 5, 12, Math.PI), { pos: [s * X, Y + 0.17 + (-z - 0.3) * 0.17, Z + z], rot: [0, 0, Math.PI], color: 0x3a3b3f, mat: 1 });
    b.add(limb(0.95, [[0, 0.04], [1, 0.04]], 6), { pos: [s * X, Y - 0.72, Z - 0.72], rot: [0.66, 0, 0], color: 0x3a3b3f, mat: 1 }); b.add(bevelBox(0.34, 0.5, 0.06, 0.02), { pos: [s * X, Y - 0.62, Z - 0.66], color: 0x3a3b3f, mat: 1 });
  } return b.build();
}
