import * as THREE from 'three';
import { GATE, HUMAN_SCALE } from '@core/config.js';
import { clamp, damp, smoothstep } from '@core/utils.js';
import { createWagons, WAGON } from './wagons.js';
// ============================================================================
// PEOPLE OF THE EVENTS — carters, guards, villagers, volunteers, the sick, and one saboteur. They are drawn by the garrison's crowd (no extra draw calls)
// and find their way with the friendly paths. Also the wagon trains.
//   const f = people.add({ dress:'folk'|'archer', x, z, yaw, tint:[r,g,b], cap, apron, tool, speed, hp })       hp makes them a defender (kind 'cargo') enemies can hurt
//   people.walk(f, x, z, { run, then(f), y })   f.act = 'stand'|'work'|'sit'|'cough'|'look'|'gather'|'cheer'   people.shoot(f, enemy)   people.leave(f)   people.remove(f)
//   people.train({ n, path, speed, … })      wagons on a path of [x, z] points; see Train
// ============================================================================
const FAR = 6000, _v = new THREE.Vector3(), _w = new THREE.Vector3(), HIDE = ['hatA', 'hatB', 'quiver', 'apron', 'bow', 'arrow', 'hammer', 'rod'];
const DYES = [[0.20, 0.125, 0.065], [0.145, 0.155, 0.085], [0.21, 0.185, 0.14], [0.105, 0.105, 0.115], [0.19, 0.105, 0.075], [0.13, 0.12, 0.17]];

