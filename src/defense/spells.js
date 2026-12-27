import * as THREE from 'three';
import { SPELLS, PLATEAU_Y, GATE, KEEP, CORNERS, WALL } from '@core/config.js';
import { EV } from '@core/events.js';
import { createSurfaceMaterial } from '@core/surface.js';
import { displace } from '@core/geo.js';
import { clamp, fbm2, makeRng, rand, smoothstep } from '@core/utils.js';
import { MAGE } from './towerGeo.js';
import { SPELL_COLOR } from './towers.js';
// ============================================================================
// SPELLS — each mage tower channels one spell at a time and has an independent cooldown for each of the three.
// ============================================================================
const CHARGE = { lightning: 0.6, frost: 0.8, meteor: 0.9 }, NAMES = ['lightning', 'frost', 'meteor'], WAVE_SPEED = 21, FALL = 1.25;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), tmp = [];
function iceGeometry() {                                 // three leaning hexagonal crystals on a common root
  const P = [], N = [], I = [], rng = makeRng(31); let b = 0; const tri = (a, c, d) => { const n = new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, a)).normalize(); for (const p of [a, c, d]) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); I.push(b++); } };
  for (const [ox, oz, r, h, tx, tz] of [[0, 0, 0.17, 1, 0.05, 0.03], [0.17, 0.06, 0.11, 0.58, 0.3, 0.1], [-0.12, 0.13, 0.095, 0.46, -0.24, 0.2]]) { const lo = [], hi = [], k = 6; for (let i = 0; i < k; i++) { const a = -(i / k) * 6.283 + rng() * 0.45, rr = r * (0.8 + rng() * 0.4), hh = h * (0.62 + rng() * 0.16); lo.push(new THREE.Vector3(ox + Math.cos(a) * rr, -0.12, oz + Math.sin(a) * rr)); hi.push(new THREE.Vector3(ox + tx * hh + Math.cos(a) * rr * 0.82, hh, oz + tz * hh + Math.sin(a) * rr * 0.82)); } const tip = new THREE.Vector3(ox + tx * h + r * 0.2, h, oz + tz * h);
    for (let i = 0; i < k; i++) { const j = (i + 1) % k; tri(lo[i], lo[j], hi[i]); tri(lo[j], hi[j], hi[i]); tri(hi[i], hi[j], tip); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); g.setIndex(I); return g;
}
const ICE = { fragment: /* glsl */`
  vec3 r=refract(-s.V,s.normal,.76); float fr=pow(1.-clamp(dot(s.normal,s.V),0.,1.),3.); vec3 q=s.P*1.7+r*.55; vec4 a=texture2D(uNoiseTex,q.xz*.33+q.y*.21),b=texture2D(uCellTex,q.xy*.42+q.z*.3);
  float frac=smoothstep(.10,.0,b.g)*.8+smoothstep(.62,.8,a.b)*.5; float base=1.-smoothstep(-.05,.45,s.O.y);
  vec3 deep=vec3(.045,.16,.235),pale=vec3(.50,.70,.80); s.albedo=mix(deep,pale,clamp(frac+base*.75+fr*.4,0.,1.)); s.roughness=mix(.07,.55,clamp(frac*.6+base,0.,1.)); s.metalness=0.;
  float back=pow(max(dot(-s.V,uSunDir),0.),3.); s.emissive+=uSunColor*vec3(.45,.7,.8)*back*.12+(uAmbSky*.42+vec3(.016,.036,.048))*(.35+fr*1.7)*vec3(.55,.9,1.1); s.ao*=1.-.4*base;` };
const molten = (uCrack) => ({ uniforms: { uCrackTex: { value: uCrack } }, fragmentPars: 'uniform sampler2D uCrackTex;', fragment: /* glsl */`
  vec3 w=triWeights(s.ON,5.); vec4 c=triTex(uCrackTex,s.O*.42,w); vec4 n=triTex(uNoiseTex,s.O*.6+uTime*.03,w); float lead=smoothstep(-.3,.95,s.ON.z);
  float cr=1.-smoothstep(.02,.16+.34*lead,c.r); float hair=1.-smoothstep(.0,.16+.2*lead,c.b); float hot=clamp(cr+hair*.45+lead*smoothstep(.35,.75,n.r)*.6,0.,1.5);
  s.albedo=vec3(.045,.032,.027)*(.5+n.b); s.roughness=.92; float fl=.8+.25*sin(uTime*21.+n.r*9.); vec3 heat=mix(vec3(1.25,.12,.01),vec3(2.4,1.0,.24),clamp(hot*hot,0.,1.)); s.emissive+=heat*hot*(1.3+2.1*lead)*fl;` });

