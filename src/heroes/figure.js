import * as THREE from 'three';
import { Crowd } from '@core/crowd.js';
import { ARMOR_DEPTH_ALPHA } from '@enemies/armor.js';
import { createHeroMaterial } from './material.js';
import { HeroRig, N, V, sample, mix, sat, ss, wrap, TAU } from './rigging.js';
import { memory, forget, follow } from '@core/body.js';
import { STYLES, CLIPS, MAP } from './clips.js';
// ============================================================================
// FIGURE — one hero on stage: model, pose, cloth and gaze. It knows nothing about the fight: whoever owns it sets position, facing and
// speed, starts clips and reads sockets. Gameplay advances clip time in fixed steps (tick), drawing happens once per frame (draw).
// ============================================================================
const { sin, cos, min, max, abs, exp, PI } = Math, _v = new THREE.Vector3();
export class Figure {
  constructor(game, id, mod, gear) {
    this.game = game; this.id = id; this.mod = mod; this.look = mod.LOOK; this.style = STYLES[mod.LOOK.style]; this.clips = CLIPS[mod.LOOK.style]; this.gearKey = ''; this.crowd = null; this.visible = false;
    this.pos = new THREE.Vector3(); this.yaw = 0; this.speed = 0; this.moveX = 0; this.moveZ = 1; this.guard = 0; this.hit = 0; this.frost = 0; this.burn = 0; this.fade = 0; this.time = Math.random() * 20;
    this.A = { mem: memory(), phase: 0, v: 0, move: 0, go: 0, root: 0, dir: 0, turn: 0, cx: 0, gx: 0, gz: 0, seed: 0.37, kneel: 0, gait: mod.LOOK.gait || 'man', dx: 0, dz: 1, gnd: [0, 0], slope: 0, bank: 0, blink: 0, eyeP: 0, eyeY: 0, chain: new Float64Array(8), plait: new Float64Array(6), aim: 0, twang: 0, time: 0, power: 0, heavy: mod.LOOK.heavy ?? 1, shield: !!mod.LOOK.shield };
    this.Q = new Float64Array(N); this.base = new Float64Array(N); this.tmp = new Float64Array(16); this.was = new Float64Array(N); this.qv = new Float64Array(N); this.x0 = new Float64Array(N); this.v0 = new Float64Array(N); this.cutK = 0; this.easeT = 9; this.easeK = 20;
    this.clip = null; this.ct = 0; this.rate = 1; this.cname = null; this.vel = new Float64Array(8 + 6); this.last = { x: NaN, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 }; this.blinkT = 2; this.gazeT = 1; this.gazeX = 0; this.gazeY = 0; this.shoes = null; this.build(gear);
  }
  build(gear) {
    const key = JSON.stringify(['weapon', 'armour', 'accessory', 'relic'].map((k) => (gear && gear[k] ? [gear[k].shape, gear[k].color, gear[k].glow] : 0))); if (key === this.gearKey) return false; this.gearKey = key; const m = this.mod.build(gear || {}); this.tris = m.tris;
    if (!this.crowd) {
      this.crowd = new Crowd({ name: 'hero-' + this.id, geometry: m.geometry, skeleton: m.skeleton, capacity: 1, makeMaterial: (l) => (this.mat = createHeroMaterial(l, this.id, this.look)), depthAlpha: ARMOR_DEPTH_ALPHA }); this.u = this.mat.userData.hero; this.slot = this.crowd.alloc(); this.rig = new HeroRig(m.skeleton); this.crowd.setTint(0, 1, 1, 1, 0.37); this.crowd.geometry.instanceCount = 1; this.game.scene.add(this.crowd.mesh); this.crowd.mesh.visible = false;
    } else { const g = new THREE.InstancedBufferGeometry(); g.index = m.geometry.index; for (const k in m.geometry.attributes) g.setAttribute(k, m.geometry.attributes[k]); g.instanceCount = 1; const old = this.crowd.geometry; this.crowd.geometry = g; this.crowd.mesh.geometry = g; old.dispose(); }
    const w = gear && gear.weapon; this.u.uHGlow.value.set(w && w.glow !== null && w.glow !== undefined ? w.glow : this.look.aura); this.u.uHGlowK.value = w && w.glow !== null && w.glow !== undefined ? 1 : (this.look.baseGlow ?? 0); return true;
  }
  show(on) { this.visible = on; if (this.crowd) this.crowd.mesh.visible = on; if (!on) this.last.x = NaN; }
  place(x, y, z, yaw) { this.pos.set(x, y, z); this.yaw = yaw; this.last.x = NaN; forget(this.A.mem); this.A.v = this.A.move = this.A.go = 0; this.speed = 0; }
  // ---- clips
  has(name) { return !!this.clips[name]; }
  play(name, { rate = 1, blend } = {}) { const c = this.clips[name]; if (!c) return null; this.cutK = blend ?? c.blend ?? 0.09; this.clip = c; this.cname = name; this.ct = 0; this.rate = rate; return c; }
  stop(blend = 0.18) { if (!this.clip) return; this.cutK = blend; this.clip = null; this.cname = null; }
  tick(h) { if (this.clip) { this.ct += h * this.rate; if (this.ct >= this.clip.dur && !this.clip.hold) { this.clip = null; this.cname = null; } } }
  get left() { return this.clip ? (this.clip.dur - this.ct) / this.rate : 0; }
  // ---- drawing
  draw(dt, free = false) { // free: on the hero page and in films there is no ground to sample but the stage floor
    if (!this.visible) return; const A = this.A, L = this.last, S = this.look.scale, p = this.pos, h = min(dt, 0.05); this.time += h; A.time = this.time;
    if (Number.isNaN(L.x)) { L.x = p.x; L.y = p.y; L.z = p.z; L.yaw = this.yaw; L.vx = L.vz = 0; forget(A.mem); A.chain.fill(0); this.vel.fill(0); }
    const sy = sin(this.yaw), cy = cos(this.yaw), dx = p.x - L.x, dz = p.z - L.z, far = Math.hypot(dx, dz), tele = far > 3;
    if (h > 0) {
      const vx = tele ? 0 : dx / h, vz = tele ? 0 : dz / h, sp = Math.hypot(vx, vz), k = 1 - exp(-h * 14), was = A.v, before = A.phase; if (tele) forget(A.mem); A.root += ((this.clip && this.clip.root ? 1 : 0) - A.root) * (1 - exp(-h * 12)); A.move = A.go; follow(A, p.x, p.z, this.yaw, h, S, 1, 9, this.Q[V.FREE] > 0.5 || !!(this.Q[V.SPIN] && this.clip && this.clip.tr.S)); A.go = A.move; A.move *= 1 - A.root;
      if (sp > 0.3) { const lx = (vx * cy - vz * sy) / sp, lz = (vx * sy + vz * cy) / sp, q = 1 - exp(-h * 12); A.dx += (lx - A.dx) * q; A.dz += (lz - A.dz) * q; const n = Math.hypot(A.dx, A.dz) || 1; A.dx /= n; A.dz /= n; } else { A.dx *= 1 - k * 0.3; A.dz = Math.sign(A.dz || 1) * Math.sqrt(max(0, 1 - A.dx * A.dx)); }
      if (this.shoes && A.move > 0.5) for (const f of [0, 0.5]) if (Math.floor(A.phase - f - 0.03) !== Math.floor(before - f - 0.03)) this.shoes(f ? 1 : 0, A.v);
      const yr = wrap(this.yaw - L.yaw) / h; A.bank += (max(-0.22, min(0.22, -yr * 0.045 * A.v * 0.3)) * A.move - A.bank) * (1 - exp(-h * 7)); this.accel = (A.v - was) / h; L.x = p.x; L.y = p.y; L.z = p.z; L.yaw = this.yaw; L.vx = vx; L.vz = vz; this.yawRate = yr;
    }
    this.compose(h); this.ground(h, S, sy, cy, free); this.cloth(h); this.gaze(h); A.twang *= exp(-h * 9); if (A.twangT > 0) { A.twangT -= h; A.twang = sin(A.twangT * 170) * 0.05 * sat(A.twangT * 4); }
    const c = this.crowd, Q = this.Q; this.rig.solve(c.pose, Q, A); this.hit = max(0, this.hit - dt * 5);
    // a roll turns the body about its middle, not about the soles
    const r = Q[V.ROLL], hub = 0.62 * S, ox = -sin(r) * hub, oy = hub - cos(r) * hub, yw = this.yaw + Q[V.SPIN], sY = sin(yw), cY = cos(yw); c.setRoot(0, p.x + sY * ox, p.y + oy + Q[V.LIFT] * S, p.z + cY * ox, yw, S, r, 0); c.writePose(0); c.setFx(0, this.hit, this.frost, this.burn, this.fade); c.tex.needsUpdate = true; c.mesh.visible = this.fade < 0.985;
  }
  compose(h) {
    const A = this.A, B = this.base, Q = this.Q; this.style.base(B, A, this); if (this.clip) {
      const c = this.clip, t = min(this.ct, c.dur), w = c.hold ? 1 : 1 - ss(c.dur - (c.out ?? 0.22), c.dur, t), T = this.tmp; for (const k in c.tr) { const map = MAP[k], tr = c.tr[k]; sample(tr, t, T); for (let i = 0; i < map.length; i++) B[map[i]] = mix(B[map[i]], T[i], w); }
      if (c.tr.F) B[V.FREE] = w; if (c.fight) B[V.FIGHT] = mix(B[V.FIGHT], c.fight, w); if (c.tr.S) B[V.SPIN] = (() => { sample(c.tr.S, t, T); return T[0]; })();
      if (c.live) c.live(B, t, A, w, this);
    }
    // a new clip takes over the movement of the old one: what is left of it dies away like a damped spring. Switches and weights only fade
    const W = this.was, U = this.qv, X = this.x0, Y = this.v0; if (this.cutK) { const k = (this.easeK = min(30, max(9, 2.4 / this.cutK))); this.cutK = 0; this.easeT = 0; for (let i = 0; i < N; i++) { const a = i === V.SPIN || i === V.ROLL, d = a ? wrap(Q[i] - B[i]) : Q[i] - B[i], lim = i < 34 ? min(6, 0.6 * k * (abs(d) + 0.08)) : 0; X[i] = d; Y[i] = max(-lim, min(lim, U[i])); } }
    if (this.easeT < 2) { const t = (this.easeT += h), k = this.easeK, e = exp(-k * t); if (k * t > 9) this.easeT = 9; for (let i = 0; i < N; i++) Q[i] = B[i] + (X[i] + (Y[i] + k * X[i]) * t) * e; } else Q.set(B); if (h > 0) for (let i = 0; i < N; i++) { U[i] = (Q[i] - W[i]) / h; W[i] = Q[i]; }
  }
  // the height of the ground under each foot, and the slope between them
  ground(h, S, sy, cy, free) {
    const A = this.A, F = this.rig.F, P = this.pos, W = this.game.world, paths = this.game.paths; let slope = 0;
    for (let s = 0; s < 2; s++) { const f = F[s], wx = P.x + (f.x * cy + f.z * sy) * S, wz = P.z + (-f.x * sy + f.z * cy) * S, gy = free ? P.y : paths && paths.ready ? paths.surfaceAt(wx, wz, P.y + 0.4) : W.heightAt(wx, wz), dy = max(-0.32, min(0.32, (gy - P.y) / S)); A.gnd[s] += (dy - A.gnd[s]) * (1 - exp(-h * 16)); slope += dy * (f.z - F[1 - s].z); }
    const sp = abs(F[0].z - F[1].z); A.slope += ((sp > 0.12 ? max(-0.5, min(0.5, slope / (sp * sp))) : 0) - A.slope) * (1 - exp(-h * 10));
  }
  cloth(h) {
    const A = this.A, K = A.chain, w = this.vel, Q = this.Q, pit = Q[V.SP] + Q[V.HRX] + A.move * 0.06 * A.v, wind = this.game.shared.uWind.value.z, t = this.time, run = A.v * A.move, spin = this.clip && this.clip.tr.S && h > 0 ? min(1, abs(Q[V.SPIN] - (this.lastSpin ?? 0)) / h / 9) : 0, bounce = A.move * sin(2 * TAU * A.phase + 1.1);
    this.lastSpin = Q[V.SPIN]; const fall = max(-0.5, min(1.2, -(this.vy || 0) * 0.09)), drive = [0.05 + 0.055 * run + 0.02 * wind, 0.03 + 0.085 * run + 0.03 * wind, 0.02 + 0.075 * run + 0.03 * wind, 0.02 + 0.05 * run + 0.03 * wind];
    const lie = ss(0.5, 1.1, -pit), floor = Math.asin(min(1, max(0, 0.86 + Q[V.HY] + Q[V.LIFT] + 0.40 * cos(pit)) / 1.15)) - PI / 2 - pit; // on his back the cape stays above the ground
    for (let i = 0; i < 4; i++) drive[i] *= 1 - lie;
    for (let n = max(1, Math.ceil(h / 0.012)), j = 0; j < n && h > 0; j++) { const d = h / n; let up = -pit * 0.85; if (pit < -0.15) up = min(up, floor); for (let i = 0; i < 4; i++) {
      const flow = drive[i] + 0.05 * bounce * (0.4 + i * 0.3) * run * 0.4 + 0.03 * sin(t * (1.3 + i * 0.5) + i * 1.7) * (0.5 + wind * 0.4) + fall * 0.35 + spin * 0.38 + (i === 0 ? up : 0) - (this.accel || 0) * -0.004, k = 46 - i * 8, c = 7.5 - i * 0.9; w[i] += ((flow - K[i]) * k - w[i] * c) * d; K[i] += w[i] * d; if (i === 0 && lie > 0.2 && K[0] > floor) { K[0] = floor; w[0] = 0; } const lo = i === 0 ? min(-0.03, floor) : -0.10; if (K[i] < lo) { K[i] = lo; w[i] *= -0.2; } if (K[i] > 1.15) { K[i] = 1.15; w[i] = 0; }
      const lat = max(-0.35, min(0.35, -(this.yawRate || 0) * 0.030 + -A.dx * run * 0.045)) * (0.5 + i * 0.25) + 0.022 * sin(t * (0.9 + i * 0.35) + i * 2.1) * (0.4 + wind); w[4 + i] += ((lat - K[4 + i]) * k * 0.8 - w[4 + i] * c * 0.9) * d; K[4 + i] = max(-0.6, min(0.6, K[4 + i] + w[4 + i] * d)); } }
    const T = A.plait; for (let i = 0; i < 3; i++) { const goal = 0.04 + 0.05 * run * (1 + i * 0.4) + 0.03 * bounce * run * 0.5 + 0.02 * sin(t * 1.7 + i) * wind - Q[V.LP] * (i ? 0.1 : 0.7), q = 1 - exp(-h * (9 - i * 2)); T[i] += (max(-0.25, goal) - T[i]) * q; T[3 + i] += (max(-0.5, min(0.5, -(this.yawRate || 0) * 0.05)) + 0.03 * sin(t * 1.3 + i) - T[3 + i]) * q; }
  }
  gaze(h) { const A = this.A; this.blinkT -= h; if (this.blinkT < 0) this.blinkT = 1.6 + Math.random() * 3.6; A.blink = this.blinkT < 0.13 ? sin((this.blinkT / 0.13) * PI) : 0; this.gazeT -= h; if (this.gazeT < 0) { this.gazeT = 0.5 + Math.random() * 1.9; this.gazeX = (Math.random() - 0.5) * 0.42; this.gazeY = (Math.random() - 0.5) * 0.16; } const k = 1 - exp(-h * 26); A.eyeY += (this.gazeX * (1 - this.guard * 0.8) - A.eyeY) * k; A.eyeP += (this.gazeY - A.eyeP) * k; }
  socket(bone, out, x = 0, y = 0, z = 0) { _o[0] = x; _o[1] = y; _o[2] = z; return this.crowd.socket(0, this.crowd.bone[bone], out, _o); }
  get head() { return this.socket('head', _v, 0, 0.12, 0.02); }
}
const _o = [0, 0, 0];