export function createPeople(game) {
  const list = [], trains = [], wagons = createWagons(game); let time = 0;
  const crowd = () => game.defense.garrison.crowd;
  const P = {
    list, wagons, trains, DYES, meshes: () => wagons.meshes(),
    add(o) {
      const G = game.defense.garrison, dress = o.dress || 'folk', i = G.alloc(dress === 'archer' ? 'archer' : 'mason', Math.random()); if (i < 0) return null; const t = o.tint || DYES[(Math.random() * DYES.length) | 0]; crowd().setTint(i, t[0], t[1], t[2], Math.random());
      const [x, z] = o.free === false ? [o.x, o.z] : game.paths.nearestFree(o.x, o.z), f = { slot: i, dress, position: new THREE.Vector3(x, 0, z), velocity: new THREE.Vector3(), yaw: o.yaw || 0, want: o.yaw || 0, v: 0, ph: Math.random() * 6, act: 'stand', actT: 0, speed: o.speed || 1.6, run: false, route: null, goal: null, then: null, seed: Math.random(), cap: o.cap !== false, apron: !!o.apron, tool: !!o.tool, tint: t, fade: o.fade ?? 0, down: 0, gone: false, mount: null, lead: null, ent: null, shot: -1, foe: null, aim: 0, wait: 0, data: o.data || {} };
      f.position.y = game.paths.surfaceAt(x, z, o.y ?? game.world.heightAt(x, z)); if (o.hp) f.ent = P.body(f, o.hp, o.name || 'Guard', { threat: 0.8, onDeath: () => { f.down = 0.001; f.route = null; f.then = null; o.onDeath?.(f); } }); list.push(f); return f;
    },
    // a defender the enemy can see and strike; its position is shared with whatever carries it
    body(at, hp, name, o = {}) { const e = { team: 'defender', kind: 'cargo', name, position: at.position, velocity: at.velocity || new THREE.Vector3(), hp, maxHp: hp, alive: true, armor: o.armor || 0, radius: o.radius || 0.45, height: o.height || 2.1, threat: o.threat ?? 1, mass: o.mass || 1, onDeath: o.onDeath, onDamage: o.onDamage }; game.defenders.add(e); return e; },
    walk(f, x, z, { run = false, then = null, y } = {}) { const [gx, gz] = y === undefined ? game.paths.nearestFree(x, z) : [x, z]; f.lead = null; f.route = game.paths.find(f.position, { x: gx, y, z: gz }); f.goal = { x: gx, y, z: gz }; f.ver = game.paths.version; f.run = run; f.then = then; f.act = 'stand'; if (!f.route && then) { f.then = null; then(f, false); } return !!f.route; },
    face(f, x, z) { f.want = Math.atan2(x - f.position.x, z - f.position.z); },
    shoot(f, e) { if (f.shot < 0 && f.wait <= 0) { f.shot = 0; f.foe = e; } },
    // walks out of sight and is forgotten
    leave(f, x = 0, z = 128) { if (f.ent) { game.defenders.remove(f.ent); f.ent = null; } P.walk(f, x, z, { then: () => { f.gone = true; } }); if (!f.route) f.gone = true; },
    remove(f) { const i = list.indexOf(f); if (i < 0) return; list.splice(i, 1); if (f.ent) { f.ent.alive = false; game.defenders.remove(f.ent); } game.defense.garrison.free(f.slot); f.slot = -1; },
    // nearest person to a point on the screen (CSS pixels), for looking and accusing
    under(sx, sy, reach, ok) { let b = null, bd = reach * reach; const c = game.camera, w = innerWidth / 2, h = innerHeight / 2; for (const f of list) { if (f.fade > 0.5 || f.down || (ok && !ok(f))) continue; for (const y of [0.7, 1.7]) { _v.set(f.position.x, f.position.y + y, f.position.z).project(c); if (_v.z > 1) continue; const d = (_v.x * w + w - sx) ** 2 + (h - _v.y * h - sy) ** 2; if (d < bd) { bd = d; b = f; } } } return b; },
    train(o) { const t = new Train(game, P, o); trains.push(t); return t; },
    postInit() {}, reset() { for (const f of [...list]) { list.pop(); if (f.ent) game.defenders.remove(f.ent); if (f.slot >= 0) game.defense.garrison.free(f.slot); } trains.length = 0; wagons.reset(); time = 0; },
    fixedUpdate(h) {
      for (let i = trains.length - 1; i >= 0; i--) { const t = trains[i]; t.step(h); if (t.gone) { t.clear(); trains.splice(i, 1); } }
      for (let i = list.length - 1; i >= 0; i--) step(list[i], h); for (let i = list.length - 1; i >= 0; i--) if (list[i].gone && list[i].fade >= 1) P.remove(list[i]);
    },
    update(dt) { time += dt; wagons.draw(); for (const f of list) pose(f, dt); },
  };
  function step(f, h) {
    f.velocity.set(0, 0, 0); if (f.wait > 0) f.wait -= h; if (f.gone) { f.fade = Math.min(1, f.fade + h * 1.6); return; } if (f.fade > 0 && !f.down) f.fade = Math.max(0, f.fade - h * 1.6); if (f.down) { f.down += h; if (f.down > 7) f.gone = true; return; }
    if (f.shot >= 0) { const e = f.foe; if (e && e.alive) P.face(f, e.position.x, e.position.z); const u0 = f.shot; f.shot += h / 1.7; if (u0 < 0.86 && f.shot >= 0.86 && e && e.alive) { _v.set(f.position.x, f.position.y + 1.75, f.position.z); game.projectiles.fire({ type: 'arrow', from: _v, target: e, damage: f.data.damage || 14, source: f.ent, speed: 42, inaccuracy: 0.35 }); game.audio.play('bow', f.position, { volume: 0.6 }); } if (f.shot >= 1) { f.shot = -1; f.wait = 0.5 + Math.random() * 0.6; } }
    let v = 0; if (f.route && f.shot < 0) {
      if (f.ver !== game.paths.version) { f.ver = game.paths.version; const r = game.paths.find(f.position, f.goal); if (r) f.route = r; }
      const q = game.paths.next(f.route, f.position, 0.55); if (!q) { f.route = null; const t = f.then; f.then = null; if (t) t(f, true); } else {
        const p = f.position; let go = true; if (Math.abs(p.x) < 5 && p.z > GATE.passageZ0 - 5 && p.z < GATE.passageZ1 + 7) { const open = game.defense.passGate(), z = GATE.passageZ1 - 0.8; if (!open && Math.abs(p.z - z) < 2.6 && (q.z > z) !== (p.z > z)) go = false; }
        if (go) { const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1, s = f.speed * (f.run ? 2.1 : 1) * game.mods.mul('soldier.speed'); v = s; p.x += (dx / d) * Math.min(d, s * h); p.z += (dz / d) * Math.min(d, s * h); f.velocity.set((dx / d) * s, 0, (dz / d) * s); f.want = Math.atan2(dx, dz); }
      }
    }
    // keeping pace with something that moves: straight at it, no route
    else if (f.lead && f.shot < 0) { const p = f.position, dx = f.lead.x - p.x, dz = f.lead.z - p.z, d = Math.hypot(dx, dz); if (d > 0.35) { v = Math.min(f.speed * 2.6, d * 1.8 + (f.lead.v || 0)); const m = Math.min(d, v * h); p.x += (dx / d) * m; p.z += (dz / d) * m; f.velocity.set((dx / d) * v, 0, (dz / d) * v); if (d > 0.6) f.want = Math.atan2(dx, dz); } else if (f.lead.yaw !== undefined) f.want = f.lead.yaw; }
    if (!f.mount) f.position.y = damp(f.position.y, game.paths.surfaceAt(f.position.x, f.position.z, f.position.y), 14, h); f.v = damp(f.v, v, 9, h); let a = f.want - f.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); f.yaw += a * Math.min(1, h * 7); f.actT += h;
  }
  // ---- poses. Angles in radians per bone; everybody shares the garrison's skeleton -------------------------------------------------
  function pose(f, dt) {
    if (f.slot < 0) return; const G = game.defense.garrison, C = G.crowd, b = C.bone, B = C.pose, p = f.position, t = time + f.seed * 40, set = (n, x = 0, y = 0, z = 0) => { const o = b[n] * 6; B[o] = x; B[o + 1] = y; B[o + 2] = z; };
    if (f.shot >= 0) { const e = f.foe, d = e ? Math.hypot(e.position.x - p.x, e.position.z - p.z) : 20; f.aim = damp(f.aim, 1, 10, dt); G.archer(f.slot, p.x, p.y, p.z, f.yaw, clamp(f.shot), f.aim, clamp(d * 0.006, 0, 0.3), t); C.setFx(f.slot, 0, 0, 0, f.fade); return; } f.aim = damp(f.aim, 0, 6, dt);
    if (f.mount) { wagons.point(f.mount, WAGON.SEAT[0] + (f.data.seat || 0), WAGON.SEAT[1], WAGON.SEAT[2], p); f.yaw = f.want = f.mount.yaw; }
    f.ph += f.v * dt * 3.35; const run = clamp((f.v - 1.9) / 1.6), g = clamp(f.v / 1.3), s = Math.sin(f.ph), c = Math.cos(f.ph), br = Math.sin(t * 1.8) * 0.02, act = f.mount ? 'ride' : f.v > 0.25 ? 'walk' : f.act; C.clearPose(); let y = p.y + Math.abs(c) * (0.035 + 0.05 * run) * g, pitch = 0, tool = f.tool;
    set('spine', 0.05 + 0.08 * g + 0.2 * run + br); set('chest', 0.02, -s * 0.13 * g); set('head', -0.05 - 0.12 * run, (1 - g) * Math.sin(t * 0.5) * 0.4); set('hips', 0, s * 0.09 * g);
    const A = 0.62 + 0.3 * run; set('legL', -s * A * g, 0, 0.05); set('legR', s * A * g, 0, -0.05); set('shinL', Math.max(0, c) * (0.85 + 0.5 * run) * g + 0.08); set('shinR', Math.max(0, -c) * (0.85 + 0.5 * run) * g + 0.08);
    set('armL', s * 0.55 * g + 0.02, 0, 0.12); set('armR', -s * 0.55 * g + 0.02, 0, -0.12); set('foreL', -0.25 - 0.75 * run); set('foreR', -0.25 - 0.75 * run); set('hammer', 0.5);
    if (f.dress === 'archer') { set('armL', -0.3 + s * 0.2 * g, 0, 0.16); set('foreL', -0.75); }
    if (act === 'work') { const h = (t * 0.72) % 1, up = smoothstep(0, 0.42, h) * (1 - smoothstep(0.5, 0.62, h)), hit = smoothstep(0.55, 0.63, h) * (1 - smoothstep(0.66, 0.95, h)); set('spine', 0.2 + 0.24 * hit - 0.16 * up); set('chest', 0.04, -0.2 * up + 0.15 * hit); set('head', 0.12); set('armR', -1.0 - 1.5 * up + 0.1 * hit, 0, -0.12); set('foreR', -0.35 - 0.8 * up + 0.2 * hit); set('hammer', -0.35 * up + 0.45 * hit); set('armL', -0.8, -0.3, 0.1); set('foreL', -0.5); tool = true; }
    else if (act === 'ride') { y -= 1.02; set('legL', -1.45, 0, 0.12); set('legR', -1.45, 0, -0.12); set('shinL', 1.2); set('shinR', 1.2); set('spine', 0.12 + br * 2, Math.sin(t * 1.3) * 0.04); set('armL', -0.65, 0, 0.1); set('armR', -0.65, 0, -0.1); set('foreL', -0.7, -0.15); set('foreR', -0.7, 0.15); set('head', -0.02, Math.sin(t * 0.4) * 0.35); }
    else if (act === 'sit') { y -= 0.98; set('legL', -1.5, 0, 0.2); set('legR', -1.15, 0, -0.15); set('shinL', 0.5); set('shinR', 1.75); set('spine', 0.42 + br * 2); set('head', 0.35 + 0.08 * Math.sin(t * 0.7)); set('armL', -0.9, -0.2, 0.05); set('armR', -0.8, 0.2, -0.05); set('foreL', -0.9); set('foreR', -0.9); }
    else if (act === 'cough') { const k = Math.max(0, Math.sin(t * 6.5)) * (Math.sin(t * 0.9) > 0 ? 1 : 0.15); set('spine', 0.35 + 0.22 * k); set('chest', 0.15 + 0.1 * k); set('head', 0.25 + 0.2 * k); set('armR', -1.35, 0.5, -0.1); set('foreR', -1.7); set('armL', -0.5, -0.25, 0.05); set('foreL', -1.2); }
    else if (act === 'gather') { const k = 0.5 + 0.5 * Math.sin(t * 2.4); set('spine', 0.55 + 0.35 * k); set('chest', 0.15); set('head', -0.1); set('armL', -0.95 + 0.3 * k, 0, 0.1); set('armR', -0.95 + 0.3 * k, 0, -0.1); set('foreL', -0.4); set('foreR', -0.4); set('legL', -0.55); set('shinL', 0.75); set('legR', 0.12); set('shinR', 0.6); y -= 0.12; }
    else if (act === 'look') { set('head', 0.03, Math.sin(t * 1.25) * 1.05); set('chest', 0.02, Math.sin(t * 1.25) * 0.25); set('spine', 0.16); set('armL', -0.35, -0.5, 0); set('armR', -0.35, 0.5, 0); set('foreL', -1.1); set('foreR', -1.1); }
    else if (act === 'cheer') { const k = Math.sin(t * 7); set('armR', -2.7 + 0.25 * k, 0, -0.25); set('foreR', -0.25); set('head', -0.25); y += Math.max(0, k) * 0.05; }
    if (f.down) { const k = smoothstep(0, 0.55, f.down); pitch = -1.5 * k; y = p.y + 0.16 * k; set('armL', -1.4 * k, 0, 0.9 * k); set('armR', -0.9 * k, 0, -1.1 * k); set('legL', -0.2, 0, 0.2); set('legR', 0.1, 0, -0.15); f.fade = smoothstep(5, 7, f.down); }
    const wear = f.dress === 'archer' ? { hatA: 1, quiver: 1, bow: 1 } : null; for (const n of HIDE) if (!(wear ? wear[n] : (n === 'hatB' && f.cap) || (n === 'apron' && f.apron) || (n === 'hammer' && tool))) B[b[n] * 6 + 4] = -FAR; if (wear) B[b.string * 6 + 4] = 0;
    C.setRoot(f.slot, p.x, y, p.z, f.yaw, HUMAN_SCALE, pitch, 0); C.writePose(f.slot); C.setFx(f.slot, 0, f.data.sick || 0, 0, f.fade);
  }
  return P;
}