const KEYS = Object.fromEntries(['lightning', 'frost', 'meteor'].map((n) => [n, { cd: `spell.${n}.cooldown`, dmg: `spell.${n}.damage`, rad: `spell.${n}.radius` }]));
export function createSpells(game, towers, damage, dmg) {
  const { fx, audio, bus } = game, structures = towers.structures, auto = { lightning: true, frost: true, meteor: true };
  const MAXI = 330, ice = new THREE.InstancedMesh(iceGeometry(), createSurfaceMaterial({ name: 'ice', base: { roughness: 0.1 }, layers: [ICE] }), MAXI); ice.count = 0; ice.visible = false; ice.frustumCulled = false; ice.castShadow = true; ice.receiveShadow = true; ice.name = 'ice'; game.scene.add(ice);
  const shards = Array.from({ length: MAXI }, () => ({ on: false, x: 0, y: 0, z: 0, q: new THREE.Quaternion(), h: 1, r: 1, t: 0, end: 0, broke: false })); let head = 0, iceOn = 0;
  const rg = new THREE.IcosahedronGeometry(1, 4); displace(rg, (v) => { const n = (fbm2(v.x * 1.3 + 4, v.y * 1.3 + v.z, 4) + fbm2(v.z * 1.4 + 9, v.y * 1.2 - v.x, 4)) * 0.5; v.multiplyScalar(0.72 + n * 0.62); }); const rock = new THREE.InstancedMesh(rg, createSurfaceMaterial({ name: 'meteor', layers: [molten(dmg.uniforms.uCrackTex.value)] }), 4); rock.count = 0; rock.visible = false; rock.frustumCulled = false; rock.name = 'meteor'; game.scene.add(rock);
  const casts = [], waves = [], meteors = [], jumps = []; let darken = 0;
  const live = (e) => e && e.alive && !e.dead, ready = (s) => s.type === 'mage' && s.alive && s.build >= 1, crystal = (s, out) => out.set(s.position.x, s.position.y + MAGE.crystalY + 0.15, s.position.z), power = (s) => towers.stat(s, 'power') || 1, near = (x, z, r) => game.enemies.queryRadius(x, z, r, tmp) || tmp;
  const cdOf = (s, n) => SPELLS[n].cooldown * (towers.stat(s, 'cooldown') || 1) * game.mods.mul(KEYS[n].cd), boost = (n) => game.mods.mul(KEYS[n].dmg), wide = (n) => SPELLS[n].radius * game.mods.mul('spell.radius') * game.mods.mul(KEYS[n].rad);

  function begin(s, name, point, target, manual) {
    const m = s.mage, c = { s, name, t: 0, dur: CHARGE[name], point: point ? new THREE.Vector3(point.x, game.world.heightAt(point.x, point.z), point.z) : null, target, manual, pos: crystal(s, new THREE.Vector3()), fx: [] }; m.busy = c; m.cds[name] = cdOf(s, name); m.want = SPELL_COLOR[name]; m.wantCharge = 1; casts.push(c);
    const col = { lightning: 0x9fc4ff, frost: 0x86e6ff, meteor: 0xff7a30 }[name]; c.fx.push(fx.attach('charge', c.pos, { color: col, duration: c.dur })); audio.play('charge', c.pos, { volume: 0.55, pitch: name === 'meteor' ? 0.7 : name === 'frost' ? 1.25 : 1.05 });
    if (name === 'meteor') startMeteor(c); if (name === 'frost') fx.spawn('runeCircle', c.point, { radius: SPELLS.frost.radius * 0.5, duration: c.dur + 0.3, color: 0x7fdcff, kind: 'cast' });
    s.shots++; bus.emit(EV.SPELL_CAST, { spell: name, manual: !!manual, tower: s, position: c.point || s.position, point: c.point }); return true;
  }
  function finish(c) { const m = c.s.mage; if (m && m.busy === c) { m.busy = null; m.wantCharge = 0; m.fade = 0.5; } for (const h of c.fx) h?.stop?.(); }

  // masonry in the way: spells rise over the wall head instead of passing through the stone
  function masonryTop(x, z) {
    if (Math.abs(x) < 12.6 && Math.abs(z - GATE.z) < 5.6) return PLATEAU_Y + 16.5; if (Math.abs(x - KEEP.x) < KEEP.half + 2.5 && Math.abs(z - KEEP.z) < KEEP.half + 2.5) return PLATEAU_Y + KEEP.height + 6;
    for (const c of CORNERS) if (Math.hypot(x - c.x, z - c.z) < c.r + 0.8) return PLATEAU_Y + 17; for (const w of game.world.walls) { if (w.hp <= 0) continue; const d = w.def, dx = d.b.x - d.a.x, dz = d.b.z - d.a.z, t = clamp(((x - d.a.x) * dx + (z - d.a.z) * dz) / (dx * dx + dz * dz)); if (Math.hypot(x - d.a.x - dx * t, z - d.a.z - dz * t) < 2.6) return PLATEAU_Y + WALL.height + WALL.parapet + 0.8; } return -1e3;
  }
  function route(a, b, depth = 2) {
    let bu = -1, be = 0; for (let i = 1; i < 28; i++) { const u = i / 28, e = masonryTop(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u) - (a.y + (b.y - a.y) * u); if (e > be) { be = e; bu = u; } }
    if (bu < 0 || !depth) return [a, b]; const m = a.clone().lerp(b, bu); m.y += be + 0.7; return [...route(a, m, depth - 1), ...route(m, b, depth - 1).slice(1)];
  }
  // ------------------------------------------------------------------------------------------------ chain lightning
  function lightning(c) {
    const S = SPELLS.lightning, hit = []; let e = live(c.target) ? c.target : pickStrike(c.s, c.point); if (!e) return; let a = S.damage * power(c.s) * boost('lightning');
    for (let i = 0; i < S.chains && e; i++) { hit.push(e); jumps.push({ t: i * 0.075, s: c.s, e, from: i === 0 ? c.pos : null, prev: i ? hit[i - 1] : null, a, i }); a *= 0.84; let best = null, bd = S.chainRange * S.chainRange; for (const o of near(e.position.x, e.position.z, S.chainRange)) { if (!live(o) || hit.includes(o)) continue; const d = o.position.distanceToSquared(e.position) * (o.kind === 'siege' || o.boss ? 0.5 : 1); if (d < bd) { bd = d; best = o; } } e = best; }
    fx.flash(c.pos, 0xa9ccff, 90, 34, 0.25); audio.play('lightning', c.pos, { volume: 1, pitch: rand(0.94, 1.06) }); game.cameraCtl?.shake?.(0.12, c.pos);
  }
  const aim = (e, out) => (e.aimPoint ? (e.aimPoint(out), out) : out.copy(e.position).setY(e.position.y + (e.height || 2) * 0.6));
  function strike(j) {
    const a = j.from ? j.from.clone() : aim(j.prev, new THREE.Vector3()), b = aim(j.e, new THREE.Vector3()), R = j.from ? route(a, b) : [a, b], pts = [a]; for (let q = 1; q < R.length; q++) { const A = R[q - 1], B = R[q], L = A.distanceTo(B), n = Math.max(R.length > 2 ? 2 : 3, Math.round(L / 4.5)), k = Math.min(1.5, L * 0.05); for (let i = 1; i < n; i++) pts.push(A.clone().lerp(B, i / n).add(_v.set(rand(-k, k), rand(-k * 0.3, k), rand(-k, k)))); pts.push(B); }
    fx.lightning(pts, { width: j.i === 0 ? 0.34 : 0.2, duration: j.i === 0 ? 0.42 : 0.32, branches: j.i === 0 ? 5 : 2 }); fx.spawn('lightningImpact', b.clone(), { scale: j.i === 0 ? 1.25 : 0.85 }); if (j.i && j.i % 2 === 0) audio.play('lightning', b, { volume: 0.3, pitch: 1.4 });
    if (live(j.e)) { damage.applyDamage(j.e, j.a, j.s, { type: 'lightning', point: b }); if (live(j.e)) game.enemies.applyStatus(j.e, 'stun', { duration: j.e.boss || j.e.kind === 'siege' ? 0.2 : 0.55, source: j.s }); }
  }
  // ------------------------------------------------------------------------------------------------ frost nova
  function frost(c) {
    const S = SPELLS.frost, p = c.point, R = wide('frost'); { const way = route(c.pos.clone(), p.clone()), path = way.length > 2 ? new THREE.CatmullRomCurve3(way, false, 'centripetal').getSpacedPoints(16) : way; fx.beam(way[0], way[way.length - 1], { path, color: 0x9fe8ff, width: 0.34, duration: 0.45 }); }
    fx.spawn('frostNova', p.clone(), { radius: R, duration: S.duration }); fx.flash(p.clone().setY(p.y + 2), 0x8fe4ff, 70, 30, 0.5); audio.play('frost', p, { volume: 1 }); game.cameraCtl?.shake?.(0.15, p);
    waves.push({ s: c.s, p: p.clone(), r: 0, R, a: S.damage * power(c.s) * boost('frost'), done: new Set() });
    for (let i = 0; i < 88; i++) { const u = i / 88, ang = i * 2.39996 + rand(-0.25, 0.25), d = R * (i % 3 === 0 ? rand(0.86, 1) : Math.sqrt(u) * 0.95); if (d < 1) continue; const sx = Math.sin(ang), cz = Math.cos(ang); addShard(p.x + sx * d, p.z + cz * d, sx, cz, (0.55 + 1.5 * Math.pow(d / R, 2.2)) * rand(0.6, 1.35), d / WAVE_SPEED, S.duration * rand(0.78, 1)); }
  }
  function addShard(x, z, dx, dz, h, delay, life) { const o = shards[head]; head = (head + 1) % MAXI; if (!o.on) iceOn++; o.on = true; o.x = x; o.z = z; o.y = game.world.heightAt(x, z) - 0.06; _v.set(dx * 0.42 + rand(-0.2, 0.2), 1, dz * 0.42 + rand(-0.2, 0.2)).normalize(); o.q.setFromUnitVectors(UP, _v).multiply(_q2.setFromAxisAngle(UP, rand(0, 6.28))); o.h = h; o.r = h * rand(0.85, 1.4); o.t = -delay; o.end = life; o.broke = false; }
  function stepWave(w, h) {
    w.r += WAVE_SPEED * h; const S = SPELLS.frost, list = near(w.p.x, w.p.z, Math.min(w.r, w.R) + 1); for (let i = 0; i < list.length; i++) { const e = list[i]; if (!live(e) || w.done.has(e)) continue; w.done.add(e); game.enemies.applyStatus(e, 'frost', { duration: S.duration, factor: S.slow, source: w.s }); damage.applyDamage(e, w.a, w.s, { type: 'frost', point: aim(e, _w).clone(), area: true }); if (w.done.size < 14) { const a = rand(0, 6.28); addShard(e.position.x + Math.sin(a) * 0.5, e.position.z + Math.cos(a) * 0.5, Math.sin(a), Math.cos(a), rand(0.7, 1.3) * Math.min(2.2, e.radius || 0.6), 0, S.duration * 0.75); } } return w.r > w.R + 1;
  }
  // ------------------------------------------------------------------------------------------------ meteor
  function startMeteor(c) {
    const S = SPELLS.meteor, p = c.point, a = Math.atan2(p.x - c.s.position.x, p.z - c.s.position.z) + rand(-0.5, 0.5), from = new THREE.Vector3(p.x - Math.sin(a) * 52, p.y + 96, p.z - Math.cos(a) * 52); meteors.push({ s: c.s, t: 0, T: S.delay + 0.35, p: p.clone(), from, pos: from.clone(), dir: new THREE.Vector3().subVectors(p, from).normalize(), trail: null, a: S.damage * power(c.s) * boost('meteor'), spin: rand(0, 6), size: 2.1 });
    fx.spawn('runeCircle', p, { radius: S.radius * 0.92, duration: S.delay + 0.3, kind: 'meteor' });
  }
  function stepMeteor(m, h) {
    m.t += h; const u = (m.t - (m.T - FALL)) / FALL, S = SPELLS.meteor; if (u < 0) return false; if (!m.trail) { m.trail = fx.attach('meteorTrail', m.pos, { scale: 1.5 }); audio.play('meteorFall', m.p, { volume: 1 }); }
    m.pos.lerpVectors(m.from, m.p, clamp(Math.pow(u, 1.25))); if (u < 1) return false; const up = m.p.clone().setY(m.p.y + 0.4); m.trail?.stop?.(); fx.spawn('meteorImpact', m.p.clone(), { scale: 1.25 }); fx.spawn('shockwave', up, { radius: S.radius * 1.5, color: 0xffa050 }); fx.debris('stone', up, 18, { dir: new THREE.Vector3(0, 1, 0), speed: 14, spread: 1, size: 0.45 }); fx.flash(up.clone().setY(up.y + 3), 0xff9040, 260, 60, 0.7); fx.spawn('groundFire', m.p.clone(), { radius: 3.4, duration: 5 }); audio.play('meteorImpact', m.p, { volume: 1 }); game.cameraCtl?.shake?.(1, m.p);
    damage.applyArea(up, wide('meteor'), m.a, m.s, { team: 'attacker', type: 'magic', cls: 'fire', falloff: 0.6, onHit: (e) => { if (!live(e) || e.kind === 'siege') return; const dx = e.position.x - m.p.x, dz = e.position.z - m.p.z, d = Math.hypot(dx, dz) || 1; game.enemies.knockback(e, dx / d, dz / d, (e.boss ? 2 : 13) * (1.15 - d / S.radius)); } }); return true;
  }

  // ------------------------------------------------------------------------------------------------ choosing targets
  function pickStrike(s, p) { let b = null, bs = -1e9; for (const e of near(s.position.x, s.position.z, towers.stat(s, 'range'))) { if (!live(e)) continue; const k = (p ? -Math.hypot(e.position.x - p.x, e.position.z - p.z) * 3 : 0) + (e.type === 'mage' ? 30 : 0) + Math.min(40, e.hp * 0.12) - Math.hypot(e.position.x, e.position.z - 34) * 0.35; if (k > bs) { bs = k; b = e; } } return b; }
  const cand = [], best = { v: 0, p: new THREE.Vector3() };
  function cluster(s, r, lead) {                         // densest spot inside the reach, led by the walking speed
    cand.length = 0; for (const e of near(s.position.x, s.position.z, towers.stat(s, 'range'))) if (live(e)) cand.push(e); let top = null; best.v = 0; const step = Math.max(1, Math.floor(cand.length / 24)); for (let i = 0; i < cand.length; i += step) { const e = cand[i]; let v = 0; for (const o of cand) { const d = (o.position.x - e.position.x) ** 2 + (o.position.z - e.position.z) ** 2; if (d < r * r) v += o.boss ? 6 : o.kind === 'siege' ? 3 : o.type === 'mage' ? 2 : 1; } if (v > best.v) { best.v = v; top = e; } }
    if (!top) return null; const vel = top.velocity, k = vel && top.state !== 'attacking' ? lead : 0; return best.p.set(top.position.x + (vel ? vel.x * k : 0), 0, top.position.z + (vel ? vel.z * k : 0));
  }
  function think(s) {
    const c = s.mage.cds; if (auto.meteor && c.meteor <= 0) { const p = cluster(s, SPELLS.meteor.radius * 0.7, 1.9); if (p && best.v >= 5) return begin(s, 'meteor', p, null, false); }
    if (auto.frost && c.frost <= 0) { const p = cluster(s, SPELLS.frost.radius * 0.75, 0.8); if (p && best.v >= 4) return begin(s, 'frost', p, null, false); }
    if (auto.lightning && c.lightning <= 0) { const e = pickStrike(s, null); if (e) return begin(s, 'lightning', e.position, e, false); } return false;
  }
  return {
    auto, casts, meteors, shards, setAuto(n, v) { if (n in auto) auto[n] = !!v; },
    spellStatus(n) { let any = false, rem = Infinity, cd = SPELLS[n].cooldown; for (const s of structures) if (ready(s)) { const r = Math.max(s.mage.cds[n], s.mage.busy ? 0.05 : 0); if (!any || r < rem) { rem = r; cd = cdOf(s, n); } any = true; } return { available: any, ready: any && rem <= 0, remaining: any ? Math.max(0, rem) : 0, cooldown: cd, auto: auto[n] }; },
    castSpell(n, point, { manual = true } = {}) {
      if (!SPELLS[n]) return false; let who = null, bd = Infinity; for (const s of structures) { if (!ready(s) || s.mage.busy || s.mage.cds[n] > 0) continue; const d = point ? Math.hypot(point.x - s.position.x, point.z - s.position.z) : 0; if (point && n !== 'lightning' && d > towers.stat(s, 'range') + SPELLS[n].radius * 0.4) continue; if (n === 'lightning' && !pickStrike(s, point)) continue; if (d < bd) { bd = d; who = s; } } if (!who) return false;
      if (n === 'lightning') { const e = pickStrike(who, point); return begin(who, n, e.position, e, manual); } const p = point || cluster(who, SPELLS[n].radius * 0.7, n === 'meteor' ? 1.9 : 0.8); return p ? begin(who, n, p, null, manual) : false;
    },
    fixedUpdate(h) {
      for (const s of structures) { if (s.type !== 'mage') continue; const m = s.mage; for (const n of NAMES) if (m.cds[n] > 0) m.cds[n] = Math.max(0, m.cds[n] - h); if (m.fade > 0 && (m.fade -= h) <= 0 && !m.busy) m.want = SPELL_COLOR.idle; if (!ready(s) || m.busy) continue; m.scan = (m.scan ?? rand(0, 0.5)) - h; if (m.scan <= 0) { m.scan = 0.45; think(s); } }
      for (let i = casts.length - 1; i >= 0; i--) { const c = casts[i]; c.t += h; if (c.s.alive && c.t < c.dur) continue; casts.splice(i, 1); if (c.s.alive) { if (c.name === 'lightning') lightning(c); else if (c.name === 'frost') frost(c); else fx.flash(c.pos, 0xff8a40, 90, 30, 0.35); } finish(c); }
      for (let i = jumps.length - 1; i >= 0; i--) { const j = jumps[i]; if ((j.t -= h) <= 0) { jumps.splice(i, 1); strike(j); } }
      for (let i = waves.length - 1; i >= 0; i--) if (stepWave(waves[i], h)) waves.splice(i, 1);
      let want = 0; for (let i = meteors.length - 1; i >= 0; i--) { const m = meteors[i]; if (stepMeteor(m, h)) meteors.splice(i, 1); else want = Math.max(want, smoothstep(0, m.T * 0.6, m.t)); }
      if (want > 0 || darken > 0) { darken += (want - darken) * (1 - Math.exp(-(want > darken ? 4 : 1.8) * h)); if (want === 0 && darken < 0.004) darken = 0; if (game.world.env) game.world.env.darken = darken; }
    },
    update(dt) {
      if (iceOn > 0 || ice.visible) { let n = 0; for (const o of shards) { if (!o.on) continue; o.t += dt; if (o.t <= 0) continue; const g = clamp(o.t / 0.28), up = g < 1 ? 1 - Math.pow(1 - g, 3) * (1 - g * 0.5) : 1; let k = up * (1 + 0.12 * Math.sin(g * 3.14)); if (o.t > o.end) { if (!o.broke) { o.broke = true; if (Math.random() < 0.35) fx.debris('ice', _v.set(o.x, o.y + o.h * 0.4, o.z).clone(), 3, { dir: UP, speed: 3.5, spread: 1, size: 0.16 * o.h + 0.05, life: 2 }); } k *= 1 - (o.t - o.end) / 0.16; if (k <= 0) { o.on = false; iceOn--; continue; } } ice.setMatrixAt(n++, _m.compose(_v.set(o.x, o.y, o.z), o.q, _s.set(o.r * (0.4 + 0.6 * k), o.h * k, o.r * (0.4 + 0.6 * k)))); } ice.count = n; ice.visible = n > 0; ice.instanceMatrix.needsUpdate = true; }
      let n = 0; for (const m of meteors) if (m.trail && n < 4) { m.spin += dt * 2.6; _q.setFromUnitVectors(_v.set(0, 0, 1), m.dir).multiply(_q2.setFromAxisAngle(_v.set(0, 0, 1), m.spin)); rock.setMatrixAt(n++, _m.compose(m.pos, _q, _s.setScalar(m.size))); } if (n || rock.visible) { rock.count = n; rock.visible = n > 0; rock.instanceMatrix.needsUpdate = true; }
    },
    reset() { for (const c of casts) for (const h of c.fx) h?.stop?.(); for (const m of meteors) m.trail?.stop?.(); casts.length = waves.length = meteors.length = jumps.length = 0; for (const o of shards) o.on = false; iceOn = head = 0; ice.count = rock.count = 0; ice.visible = rock.visible = false; darken = 0; if (game.world.env) game.world.env.darken = 0; auto.lightning = auto.frost = auto.meteor = true; },
  };
}
