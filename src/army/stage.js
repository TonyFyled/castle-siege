import * as THREE from 'three';
import { HUMAN_SCALE } from '@core/config.js';
import { Crowd } from '@core/crowd.js';
import { ARMOR_DEPTH_ALPHA } from '@enemies/armor.js';
import { Rig } from '@enemies/rig.js';
import { human, fall, fallTime, rise, sunk } from '@enemies/anim.js';
import { Ease, memory, forget, follow, strideFor } from '@core/body.js';
import { buildSkeleton } from '@enemies/soldiers.js';
import { makeMaterial, code, SPIRIT } from './livery.js';
import { buildFoot, buildYeoman, buildKnight } from './models.js';
import { buildHorse, gallop, horseFall, strideOf, SEAT } from './horse.js';
import { pose } from './clips.js';
// ============================================================================
// STAGE — the visible garrison: one Actor per body, five crowds, one draw call each (+1 for shadows). Units write x y z yaw, mode, clip and the stance weights
// into their actor; the stage turns the distance really travelled into steps, blends every change of action and evaluates far away men less often.
// ============================================================================
const TAU = Math.PI * 2, wrap = (d) => (d > Math.PI ? d - TAU * Math.ceil((d - Math.PI) / TAU) : d < -Math.PI ? d + TAU * Math.ceil((-d - Math.PI) / TAU) : d), sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), H = HUMAN_SCALE, FAR = -90;
const WORK = new THREE.Color(0.23, 0.155, 0.085), _work = new THREE.Color();
const LOOKS = {
  foot:     { build: buildFoot, cap: 58, scale: H }, yeoman: { build: buildYeoman, cap: 58, scale: H }, knight: { build: buildKnight, cap: 30, scale: H * 1.03 },
  horse:    { build: buildHorse, cap: 30, scale: H * 1.03, detail: 0.9, mud: 0.8 }, skeleton: { build: buildSkeleton, cap: 22, scale: H * 0.99, mud: 0.8 },
};
// what each class carries (bones of its crowd); everything else in the crowd's gear list is put away
const GEAR = { foot: ['wS', 'wP', 'sH', 'sT', 'hB', 'hK', 'plm', 'ban', 'cl1'], yeoman: ['shd', 'xb', 'ham', 'hH', 'hK', 'hF', 'mH', 'mM', 'qv', 'pv', 'pk', 'bc', 'apr', 'jk', 'br', 'plm', 'ban', 'cl1'], knight: ['wS', 'wL', 'shd', 'plm', 'crn', 'ban', 'cl1'], skeleton: [] };
export const KIT = {
  sword: { look: 'foot', style: 'sword', livery: 0, gear: ['wS', 'sH', 'hB'] }, spear: { look: 'foot', style: 'spear', livery: 1, gear: ['wP', 'sT', 'hK'] },
  archer: { look: 'yeoman', style: 'bow', livery: 0, gear: ['shd', 'hH', 'mH', 'qv', 'jk'] }, crossbow: { look: 'yeoman', style: 'xbow', livery: 1, gear: ['xb', 'hK', 'mM', 'pv', 'bc', 'br'] },
  engineer: { look: 'yeoman', style: 'tool', livery: 4, gear: ['ham', 'hF', 'pk', 'apr'] }, knight: { look: 'knight', style: 'sword', livery: 2, gear: ['wS', 'shd', 'plm', 'cl1'] },
  skeleton: { look: 'skeleton', style: 'blade', livery: 0, gear: [] }, spirit: { look: 'foot', style: 'sword', livery: 2, gear: ['wS', 'sH', 'hB', 'cl1', 'plm'] },
};
const _n = new THREE.Vector3(), _v = new THREE.Vector3(), _s = [0, 0, 0], LEGS = ['hips', 'thL', 'shL', 'ftL', 'toL', 'thR', 'shR', 'ftR', 'toR'];
const freshAnim = () => ({ phase: 0, v: 0, move: 0, time: 0, clip: null, ct: 0, guard: 0, wall: 0, brace: 0, kneel: 0, load: 0, lance: false, gx: 0, gz: 0, hx: 0, hz: -1, aim: 0, seed: 0, cx: 0, cz: 0, rear: 0, tw: 0, vr: 0, duck: 0, hands: undefined, wa: 0, lean: 0, dir: 0, turn: 0, mem: memory() });
class Actor {
  constructor() { this.a = freshAnim(); this.h = { a: freshAnim(), slot: -1, dead: false, t: 0, side: 1, hold: 0, x: 0, y: 0, z: 0, yaw: 0 }; this.hide = []; }
  init(look, slot, kit) {
    this.look = look; this.slot = slot; this.kit = kit; this.style = kit.style; this.scale = look.scale; this.x = this.y = this.z = this.yaw = this.lastYaw = 0; this.px = NaN; this.pz = 0; this.mode = 'move'; this.t = 0; this.kind = 'back'; this.key = ''; this.was = ''; this.hit = 0; this.frost = 0; this.burn = 0; this.char = 0; this.fade = 0; this.lift = 0; this.guard = 0; this.wall = 0; this.brace = 0; this.kneel = 0; this.load = 1; this.rearing = 0; this.ts = 1; this.tick = 0; this.dirty = true; this.steps = null; this.hidden = false; this.sink = 0; this.vx = this.vy = this.vz = 0; this.air = false; this.ground = null; this.mounted = false; this.ghost = false;
    const a = this.a, s = this.h; Object.assign(a, { phase: Math.random(), v: 0, move: 0, time: Math.random() * 60, clip: null, ct: 0, guard: 0, wall: 0, brace: 0, kneel: 0, load: 1, lance: false, gx: 0, gz: 0, hx: 0, hz: -1, aim: 0, seed: Math.random(), cx: 0, cz: 0, rear: 0, tw: 0 }); Object.assign(s.a, { phase: a.phase, v: 0, move: 0, time: a.time, guard: 0, gx: 0, gz: 0, seed: a.seed, cx: 0, rear: 0 }); a.dir = a.turn = a.vr = 0; forget(a.mem); if (look.ease) look.ease.clear(slot); this.pct = 0; s.slot = -1; s.dead = false; s.t = 0; this.hide.length = 0; return this;
  }
}
export class Stage {
  constructor(game) { this.game = game; this.R = null; this.actors = []; this.corpses = []; this.pool = []; this.frame = 0; this.evals = 0; this.cloth = new THREE.Color(0.30, 0.018, 0.022); }
  // heavy: models and wear maps. One crowd per step of the job
  *build() {
    const R = {}; for (const name in LOOKS) { const L = LOOKS[name], m = L.build(); yield; const crowd = new Crowd({ name: 'army_' + name, geometry: m.geometry, skeleton: m.skeleton, capacity: L.cap, depthAlpha: ARMOR_DEPTH_ALPHA, makeMaterial: makeMaterial('army', { detail: L.detail || 1, mud: L.mud ?? 0.55 }) });
      crowd.material.customProgramCacheKey = () => 'army_body'; crowd.mesh.customDepthMaterial.customProgramCacheKey = () => 'army_depth'; this.game.scene.add(crowd.mesh); const bn = crowd.bone; R[name] = { name, crowd, rig: name === 'horse' ? null : new Rig(m.skeleton), scale: L.scale, tris: m.tris, ease: name === 'horse' ? null : new Ease(crowd.nb, L.cap, LEGS.map((q) => bn[q])) }; yield; }
    this.R = R; const r = this.game.renderer; if (r.compileAsync) r.compileAsync(R.foot.crowd.mesh, this.game.camera, this.game.scene).catch(() => {});
  }
  _slot(name) { const L = this.R[name]; let s = L.crowd.alloc(); if (s < 0) { const c = this.corpses.find((q) => q.look === L || (name === 'horse' && q.h.slot >= 0)); if (!c) return -1; this.drop(c); s = L.crowd.alloc(); } return s; }
  spawn(cls) { const kit = KIT[cls], s = this._slot(kit.look); if (s < 0) return null; const A = (this.pool.pop() || new Actor()).init(this.R[kit.look], s, kit); A.ghost = cls === 'spirit'; this.actors.push(A); this.dress(A, 0, {}); return A; }
  // tier 0..3 (steel, gilding), extras: plume, cloak, banner, crown
  dress(A, tier, o) { const g = GEAR[A.look.name], B = A.look.crowd.bone, own = new Set(A.kit.gear); if (o.plume) own.add('plm'); if (o.cloak) own.add('cl1'); if (o.banner) own.add('ban'); if (o.crown) own.add('crn'); if (A.mounted && o.lance) { own.add('wL'); own.delete('wS'); own.delete('shd'); } A.a.lance = !!(A.mounted && o.lance); A.hide.length = 0; for (const n of g) if (!own.has(n)) A.hide.push(B[n]); A.tier = tier; this.dye(A); A.dirty = true; }
  dye(A) { const c = A.kit.livery === 4 ? _work.copy(this.cloth).lerp(WORK, 0.8) : this.cloth, k = 0.90 + 0.2 * A.a.seed, w = code(A.kit.livery, A.tier || 0, A.a.seed) + (A.ghost ? SPIRIT : 0); A.look.crowd.setTint(A.slot, c.r * k, c.g * k, c.b * k, w); if (A.h.slot >= 0) this.R.horse.crowd.setTint(A.h.slot, c.r * k, c.g * k, c.b * k, code(2, A.tier || 0, A.a.seed)); }
  mount(A) { if (A.h.slot >= 0) return true; const s = this._slot('horse'); if (s < 0) return false; A.h.slot = s; A.h.dead = false; A.mounted = true; A.style = 'ride'; A.h.a.phase = A.a.phase; this.dye(A); return true; }
  unmount(A) { if (A.h.slot >= 0) { this.R.horse.crowd.free(A.h.slot); A.h.slot = -1; } A.mounted = false; A.style = A.kit.style; }
  drop(A) { const i = this.actors.indexOf(A); if (i < 0) return; this.actors.splice(i, 1); const j = this.corpses.indexOf(A); if (j >= 0) this.corpses.splice(j, 1); if (A.h.slot >= 0) { this.R.horse.crowd.free(A.h.slot); A.h.slot = -1; } A.look.crowd.free(A.slot); this.pool.push(A); }
  // the body stays behind for a while, then turns to dust. o = {kind, vx, vy, vz, hold, char}
  corpse(A, o = {}) { if (A.h.slot >= 0) { const h = A.h; h.dead = true; h.t = 0; h.side = Math.random() < 0.5 ? 1 : -1; h.x = A.x; h.y = A.y; h.z = A.z; h.yaw = A.yaw; const s = Math.sin(A.yaw), c = Math.cos(A.yaw); o.vx = (o.vx || 0) + c * h.side * -2.2 + s * 1.5; o.vz = (o.vz || 0) - s * h.side * -2.2 + c * 1.5; o.vy = 2.2; A.y += 0.7; A.mounted = false; A.style = 'sword'; } A.mode = 'fall'; A.t = 0; A.kind = o.vy > 2.5 && o.kind !== 'side' ? 'blast' : o.kind || 'back'; A.dur = o.dur || fallTime(A.kind, A.a.seed); A.hold = o.hold ?? 7 + Math.random() * 4; A.fadeT = o.fadeT || 1.8; A.vx = o.vx || 0; A.vy = o.vy || 0; A.vz = o.vz || 0; A.air = A.vy !== 0; if (o.char) A.char = o.char; this.corpses.push(A); }
  reset() { while (this.actors.length) this.drop(this.actors[this.actors.length - 1]); this.corpses.length = 0; if (this.R) for (const k in this.R) { this.R[k].crowd.freeAll(); this.R[k].crowd.commit(); } }
  update(dt) {
    if (!this.R) return; this.frame++; this.evals = 0; const cam = this.game.camera.position, P = this.game.paths;
    for (let i = this.corpses.length - 1; i >= 0; i--) { const A = this.corpses[i]; A.t += dt; const e = A.t - A.dur - A.hold; if (e > 0) { A.fade = e / A.fadeT; if (A.fade >= 1) { this.drop(A); continue; } }
      if (A.vx || A.vz || A.air) { A.x += A.vx * dt; A.z += A.vz * dt; const g = P.surfaceAt(A.x, A.z, A.y + 0.3), f = Math.max(0, 1 - dt * (A.air ? 0.4 : 5)); A.vx *= f; A.vz *= f; if (A.air || A.y > g + 0.4) { A.air = true; A.vy -= 16 * dt; A.y += A.vy * dt; if (A.y <= g) { A.y = g; A.air = false; A.vy = 0; } } else A.y = Math.max(g, A.y - 6 * dt); if (Math.abs(A.vx) + Math.abs(A.vz) < 0.05 && !A.air) A.vx = A.vz = 0; } }
    for (let i = 0; i < this.actors.length; i++) this.draw(this.actors[i], dt, cam); for (const k in this.R) this.R[k].crowd.commit();
  }
  draw(A, dt, cam) {
    const c = A.look.crowd, a = A.a, far = (A.x - cam.x) ** 2 + (A.y - cam.y) ** 2 + (A.z - cam.z) ** 2, rate = far > 21000 ? 3 : far > 6400 ? 2 : 1; A.tick += dt; A.hit = Math.max(0, A.hit - dt * 5); const fade = A.hidden ? 1 : A.fade;
    if (rate > 1 && (this.frame + A.slot) % rate && !A.dirty) { c.setFx(A.slot, A.hit, A.frost, Math.max(A.burn, A.char), fade); if (A.h.slot >= 0) this.R.horse.crowd.setFx(A.h.slot, A.hit, A.frost, A.burn, fade); return; }
    const h = A.tick; A.tick = 0; A.dirty = false; this.evals++; const S = A.scale, ride = A.h.slot >= 0 && !A.h.dead; if (Number.isNaN(A.px)) { A.px = A.x; A.pz = A.z; A.lastYaw = A.yaw; }
    const sy = Math.sin(A.yaw), cy = Math.cos(A.yaw); A.px = A.x; A.pz = A.z; a.time += h * A.ts;
    if (h > 0) { const g = Math.min(1, h * 6); a.guard += (A.guard - a.guard) * g; a.wall += (A.wall - a.wall) * g; a.brace += (A.brace - a.brace) * g; a.kneel += (A.kneel - a.kneel) * g; a.load = A.load; }
    const before = a.phase; follow(a, A.x, A.z, A.yaw, h, S, 1, ride ? 12 : 6, ride || A.mode !== 'move', ride ? strideOf : strideFor); if (A.steps && a.move > 0.4) for (const f of [0, 0.5]) if (Math.floor(a.phase - f - 0.04) !== Math.floor(before - f - 0.04)) A.steps(f > 0);
    if (A.lift > 0.3) { a.gx *= 0.8; a.gz *= 0.8; } else { this.game.world.normalAt(A.x, A.z, _n); const gx = -_n.x / _n.y, gz = -_n.z / _n.y, q = Math.min(1, h * 8); a.gx += (gx * cy - gz * sy - a.gx) * q; a.gz += (gx * sy + gz * cy - a.gz) * q; }
    if (A.h.slot >= 0) this.horse(A, h, fade);
    const rig = A.look.rig, P = c.pose, key = A.mode === 'move' ? (ride ? 'r' : '') + (a.clip || '-') + A.style : A.mode + A.kind, n = c.nb * 6; let y = A.y - A.sink, pitch = 0, roll = 0;
    let turn = 0, all = false; if (key !== A.key || (a.clip && a.ct < A.pct - 0.2)) { if (A.key) { all = A.mode !== A.was || ride !== A.rode; turn = A.mode === 'fall' ? 16 : a.clip === 'stagger' || a.clip === 'block' ? 24 : 13; if (!all) a.mem.cut = true; } if (a.clip) a.vr = Math.floor(Math.random() * 6); A.key = key; A.was = A.mode; A.rode = ride; } A.pct = a.ct;
    if (A.mode === 'fall') { const t = Math.min(1, A.t / A.dur), k = sat((t - 0.35) / 0.4); fall(rig, P, A.kind, t, 1, a.seed); pitch = -Math.atan(a.gz) * k; roll = Math.atan(a.gx) * k; if (A.air) y += 0.3; } else if (A.mode === 'rise') { rise(rig, P, a, Math.min(1, A.t)); y -= sunk(A.t) * S; } else if (A.style === 'blade') human(rig, P, a, 'blade'); else pose(rig, P, a, A.style);
    A.look.ease.run(A.slot, P, h, turn > 0, turn || 14, all); for (let i = 0; i < A.hide.length; i++) P[A.hide[i] * 6 + 4] = FAR;
    if (ride) { const HC = this.R.horse.crowd; HC.socket(A.h.slot, HC.bone.body, _v, SEAT); c.setRoot(A.slot, _v.x, _v.y - 0.96 * S, _v.z, A.yaw, S, 0, 0); } else c.setRoot(A.slot, A.x, y, A.z, A.yaw, S, pitch, roll);
    c.writePose(A.slot); c.setFx(A.slot, A.hit, A.frost, Math.max(A.burn, A.char), fade);
  }
  horse(A, h, fade) {
    const C = this.R.horse.crowd, s = A.h, a = s.a, m = A.a, S = this.R.horse.scale; if (s.dead) { s.t += h; const t = Math.min(1, s.t / 1.5); horseFall(C.pose, C.bone, t, s.side); const q = sat((t - 0.4) / 0.4); C.setRoot(s.slot, s.x, s.y - 0.02, s.z, s.yaw, S, -Math.atan(m.gz) * q * 0, 0); C.writePose(s.slot); C.setFx(s.slot, 0, A.frost, A.char, fade); return; }
    a.phase = m.phase; a.mem = m.mem; a.v = m.v; a.move = m.move; a.time = m.time; a.guard = m.guard; a.gx = m.gx; a.gz = m.gz; a.cx = m.cx; a.rear += (A.rearing - a.rear) * Math.min(1, h * 5); gallop(C.pose, C.bone, a, h); C.setRoot(s.slot, A.x, A.y, A.z, A.yaw, S, 0, 0); C.writePose(s.slot); C.setFx(s.slot, A.hit, A.frost, A.burn, fade);
  }
  // world position of a point given in a bone's rest frame; false before the first pose was written
  socket(A, bone, out, x = 0, y = 0, z = 0) { if (Number.isNaN(A.px)) return false; const b = A.look.crowd.bone[bone]; if (b === undefined) return false; _s[0] = x; _s[1] = y; _s[2] = z; A.look.crowd.socket(A.slot, b, out, _s); return out.x !== 0 || out.z !== 0; }
}
