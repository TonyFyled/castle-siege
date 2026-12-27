import * as THREE from 'three';
import { WORLD, PLATEAU_Y, WALL, KEEP, LANES } from '@core/config.js';
import { EV } from '@core/events.js';
import { clamp, damp, angleDelta, noise2, smoothstep, easeInOut, TAU } from '@core/utils.js';
// ============================================================================
// CAMERA — strategic orbit/pan/zoom with inertia, inspection orbit with collision, cinematic director, boss intro, keep fall, menu orbit, shake.
// Desired values (d*) are driven by input, displayed values (yaw,pitch,dist,target) chase them.
// ============================================================================
const HOME = { x: 0, y: 10, z: 18, px: 78, py: 62, pz: 108 };
const H0 = new THREE.Vector3(HOME.px - HOME.x, HOME.py - HOME.y, HOME.pz - HOME.z); const HD = H0.length(), HYAW = Math.atan2(H0.x, H0.z), HPIT = Math.asin(H0.y / HD);
const CASTLE_X = 0, CASTLE_Z = -4;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _ray = new THREE.Raycaster(), _nd = new THREE.Vector2(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

export function createCamera(game, getPost) {
  const { camera, canvas } = game, world = () => game.world;
  const pos = new THREE.Vector3(HOME.px, HOME.py, HOME.pz), look = new THREE.Vector3(HOME.x, HOME.y, HOME.z);
  const target = new THREE.Vector3(HOME.x, HOME.y, HOME.z), dT = target.clone(), vel = new THREE.Vector2(); let yaw = HYAW, pitch = HPIT, dist = HD, dYaw = yaw, dPitch = pitch, dDist = dist, lift = 0, clipD = 1, fov = 46, dFov = 46, ty = HOME.y;
  let ease = 1;                                               // 0..1 responsiveness ramp after a commanded flight
  const keys = Object.create(null); let drag = null, mx = 0, my = 0, hasMouse = false, trauma = 0, shakeT = 0, selected = null, inspected = null, saved = null;
  let shot = null, shotT = 0, shotN = 0, seqT = 0; const seqA = new THREE.Vector3(), seqB = new THREE.Vector3(), track = new THREE.Vector3(), trackV = new THREE.Vector3();
  let special = null;                                          // {kind:'boss'|'fall'|'collapse', t, ...}: temporary director overriding the mode
  let bars = 0, rig = null;                                    // rig: another system drives the camera (direct hero control)
  const typing = (e) => { const t = e.target; return !!(t && t.nodeType === 1 && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)); };
  const phase = () => game.state?.phase, inMenu = () => phase() === 'menu', over = () => phase() === 'gameover';
  const groundY = (x, z) => Math.max(world().heightAt(x, z), WORLD.waterLevel);   // the river surface counts as ground: the camera never dips below it
  function clampTarget(t) { const r = Math.hypot(t.x, t.z), R = WORLD.playRadius - 22; if (r > R) { t.x *= R / r; t.z *= R / r; } }

  // minimum camera height at (x,z): terrain and castle volumes with soft shoulders so the constraint is continuous
  function floorAt(x, z) {
    const w = world(); let h = groundY(x, z) + 1.7; const m = Math.max(groundY(x + 2, z), groundY(x - 2, z), groundY(x, z + 2), groundY(x, z - 2)) + 1.3; if (m > h) h = m;
    if (x * x + z * z < 5200) {
      for (const t of w.castleTowers || []) { const d = Math.hypot(x - t.x, z - t.z), k = smoothstep(t.r + 4.5, t.r + 1.4, d); if (k > 0) { const y = h + (PLATEAU_Y + (t.height || 14) + 4 - h) * k; if (y > h) h = y; } }
      for (const s of w.walls || []) { if (s.breached) continue; const D = s.def, dx = x - D.x, dz = z - D.z, c = Math.cos(D.yaw), n = Math.sin(D.yaw), lx = Math.abs(dx * c - dz * n) - D.length / 2, lz = Math.abs(dx * n + dz * c) - WALL.thickness / 2, d = Math.max(lx, lz, 0), k = smoothstep(3.2, 1.0, d); if (k > 0) { const y = h + (PLATEAU_Y + WALL.height + WALL.parapet + 1.6 - h) * k; if (y > h) h = y; } }
      const d = Math.max(Math.abs(x - KEEP.x), Math.abs(z - KEEP.z)) - KEEP.half, k = smoothstep(4, 1.2, d); if (k > 0) { const y = h + (PLATEAU_Y + KEEP.height + 5 - h) * k; if (y > h) h = y; }
    }
    return h;
  }
  // clear fraction (0..1) of the segment target -> camera
  function sightline(a, b, skip) {
    const w = world(), L = a.distanceTo(b), n = Math.min(40, Math.ceil(L / 0.8)); for (let i = 2; i <= n; i++) {
      const f = i / n, x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = a.z + (b.z - a.z) * f; let hit = y < groundY(x, z) + 0.5;
      if (!hit && y < PLATEAU_Y + KEEP.height + 6 && x * x + z * z < 4600) {
        for (const t of w.castleTowers || []) if (y < PLATEAU_Y + (t.height || 14) + 1 && (x - t.x) ** 2 + (z - t.z) ** 2 < (t.r + 0.9) ** 2) { hit = true; break; }
        if (!hit && y < PLATEAU_Y + WALL.height + 1.6) for (const s of w.walls || []) { if (s === skip || s.breached) continue; const D = s.def, dx = x - D.x, dz = z - D.z, c = Math.cos(D.yaw), q = Math.sin(D.yaw); if (Math.abs(dx * c - dz * q) < D.length / 2 + 0.3 && Math.abs(dx * q + dz * c) < WALL.thickness / 2 + 0.7) { hit = true; break; } }
        if (!hit && !(skip && skip.kind === 'keep') && Math.max(Math.abs(x - KEEP.x), Math.abs(z - KEEP.z)) < KEEP.half + 0.8 && y < PLATEAU_Y + KEEP.height) hit = true;
        if (!hit && game.defense?.structures) for (const s of game.defense.structures) if (s !== skip && s.kind === 'tower' && y < s.position.y + s.height && (x - s.position.x) ** 2 + (z - s.position.z) ** 2 < (s.radius + 0.4) ** 2) { hit = true; break; }
      }
      if (hit) return Math.max(0.12, (i - 1.2) / n);
    } return 1;
  }
  function groundUnderMouse(out) { if (!hasMouse) return null; _nd.set((mx / canvas.clientWidth) * 2 - 1, 1 - (my / canvas.clientHeight) * 2); _ray.setFromCamera(_nd, camera); const hit = world().raycastGround(_ray.ray, out); return hit && Math.hypot(out.x, out.z) < WORLD.playRadius * 1.3 ? out : null; }

  // ---------------------------------------------------------------- input
  const userInput = () => { if (special && (special.kind === 'boss' || (special.kind === 'custom' && special.skippable !== false && special.t > 0.5))) { endSpecial(); return true; } return false; };
  function takeControl() { if (ctl.mode === 'cinematic' && !inMenu() && !over()) ctl.setMode('strategic'); }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (ctl.free) return; if (userInput()) return; if (rig || inMenu()) return;
    if (e.button === 2 || e.button === 1) { e.preventDefault(); takeControl(); drag = { b: e.button, pan: e.button === 1 || e.shiftKey, x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 }; try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } }
  });
  canvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
  addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; hasMouse = true; if (!drag || ctl.free) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); if (!dx && !dy) return;
    if (drag.pan) { leaveInspect(); const k = (2 * Math.tan((camera.fov * Math.PI) / 360) * dDist) / Math.max(1, canvas.clientHeight), sx = -dx * k, sz = (-dy * k) / Math.max(0.35, Math.sin(dPitch)); const c = Math.cos(dYaw), s = Math.sin(dYaw); dT.x += sx * c + sz * s; dT.z += -sx * s + sz * c; clampTarget(dT); }
    else { dYaw -= dx * 0.0052; dPitch = clamp(dPitch + dy * 0.0042, minPitch(), 1.48); }
    ease = 1;
  });
  const endDrag = (e) => { if (drag && (!e || e.pointerId === undefined || e.pointerId === drag.id)) drag = null; };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag); addEventListener('blur', () => { drag = null; for (const k in keys) keys[k] = 0; }); document.addEventListener('visibilitychange', () => { drag = null; for (const k in keys) keys[k] = 0; });
  canvas.addEventListener('wheel', (e) => {
    if (ctl.free || e.defaultPrevented) return; e.preventDefault(); if (userInput() || rig || inMenu()) return; takeControl();
    const px = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1), f = Math.exp(clamp(px, -400, 400) * 0.00125), lo = ctl.mode === 'inspect' ? 6 : 13, nd = clamp(dDist * f, lo, 215), k = nd / dDist; if (Math.abs(k - 1) < 1e-4) { if (ctl.mode === 'inspect' && f > 1) leaveInspect(); return; }
    if (ctl.mode === 'strategic') { const g = groundUnderMouse(_v); if (g) { const w = k < 1 ? 1 : 0.55; dT.x += (g.x - dT.x) * (1 - k) * w; dT.z += (g.z - dT.z) * (1 - k) * w; clampTarget(dT); } }
    dDist = nd; ease = 1; if (ctl.mode === 'inspect' && dDist > 70) leaveInspect();
  }, { passive: false });
  const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyZ', 'KeyX']);
  addEventListener('keydown', (e) => {
    if (ctl.free || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code !== 'Escape' && userInput()) { e.preventDefault(); if (!MOVE.has(e.code)) return; } if (rig) return;
    if (MOVE.has(e.code)) { if (inMenu() || over()) return; if (e.code.startsWith('Arrow')) e.preventDefault(); keys[e.code] = 1; takeControl(); return; }
    if (e.repeat) return;
    if (e.code === 'Space') { if (inMenu() || over() || game.paused) return; e.preventDefault(); if (document.activeElement && document.activeElement !== document.body && document.activeElement !== canvas) document.activeElement.blur(); ctl.setMode(ctl.mode === 'cinematic' ? 'strategic' : 'cinematic'); }
    else if (e.code === 'KeyF') { if (inMenu() || over()) return; if (ctl.mode === 'inspect') leaveInspect(true); else if (selected && selected.position && selected.alive !== false) ctl.inspect(selected); }
  });
  addEventListener('keyup', (e) => { keys[e.code] = 0; });
  const minPitch = () => (ctl.mode === 'inspect' ? 0.02 : 0.12 + 0.28 * smoothstep(60, 200, dDist));

  function saveView() { return { x: dT.x, y: dT.y, z: dT.z, yaw: dYaw, pitch: dPitch, dist: dDist, mode: ctl.mode, insp: inspected }; }
  function restoreView(s) { dT.set(s.x, s.y, s.z); dYaw = s.yaw; dPitch = s.pitch; dDist = s.dist; }
  function snap() { target.copy(dT); yaw = dYaw; pitch = dPitch; dist = dDist; ty = dT.y; lift = 0; clipD = 1; }
  // re-derive the orbit from the camera's current pose, so returning to manual control never jumps
  function adoptPose() { _v.copy(pos).sub(look); const d = clamp(_v.length(), 14, 215); target.copy(look); clampTarget(target); ty = target.y; dist = d; yaw = Math.atan2(_v.x, _v.z); pitch = clamp(Math.asin(clamp(_v.y / Math.max(d, 0.01), -1, 1)), 0.05, 1.45); lift = 0; }
  function leaveInspect(restore = false) { if (ctl.mode !== 'inspect') return; const s = saved; saved = null; inspected = null; mode('strategic'); if (restore && s) { restoreView(s); ease = 0; } else { dPitch = Math.max(dPitch, 0.2); dDist = Math.max(dDist, 14); } }
  function mode(m) { if (ctl.mode === m) return; ctl.mode = m; game.bus.emit(EV.CAMERA_MODE, { mode: m }); }

  // ---------------------------------------------------------------- cinematic director
  const lead = () => { let b = null, bz = 1e9; const l = game.enemies?.getActiveEnemies?.() || []; for (let i = 0; i < l.length; i++) { const e = l[i]; if (!e.alive) continue; const d = Math.hypot(e.position.x, e.position.z - 30) - (e.boss ? 60 : e.kind === 'siege' ? 25 : 0); if (d < bz) { bz = d; b = e; } } return b; };
  const heavyShot = () => { const l = game.projectiles?.active; if (!l) return null; for (let i = 0; i < l.length; i++) { const p = l[i], ty2 = p.type || p.o?.type; if (/cannon|boulder|meteor/.test(ty2 || '') && (p.pos || p.position)) return p; } return null; };
  const SHOTS = {
    orbit: { dur: 11, init(s) { s.a = Math.atan2(pos.x, pos.z) + (Math.random() < 0.5 ? -0.5 : 0.5); s.r = 74 + Math.random() * 30; s.h = 24 + Math.random() * 18; s.w = Math.random() < 0.5 ? 0.05 : -0.05; }, run(s, t, P, L) { const a = s.a + s.w * t, r = s.r - t * 0.8; P.set(CASTLE_X + Math.sin(a) * r, PLATEAU_Y + s.h - t * 0.5, CASTLE_Z + Math.cos(a) * r); L.set(0, PLATEAU_Y + 9, 6); } },
    lane: { dur: 10, init(s) { const w = game.waves?.lanes || ['center'], id = w[(Math.random() * w.length) | 0]; s.p = (LANES[id] || LANES.center).points; s.f = 0.12 + Math.random() * 0.2; s.side = Math.random() < 0.5 ? -1 : 1; }, run(s, t, P, L) { const f = s.f + t * 0.045; along(s.p, f, P); along(s.p, Math.min(1.12, f + 0.35), L); const dx = L.x - P.x, dz = L.z - P.z, l = Math.hypot(dx, dz) || 1; P.x += (-dz / l) * 9 * s.side; P.z += (dx / l) * 9 * s.side; P.y = groundY(P.x, P.z) + 6.5; L.y = groundY(L.x, L.z) + 5 + t * 0.4; } },
    follow: { dur: 9, ok: () => !!lead(), init(s) { s.e = lead(); s.a = Math.random() * 1.4 - 0.7 + (Math.random() < 0.5 ? 0 : Math.PI * 0.8); track.copy(s.e.position); s.d = 9 + s.e.height * 2.2; }, run(s, t, P, L, dt) { if (s.e && !s.e.alive) { const n = lead(); if (n && n.position.distanceTo(track) < 30) s.e = n; else s.e = null; } if (s.e) { track.x = damp(track.x, s.e.position.x, 2.5, dt); track.y = damp(track.y, s.e.position.y, 2.5, dt); track.z = damp(track.z, s.e.position.z, 2.5, dt); } const a = s.a + t * 0.07; P.set(track.x + Math.sin(a) * s.d, track.y + 2.5 + s.d * 0.22, track.z + Math.cos(a) * s.d); L.set(track.x, track.y + s.d * 0.14, track.z); } },
    projectile: { dur: 6, ok: () => !!heavyShot(), init(s) { s.p = heavyShot(); track.copy(s.p.pos || s.p.position); trackV.set(0, 0, 1); s.end = 0; }, run(s, t, P, L, dt) { const q = s.p, live = q && q.alive !== false && game.projectiles.active.includes(q); if (live) { const pp = q.pos || q.position; if (q.vel) trackV.lerp(_v3.copy(q.vel).normalize(), 0.12).normalize(); track.lerp(pp, 1 - Math.exp(-14 * dt)); } else { s.end += dt; if (s.end > 2.2) shotT = 99; } P.set(track.x - trackV.x * 9 + trackV.z * 3, track.y + 2.6 - trackV.y * 4, track.z - trackV.z * 9 - trackV.x * 3); L.copy(track).addScaledVector(trackV, 5); } },
    rampart: { dur: 9, init(s) { s.x = Math.random() < 0.5 ? -1 : 1; }, run(s, t, P, L) { P.set(s.x * (31 - t * 1.6), PLATEAU_Y + WALL.height + 4.2, 25 + t * 0.12); L.set(s.x * -4, PLATEAU_Y + 1, 74); } },
    keep: { dur: 10, init(s) { s.a = Math.random() * TAU; }, run(s, t, P, L) { const a = s.a + t * 0.06; P.set(Math.sin(a) * 27, PLATEAU_Y + 30 - t * 0.9, KEEP.z + Math.cos(a) * 27); L.set(0, PLATEAU_Y + 17, KEEP.z + 4); } },
  };
  function along(pts, f, out) { f = clamp(f, 0, 0.9999) * (pts.length - 1); const i = f | 0, k = f - i, a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)]; out.set(a[0] + (b[0] - a[0]) * k, 0, a[1] + (b[1] - a[1]) * k); return out; }
  const CALM = ['orbit', 'rampart', 'keep', 'orbit', 'lane'], FIGHT = ['follow', 'projectile', 'orbit', 'follow', 'rampart', 'lane', 'projectile', 'follow'];
  function nextShot() { const list = lead() ? FIGHT : CALM; for (let i = 0; i < list.length; i++) { const S = SHOTS[list[(shotN++) % list.length]]; if (!S.ok || S.ok()) { shot = { def: S }; S.init(shot); shotT = 0; return; } } shot = { def: SHOTS.orbit }; SHOTS.orbit.init(shot); shotT = 0; }
  // position a free pose above ground and out of the masonry
  function safe(P) { const f = floorAt(P.x, P.z); if (P.y < f) P.y = f; }

  function startSpecial(s) { special = s; s.t = 0; s.view = saveView(); s.pos0 = pos.clone(); s.look0 = look.clone(); s.bars = 1; if (s.slow) { game.timeScale = s.slow; s.slowed = true; } }
  function endSpecial() { const s = special; if (!s) return; special = null; if (s.slowed) game.timeScale = 1; if (s.kind === 'custom' && s.onEnd) s.onEnd(); if (s.kind === 'boss' || s.kind === 'custom') { restoreView(s.view); s.t = 0; back = { t: 0, p: pos.clone(), l: look.clone() }; } }
  let back = null;                                             // blend from a cinematic pose to the player's exact previous view

  function shakeOffset(P, L, rdt) {
    if (trauma <= 0.001) { trauma = 0; return; } if (!game.paused) { shakeT += rdt; trauma = Math.max(0, trauma - rdt * (0.55 + trauma * 0.9)); }
    const k = trauma * trauma * ctl.shakeScale; if (k < 1e-4) return; const d = P.distanceTo(L), t = shakeT * 13; const n = (s) => noise2(t + s * 37.7, s * 11.3) * 2 - 1;
    _v.set(n(1), n(2) * 0.8, n(3)).multiplyScalar(k * Math.min(2.6, 0.25 + d * 0.021)); P.add(_v); L.addScaledVector(_v, 0.35); L.x += n(4) * k * d * 0.022; L.y += n(5) * k * d * 0.022; ctl._roll = n(6) * k * 0.035;
  }

  const ctl = {
    mode: 'strategic', free: false, shakeScale: 1, target, _roll: 0, get intro() { return !!special && (special.kind === 'boss' || special.kind === 'custom'); }, get rig() { return rig; },
    // hand the camera to another system. r.run(rdt, pos, look) writes the pose every frame and may return a field of view; mode becomes 'rig'
    takeover(r, dur = 0.8) { if (!r || ctl.free || over() || inMenu()) return false; if (special) endSpecial(); if (ctl.mode === 'cinematic') ctl.setMode('strategic'); leaveInspect(true); if (!rig) saved = saveView(); back = { t: 0, p: pos.clone(), l: look.clone(), dur }; rig = r; drag = null; for (const k in keys) keys[k] = 0; mode('rig'); return true; },
    // back to the commander's view: where it was, or centred on `at`
    release(at = null, dur = 0.9) { if (!rig) return; rig = null; const s = saved; saved = null; mode('strategic'); if (s) restoreView(s); if (at) { dT.set(at.x, 0, at.z); clampTarget(dT); } snap(); back = { t: 0, p: pos.clone(), l: look.clone(), dur }; },
    // a short film: { dur, run(t, pos, look, rdt) writes the pose, slow (time scale), bars 0..1, fov, skippable = true, onEnd }. Returns false when the player is busy (placing, aiming, dragging), another film runs, or a rig drives (unless force)
    play(o) { if (ctl.free || !o || special || over() || inMenu() || (!o.force && (rig || ctl.mode === 'cinematic' || game.build?.placing || game.build?.targeting || drag))) return false; startSpecial({ ...o, kind: 'custom' }); return true; },
    stop() { if (special && special.kind === 'custom') endSpecial(); }, get yaw() { return yaw; }, get dist() { return dist; }, get selected() { return selected; },
    setMode(m) {
      if (!['strategic', 'inspect', 'cinematic'].includes(m) || m === ctl.mode || rig) return; if (special && special.kind === 'boss') endSpecial();
      if (m === 'cinematic') { saved = saveView(); shot = null; mode('cinematic'); nextShot(); return; }
      if (m === 'inspect') { if (selected) ctl.inspect(selected); return; }
      const was = ctl.mode, s = saved; saved = null; inspected = null; mode('strategic'); if (was === 'cinematic' && s) { restoreView(s); back = { t: 0, p: pos.clone(), l: look.clone() }; snap(); } else dPitch = Math.max(dPitch, 0.2);
    },
    focus(p, d) { if (rig) return; if (ctl.mode === 'cinematic') ctl.setMode('strategic'); leaveInspect(); dT.set(p.x, 0, p.z); clampTarget(dT); if (d) dDist = clamp(d, 13, 215); dPitch = clamp(dPitch, 0.3, 1.1); ease = 0; },
    inspect(e) {
      if (!e || !e.position || rig) return; if (ctl.mode === 'cinematic') ctl.setMode('strategic'); if (ctl.mode !== 'inspect') saved = saveView(); inspected = e; const h = e.height || 3, r = e.kind === 'wall' ? 6 : e.radius || 2; dDist = clamp(h * 1.55 + r * 2.4 + 3, 9, 62); dPitch = 0.36;
      // approach from outside for walls and the gate, otherwise from the current side
      if (e.kind === 'wall') dYaw = yaw + angleDelta(yaw, e.def.yaw + 0.35); else if (e.kind === 'gate') dYaw = yaw + angleDelta(yaw, 0.3);
      ease = 0; mode('inspect');
    },
    shake(amount = 0.3, p) { if (!(amount > 0)) return; let k = amount; if (p && isFinite(p.x)) k *= clamp(1.15 - Math.hypot(p.x - look.x, p.z - look.z) / 150 - Math.max(0, dist - 60) / 400, 0, 1); trauma = Math.min(1, Math.max(trauma, k * 0.9) + k * 0.18); },
    bossIntro(e) { if (ctl.free || !e || e.intro === false || special || rig || ctl.mode === 'cinematic' || game.build?.placing || game.build?.targeting || drag || over() || inMenu()) return; startSpecial({ kind: 'boss', e, dur: 4.3, slow: 0.4, a: Math.atan2(e.position.x - 0, e.position.z) + Math.PI + 0.5 }); },
    wallCollapse(w) { const p = w?.position; if (!p) return; if (ctl.mode === 'cinematic' && !special && !ctl.free) { const n = w.def?.normal || { x: 0, z: 1 }; startSpecial({ kind: 'collapse', dur: 5, slow: 0.45, p: p.clone(), n }); } else ctl.shake(0.6, p); },
    keepFall() { if (ctl.free || (special && special.kind === 'fall')) return; if (special) endSpecial(); if (rig) ctl.release(); back = null; startSpecial({ kind: 'fall', dur: 1e9, slow: 0, a: Math.atan2(pos.x, pos.z) }); game.timeScale = 0.35; special.slowed = true; },
    home(instant = false) { dT.set(HOME.x, 0, HOME.z); dYaw = yaw + angleDelta(yaw, HYAW); dPitch = HPIT; dDist = HD; ease = 0; if (instant) { dYaw = HYAW; snap(); ty = HOME.y; target.y = ty; } },
    reset() { if (special && special.slowed) game.timeScale = 1; special = null; rig = null; back = null; saved = null; inspected = null; selected = null; trauma = 0; shot = null; vel.set(0, 0); for (const k in keys) keys[k] = 0; drag = null; bars = 0; mode('strategic'); ctl.home(true); const p = getPost(); if (p) { p.letterbox = 0; p.fade = 0; } },
    postInit() {
      const b = game.bus; b.on(EV.SELECT, (d) => { selected = d && d.entity ? d.entity : null; }); b.on(EV.BOSS_SPAWN, (d) => ctl.bossIntro(d.enemy)); b.on(EV.WALL_BREACH, (d) => ctl.wallCollapse(d.wall)); b.on(EV.GATE_BREACH, (d) => ctl.shake(0.6, d.gate.position)); b.on(EV.WALL_STAGE, (d) => { if (d.stage > d.prev && d.stage < 3) ctl.shake(0.2, d.wall.position); }); b.on(EV.KEEP_DESTROYED, () => ctl.shake(1));
      b.on(EV.STATE, (d) => { if (d.to === 'gameover') ctl.keepFall(); else if (d.from === 'menu' && d.to !== 'menu') { back = { t: 0, p: pos.clone(), l: look.clone(), dur: 2.6 }; dYaw = HYAW; ctl.home(true); } else if (d.to === 'menu') { menuA = Math.atan2(pos.x, pos.z); } });
    },
    update(dt, rdt) {
      if (ctl.free) { look.copy(camera.position).add(camera.getWorldDirection(_v).multiplyScalar(40)); target.copy(look); return; } rdt = Math.min(rdt, 0.1); const post = getPost(); ctl._roll = 0; let wantBars = 0; dFov = 46;
      if (special) {
        const s = special; s.t += rdt; wantBars = s.kind === 'collapse' ? 0.6 : s.kind === 'custom' ? s.bars ?? 0.8 : 1;
        if (s.kind === 'boss') { runBoss(s); safe(pos); if (s.t >= s.dur) endSpecial(); } else if (s.kind === 'custom') { seqA.copy(pos); seqB.copy(look); s.run(s.t, seqA, seqB, rdt); if (s.fov) dFov = s.fov; const k = easeInOut(clamp(s.t / (s.blend ?? 0.9))); pos.lerpVectors(s.pos0, seqA, k); look.lerpVectors(s.look0, seqB, k); safe(pos); if (s.t >= s.dur) endSpecial(); } else if (s.kind === 'collapse') { const k = s.t * 0.05; pos.set(s.p.x + s.n.x * (24 - s.t) + s.n.z * (10 + s.t * 1.5), PLATEAU_Y + 6 + s.t * 0.6, s.p.z + s.n.z * (24 - s.t) - s.n.x * (10 + s.t * 1.5)); safe(pos); look.set(s.p.x, PLATEAU_Y + 4.5 + k, s.p.z); if (s.t >= s.dur) { endSpecial(); nextShot(); } }
        else { if (s.t > 5 && s.slowed) { s.slowed = false; game.timeScale = 1; } const a = s.a + 0.35 * easeInOut(clamp(s.t / 9)) + s.t * 0.035, r = 46 + 8 * Math.sin(s.t * 0.06); seqA.set(Math.sin(a) * r, PLATEAU_Y + 13 + s.t * 0.25 * clamp(1 - s.t / 60), KEEP.z + Math.cos(a) * r); safe(seqA); seqB.set(0, PLATEAU_Y + 13, KEEP.z); const k = easeInOut(clamp(s.t / 3.2)); pos.lerpVectors(s.pos0, seqA, k); look.lerpVectors(s.look0, seqB, k); }
      } else if (inMenu() && ctl.mode !== 'cinematic') { menuA += rdt * 0.028; const r = 92 + 10 * Math.sin(menuA * 0.7); seqA.set(Math.sin(menuA) * r, PLATEAU_Y + 20 + 6 * Math.sin(menuA * 1.3 + 1), Math.cos(menuA) * r); safe(seqA); pos.copy(seqA); look.set(0, PLATEAU_Y + 9, 0); }
      else if (ctl.mode === 'cinematic') { if (!shot || shotT > shot.def.dur) { nextShot(); } shotT += rdt; seqA.copy(pos); shot.def.run(shot, shotT, pos, look, rdt); safe(pos); if (post) post.fade = Math.max(0, 1 - shotT / 0.45) * 0.9; wantBars = 0.55; dFov = 42; }
      else if (rig) { const f = rig.run(rdt, pos, look); if (f > 0) dFov = f; if (!Number.isFinite(pos.x + pos.y + pos.z)) pos.copy(camera.position); target.copy(look); }
      else manual(rdt);
      if (post) { if (ctl.mode !== 'cinematic' && !special) post.fade = post.fade > 0.01 ? damp(post.fade, 0, 6, rdt) : 0; bars = damp(bars, wantBars, 3.5, rdt); if (bars < 0.004 && !wantBars) bars = 0; post.letterbox = bars; }
      if (back) { back.t += rdt; const k = easeInOut(clamp(back.t / (back.dur || 1.0))); _v2.lerpVectors(back.p, pos, k); _v3.lerpVectors(back.l, look, k); if (k >= 1) back = null; else { safe(_v2); seqA.copy(pos); seqB.copy(look); apply(_v2, _v3, rdt); return; } }
      apply(pos, look, rdt);
    },
  };
  let menuA = 0.75; const aP = new THREE.Vector3(), aL = new THREE.Vector3();
  function apply(P, L, rdt) { aP.copy(P); aL.copy(L); shakeOffset(aP, aL, rdt); fov = damp(fov, dFov, 3, rdt); if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.position.copy(aP); _m.lookAt(aP, aL, camera.up); camera.quaternion.setFromRotationMatrix(_m); if (ctl._roll) camera.quaternion.multiply(_q.setFromEuler(_e.set(0, 0, ctl._roll))); camera.updateMatrixWorld(); }
  function runBoss(s) { const e = s.e, t = s.t, h = e.height || 6; _v.copy(e.position); const a = s.a - 0.55 * (t / s.dur), d = h * (3.1 - 1.15 * easeInOut(clamp(t / 3.4))); seqA.set(_v.x + Math.sin(a) * d, _v.y + h * (0.32 + 0.1 * t), _v.z + Math.cos(a) * d); const f = groundY(seqA.x, seqA.z) + 1.2; if (seqA.y < f) seqA.y = f; seqB.set(_v.x, _v.y + h * 0.62, _v.z); const k = easeInOut(clamp(t / 1.1)); pos.lerpVectors(s.pos0, seqA, k); look.lerpVectors(s.look0, seqB, k); }
  function manual(rdt) {
    if (inspected && (inspected.alive === false && inspected.kind !== 'wall' && inspected.kind !== 'gate' && inspected.kind !== 'keep')) leaveInspect();
    let fx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), fz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0); const rot = (keys.KeyX ? 1 : 0) - (keys.KeyZ ? 1 : 0);
    if ((fx || fz) && ctl.mode === 'inspect') leaveInspect(); if (fx && fz) { fx *= 0.707; fz *= 0.707; } const sp = 14 + dDist * 0.42; vel.x = damp(vel.x, fx * sp, fx ? 9 : 6, rdt); vel.y = damp(vel.y, fz * sp, fz ? 9 : 6, rdt);
    if (Math.abs(vel.x) + Math.abs(vel.y) > 0.02) { const c = Math.cos(dYaw), s = Math.sin(dYaw); dT.x += (vel.x * c + vel.y * s) * rdt; dT.z += (-vel.x * s + vel.y * c) * rdt; clampTarget(dT); } if (rot) { dYaw += rot * rdt * 1.5; ease = Math.max(ease, 0.8); }
    if (fx || fz) ease = 1; ease = Math.min(1, ease + rdt * 0.6); dPitch = clamp(dPitch, minPitch(), 1.48); const kO = 2.6 + 11 * ease * ease, kP = 2.4 + 10 * ease * ease;
    if (ctl.mode === 'inspect' && inspected) { const e = inspected; dT.x = e.position.x; dT.z = e.position.z; const h = (e.height || 3) * (e.kind === 'keep' ? 0.6 : 0.55); dT.y = e.position.y + h; } else dT.y = groundY(dT.x, dT.z) * 0.84;
    target.x = damp(target.x, dT.x, kP, rdt); target.z = damp(target.z, dT.z, kP, rdt); ty = damp(ty, dT.y, Math.min(kP, 4), rdt); target.y = ty; yaw = damp(yaw, dYaw, kO, rdt); pitch = damp(pitch, dPitch, kO, rdt); dist = damp(dist, dDist, 2.6 + 7 * ease, rdt);
    const cp = Math.cos(pitch); _v.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp); let d = dist; seqA.copy(target).addScaledVector(_v, d);
    if (ctl.mode === 'inspect' || dist < 34) { const c = 1 - (1 - sightline(target, seqA, ctl.mode === 'inspect' ? inspected : null)) * smoothstep(dDist * 1.7, dDist * 1.12, dist); clipD = c < clipD ? damp(clipD, c, 9, rdt) : damp(clipD, c, 2.5, rdt); if (ctl.mode === 'inspect') { d = Math.max(3.2, dist * clipD); seqA.copy(target).addScaledVector(_v, d); } } else clipD = 1;
    const need = Math.max(0, floorAt(seqA.x, seqA.z) - seqA.y); lift = need > lift ? damp(lift, need, 16, rdt) : damp(lift, need, 5, rdt); if (need > 0 && lift < need - 1.2) lift = need - 1.2; pos.copy(seqA); pos.y += lift; const g = groundY(pos.x, pos.z) + 1.2; if (pos.y < g) pos.y = g; look.copy(target); look.y += lift * 0.12;
  }
  return ctl;
}
