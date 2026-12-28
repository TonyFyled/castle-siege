import * as THREE from 'three';
import { human, climb, fall, rise, ogre, strideFor, CLIMB_CYCLE } from './anim.js';
import { RAM_PIVOT, RAM_WHEEL, CAT_WHEEL } from './engines.js';
import { LEAN } from './ladders.js';
import { createContact } from './contact.js';
// ============================================================================
// STAGE — everything visible: one Actor per body (soldier, engine, crewman, corpse). Reads game state, writes crowd poses.
// Animation runs on simulation time, is driven by the distance the body really travelled and is evaluated less often far away.
// ============================================================================
const TAU = Math.PI * 2, wrap = (d) => (d > Math.PI ? d - TAU * Math.ceil((d - Math.PI) / TAU) : d < -Math.PI ? d + TAU * Math.ceil((-d - Math.PI) / TAU) : d), sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const _n = new THREE.Vector3();
export class Actor {
  constructor() { this.a = { phase: 0, v: 0, move: 0, time: 0, clip: null, ct: 0, vr: 0, guard: 0, gx: 0, gz: 0, hx: 0, hz: -1, aim: 0.2, seed: 0, cx: 0, cz: 0, duck: 0, hands: undefined, wa: 0, lean: LEAN }; this.init(null, -1); }
  init(look, slot) {
    this.look = look; this.slot = slot; this.scale = look ? look.scale : 1; this.x = this.y = this.z = this.yaw = this.pitch = this.roll = 0; this.px = NaN; this.pz = 0; this.py = 0; this.mode = 'move'; this.t = 0; this.kind = 'back'; this.blend = 1; this.blendT = 0.16; this.key = ''; this.hit = 0; this.frost = 0; this.burn = 0; this.fade = 0; this.char = 0; this.sink = 0; this.dist = 0; this.tick = 0; this.ts = 1; this.guard = 0; this.steps = null; this.lift = 0; this.lastYaw = 0; this.wheel = 0; this.swing = 0; this.arm = 0.12; this.rock = true; this.winch = 0; this.dirty = true;
    const a = this.a; a.phase = Math.random(); a.v = 0; a.move = 0; a.time = Math.random() * 60; a.clip = null; a.ct = 0; a.guard = 0; a.gx = a.gz = a.hx = 0; a.hz = -1; a.seed = Math.random(); a.cx = a.cz = 0; a.duck = 0; a.hands = undefined; a.wa = 0; a.aim = 0.2; return this;
  }
}
export class Stage {
  constructor(game, roster) {
    this.game = game; this.roster = roster; this.actors = []; this.pool = []; this.corpses = []; this.frame = 0; this.evals = 0; this.contact = createContact(game);
    for (const k in roster) this.adopt(k);
  }
  // pose memory for cross-fades; called again for looks that arrive after boot
  adopt(name) { const L = this.roster[name], n = L.crowd.nb * 6 * L.crowd.capacity; L.last = new Float32Array(n); L.from = new Float32Array(n); return L; }
  // null when the crowd is full (the oldest corpse of that look makes room first)
  spawn(name) { const look = this.roster[name]; let s = look.crowd.alloc(); if (s < 0) { const i = this.corpses.findIndex((c) => c.look === look); if (i < 0) return null; this.drop(this.corpses[i]); s = look.crowd.alloc(); if (s < 0) return null; } const a = (this.pool.pop() || new Actor()).init(look, s); this.actors.push(a); return a; }
  room(name) { const look = this.roster[name]; let n = 0; for (let i = 0; i < look.crowd.capacity; i++) if (!look.crowd.used[i]) n++; for (const c of this.corpses) if (c.look === look) n++; return n; }
  drop(a) { const i = this.actors.indexOf(a); if (i < 0) return; this.actors.splice(i, 1); const j = this.corpses.indexOf(a); if (j >= 0) this.corpses.splice(j, 1); a.look.crowd.free(a.slot); this.pool.push(a); }
  // the body stays behind: fall animation, rest, dissolve. o = { kind, vx, vy, vz, hold, dur, burn }
  corpse(a, o = {}) { a.mode = 'fall'; a.t = 0; a.kind = o.kind || 'back'; a.dur = o.dur || 1.25; a.hold = o.hold ?? 6 + Math.random() * 3; a.vx = o.vx || 0; a.vy = o.vy || 0; a.vz = o.vz || 0; a.fadeT = o.fadeT || 1.8; a.air = a.vy > 0; if (o.burn) a.burnGoal = 1; else a.burnGoal = a.burn; a.onLand = o.onLand || null; this.corpses.push(a); }
  reset() { this.contact.reset(); while (this.actors.length) this.drop(this.actors[this.actors.length - 1]); this.corpses.length = 0; for (const k in this.roster) { this.roster[k].crowd.freeAll(); this.roster[k].crowd.commit(); } }
  update(dt) {
    this.frame++; const cam = this.game.camera.position; this.evals = 0;
    for (let i = this.corpses.length - 1; i >= 0; i--) { const a = this.corpses[i]; a.t += dt; const e = a.t - a.dur - a.hold; if (a.burnGoal > a.burn) a.burn = Math.min(a.burnGoal, a.burn + dt * 0.8); if (e > 0) { a.fade = e / a.fadeT; if (a.fade >= 1) { this.drop(a); continue; } }
      if (a.vx || a.vz || a.air) { const w = this.game.world; a.x += a.vx * dt; a.z += a.vz * dt; const g = w.heightAt(a.x, a.z), f = Math.max(0, 1 - dt * (a.air ? 0.4 : 5)); a.vx *= f; a.vz *= f; if (a.air) { a.vy -= 14 * dt; a.y += a.vy * dt; if (a.y <= g) { a.y = g; a.air = false; } } else a.y = Math.max(g, a.y - 6 * dt); if (Math.abs(a.vx) + Math.abs(a.vz) < 0.05) a.vx = a.vz = 0; } }
    for (let i = 0; i < this.actors.length; i++) this.draw(this.actors[i], dt, cam);
    for (const k in this.roster) if (this.roster[k].name !== 'ladder') this.roster[k].crowd.commit(); this.contact.update(this.actors);
  }
  draw(A, dt, cam) {
    const c = A.look.crowd, a = A.a, far = (A.x - cam.x) ** 2 + (A.y - cam.y) ** 2 + (A.z - cam.z) ** 2, rate = far > 21000 ? 3 : far > 6400 ? 2 : 1; A.tick += dt; A.hit = Math.max(0, A.hit - dt * 5);
    if (rate > 1 && (this.frame + A.slot) % rate && !A.dirty) { c.setFx(A.slot, A.hit, A.frost, Math.max(A.burn, A.char), A.fade); return; }
    const h = A.tick; A.tick = 0; A.dirty = false; this.evals++; const S = A.scale, style = A.look.style;
    if (Number.isNaN(A.px)) { A.px = A.x; A.py = A.y; A.pz = A.z; A.lastYaw = A.yaw; }
    const dx = A.x - A.px, dz = A.z - A.pz, sy = Math.sin(A.yaw), cy = Math.cos(A.yaw), fw = dx * sy + dz * cy, sd = Math.abs(dx * cy - dz * sy), step = Math.abs(fw) + sd * 0.6, dy = A.y - A.py; A.px = A.x; A.py = A.y; A.pz = A.z; a.time += h * A.ts;
    if (style === 'engine') { if (A.look.engine) A.look.engine(this, A, h, fw); else this.engine(A, h, fw); return; }
    const l = A.look.l, own = A.look.pose;
    if (h > 0) { const v = Math.min(6, step / h) / (S * l); a.v += (v - a.v) * Math.min(1, h * 9); a.move += (sat((a.v * S * l - 0.10) / 0.45) - a.move) * Math.min(1, h * 9); a.guard += (A.guard - a.guard) * Math.min(1, h * 5); const w = wrap(A.yaw - A.lastYaw) / h; A.lastYaw = A.yaw; a.cx += (Math.max(-0.4, Math.min(0.4, -w * 0.08)) - a.cx) * Math.min(1, h * 5); }
    if (A.mode === 'climb') a.phase += dy / (CLIMB_CYCLE * S); else { const before = a.phase; a.phase += ((fw >= -0.001 ? 1 : -1) * step) / (strideFor(Math.max(0.25, a.v)) * S * l); if (A.steps) for (const f of [0, 0.5]) if (Math.floor(a.phase - f - 0.04) !== Math.floor(before - f - 0.04) && a.move > 0.4) A.steps(f > 0); a.phase = a.phase > 1e4 ? a.phase % 1 : a.phase; }
    // slope in the body's own frame
    if (A.mode === 'move' || A.mode === 'fall') { if (A.lift > 0.3) { a.gx *= 0.8; a.gz *= 0.8; } else { this.game.world.normalAt(A.x, A.z, _n); const gx = -_n.x / _n.y, gz = -_n.z / _n.y, q = Math.min(1, h * 8); a.gx += (gx * cy - gz * sy - a.gx) * q; a.gz += (gx * sy + gz * cy - a.gz) * q; } }
    const rig = A.look.rig, P = c.pose, key = A.mode === 'move' ? a.clip || '-' : A.mode + A.kind; let pitch = A.pitch, roll = A.roll, y = A.y, n = c.nb * 6, o = A.slot * n; const { last, from } = A.look;
    if (key !== A.key) { if (A.key) { for (let i = 0; i < n; i++) from[o + i] = last[o + i]; A.blend = 0; A.blendT = A.mode === 'fall' ? 0.12 : key === 'stagger' ? 0.07 : 0.17; } A.key = key; }
    if (A.mode === 'climb') climb(rig, P, a, style); else if (A.mode === 'fall') { const t = Math.min(1, A.t / A.dur), k = sat((t - 0.35) / 0.4); if (own && own.fall) own.fall(rig, P, a, A, t); else fall(rig, P, A.kind, t, l); if (style === 'ogre') P[rig.B.hips * 6 + 4] *= 0.80; pitch += -Math.atan(a.gz) * k; roll += Math.atan(a.gx) * k; if (A.air) y += 0.3; }
    else if (A.mode === 'rise') { rise(rig, P, a, A.t); y -= (1 - A.t) * (1 - A.t) * 2.0 * S; } else if (own) own.move(rig, P, a, A, h); else if (style === 'ogre') ogre(rig, P, a); else human(rig, P, a, style);
    if (A.blend < 1) { A.blend = Math.min(1, A.blend + h / A.blendT); const q = A.blend * A.blend * (3 - 2 * A.blend); for (let b = 0; b < n; b += 6) { for (let i = 0; i < 3; i++) { const f = from[o + b + i]; P[b + i] = f + wrap(P[b + i] - f) * q; } for (let i = 3; i < 6; i++) { const f = from[o + b + i]; P[b + i] = Math.abs(P[b + i] - f) > 5 ? P[b + i] : f + (P[b + i] - f) * q; } } }
    for (let i = 0; i < n; i++) last[o + i] = P[i];
    c.setRoot(A.slot, A.x, y, A.z, A.yaw, S, pitch, roll); c.writePose(A.slot); c.setFx(A.slot, A.hit, A.frost, Math.max(A.burn, A.char), A.fade);
  }
  engine(A, h, fw) {
    const c = A.look.crowd, P = c.pose, B = c.bone, set = (b, i, v) => { P[b * 6 + i] = v; }; P.fill(0); A.wheel += fw / (A.look.name === 'ram' ? RAM_WHEEL : CAT_WHEEL);
    if (A.look.name === 'ram') { for (let i = 0; i < 3; i++) set(B['w' + i], 0, A.wheel); set(B.log, 4, RAM_PIVOT * (1 - Math.cos(A.swing))); set(B.log, 5, RAM_PIVOT * Math.sin(A.swing)); set(B.log, 0, A.swing * 0.05); }
    else { set(B.w0, 0, A.wheel); set(B.w1, 0, A.wheel); set(B.arm, 0, A.arm); set(B.winch, 0, A.winch); if (!A.rock) set(B.rock, 4, -80); }
    if (A.mode === 'fall') { const t = Math.min(1, A.t / A.dur); A.roll = 0.16 * t * (A.kind === 'side' ? -1 : 1); A.sink = 0.55 * t * t; if (A.look.name === 'catapult') set(B.arm, 0, A.arm + 0.5 * t); }
    else { this.game.world.normalAt(A.x, A.z, _n); const gx = -_n.x / _n.y, gz = -_n.z / _n.y, sy = Math.sin(A.yaw), cy = Math.cos(A.yaw), q = Math.min(1, h * 3); A.pitch += (-Math.atan(gx * sy + gz * cy) - A.pitch) * q; A.roll += (Math.atan(gx * cy - gz * sy) - A.roll) * q; }
    c.setRoot(A.slot, A.x, A.y - A.sink, A.z, A.yaw, A.scale, A.pitch, A.roll); c.writePose(A.slot); c.setFx(A.slot, A.hit, A.frost, Math.max(A.burn, A.char), A.fade);
  }
  // world position of a point in a bone's rest frame; false before the first pose was written
  socket(A, bone, out, x = 0, y = 0, z = 0) { _s[0] = x; _s[1] = y; _s[2] = z; const b = A.look.crowd.bone[bone]; if (b === undefined || Number.isNaN(A.px)) return false; A.look.crowd.socket(A.slot, b, out, _s); return out.x !== 0 || out.z !== 0; }
}
const _s = [0, 0, 0];
