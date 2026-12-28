import * as THREE from 'three';
import { Crowd } from '@core/crowd.js';
import { ARMOR_DEPTH_ALPHA } from '@enemies/armor.js';
import { createHeroMaterial } from './material.js';
import { HeroRig, N, V, sample, mix, sat, ss, wrap, strideFor, TAU } from './rigging.js';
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
    this.A = { phase: 0, v: 0, move: 0, dx: 0, dz: 1, hipYaw: 0, feet: [0, 1].map(() => ({ x: 0, y: 0, z: 0, p: 0, yaw: 0 })), gnd: [0, 0], slope: 0, bank: 0, blink: 0, eyeP: 0, eyeY: 0, chain: new Float64Array(8), plait: new Float64Array(6), aim: 0, twang: 0, time: 0, power: 0, heavy: mod.LOOK.heavy ?? 1, shield: !!mod.LOOK.shield };
    this.Q = new Float64Array(N); this.from = new Float64Array(N); this.base = new Float64Array(N); this.tmp = new Float64Array(16); this.fade0 = 0; this.fadeT = 1; this.fadeD = 0.15;
    this.clip = null; this.ct = 0; this.rate = 1; this.cname = null; this.step = [0, 1].map((i) => ({ x: 0, z: 0, yaw: 0, t: 1, x0: 0, z0: 0, y0: 0, x1: 0, z1: 0, y1: 0, d: 0.2, ok: false, i })); this.vel = new Float64Array(8 + 6); this.last = { x: NaN, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 }; this.blinkT = 2; this.gazeT = 1; this.gazeX = 0; this.gazeY = 0; this.shoes = null; this.build(gear);
  }
  build(gear) {
    const key = JSON.stringify(['weapon', 'armour', 'accessory', 'relic'].map((k) => (gear && gear[k] ? [gear[k].shape, gear[k].color, gear[k].glow] : 0))); if (key === this.gearKey) return false; this.gearKey = key; const m = this.mod.build(gear || {}); this.tris = m.tris;
    if (!this.crowd) {
      this.crowd = new Crowd({ name: 'hero-' + this.id, geometry: m.geometry, skeleton: m.skeleton, capacity: 1, makeMaterial: (l) => (this.mat = createHeroMaterial(l, this.id, this.look)), depthAlpha: ARMOR_DEPTH_ALPHA }); this.u = this.mat.userData.hero; this.slot = this.crowd.alloc(); this.rig = new HeroRig(m.skeleton); this.crowd.setTint(0, 1, 1, 1, 0.37); this.crowd.geometry.instanceCount = 1; this.game.scene.add(this.crowd.mesh); this.crowd.mesh.visible = false;
    } else { const g = new THREE.InstancedBufferGeometry(); g.index = m.geometry.index; for (const k in m.geometry.attributes) g.setAttribute(k, m.geometry.attributes[k]); g.instanceCount = 1; const old = this.crowd.geometry; this.crowd.geometry = g; this.crowd.mesh.geometry = g; old.dispose(); }
    const w = gear && gear.weapon; this.u.uHGlow.value.set(w && w.glow !== null && w.glow !== undefined ? w.glow : this.look.aura); this.u.uHGlowK.value = w && w.glow !== null && w.glow !== undefined ? 1 : (this.look.baseGlow ?? 0); return true;
  }
  show(on) { this.visible = on; if (this.crowd) this.crowd.mesh.visible = on; if (!on) this.last.x = NaN; }
  place(x, y, z, yaw) { this.pos.set(x, y, z); this.yaw = yaw; this.last.x = NaN; for (const s of this.step) s.ok = false; this.A.v = this.A.move = 0; this.speed = 0; }
  // ---- clips
  has(name) { return !!this.clips[name]; }
  play(name, { rate = 1, blend } = {}) { const c = this.clips[name]; if (!c) return null; this.from.set(this.Q); this.from[V.SPIN] = wrap(this.Q[V.SPIN]); this.from[V.ROLL] = wrap(this.Q[V.ROLL]); this.fadeT = 0; this.fadeD = blend ?? c.blend ?? 0.09; this.clip = c; this.cname = name; this.ct = 0; this.rate = rate; return c; }
  stop(blend = 0.18) { if (!this.clip) return; this.from.set(this.Q); this.from[V.SPIN] = wrap(this.Q[V.SPIN]); this.from[V.ROLL] = wrap(this.Q[V.ROLL]); this.fadeT = 0; this.fadeD = blend; this.clip = null; this.cname = null; }
  tick(h) { if (this.clip) { this.ct += h * this.rate; if (this.ct >= this.clip.dur && !this.clip.hold) { this.clip = null; this.cname = null; } } }
  get left() { return this.clip ? (this.clip.dur - this.ct) / this.rate : 0; }
  // ---- drawing
  draw(dt, free = false) { // free: on the hero page and in films there is no ground to sample but the stage floor
    if (!this.visible) return; const A = this.A, L = this.last, S = this.look.scale, p = this.pos, h = min(dt, 0.05); this.time += h; A.time = this.time;
    if (Number.isNaN(L.x)) { L.x = p.x; L.y = p.y; L.z = p.z; L.yaw = this.yaw; L.vx = L.vz = 0; for (const s of this.step) s.ok = false; A.chain.fill(0); this.vel.fill(0); }
    const sy = sin(this.yaw), cy = cos(this.yaw), dx = p.x - L.x, dz = p.z - L.z, far = Math.hypot(dx, dz); if (far > 3) { for (const s of this.step) s.ok = false; } const tele = far > 3;
    if (h > 0) {
      const vx = tele ? 0 : dx / h, vz = tele ? 0 : dz / h, sp = Math.hypot(vx, vz), v = min(9, sp) / S, k = 1 - exp(-h * 14), was = A.v; A.v += (v - A.v) * k; A.move += (sat((A.v * S - 0.25) / 0.9) * (this.clip && this.clip.root ? 0 : 1) - A.move) * (1 - exp(-h * 12));
      if (sp > 0.3) { const lx = (vx * cy - vz * sy) / sp, lz = (vx * sy + vz * cy) / sp, q = 1 - exp(-h * 12); A.dx += (lx - A.dx) * q; A.dz += (lz - A.dz) * q; const n = Math.hypot(A.dx, A.dz) || 1; A.dx /= n; A.dz /= n; } else { A.dx *= 1 - k * 0.3; A.dz = Math.sign(A.dz || 1) * Math.sqrt(max(0, 1 - A.dx * A.dx)); }
      const side = Math.atan2(A.dx, abs(A.dz) + 1e-4) * (A.dz < 0 ? -1 : 1); A.hipYaw += (max(-0.7, min(0.7, side * 0.62)) - A.hipYaw) * (1 - exp(-h * 9)); const before = A.phase; A.phase += (tele ? 0 : far) / (strideFor(max(0.25, A.v)) * S);
      if (this.shoes && A.move > 0.5) for (const f of [0, 0.5]) if (Math.floor(A.phase - f - 0.03) !== Math.floor(before - f - 0.03)) this.shoes(f ? 1 : 0, A.v); if (A.phase > 1e4) A.phase %= 1;
      const yr = wrap(this.yaw - L.yaw) / h; A.bank += (max(-0.22, min(0.22, -yr * 0.045 * A.v * 0.3)) * A.move - A.bank) * (1 - exp(-h * 7)); this.accel = (A.v - was) / h; L.x = p.x; L.y = p.y; L.z = p.z; L.yaw = this.yaw; L.vx = vx; L.vz = vz; this.yawRate = yr;
    }
    this.compose(h); this.plant(h, S, sy, cy, free); this.cloth(h); this.gaze(h); A.twang *= exp(-h * 9); if (A.twangT > 0) { A.twangT -= h; A.twang = sin(A.twangT * 170) * 0.05 * sat(A.twangT * 4); }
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
    if (this.fadeT < 1) { this.fadeT = min(1, this.fadeT + h / max(0.01, this.fadeD)); const q = this.fadeT * this.fadeT * (3 - 2 * this.fadeT), F = this.from; for (let i = 0; i < N; i++) Q[i] = F[i] + (B[i] - F[i]) * q; } else Q.set(B);
  }
  // feet: planted in the world until the stance has moved away from them, then a step; on the move the gait takes over
  plant(h, S, sy, cy, free) {
    const A = this.A, Q = this.Q, w = this.rig.rig.L.hipX * 1.08 + Q[V.SW], fight = Q[V.FIGHT], P = this.pos, W = this.game.world, paths = this.game.paths; let busy = this.step[0].t < 1 || this.step[1].t < 1;
    const g0 = P.y; let slope = 0; if (Q[V.SPIN] && this.clip && this.clip.tr.S) { for (const s of this.step) s.ok = false; }
    for (const s of this.step) {
      const sg = s.i ? -1 : 1, tx = sg * (w + 0.045 * fight), tz = (s.i ? -0.19 : 0.17) * fight + (s.i ? -0.03 : 0.03), ty = (s.i ? -0.36 : 0.12) * (0.3 + 0.7 * fight) + (s.i ? 0.12 : 0.02), f = A.feet[s.i], gx = P.x + (tx * cy + tz * sy) * S, gz = P.z + (-tx * sy + tz * cy) * S;
      if (!s.ok || A.move > 0.55) { s.x = gx; s.z = gz; s.yaw = this.yaw + ty; s.t = 1; s.ok = true; }
      if (s.t >= 1) { const ex = gx - s.x, ez = gz - s.z, e = Math.hypot(ex, ez), ya = abs(wrap(this.yaw + ty - s.yaw)); if ((!busy && (e > 0.17 * S || ya > 0.5)) || e > 0.42 * S) { s.t = 0; s.x0 = s.x; s.z0 = s.z; s.y0 = s.yaw; s.d = e > 0.3 * S ? 0.15 : 0.23; busy = true; } }
      if (s.t < 1) { s.t = min(1, s.t + h / s.d); const q = ss(0, 1, s.t), lead = s.d * (1 - s.t) * 0.6; s.x = mix(s.x0, gx + this.last.vx * lead, q); s.z = mix(s.z0, gz + this.last.vz * lead, q); s.yaw = s.y0 + wrap(this.yaw + ty - s.y0) * q; f.y = sin(PI * s.t) * 0.085; f.p = 0.45 * sin(PI * s.t) * (1 - s.t); if (s.t >= 1 && this.shoes) this.shoes(s.i, 0.4); } else { f.y = 0; f.p = 0; }
      const lx = (s.x - P.x) / S, lz = (s.z - P.z) / S; f.x = lx * cy - lz * sy; f.z = lx * sy + lz * cy; f.yaw = wrap(s.yaw - this.yaw);
      const wx = P.x + (this.rig.F[s.i].x * cy + this.rig.F[s.i].z * sy) * S, wz = P.z + (-this.rig.F[s.i].x * sy + this.rig.F[s.i].z * cy) * S, gy = free ? g0 : (paths && paths.ready ? paths.surfaceAt(wx, wz, P.y + 0.4) : W.heightAt(wx, wz)), dy = max(-0.32, min(0.32, (gy - g0) / S)); A.gnd[s.i] += (dy - A.gnd[s.i]) * (1 - exp(-h * 16)); slope += dy * (this.rig.F[s.i].z - this.rig.F[1 - s.i].z);
    }
    const sp = abs(this.rig.F[0].z - this.rig.F[1].z); A.slope += ((sp > 0.12 ? max(-0.5, min(0.5, slope / (sp * sp))) : 0) - A.slope) * (1 - exp(-h * 10));
  }
  cloth(h) {
    const A = this.A, K = A.chain, w = this.vel, Q = this.Q, pit = Q[V.SP] + Q[V.HRX] + A.move * 0.06 * A.v, wind = this.game.shared.uWind.value.z, t = this.time, run = A.v * A.move, spin = this.clip && this.clip.tr.S && h > 0 ? min(1, abs(Q[V.SPIN] - (this.lastSpin ?? 0)) / h / 9) : 0, bounce = A.move * sin(2 * TAU * A.phase + 1.1);
    this.lastSpin = Q[V.SPIN]; const fall = max(-0.5, min(1.2, -(this.vy || 0) * 0.09)), drive = [0.05 + 0.055 * run + 0.02 * wind, 0.03 + 0.085 * run + 0.03 * wind, 0.02 + 0.075 * run + 0.03 * wind, 0.02 + 0.05 * run + 0.03 * wind];
    for (let n = max(1, Math.ceil(h / 0.012)), j = 0; j < n && h > 0; j++) { const d = h / n; let up = -pit * 0.85; for (let i = 0; i < 4; i++) {
      const flow = drive[i] + 0.05 * bounce * (0.4 + i * 0.3) * run * 0.4 + 0.03 * sin(t * (1.3 + i * 0.5) + i * 1.7) * (0.5 + wind * 0.4) + fall * 0.35 + spin * 0.38 + (i === 0 ? up : 0) - (this.accel || 0) * -0.004, k = 46 - i * 8, c = 7.5 - i * 0.9; w[i] += ((flow - K[i]) * k - w[i] * c) * d; K[i] += w[i] * d; const lo = i === 0 ? -0.03 : -0.10; if (K[i] < lo) { K[i] = lo; w[i] *= -0.2; } if (K[i] > 1.15) { K[i] = 1.15; w[i] = 0; }
      const lat = max(-0.35, min(0.35, -(this.yawRate || 0) * 0.030 + -A.dx * run * 0.045)) * (0.5 + i * 0.25) + 0.022 * sin(t * (0.9 + i * 0.35) + i * 2.1) * (0.4 + wind); w[4 + i] += ((lat - K[4 + i]) * k * 0.8 - w[4 + i] * c * 0.9) * d; K[4 + i] = max(-0.6, min(0.6, K[4 + i] + w[4 + i] * d)); } }
    const T = A.plait; for (let i = 0; i < 3; i++) { const goal = 0.04 + 0.05 * run * (1 + i * 0.4) + 0.03 * bounce * run * 0.5 + 0.02 * sin(t * 1.7 + i) * wind - Q[V.LP] * (i ? 0.1 : 0.7), q = 1 - exp(-h * (9 - i * 2)); T[i] += (max(-0.25, goal) - T[i]) * q; T[3 + i] += (max(-0.5, min(0.5, -(this.yawRate || 0) * 0.05)) + 0.03 * sin(t * 1.3 + i) - T[3 + i]) * q; }
  }
  gaze(h) { const A = this.A; this.blinkT -= h; if (this.blinkT < 0) this.blinkT = 1.6 + Math.random() * 3.6; A.blink = this.blinkT < 0.13 ? sin((this.blinkT / 0.13) * PI) : 0; this.gazeT -= h; if (this.gazeT < 0) { this.gazeT = 0.5 + Math.random() * 1.9; this.gazeX = (Math.random() - 0.5) * 0.42; this.gazeY = (Math.random() - 0.5) * 0.16; } const k = 1 - exp(-h * 26); A.eyeY += (this.gazeX * (1 - this.guard * 0.8) - A.eyeY) * k; A.eyeP += (this.gazeY - A.eyeP) * k; }
  socket(bone, out, x = 0, y = 0, z = 0) { _o[0] = x; _o[1] = y; _o[2] = z; return this.crowd.socket(0, this.crowd.bone[bone], out, _o); }
  get head() { return this.socket('head', _v, 0, 0.12, 0.02); }
}
const _o = [0, 0, 0];