// ============================================================================
// A wagon train on a fixed path. s = metres travelled by the first wagon; the others follow at a distance. Stops where it is told, waits at a closed gate,
// and leaves its burning wrecks by the roadside.
// ============================================================================
class Train {
  constructor(game, people, o) {
    this.game = game; this.people = people; this.o = o; this.speed = o.speed || 3.4; this.gap = WAGON.length + 2.2; this.v = 0; this.gone = false; this.stopAt = o.stopAt ?? 1e9; this.cars = []; this.loop = null;
    // even steps along a rounded path, once, so that a wagon's place is a table lookup
    const c = new THREE.CatmullRomCurve3(o.path.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.35), n = Math.ceil(c.getLength()); this.L = n; this.pts = c.getSpacedPoints(n); this.s = o.s ?? this.gap * (o.n - 1) + 1;
    for (let i = 0; i < o.n; i++) { const w = people.wagons.add(); if (!w) break; const car = { w, i, position: new THREE.Vector3(), velocity: new THREE.Vector3(), ent: null, dead: false, side: 0, fire: null, driver: null }; if (o.hp) car.ent = people.body(car, o.hp, 'Supply wagon', { radius: 1.5, height: 3, threat: 1.1, mass: 20, armor: 0.15, onDeath: () => this.lose(car), onDamage: () => o.onHit?.(car) }); car.driver = people.add({ x: 0, z: 0, free: false, tint: people.DYES[i % 6], speed: 1.6, fade: 1 }); if (car.driver) car.driver.mount = w; this.cars.push(car); }
    this.place(0);
  }
  at(s, out) { const k = clamp(s, 0, this.L - 0.001), i = k | 0; return out.lerpVectors(this.pts[i], this.pts[Math.min(this.L, i + 1)], k - i); }
  get alive() { let n = 0; for (const c of this.cars) if (!c.dead) n++; return n; }
  get arrived() { return this.s >= this.stopAt - 0.05; }
  lose(car) {
    if (car.dead) return; car.dead = true; const g = this.game, p = car.position; g.fx.spawn('woodBurst', _v.copy(p).setY(p.y + 1.4), { scale: 1.4 }); g.audio.play('woodBreak', p); car.fire = g.fx.fire(_v.copy(p).setY(p.y + 1.1), { kind: 'campfire', scale: 1.8 }); if (car.driver) { car.driver.mount = null; car.driver.position.set(p.x + 1.8, p.y, p.z); this.people.leave(car.driver, 0, 8); car.driver.run = true; car.driver = null; } if (car.ent) g.defenders.remove(car.ent); car.t = 0; this.o.onLose?.(car);
  }
  step(h) {
    const g = this.game; let free = this.s < this.stopAt; for (const c of this.cars) { if (c.dead) continue; const z = c.position.z + 5; if (Math.abs(c.position.x) < 5 && z > GATE.passageZ0 - 8 && z < GATE.passageZ1 + 9) { if (!g.defense.passGate() && z > GATE.passageZ1 - 1 && z < GATE.passageZ1 + 6) free = false; } }
    const slow = clamp((this.stopAt - this.s) / 5, 0.15, 1); this.v = damp(this.v, free && !this.halt ? this.speed * slow * g.mods.mul('soldier.speed') : 0, 2.2, h); if (this.s + this.v * h > this.stopAt) { this.s = this.stopAt; } else this.s += this.v * h; this.place(h);
    if (!this.loop) this.loop = g.audio.loop('evCart', this.cars[0].position, { volume: 0.1, fade: 1 }); const lead = this.cars.find((c) => !c.dead) || this.cars[0]; this.loop.setPosition(lead.position); if ((this.vt = (this.vt || 0) - h) <= 0) { this.vt = 0.4; this.loop.setVolume(0.08 + 0.7 * clamp(this.v / 2.5), 0.5); } if (Math.random() < h * 0.06) g.audio.play('evLow', lead.position, { volume: 0.7 });
    if (this.s >= this.L - 0.5 || !this.alive) { this.t = (this.t || 0) + h; if (this.t > (this.alive ? 0 : 14)) this.gone = true; }
  }
  place(h) {
    for (const c of this.cars) {
      const w = c.w; if (c.dead) { c.t += h; const k = smoothstep(0, 0.9, c.t), sink = smoothstep(9, 14, c.t); w.team = 0; w.gait = 0; w.wreck = Math.max(w.wreck, k * 0.95); w.place(c.wx, c.wz, w.yaw, { roll: 0.42 * k, lift: -0.2 * k - 2.6 * sink }); if (c.t > 9 && c.fire) { c.fire.stop(3); c.fire = null; } continue; }
      const s = this.s - c.i * this.gap; this.at(s - 1.1, _v); this.at(s + 3.4, _w); const yaw = Math.atan2(_w.x - _v.x, _w.z - _v.z); c.wx = (_v.x + _w.x) / 2; c.wz = (_v.z + _w.z) / 2; w.place(c.wx, c.wz, yaw); w.dist += this.v * h; w.gait = damp(w.gait, clamp(this.v / 1.2), 5, h || 1); w.wreck = 0; c.position.set(w.x, w.y, w.z); c.velocity.set(Math.sin(yaw) * this.v, 0, Math.cos(yaw) * this.v);
    }
  }
  // the raiders lose interest once a wagon is behind the walls
  shelter() { for (const c of this.cars) if (c.ent) { this.game.defenders.remove(c.ent); c.ent = null; } }
  clear() { this.shelter(); for (const c of this.cars) { this.people.wagons.remove(c.w); c.fire?.stop(0.5); if (c.driver) this.people.remove(c.driver); } this.loop?.stop(0.6); }
}
