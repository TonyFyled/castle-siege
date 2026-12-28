import * as THREE from 'three';
import { EV } from '@core/events.js';
import { GATE, KEEP, PLATEAU_Y, WALL } from '@core/config.js';
import { clamp, damp } from '@core/utils.js';
import { wrap, ss } from './rigging.js';
// ============================================================================
// CONTROL — the player inside the armour. Owns the shoulder camera, the mouse, the keys and what the crosshair means; the body (hero.js) only receives
// wishes and actions. The commander's camera and tools come back untouched on release().
// ============================================================================
const { sin, cos, tan, min, max, abs, hypot, atan2 } = Math, MOVE = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' }, CAST = { KeyQ: 'q', KeyE: 'e', KeyR: 'r', KeyF: 'f', Digit1: 'q', Digit2: 'e', Digit3: 'r', Digit4: 'f' };
const RANGED = { archmage: 34, ranger: 62 }, TAP = 0.19, _p = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _c = new THREE.Vector3(), near = [];
export class Control {
  constructor(game, sys) {
    this.game = game; this.sys = sys; this.on = false; this.keys = { f: 0, b: 0, l: 0, r: 0 }; this.sprint = false; this.lmb = false; this.rmb = false; this.rmbT = 0; this.lmbT = 0; this.held = null; this.lock = null; this.lastHit = null; this.lastHitT = 0; this.yaw = 0; this.pitch = 0.16; this.zoom = 5.2; this.dist = 5; this.shoulder = 0.78; this.pivot = new THREE.Vector3(); this.eye = new THREE.Vector3(); this.fov = 58; this.locked = false; this.wantLock = false; this.edge = { x: 0, y: 0 }; this.ring = null; this.speed0 = 1; this.sens = 0.0023; this.blend = 0;
    this.rig = { run: (rdt, pos, look) => this.camera(rdt, pos, look) }; this.rider = { key: (c, d, e) => this.key(c, d, e), pointer: (k, e) => this.pointer(k, e), wheel: (e) => { this.zoom = clamp(this.zoom + Math.sign(e.deltaY) * 0.45, 3.4, 8); }, blur: () => { this.letGo(); this.edge.x = this.edge.y = 0; } };
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === game.canvas; if (this.locked) this.refused = false; if (!this.locked) this.letGo(); }); document.addEventListener('pointerlockerror', () => { this.locked = false; this.refused = true; });
  }
  get hero() { return this.sys.hero; }
  take() {
    const g = this.game, H = this.hero; if (this.on || !H || !this.sys.active || !g.state.playing || g.ui?.blocking?.()) return false; this.sys.intro?.stop(); if (!g.cameraCtl.takeover(this.rig, 0.85)) return false; this.on = true; this.yaw = H.yaw; this.pitch = 0.2; this.dist = this.zoom; this.pivot.copy(H.pos); this.pivot.y += 2.1; this.lock = null; this.letGo(); this.edged = false; this.edge.x = this.edge.y = 0; this.speed0 = g.speed; g.speed = 1; g.build?.cancel?.(); g.build?.select?.(null); g.input.take(this.rider); g.ui?.heroMode?.(true); H.sys.ai.pause(); this.grab(); g.audio.play('uiClick'); g.bus.emit(EV.HERO_CONTROL, { active: true }); return true;
  }
  leave(quiet = false) {
    if (!this.on) return false; const g = this.game, H = this.hero; this.on = false; this.letGo(); this.lock = null; g.input.release(this.rider); this.wantLock = false; if (document.pointerLockElement === g.canvas) document.exitPointerLock(); g.ui?.heroMode?.(false); if (g.speed === 1) g.speed = this.speed0; if (H) { H.wish.x = H.wish.z = 0; H.wish.guard = false; H.wish.aimYaw = null; H.wish.strafe = false; H.wish.run = 1; H.wish.k = 1; H.fig.fade = 0; H.sys.ai.resume(); } if (g.cameraCtl.mode === 'rig') g.cameraCtl.release(H ? H.pos : null, quiet ? 0.01 : 0.9); g.bus.emit(EV.HERO_CONTROL, { active: false }); return true;
  }
  // the browser may refuse to hide the pointer; then the bare mouse steers, and the edge of the window keeps turning.
  // Not before the mouse has once been inside: the button that takes control sits at the edge itself
  grab() { this.wantLock = true; const c = this.game.canvas; try { const p = c.requestPointerLock?.(); p?.catch?.(() => { this.refused = true; }); } catch { this.refused = true; } }
  letGo() { const k = this.keys; k.f = k.b = k.l = k.r = 0; this.sprint = this.lmb = this.rmb = false; this.rmbT = 0; this.drop(); if (this.hero) this.hero.wish.guard = false; }
  drop() { this.held = null; this.ring?.stop(0.12); this.ring = null; }
  key(c, down, e) {
    const m = MOVE[c]; if (m) { this.keys[m] = down ? 1 : 0; return true; } if (c === 'ShiftLeft' || c === 'ShiftRight') { this.sprint = down; return true; } const s = CAST[c];
    if (s) { if (e && e.repeat) return true; if (down) this.pressAbility(s); else if (this.held === s) this.castHeld(); return true; }
    if (!down) return false; if (c === 'Space') { if (!e || !e.repeat) this.hero.act('dodge'); return true; } if (c === 'Tab') { this.toggleLock(); return true; } if (c === 'KeyG') { this.leave(); return true; } if (c === 'KeyX' || c === 'KeyC' || c === 'KeyT' || c === 'KeyZ' || c === 'KeyL') return true; return false; // commander's own shortcuts rest while he fights
  }
  pointer(kind, e) {
    if (kind === 'move') { const dx = e.movementX || 0, dy = e.movementY || 0; if (abs(dx) < 400 && abs(dy) < 400) this.turn(dx, dy); const r = this.game.canvas.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height; if (u > 0.08 && u < 0.92 && v > 0.08 && v < 0.92) this.edged = true; if (this.locked || !this.edged) { this.edge.x = this.edge.y = 0; return; } this.edge.x = u < 0.05 ? -(0.05 - u) / 0.05 : u > 0.95 ? (u - 0.95) / 0.05 : 0; this.edge.y = v < 0.04 ? -1 : v > 0.96 ? 1 : 0; return; }
    if (kind === 'down') { if (this.wantLock && !this.locked && !this.refused) { this.grab(); } if (e.button === 0) { if (this.held) { this.castHeld(); return; } this.lmb = true; this.lmbT = 0; this.strike(); } else if (e.button === 2) { if (this.held) { this.drop(); return; } this.rmb = true; this.rmbT = 0; } else if (e.button === 1) this.toggleLock(); return; }
    if (e.button === 0) this.lmb = false; else if (e.button === 2 && this.rmb) { this.rmb = false; const H = this.hero; H.wish.guard = false; if (this.rmbT < TAP) { this.aim(); H.act('heavy'); } }
  }
  turn(dx, dy) { const H = this.hero, k = this.sens * (H && H.guarding && RANGED[H.id] ? 0.55 : 1) * (this.game.ui?.prefs?.sensitivity ?? 1); this.yaw = wrap(this.yaw - dx * k); this.pitch = clamp(this.pitch + dy * k * 0.85, -0.95, 1.15); if (this.lock && abs(dx) > 26) this.lock = null; }
  strike() { const H = this.hero; this.aim(); if (H.id === 'ranger' && H.guarding) return H.guardT > 0.42 ? H.act('heavy', { aimed: true }) : H.act('attack'); if (H.id === 'archmage' && H.guarding && H.guardT > 0.35) return H.act('heavy'); return H.act('attack'); }
  pressAbility(s) { const H = this.hero, g = this.game; if (!H.ready(s)) { this.sys.deny(s); return; } this.aim(); const ab = H.kit[s]; if (!ab.ground) { H.act(s, this.cast()); return; } this.drop(); this.held = s; this.ring = H.fx.seal('aim', H.aim.ground, { radius: H.num(s, 'radius'), color: H.def.glow, dur: 60, live: true }); g.audio.play('uiHover'); }
  castHeld() { const s = this.held; if (!s) return; this.aim(); this.drop(); this.hero.act(s, this.cast()); }
  cast() { const H = this.hero; return { point: H.aim.ground.clone(), target: H.aim.target }; }
  toggleLock() { if (this.lock) { this.lock = null; return; } this.aim(); const H = this.hero; this.lock = H.aim.target || H.soft(RANGED[H.id] ? 45 : 22, 1.0, this.yaw) || null; if (this.lock) this.game.audio.play('uiClick'); }
  // ---- what the crosshair rests on
  aim() {
    const H = this.hero, cam = this.game.camera, W = this.game.world, reach = RANGED[H.id] ? RANGED[H.id] * (1 + H.bonus('range')) : 16, eye = _c.copy(this.eye), cp = cos(this.pitch); _d.set(sin(this.yaw) * cp, -sin(this.pitch), cos(this.yaw) * cp); if (this.blend < 0.9) eye.copy(cam.position); const skip = max(0, (H.pos.x - eye.x) * _d.x + (H.pos.z - eye.z) * _d.z);
    let s = skip + 1.2, wall = 95, step = 0.6; for (; s < 95; s += step, step = min(2.4, step * 1.07)) { const x = eye.x + _d.x * s, y = eye.y + _d.y * s, z = eye.z + _d.z * s; if (y < W.heightAt(x, z) || (y < PLATEAU_Y + 26 && this.stone(x, y, z, 0))) { let a = s - step, b = s; for (let i = 0; i < 6; i++) { const m = (a + b) / 2, mx = eye.x + _d.x * m, my = eye.y + _d.y * m, mz = eye.z + _d.z * m; if (my < W.heightAt(mx, mz) || this.stone(mx, my, mz, 0)) b = m; else a = m; } wall = b; break; } }
    H.aim.point.copy(eye).addScaledVector(_d, min(wall, 80)); H.aim.dir.copy(_d);
    // the ground under the crosshair, pulled back to the reach of the ability in hand
    const slot = this.held, R = slot ? H.num(slot, 'range') || 30 : 40, gp = H.aim.ground; gp.copy(H.aim.point); let gx = gp.x - H.pos.x, gz = gp.z - H.pos.z, gd = hypot(gx, gz); if (gd > R) { gp.x = H.pos.x + (gx / gd) * R; gp.z = H.pos.z + (gz / gd) * R; } gp.y = this.game.paths.surfaceAt(gp.x, gp.z, max(gp.y, PLATEAU_Y - 9) + 0.6);
    let best = null, bs = RANGED[H.id] ? 0.030 : 0.10; const list = this.game.enemies.queryRadius(H.pos.x, H.pos.z, reach, near); for (let i = 0; i < list.length; i++) { const t = list[i]; if (!t.alive) continue; const flat = hypot(t.position.x - eye.x, t.position.z - eye.z); _r.set(t.position.x, clamp(eye.y - tan(this.pitch) * flat, t.position.y + 0.15, t.position.y + t.height * 0.95), t.position.z).sub(eye); const d = _r.length(), along = _r.dot(_d); if (along < skip || along > wall + t.radius + 1.5) continue; const a = Math.acos(clamp(along / d, -1, 1)) - atan2(t.radius, d); if (a < bs) { bs = a; best = t; } }
    if (this.lock) { if (!this.lock.alive || hypot(this.lock.position.x - H.pos.x, this.lock.position.z - H.pos.z) > reach + 14) this.lock = null; else best = this.lock; } H.aim.target = best; return best;
  }
  // is there masonry at this point? m = margin
  stone(x, y, z, m = 0.35) {
    const W = this.game.world, P = this.game.paths; if (y > PLATEAU_Y + KEEP.height + 2) return false; if (abs(x - KEEP.x) < KEEP.half + m && abs(z - KEEP.z) < KEEP.half + m) return true; const top = PLATEAU_Y + WALL.height;
    if (abs(x) < 8 && z > GATE.passageZ0 - m && z < GATE.passageZ1 + m && y < PLATEAU_Y + 14 && !(abs(x) < GATE.halfWidth - m && y < PLATEAU_Y + GATE.height - m)) return true; for (const t of W.castleTowers) { const dx = x - t.x, dz = z - t.z, r = t.r + m; if (dx * dx + dz * dz < r * r && y < PLATEAU_Y + (t.height || 14) + m) return true; }
    if (y < top + m) { const d = P.segAt(x, z, m); if (d && !W.walls[d.index].breached) return true; } for (const s of this.game.defense.structures) if (s.alive && s.kind !== 'trap') { const dx = x - s.position.x, dz = z - s.position.z, r = s.radius * 0.75 + m; if (dx * dx + dz * dz < r * r && y < s.position.y + s.height + m && y > s.position.y - 1) return true; } if (y < W.heightAt(x, z) + 5 && P.insideSolid(x, z, -m * 0.6)) return true; return false;
  }
  blocked(x, y, z) { return y < this.game.world.heightAt(x, z) + 0.34 || this.stone(x, y, z); }
  // ---- every simulation step: wishes for the body
  step(h) {
    const H = this.hero, w = H.wish, k = this.keys; if (this.rmb) this.rmbT += h; if (this.lmb) this.lmbT += h; let x = k.r - k.l, z = k.f - k.b; const n = hypot(x, z); if (n > 1) { x /= n; z /= n; } const yaw = this.lock && this.lock.alive ? H.yawTo(this.lock) : this.yaw, s = sin(yaw), c = cos(yaw); w.x = z * s - x * c; w.z = z * c + x * s; const bow = !!RANGED[H.id];
    w.guard = this.rmb && this.rmbT >= TAP; w.aimYaw = this.lock && this.lock.alive ? H.yawTo(this.lock) : bow && H.aim.point ? atan2(H.aim.point.x - H.pos.x, H.aim.point.z - H.pos.z) : this.yaw; w.strafe = !!(this.lock || this.held || w.guard || (bow && H.calm < 1.2) || (H.action && H.action.kind === 'attack' && bow)); const back = z < -0.2 && w.strafe ? 0.78 : 1; w.k = back; w.run = this.sprint && n > 0.1 && !w.guard && !this.held && !(H.action && H.action.kind !== 'dodge') ? 1.48 : 1; w.alert = !!this.lock || !!this.held; if (this.sprint && w.run > 1) w.strafe = false; w.faceYaw = this.held || w.guard ? w.aimYaw : null;
    if (this.lmb && this.lmbT > 0.24 && !H.queued && !this.held) this.strike(); if (this.lastHitT > 0) this.lastHitT -= h;
  }
  // ---- every frame: the camera. Real time, so that slow motion never makes the mouse heavy
  camera(rdt, pos, look) {
    const H = this.hero; if (!H) return 58; const dt = min(rdt, 0.05), paused = this.game.paused, aimHold = H.guarding && RANGED[H.id], sprint = H.wish.run > 1 && hypot(H.vel.x, H.vel.z) > 7.5; this.blend = min(1, this.blend + dt * 1.4); if (!paused) { this.yaw = wrap(this.yaw - this.edge.x * dt * 2.2); this.pitch = clamp(this.pitch + this.edge.y * dt * 0.7, -0.95, 1.15); }
    if (this.lock && this.lock.alive && !paused) { const q = wrap(H.yawTo(this.lock) - this.yaw); this.yaw = wrap(this.yaw + q * (1 - Math.exp(-dt * 6))); const far = hypot(this.lock.position.x - H.pos.x, this.lock.position.z - H.pos.z); this.pitch = damp(this.pitch, clamp(0.26 - (this.lock.height - 2) * 0.03 - far * 0.002, -0.1, 0.4), 4, dt); }
    const P = this.pivot, k = 1 - Math.exp(-dt * 20), ky = 1 - Math.exp(-dt * 11); P.x += (H.pos.x - P.x) * k; P.z += (H.pos.z - P.z) * k; P.y += (H.pos.y + (H.down ? 1.3 : 2.12) - P.y) * ky; if (hypot(P.x - H.pos.x, P.z - H.pos.z) > 4) { P.x = H.pos.x; P.z = H.pos.z; P.y = H.pos.y + 2.12; }
    const want = aimHold ? 2.7 : this.held ? this.zoom + 1.6 : sprint ? this.zoom + 0.7 : H.action && H.action.slot === 'f' ? this.zoom + 1.2 : this.zoom, side = aimHold ? 0.92 : 0.72, sy = sin(this.yaw), cy = cos(this.yaw), cp = cos(this.pitch), sp = sin(this.pitch); this.shoulder = damp(this.shoulder, side, 9, dt);
    // out to the shoulder first, then back: both legs stop short of stone
    let sh = 0; for (let i = 1; i <= 4; i++) { const s = (this.shoulder * i) / 4; if (this.blocked(P.x - cy * s, P.y, P.z + sy * s)) break; sh = s; } const ox = P.x - cy * sh, oy = P.y + 0.12, oz = P.z + sy * sh; let free = 0; for (let s = 0.2; s <= want + 0.3; s += 0.22) { if (this.blocked(ox - sy * cp * s, oy + sp * s, oz - cy * cp * s)) break; free = s; } free = max(0, min(want, free - 0.12)); /* pressed against a wall the eye goes into the hero, who fades */ this.dist = free < this.dist ? damp(this.dist, free, 38, dt) : damp(this.dist, free, 5, dt); if (this.dist > free + 0.2) this.dist = free + 0.2;
    pos.set(ox - sy * cp * this.dist, oy + sp * this.dist, oz - cy * cp * this.dist); this.eye.copy(pos); look.set(pos.x + sy * cp * 12, pos.y - sp * 12, pos.z + cy * cp * 12); const away = pos.distanceTo(_p.set(H.pos.x, H.pos.y + 1.5, H.pos.z)); H.fig.fade = 1 - ss(0.75, 1.5, away);
    this.fov = damp(this.fov, aimHold ? 44 : sprint ? 64 : 58, 8, dt); return this.fov;
  }
  // ---- every frame: housekeeping
  update() {
    if (!this.on) return; const g = this.game; if (g.state.phase === 'gameover' || !this.sys.active || g.input.rider !== this.rider || g.cameraCtl.mode !== 'rig') { this.leave(); return; } const busy = !!g.ui?.blocking?.(); if (busy !== this.busy) { this.busy = busy; if (busy) { this.letGo(); if (this.locked) document.exitPointerLock(); } else if (this.wantLock && !this.refused) this.grab(); } if (!busy) this.aim();
  }
  target() { const H = this.hero; if (this.lock && this.lock.alive) return this.lock; if (H.aim.target && H.aim.target.alive) return H.aim.target; return this.lastHitT > 0 && this.lastHit && this.lastHit.alive ? this.lastHit : null; }
  reset() { this.leave(true); this.on = false; this.lock = null; this.lastHit = null; this.blend = 0; }
}
