import * as THREE from 'three';
import { GATE, KEEP, PLATEAU_Y } from '@core/config.js';
import { nextId } from '@core/utils.js';
import { GeoBuilder, bevelBox } from '@core/geo.js';
import { createSurfaceMaterial } from '@core/surface.js';
// ============================================================================
// WORKS — what engineers do besides fighting: mend walls, gate, keep and towers, prop up the gate, raise barricades.
// Every engineer picks his own job near the squad's post (within 60 m by day, 30 m at night) and keeps out of the reach of enemies unless he is ordered to hold.
// A barricade is a defender like any other (kind 'ally', type 'barricade'): foes attack it, bleed on its stakes and are slowed; friends climb round it.
// ============================================================================
const MAX = 6, COST = 30, BUILD = 7, HP = 320, { hypot, sin, cos, max, min } = Math, foes = [], _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
const r3 = (v) => Math.round(v * 1e3) / 1e3;
export class Works {
  constructor(army) { this.army = army; this.game = army.game; this.list = []; this.t = 0; this.mesh = null; this.prop = 0; this.cost = COST; }
  init() {
    const b = new GeoBuilder(), log = (len, r, pos, rot, c) => b.add(new THREE.CylinderGeometry(r * 0.86, r, len, 7), { color: c, pos, rot, mat: 0 }), pale = 0xb08a5a, bark = 0x5f4630; for (const s of [-1, 1]) { log(2.0, 0.1, [s * 1.15, 0.62, 0.0], [0.62, 0, 0], bark); log(2.0, 0.1, [s * 1.15, 0.62, 0.0], [-0.62, 0, 0], bark); } log(3.0, 0.12, [0, 1.06, 0], [0, 0, Math.PI / 2], bark);
    for (let i = 0; i < 8; i++) { const x = -1.3 + i * 0.37, k = i % 2 ? 1 : -1; log(1.75, 0.055, [x, 0.92, 0.16 * k], [0.95 * k + 0.05 * sin(i * 7), 0, 0.06 * cos(i * 5)], pale); b.add(new THREE.ConeGeometry(0.055, 0.24, 6), { color: 0xd8bd8c, mat: 0, pos: [x + 0.0, 0.92 + cos(0.95) * 0.98, 0.16 * k + sin(0.95 * k) * 0.98], rot: [0.95 * k, 0, 0] }); }
    for (const [x, w] of [[-0.75, 1.2], [0.6, 1.35]]) b.add(bevelBox(w, 0.24, 0.07, 0.015), { color: 0x7d5f3c, mat: 0, pos: [x, 0.42, 0.36], rot: [-0.35, 0, 0.04 * x] }); for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.15, 0.03, 5, 10), { color: 0xcbb07a, mat: 0, pos: [s * 1.15, 1.06, 0], rot: [0, Math.PI / 2, 0] });
    const mat = createSurfaceMaterial({ name: 'armyBarricade', base: { roughness: 0.86, metalness: 0, vertexColors: true }, layers: [] }); this.mesh = new THREE.InstancedMesh(b.build(), mat, MAX); this.mesh.count = 0; this.mesh.visible = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'armyBarricades'; this.game.scene.add(this.mesh);
  }
  engineers(s) { return this.army.units.filter((u) => u.type === 'engineer' && u.alive && !u.squad.broken && (!s || u.squad === s)); }
  // ---- jobs ----
  step(h) {
    for (let i = this.list.length - 1; i >= 0; i--) { const b = this.list[i]; if (b.done && (b.poke -= h) <= 0) { b.poke = 0.25; this.bite(b); } }
    if ((this.t -= h) > 0) return; this.t = 0.5; const E = this.engineers(); let props = 0; for (const u of E) { if (u.tgt || u.stunT > 0 || u.hideT > 0) { continue; } if (u.work && !this.valid(u)) u.work = null; if (!u.work) this.seek(u); if (u.work && u.work.kind === 'prop' && !u.going) props++; }
    if (props !== this.prop) { this.prop = props; if (props) this.game.mods.put('army:props', { 'gate.taken': max(0.7, 1 - 0.07 * props) }); else this.game.mods.clear('army:props'); }
  }
  danger(x, z, r) { const c = this.game.world.isInsideCastle(x, z); for (const e of this.game.enemies.queryRadius(x, z, r, foes) || foes) if (e.alive && Math.abs(e.position.y - PLATEAU_Y) < 4 && (e.inside || !c || this.game.world.isInsideCastle(e.position.x, e.position.z))) return true; return false; }
  valid(u) { const w = u.work, t = w.t; if (w.kind === 'prop') return !this.game.world.gate.breached && this.game.enemies.list.length > 0 && !this.damaged(this.game.world.gate); if (w.kind === 'build') return this.list.includes(t) && !t.done; return t.alive !== false || t.breached ? t.hp < t.maxHp - 0.5 && !(u.squad.order.type !== 'hold' && this.danger(w.x, w.z, 4.5)) : false; }
  damaged(t) { return t.hp < t.maxHp * 0.995; }
  seek(u) {
    const o = u.squad.order, S = u.squad; if (o.type === 'retreat' || o.type === 'return' || o.type === 'move' || o.type === 'follow' || !u.slot || S.away) return; const plan = this.list.find((b) => !b.done && b.crew === S); if (plan) { const k = S.units.indexOf(u), a = plan.yaw + Math.PI + (k - 1) * 0.75; u.work = { kind: 'build', t: plan, x: plan.position.x + sin(a) * 1.7, z: plan.position.z + cos(a) * 1.7, fx: plan.position.x, fz: plan.position.z }; u.think = 0; return; }
    const g = o.goal || u.slot, W = this.game.world, reach = o.type === 'hold' ? 9 : this.game.enemies.list.length ? 32 : 65; let best = null, bs = 0.05; const rate = (t, x, z, w) => { if (!(t.maxHp > 0) || !this.damaged(t)) return; const d = hypot(x - g.x, z - g.z); if (d > reach) return; let v = w * (0.3 + 1 - t.hp / t.maxHp) - d * 0.012 - (this.army.units.reduce((n, q) => n + (q !== u && q.work && q.work.t === t ? 1 : 0), 0)) * 0.12; if (S.order.target === t) v += 5; if (v > bs && !this.danger(x, z, 6)) { bs = v; best = t; } };
    for (const w of W.walls) rate(w, w.def.x - w.def.normal.x * 3, w.def.z - w.def.normal.z * 3, w.breached ? 2 : 1.2); rate(W.gate, 0, GATE.passageZ1 - 4, W.gate.breached ? 2.4 : 1.8); if (W.keep.alive) rate(W.keep, KEEP.x - KEEP.half - 2, KEEP.z, 1.5); for (const s of this.game.defense.structures) if (s.alive && s.kind === 'tower' && s.build >= 1) rate(s, s.position.x, s.position.z, 1.1); for (const b of this.list) if (b.done) rate(b, b.position.x, b.position.z, 0.8);
    if (best) { u.work = { kind: 'repair', t: best, ...this.spot(best, u) }; u.think = 0; return; }
    if (this.game.enemies.list.length && hypot(g.x, g.z - 32) < 14 && !W.gate.breached && !this.danger(0, 33, 5)) { const k = this.army.units.filter((q) => q.type === 'engineer').indexOf(u); u.work = { kind: 'prop', t: W.gate, x: ((k % 4) - 1.5) * 1.15, z: GATE.passageZ1 - 3.3 - (k >> 2) * 0.8, fx: ((k % 4) - 1.5) * 1.15, fz: GATE.passageZ1 }; u.think = 0; }
  }
  // where to stand, inside the walls on free ground; k spreads the men along the damage
  spot(t, u) {
    const P = this.game.paths, k = (this.army.units.indexOf(u) % 5) - 2, at = (x, z, fx, fz) => { const [a, b] = P.nearestFree(x, z); return { x: a, z: b, fx, fz }; }; if (t.def && t.kind === 'wall') { const d = t.def, c = cos(d.yaw), s = sin(d.yaw), o = d.thickness / 2 + 1.1, x = d.x + k * 1.05 * c, z = d.z - k * 1.05 * s; return at(x - d.normal.x * o, z - d.normal.z * o, x, z); }
    if (t.kind === 'gate') return { x: k * 1.05, z: GATE.passageZ1 - 3.4, fx: k * 1.05, fz: GATE.passageZ1 }; if (t.kind === 'keep') return at(KEEP.x - KEEP.half - 1.9, KEEP.z + k * 1.7, KEEP.x, KEEP.z + k * 1.7); const a = Math.atan2(u.position.x - t.position.x, u.position.z - t.position.z) + k * 0.4, r = (t.radius || 1) + 0.95; return at(t.position.x + sin(a) * r, t.position.z + cos(a) * r, t.position.x, t.position.z);
  }
  // one blow of the hammer
  hit(u) {
    const w = u.work; if (!w || !u.alive) return; const t = w.t, dx = w.fx - u.position.x, dz = w.fz - u.position.z, l = hypot(dx, dz) || 1; _p.set(u.position.x + (dx / l) * 1.0, u.position.y + 1.15, u.position.z + (dz / l) * 1.0); this.army.sound('hammer', _p, 0.45); this.army.puff('repairDust', _p, 0.5);
    if (w.kind === 'repair') { const got = this.game.damage.heal(t, u.repair * 1.02); u.mended = (u.mended || 0) + got; u.gain(got * 0.012); if (t.hp >= t.maxHp - 0.5) { u.work = null; } } else if (w.kind === 'build') { t.built = min(1, t.built + (u.repair / 9) / (BUILD * 3) * 1.02); if (t.built >= 1) this.finish(t); }
  }
  // ---- barricades ----
  why(s) { if (!s || s.cls !== 'engineer') return 'Only engineers build barricades.'; if (this.list.length >= MAX) return `${MAX} barricades stand already.`; if (!this.game.economy.canAfford(COST)) return `A barricade costs ${COST} gold. You are ${this.game.economy.lacking(COST)} short.`; return ''; }
  allowed(x, z) { const P = this.game.paths; return P.walkable(x, z) && this.game.world.heightAt(x, z) > 2 && !this.list.some((b) => hypot(b.position.x - x, b.position.z - z) < 2.6) && !this.danger(x, z, 5); }
  plan(s, x, z, yaw) { if (this.why(s)) return this.game.economy.refuse(this.why(s)); if (!this.allowed(x, z)) return this.game.economy.refuse('No room for a barricade there.'); this.game.economy.spend(COST, 'army'); const b = this.make(x, z, yaw); b.crew = s; for (const u of s.units) u.work = null; if (hypot(s.order.goal.x - x, s.order.goal.z - z) > 24) s.set('defend', { kind: 'ground', x: x - sin(yaw) * 3, z: z - cos(yaw) * 3, y: this.game.world.heightAt(x, z), yaw }); else if (s.order.type !== 'hold') s.order.type = 'defend'; this.t = 0; return b; }
  make(x, z, yaw) {
    const W = this.game.world, self = this, b = { uid: nextId(), kind: 'ally', type: 'barricade', team: 'defender', name: 'Barricade', def: { name: 'Barricade', note: 'Sharpened stakes. Foes stop to hack it down and bleed on the points.' }, position: new THREE.Vector3(x, W.heightAt(x, z), z), velocity: new THREE.Vector3(), radius: 1.05, height: 1.4, mass: 60, armor: 0.25, hp: HP, maxHp: HP, alive: true, threat: 0.55, mob: 0, untouchable: true, yaw, built: 0, done: false, shake: 0, poke: 0, crew: null, aimPoint(o) { return o.set(b.position.x, b.position.y + 0.8, b.position.z); }, onStatus() {}, onPush() {}, onDamage() { b.shake = 1; }, onDeath() { self.game.fx.debris('wood', b.position, 12, { speed: 5, spread: 0.9, size: 0.2 }); self.army.sound('woodHit', b.position, 0.8, 0.7); self.remove(b); } };
    this.list.push(b); this.game.defenders.add(b); return b;
  }
  // ---- a siege that is closed and continued ----
  keep(at) { return this.list.map((b) => ({ x: r3(b.position.x), z: r3(b.position.z), yaw: r3(b.yaw), hp: r3(b.hp / b.maxHp), built: r3(b.built), done: b.done, crew: b.done ? -1 : at.indexOf(b.crew) })); }
  restore(list, squads) { for (const o of (list || []).slice(0, MAX)) { if (!Number.isFinite(o.x) || !Number.isFinite(o.z)) continue; const b = this.make(o.x, o.z, o.yaw || 0); b.hp = min(1, max(0.02, o.hp || 0)) * b.maxHp; b.built = o.done ? 1 : min(0.99, max(0, o.built || 0)); b.done = !!o.done; b.untouchable = !b.done; b.crew = squads[o.crew] || null; } }
  finish(b) { b.done = true; b.untouchable = false; b.built = 1; this.army.sound('build', b.position, 0.5); this.army.puff('buildDust', b.position, 1); for (const u of this.army.units) if (u.work && u.work.t === b) { u.work = null; u.gain(6); } }
  remove(b) { const i = this.list.indexOf(b); if (i >= 0) this.list.splice(i, 1); this.game.defenders.remove(b); }
  bite(b) { const c = cos(b.yaw), s = sin(b.yaw); for (const e of [...(this.game.enemies.queryRadius(b.position.x, b.position.z, 3, foes) || foes)]) { if (!e.alive || e.fly > 0 || Math.abs(e.position.y - b.position.y) > 2) continue; const dx = e.position.x - b.position.x, dz = e.position.z - b.position.z, lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) > 1.7 + e.radius || Math.abs(lz) > 1.1 + e.radius) continue; this.game.enemies.applyStatus(e, 'snag', { duration: 0.4, factor: e.big ? 0.75 : 0.45 }); if (this.game.time - (e.stakeT || -9) > 1.1) { e.stakeT = this.game.time; _p.set(e.position.x, e.position.y + 0.8, e.position.z); this.game.damage.applyDamage(e, 7 * this.game.mods.mul('trap.damage'), b, { type: 'pierce', point: _p }); if (b.alive && e.big) this.game.damage.applyDamage(b, 40, e, { type: 'blunt', point: _p }); if (!b.alive) return; } } }
  push(shove) { for (const b of this.list) if (b.built > 0.15) for (const u of this.army.units) shove(u, b, 0.8); }
  draw(dt) { const M = this.mesh, n = this.list.length; if (!M) return; if (!n) { if (M.visible) { M.visible = false; M.count = 0; } return; } M.count = n; M.visible = true; for (let i = 0; i < n; i++) { const b = this.list[i], g = 0.12 + 0.88 * b.built; b.shake = max(0, b.shake - dt * 4); const tilt = (1 - b.hp / b.maxHp) * 0.25 * ((b.uid % 2) * 2 - 1); _e.set(b.shake * 0.05 * sin(this.game.time * 60), b.yaw, tilt, 'YXZ'); _m.compose(_p.set(b.position.x, b.position.y - (1 - g) * 0.5, b.position.z), _q.setFromEuler(_e), _s.set(1, g, 1)); M.setMatrixAt(i, _m); } M.instanceMatrix.needsUpdate = true; }
  reset() { for (const b of this.list) b.alive = false; this.list.length = 0; this.prop = 0; this.t = 0; if (this.mesh) { this.mesh.count = 0; this.mesh.visible = false; } }
}
