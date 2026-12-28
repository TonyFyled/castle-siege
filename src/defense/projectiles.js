import * as THREE from 'three';
import { GATE, KEEP, WALL, LIMITS, PLATEAU_Y } from '@core/config.js';
import { clamp, rand } from '@core/utils.js';
import { createProjectileMeshes } from './projectileMeshes.js';
import { aimPoint } from './damage.js';
// ============================================================================
// PROJECTILE SYSTEM — pooled ballistic flight for both sides.
// Launch velocity is solved for a chosen apex and flight time, moving targets are led, and arcs are raised when a curtain wall is in the way.
// ============================================================================
const SPEC = {
  arrow:      { size: 1.0,  arc: 0.12, rad: 0.12, trail: 'arrowTrail',    spin: 0,   shake: 0,    max: 1, steer: 3.2 },
  cannonball: { size: 0.34, arc: 0.14, rad: 0.32, trail: 'cannonTrail',   spin: 5,   shake: 0.16, max: 1, steer: 0.5 },
  boulder:    { size: 0.78, arc: 0.62, rad: 0.75, trail: 'boulderTrail',  spin: 3.5, shake: 0.34, max: 1, steer: 0 },
  rock:       { size: 0.5,  arc: 0.5,  rad: 0.45, trail: null,            spin: 6,   shake: 0.12, max: 1, steer: 0.3 },
  fireball:   { size: 0.52, arc: 0.1,  rad: 0.45, trail: 'fireballTrail', spin: 0,   shake: 0.08, max: 1, steer: 2.2 },
};
const STUCK = 96, STUCK_LIFE = 9, G_MAX = 34;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p0 = new THREE.Vector3(), _hit = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _ax = new THREE.Vector3();

export function createProjectileSystem(game) {
  const pool = [], live = [], stuck = []; let stuckHead = 0;
  const meshes = createProjectileMeshes(LIMITS.projectiles, STUCK); for (const k in meshes) game.scene.add(meshes[k]);
  const query = [], counts = {}, wards = [];
  for (let i = 0; i < LIMITS.projectiles; i++) pool.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), aim: new THREE.Vector3(), from: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0), g: 9.8, t: 0, T: 1, spin: 0, seed: 0, trail: null, target: null, source: null, spec: null, type: '', damage: 0, dtype: 'pierce', radius: 0, team: '', onImpact: null, alive: false, falloff: 0.6, scale: 1, skip: null, cls: undefined, pen: 0, pierce: 0, keep: 1, struck: [] });
  for (let i = 0; i < STUCK; i++) stuck.push({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), t: 0 });
  const scratch = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), aim: new THREE.Vector3(), target: null, T: 0, g: 0 };
  const fx = () => game.fx, audio = () => game.audio;

  // Extra apex height needed so the parabola clears every intact wall crossed between A and B
  function clearance(a, b, h, target) {
    for (const w of game.world.walls) {
      if (w === target || w.breached) continue; const s = w.def, rx = b.x - a.x, rz = b.z - a.z, sx = s.b.x - s.a.x, sz = s.b.z - s.a.z, den = rx * sz - rz * sx; if (Math.abs(den) < 1e-6) continue;
      const t = ((s.a.x - a.x) * sz - (s.a.z - a.z) * sx) / den, u = ((s.a.x - a.x) * rz - (s.a.z - a.z) * rx) / den; if (t < 0.03 || t > 0.97 || u < -0.1 || u > 1.1) continue;
      const need = PLATEAU_Y + WALL.height + WALL.parapet + 0.9 - (a.y + (b.y - a.y) * t), k = 4 * t * (1 - t); if (need > 0) h = Math.max(h, need / k);
    }
    return h;
  }
  // Solves p.vel / p.g / p.T for the current p.pos -> p.aim
  function solve(p, speed, arc) {
    let T = 0.1, h = 0;
    for (let it = 0; it < 3; it++) {
      if (p.target && p.target.alive) { aimPoint(p.target, p.aim); const v = p.target.velocity; if (v && it) { p.aim.x += v.x * T; p.aim.z += v.z * T; p.aim.y += game.world.heightAt(p.aim.x, p.aim.z) - game.world.heightAt(p.target.position.x, p.target.position.z); } }
      const d = Math.hypot(p.aim.x - p.pos.x, p.aim.z - p.pos.z); h = Math.max(0.05, d * (0.02 + 0.42 * arc)); h = clearance(p.pos, p.aim, h, p.target);
      T = Math.max(0.08, (d * (1 + arc * 0.5)) / speed, Math.sqrt((8 * h) / G_MAX));
    }
    p.T = T; p.g = (8 * h) / (T * T); p.vel.subVectors(p.aim, p.pos).divideScalar(T); p.vel.y += 0.5 * p.g * T;
  }
  function release(i) { const p = live[i]; live[i] = live[live.length - 1]; live.pop(); p.alive = false; p.target = p.source = p.onImpact = p.skip = null; p.struck.length = 0; p.pierce = 0; p.cls = undefined; if (p.trail) { p.trail.stop?.(); p.trail = null; } pool.push(p); }
  function stick(pos, dir, depth) { const s = stuck[stuckHead]; stuckHead = (stuckHead + 1) % STUCK; s.pos.copy(pos).addScaledVector(dir, depth); s.quat.setFromUnitVectors(_z, dir); s.t = STUCK_LIFE; }

  // Impact: damage first, then the show. ent = entity struck (or null), surf = 'ground' | 'stone' | 'wood' | 'flesh' | 'air'
  function impact(p, pt, ent, surf) {
    const F = fx(), A = audio(), dir = _d.copy(p.vel).normalize(), hurts = p.team === 'defender' ? 'attacker' : 'defender', type = p.dtype;
    if (ent && ent.alive && p.damage > 0) game.damage.applyDamage(ent, p.damage, p.source, { type, cls: p.cls, pen: p.pen, point: pt.clone(), dir });
    if (p.radius > 0) game.damage.applyArea(pt, p.radius, p.damage, p.source, { team: hurts, type, cls: p.cls, falloff: p.falloff, exclude: ent });
    if (p.spec.stick && surf !== 'flesh') stick(pt, dir, surf === 'ground' ? 0.24 : 0.12);
    if (p.spec.impact) p.spec.impact(pt, ent, surf, p, dir);
    switch (p.type) {
      case 'arrow':
        if (surf === 'flesh') { F.spawn('hit', pt, { dir }); A.play(ent && ent.armor > 0.3 ? 'armorHit' : 'arrowHit', pt, { volume: 0.5, pitch: rand(0.9, 1.15) }); }
        else { stick(pt, dir, surf === 'ground' ? 0.24 : 0.12); F.spawn('arrowImpact', pt, { dir, kind: surf }); A.play(surf === 'wood' ? 'woodHit' : 'arrowHit', pt, { volume: 0.28, pitch: rand(0.9, 1.2) }); }
        break;
      case 'cannonball':
        F.spawn('explosion', pt, { scale: 0.75 }); F.flash?.(pt, 0xffa050, 60, 22, 0.16); if (surf === 'ground') { F.decal('scorch', pt, { radius: Math.max(2, p.radius * 0.6), duration: 26 }); F.debris('stone', pt, 7, { dir: _s.set(0, 1, 0), speed: 9, spread: 0.9, size: 0.16 }); } else F.debris(surf === 'wood' ? 'wood' : 'stone', pt, 8, { dir: _s.copy(dir).negate(), speed: 7, spread: 0.8, size: 0.2 });
        A.play('explosion', pt, { volume: 0.8, pitch: rand(0.92, 1.1) }); break;
      case 'boulder':
        F.spawn('stoneBurst', pt, { scale: 1.3 }); F.spawn('fireburst', pt, { scale: 0.9 }); F.spawn('dustBig', pt, { scale: 1 }); F.flash?.(pt, 0xff8a3a, 50, 24, 0.22);
        F.debris('stone', pt, 14, { dir: surf === 'ground' ? _s.set(0, 1, 0) : _s.copy(dir).negate().setY(0.5), speed: 9, spread: 0.9, size: 0.3 }); if (surf === 'ground') F.decal('crater', pt, { radius: Math.max(2.4, p.radius * 0.7), duration: 40 });
        A.play('stoneHit', pt, { volume: 1, pitch: rand(0.7, 0.85) }); A.play('explosion', pt, { volume: 0.5, pitch: 0.7 }); break;
      case 'rock': F.spawn('stoneHit', pt, { dir }); F.spawn('dust', pt, { scale: 1.2 }); F.debris('stone', pt, 6, { dir: _s.set(0, 1, 0), speed: 6, spread: 0.9, size: 0.18 }); A.play('stoneHit', pt, { volume: 0.8 }); break;
      case 'fireball': F.spawn('fireburst', pt, { scale: 1 }); F.flash?.(pt, 0xff6a22, 55, 22, 0.2); F.decal('scorch', pt, { radius: 2.2, duration: 18 }); A.play('fireWhoosh', pt, { volume: 0.8 }); A.play('explosion', pt, { volume: 0.4, pitch: 1.25 }); break;
    }
    if (p.spec.shake) game.cameraCtl?.shake?.(p.spec.shake, pt);
    if (p.onImpact) p.onImpact(pt, ent);
  }

  // --- hit tests -------------------------------------------------------------------------------------------------------------
  // segment a->b against an axis-aligned box in local space; returns entry fraction or -1
  function segBox(ax, ay, az, bx, by, bz, x0, x1, y0, y1, z0, z1) {
    let t0 = 0, t1 = 1;
    const ax3 = (o, d, lo, hi) => { if (Math.abs(d) < 1e-9) return o >= lo && o <= hi; let u = (lo - o) / d, v = (hi - o) / d; if (u > v) { const k = u; u = v; v = k; } if (u > t0) t0 = u; if (v < t1) t1 = v; return t0 <= t1; };
    return ax3(ax, bx - ax, x0, x1) && ax3(ay, by - ay, y0, y1) && ax3(az, bz - az, z0, z1) ? t0 : -1;
  }
  function segCircle(a, b, cx, cz, r, y0, y1) {
    const dx = b.x - a.x, dz = b.z - a.z, fx0 = a.x - cx, fz0 = a.z - cz, A = dx * dx + dz * dz, C = fx0 * fx0 + fz0 * fz0 - r * r; let t;
    if (C <= 0) t = 0; else { const B = fx0 * dx + fz0 * dz, disc = B * B - A * C; if (A < 1e-9 || disc < 0) return -1; t = (-B - Math.sqrt(disc)) / A; if (t < 0 || t > 1) return -1; }
    const y = a.y + (b.y - a.y) * t; return y >= y0 && y <= y1 ? t : -1;
  }
  const R = { t: 2, ent: null, surf: '' };
  const offer = (t, ent, surf) => { if (t >= 0 && t < R.t) { R.t = t; R.ent = ent; R.surf = surf; } };
  function hitCastle(a, b) {
    if (Math.min(a.y, b.y) > PLATEAU_Y + 34) return; const W = game.world, base = PLATEAU_Y;
    if (Math.min(a.y, b.y) < base + WALL.height + WALL.parapet) for (const w of W.walls) {
      const s = w.def, dx = a.x - s.x, dz = a.z - s.z, reach = s.length * 0.5 + 4; if (dx * dx + dz * dz > reach * reach + 60) continue;
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw), ex = b.x - s.x, ez = b.z - s.z, L = s.length / 2, Z = s.thickness / 2;
      const ax = dx * c - dz * n, az = dx * n + dz * c, bx = ex * c - ez * n, bz = ex * n + ez * c, y0 = a.y - base, y1 = b.y - base;
      if (!w.breached) offer(segBox(ax, y0, az, bx, y1, bz, -L, L, -8, WALL.height + (Math.abs(az) < Z ? 0 : WALL.parapet * 0.6), -Z, Z), w, 'stone');
      else { const g = w.gapHalf || L * 0.6, sill = w.sill || 1.2; offer(segBox(ax, y0, az, bx, y1, bz, -L, -g, -8, WALL.height, -Z, Z), w, 'stone'); offer(segBox(ax, y0, az, bx, y1, bz, g, L, -8, WALL.height, -Z, Z), w, 'stone'); offer(segBox(ax, y0, az, bx, y1, bz, -g, g, -8, sill, -Z, Z), w, 'stone'); }
    }
    if (Math.abs(a.x - GATE.x) < 6 && a.z < GATE.passageZ1 + 6 && a.z > GATE.passageZ0 - 6) {
      const g = W.gate; if (!g.breached) offer(segBox(a.x, a.y - base, a.z, b.x, b.y - base, b.z, -GATE.halfWidth, GATE.halfWidth, -2, GATE.height, GATE.passageZ1 - 1.6, GATE.passageZ1), g, 'wood');
      offer(segBox(a.x, a.y - base, a.z, b.x, b.y - base, b.z, -4.4, 4.4, GATE.height, 13, GATE.passageZ0, GATE.passageZ1), g.breached ? null : g, 'stone');
    }
    for (const t of W.castleTowers) offer(segCircle(a, b, t.x, t.z, t.r, base - 8, base + (t.height || 14)), null, 'stone');
    offer(segBox(a.x, a.y - base, a.z, b.x, b.y - base, b.z, KEEP.x - KEEP.half, KEEP.x + KEEP.half, 0, KEEP.height, KEEP.z - KEEP.half, KEEP.z + KEEP.half), W.keep.alive ? W.keep : null, 'stone');
    for (const s of game.defense.structures) if (s.alive) offer(segCircle(a, b, s.position.x, s.position.z, s.radius * (s.kind === 'trap' ? 0.9 : 0.72), s.position.y - 1, s.position.y + s.height), s, s.type === 'archer' && a.y > s.position.y + s.height * 0.45 ? 'wood' : s.kind === 'trap' ? 'wood' : 'stone');
    for (const c of game.defense.crews) if (c.members) for (const m of c.members) if (m.alive) offer(segCircle(a, b, m.position.x, m.position.z, 0.6, m.position.y, m.position.y + 2.2), m, 'flesh');
    const D = game.defenders.query((a.x + b.x) / 2, (a.z + b.z) / 2, Math.hypot(b.x - a.x, b.z - a.z) / 2 + 2.5, query);
    for (let i = 0; i < D.length; i++) { const e = D[i]; offer(segCircle(a, b, e.position.x, e.position.z, (e.radius || 0.5) + 0.2, e.position.y - 0.1, e.position.y + (e.height || 2.2) + 0.15), e, 'flesh'); } query.length = 0;
  }
  function hitEnemies(p, a, b) {
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, half = Math.hypot(b.x - a.x, b.z - a.z) / 2, lowest = Math.min(a.y, b.y); if (lowest > game.world.heightAt(mx, mz) + 11) return;
    const found = game.enemies.queryRadius(mx, mz, half + 3.4, query) || query;
    for (let i = 0; i < found.length; i++) { const e = found[i]; if (!e.alive || (p.struck.length && p.struck.includes(e))) continue; const r = e.radius + p.spec.rad + (p.type === 'arrow' ? 0.12 : 0); offer(segCircle(a, b, e.position.x, e.position.z, r, e.position.y - 0.2, e.position.y + e.height + 0.25), e, e.kind === 'siege' ? 'wood' : 'flesh'); }
    query.length = 0;
  }

  function swallowed(p, a) {
    for (const w of wards) { if (!w.alive) continue; const r2 = w.radius * w.radius, c = w.position; if (p.pos.distanceToSquared(c) > r2 || a.distanceToSquared(c) <= r2) continue; if (w.absorb(p, p.pos)) return true; } return false;
  }
  const sys = {
    active: live, meshes, SPEC,
    // New kinds of shot (call once, before the first frame): {geometry (pointing along +Z), material, capacity, shadow, size, arc, rad, trail, spin, shake, steer, stick, dtype,
    //   impact(point, entity|null, surface:'ground'|'stone'|'wood'|'flesh', p, dir)} — impact plays the effects; damage is handled here.
    register(name, o) {
      const M = new THREE.InstancedMesh(o.geometry, o.material, o.capacity || 32); M.name = 'proj_' + name; M.count = 0; M.visible = false; M.frustumCulled = false; M.castShadow = !!o.shadow; M.receiveShadow = false; M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (o.renderOrder) M.renderOrder = o.renderOrder; meshes[name] = M; game.scene.add(M);
      SPEC[name] = { size: 1, arc: 0.12, rad: 0.15, trail: null, spin: 0, shake: 0, max: 1, steer: 1.5, dtype: 'magic', ...o, geometry: undefined, material: undefined }; return M;
    },
    // Domes that stop hostile shots: {position:Vector3, radius, alive, absorb(p, point) -> true when the shot is swallowed}
    addWard(w) { wards.push(w); return w; }, removeWard(w) { const i = wards.indexOf(w); if (i >= 0) wards.splice(i, 1); },
    // see CONTRACTS §4. Extra options: scale (visual), falloff (splash), trail:false, inaccuracy (metres), cls (damage class), pen (0..1 share of armour ignored), pierce (bodies it passes through), pierceKeep (damage kept after each)
    fire(o) {
      const spec = SPEC[o.type]; if (!spec) { console.warn('unknown projectile', o.type); return null; }
      if (!pool.length) release(0); const p = pool.pop();
      p.type = o.type; p.spec = spec; p.pos.copy(o.from); p.from.copy(o.from); p.target = o.target || null; p.source = o.source || null; p.team = o.team || 'defender'; p.damage = o.damage || 0; p.dtype = o.damageType || spec.dtype || (o.type === 'arrow' ? 'pierce' : o.type === 'fireball' ? 'magic' : 'siege'); p.cls = o.cls; p.pen = o.pen || 0; p.pierce = o.pierce || 0; p.keep = o.pierceKeep ?? 1; p.radius = o.radius || 0; p.falloff = o.falloff ?? 0.6; p.onImpact = o.onImpact || null; p.scale = (o.scale || 1) * spec.size; p.t = 0; p.alive = true; p.seed = Math.random(); p.spin = spec.spin * rand(0.7, 1.3); p.axis.set(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)).normalize();
      if (o.to) { p.aim.copy(o.to); if (o.target && !o.target.velocity) p.target = null; } else if (o.target) aimPoint(o.target, p.aim); else p.aim.copy(o.from).z += 10;
      const keepTarget = p.target; if (o.to) p.target = null;                       // an explicit point wins over the entity centre
      solve(p, Math.max(6, o.speed || 40), clamp(o.arc ?? spec.arc)); p.steer = o.to ? 0 : spec.steer; p.target = keepTarget || (o.target ?? null);
      const miss = (o.inaccuracy || 0) + (o.steady ? 0 : game.mods.add(p.team === 'attacker' ? 'enemy.spread' : 'shot.spread')); if (miss) { p.vel.x += rand(-miss, miss) / p.T; p.vel.z += rand(-miss, miss) / p.T; p.steer *= 0.25; }
      if (spec.trail && o.trail !== false) p.trail = game.fx.attach(spec.trail, p.pos, { scale: p.scale }) || null;
      live.push(p); return p;
    },
    // Launch direction a shot would need right now: writes {yaw, pitch, T} (used by the bombard to lay its barrel)
    lay(from, target, speed, arc, out) { const p = scratch; p.pos.copy(from); p.target = target; solve(p, speed, arc); out.yaw = Math.atan2(p.vel.x, p.vel.z); out.pitch = Math.atan2(p.vel.y, Math.hypot(p.vel.x, p.vel.z)); out.T = p.T; p.target = null; return out; },
    fixedUpdate(h) {
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i]; if (!p) continue; p.t += h; const a = _p0.copy(p.pos);
        // small in-flight correction keeps shots honest against targets that change pace after release
        if (p.steer > 0 && p.target && p.target.alive && p.target.velocity) {
          const tau = p.T - p.t; if (tau > 0.06) { aimPoint(p.target, _a); _a.x += p.target.velocity.x * tau; _a.z += p.target.velocity.z * tau; const k = Math.min(1, p.steer * h); _b.set((_a.x - p.pos.x) / tau - p.vel.x, (_a.y - p.pos.y) / tau + 0.5 * p.g * tau - p.vel.y, (_a.z - p.pos.z) / tau - p.vel.z); const l = _b.length(); if (l > 14) _b.multiplyScalar(14 / l); p.vel.addScaledVector(_b, k); }
        }
        p.pos.x += p.vel.x * h; p.pos.y += p.vel.y * h - 0.5 * p.g * h * h; p.pos.z += p.vel.z * h; p.vel.y -= p.g * h;
        R.t = 2; R.ent = null; R.surf = '';
        if (p.team === 'defender') hitEnemies(p, a, p.pos); else if (p.t > 0.12) hitCastle(a, p.pos);
        if (p.team === 'attacker' && wards.length && swallowed(p, a)) { release(i); continue; }
        const gy = game.world.heightAt(p.pos.x, p.pos.z); if (p.pos.y - p.spec.rad * 0.4 <= gy) { const ga = a.y - game.world.heightAt(a.x, a.z), gb = p.pos.y - gy; offer(clamp(ga / Math.max(1e-4, ga - gb), 0, 1), null, 'ground'); }
        if (R.t <= 1 && p.pierce > 0 && R.ent && R.surf === 'flesh' && p.team === 'defender') {      // straight through and on
          const ent = R.ent; _hit.lerpVectors(a, p.pos, R.t); _d.copy(p.vel).normalize(); game.damage.applyDamage(ent, p.damage, p.source, { type: p.dtype, cls: p.cls, pen: p.pen, point: _hit.clone(), dir: _d }); game.fx.spawn('hit', _hit, { dir: _d }); if (p.onImpact) p.onImpact(_hit, ent); p.struck.push(ent); p.pierce--; p.damage *= p.keep; p.steer = 0; p.target = null;
        }
        else if (R.t <= 1) { const ent = R.ent, surf = R.surf; _hit.lerpVectors(a, p.pos, R.t); p.pos.copy(_hit); impact(p, _hit.clone(), ent, surf); if (p.alive) release(live.indexOf(p)); }
        else if (p.t > p.T + 6 || p.pos.y < -40) release(i);
      }
      for (const s of stuck) if (s.t > 0) s.t -= h;
    },
    update(dt) {
      const n = counts; for (const k in meshes) n[k] = 0;
      for (const p of live) {
        const M = meshes[p.type]; if (n[p.type] >= M.instanceMatrix.count) continue; _d.copy(p.vel).normalize(); _q.setFromUnitVectors(_z, _d);
        if (p.spin) _q.premultiply(_q2.setFromAxisAngle(p.axis, p.t * p.spin));
        M.setMatrixAt(n[p.type]++, _m.compose(p.pos, _q, _s.setScalar(p.scale)));
      }
      for (const s of stuck) if (s.t > 0) { const k = clamp(s.t / 1.2); meshes.arrow.setMatrixAt(n.arrow++, _m.compose(s.pos, s.quat, _s.set(k, k, 0.35 + 0.65 * k))); }
      for (const k in meshes) { const M = meshes[k]; if (M.count !== n[k] || n[k]) { M.count = n[k]; M.visible = n[k] > 0; M.instanceMatrix.needsUpdate = true; } }
    },
    reset() { wards.length = 0; while (live.length) release(live.length - 1); for (const s of stuck) s.t = 0; stuckHead = 0; sys.update(0); },
  };
  return sys;
}
