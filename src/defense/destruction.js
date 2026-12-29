import * as THREE from 'three';
import { HP, KEEP, GATE, PLATEAU_Y, CASTLE_UPGRADES } from '@core/config.js';
import { EV } from '@core/events.js';
import { createSurfaceMaterial, createSurfaceDepthMaterial } from '@core/surface.js';
import { bevelBox } from '@core/geo.js';
import { clamp, lerp, makeRng, rand, smoothstep } from '@core/utils.js';
import { createIronMaterial } from '@world/materials.js';
import { createRubble } from './rubble.js';
import { CLOSE_AT, stageFor } from './damage.js';
// ============================================================================
// DESTRUCTION — walls, gate and keep really come apart.
// The world's own materials are wrapped with: a chunk layer (every masonry chunk is a rigid body whose pose lives in a small float texture) and the
// shared damage layer (cracks where blows landed). Fallen chunks shatter into persistent rubble; repairs bring everything back in reverse.
// ============================================================================
const MAXC = 64, ROWS = 32, W4 = MAXC * 2 * 4, GRAV = 15;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _ax = new THREE.Vector3(), _c = new THREE.Vector3();
const PASS = new THREE.Vector3();

const CHUNK_VERT = {
  varyings: 'varying float vRow; varying vec4 vDmg; varying vec3 vRest; varying float vMoved;',
  vertexPars: /* glsl */`attribute float aRow, aChunk; uniform highp sampler2D uDmgTex, uChunkTex; vec4 ckT,ckQ,ckA; bool ckOn; vec3 ckRot(vec3 v){ return v+2.*cross(ckQ.xyz,cross(ckQ.xyz,v)+ckQ.w*v); }`,
  vertexMain: /* glsl */`{ int rw=int(aRow+.5); vRow=aRow; vDmg=texelFetch(uDmgTex,ivec2(0,rw),0); ckA=texelFetch(uDmgTex,ivec2(1,rw),0); int ci=int(floor(aChunk+.5)); ckOn=false; if(ci>=0&&ci<${MAXC}&&rw<${ROWS}){ ckT=texelFetch(uChunkTex,ivec2(ci*2,rw),0); ckQ=texelFetch(uChunkTex,ivec2(ci*2+1,rw),0); ckOn=ckT.w>.5; } vRest=(modelMatrix*vec4(position,1.)).xyz; vMoved=ckOn?1.:0.; }`,
  vertexNormal: 'if(ckOn) objectNormal=ckRot(objectNormal);',
  vertexPosition: 'if(ckOn) transformed=ckRot(transformed)+ckT.xyz;',
};
// gate leaves bulge inwards where the ram lands; the keep sinks and shears apart when it finally falls
const DOOR_VERT = 'if(ckA.y>0.){ vec2 e=vec2((transformed.x-ckA.x*1.5)*.75,(transformed.y-ckA.z)*.42); float k=exp(-dot(e,e)); transformed.z-=ckA.y*k; transformed.y-=ckA.y*k*.12; }';
const KEEP_VERT = /* glsl */`if(ckA.x>0.){ vec3 cell=floor(position/vec3(3.1,2.6,3.1)); float r=hash31(cell+4.); float t=clamp((ckA.x*1.45-.45*(1.-clamp(position.y/26.,0.,1.))-r*.12)/.9,0.,1.); float stand=step(position.y,2.2+8.5*hash31(vec3(floor(position.xz/2.6),7.))*smoothstep(5.,9.,max(abs(position.x),abs(position.z)))); float f=t*t*(1.-.93*stand); transformed.y-=f*(position.y*.80+1.2*r); transformed.xz+=(normalize(position.xz+.01)*(1.2+4.*r)+vec2(r-.5,fract(r*7.)-.5)*3.)*f*min(position.y*.09,1.3); transformed.x+=f*position.y*.10; }`;

function wrap(orig, dmg, uChunk, kind, { vert = '', extraFrag = '', name } = {}) {
  const base = { color: orig.color, roughness: orig.roughness, metalness: orig.metalness, side: orig.side, vertexColors: orig.vertexColors }, d = dmg.layer(kind, { rowFromRig: true, flat: true });
  const pre = { ...CHUNK_VERT, uniforms: { ...dmg.uniforms, uChunkTex: uChunk }, vertexPosition: '', vertexNormal: '', fragment: 's.P=vRest;' };
  const post = { vertexNormal: CHUNK_VERT.vertexNormal, vertexPosition: `${vert}\n${CHUNK_VERT.vertexPosition}`, fragment: `${extraFrag} s.P=vWPos;` };
  const defines = Object.assign({}, orig.defines); return createSurfaceMaterial({ name, base, defines, layers: [pre, ...(orig.userData.layers || []), d, post] });
}
export function createDestruction(game, dmg, damage) {
  const W = game.world, { bus } = game, rubble = createRubble(game), rng = makeRng(4242);
  const data = new Float32Array(W4 * ROWS), tex = new THREE.DataTexture(data, MAXC * 2, ROWS, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; let texDirty = false; const uChunk = { value: tex };
  const bodies = [], returning = [], wrapped = new Map(), attrs = { nav: 0 };
  const mat = (orig, kind, o) => { const k = orig.uuid + o.name; if (!wrapped.has(k)) { const m = wrap(orig, dmg, uChunk, kind, o); wrapped.set(k, { m, d: createSurfaceDepthMaterial(m) }); } return wrapped.get(k); };
  const adopt = (mesh, row, kind, o) => { const w = mat(mesh.material, kind, o); mesh.material = w.m; mesh.customDepthMaterial = w.d; const g = mesh.geometry, n = g.attributes.position.count; g.setAttribute('aRow', new THREE.Uint8BufferAttribute(new Uint8Array(n).fill(row), 1)); if (!g.attributes.aChunk) g.setAttribute('aChunk', new THREE.Float32BufferAttribute(new Float32Array(n).fill(-1), 1)); };

  // ---------------------------------------------------------------------------------------------------------------- chunk bookkeeping
  // rec = { ent, mesh, c(chunk), row, state: 0 home | 1 loosened | 2 flying | 3 lying | 4 gone | 5 returning, fallAt, backAt, loose }
  const idxOrig = new Map();
  function show(rec, on) { const g = rec.mesh.geometry, I = g.index; let o = idxOrig.get(g); if (!o) idxOrig.set(g, (o = I.array.slice())); const s = rec.c.indexStart, n = rec.c.indexCount; if (on) I.array.set(o.subarray(s, s + n), s); else I.array.fill(o[s], s, s + n); I.addUpdateRange(s, n); I.needsUpdate = true; rec.shown = on; }
  function pose(rec, p, q, on = true) { const o = rec.row * W4 + rec.c.index * 8; if (on) { _c.copy(rec.c.center).applyQuaternion(q); data[o] = p.x - _c.x; data[o + 1] = p.y - _c.y; data[o + 2] = p.z - _c.z; data[o + 3] = 1; data[o + 4] = q.x; data[o + 5] = q.y; data[o + 6] = q.z; data[o + 7] = q.w; } else data.fill(0, o, o + 8); texDirty = true; }
  const local = (ent, p, out) => { const y = ent.def ? ent.def.yaw : 0, dx = p.x - ent.position.x, dz = p.z - ent.position.z, c = Math.cos(y), s = Math.sin(y); return out.set(dx * c - dz * s, p.y - PLATEAU_Y, dx * s + dz * c); };
  const toWorld = (ent, p, out) => { const y = ent.def ? ent.def.yaw : 0, c = Math.cos(y), s = Math.sin(y); return out.set(ent.position.x + p.x * c + p.z * s, PLATEAU_Y + p.y, ent.position.z - p.x * s + p.z * c); };
  function launch(rec, vx, vy, vz, spin, delay = 0) {
    if (rec.state >= 2 && rec.state !== 5) return; if (rec.state === 5) returning.splice(returning.indexOf(rec), 1); if (!rec.shown) show(rec, true); rec.state = 2; rec.p = (rec.p || new THREE.Vector3()).copy(rec.c.center); rec.q = (rec.q || new THREE.Quaternion()).identity(); rec.v = (rec.v || new THREE.Vector3()).set(vx, vy, vz); rec.w = (rec.w || new THREE.Vector3()).set(rand(-1, 1), rand(-0.4, 0.4), rand(-1, 1)).normalize(); rec.spin = spin; rec.delay = delay; rec.bounce = 0; bodies.push(rec);
  }
  const heavy = (k) => k === 'body' || k === 'foundation' || k === 'walk' || k === 'turret' || k === 'balcony';
  function shatter(rec, wp) {
    const s = rec.c.size, big = heavy(rec.c.kind), wood = rec.c.kind === 'roof', n = big ? 7 : wood ? 0 : 3, own = rec.ent.kind === 'wall' ? rec.ent.index : -1; show(rec, false); rec.state = 4; pose(rec, null, null, false);
    for (let i = 0; i < n; i++) { _v.set(rec.p.x + rand(-0.5, 0.5) * Math.min(s.x, 2.4), rec.p.y + rand(-0.3, 0.3) * s.y, rec.p.z + rand(-0.5, 0.5) * Math.min(s.z, 3)); toWorld(rec.ent, _v, _w); const a = rand(0, 6.28), sp = rand(0.6, 3.4); rubble.spawn(own, _w.x, _w.y, _w.z, Math.sin(a) * sp, rand(0.5, 3.2), Math.cos(a) * sp, big ? rand(0.34, 0.95) : rand(0.25, 0.5), own < 0 ? 26 : 0); }
    game.fx.spawn('dust', wp, { scale: big ? 2.6 : 1.4 }); if (wood) game.fx.debris('wood', wp, 7, { dir: PASS.set(0, 1, 0), speed: 5, spread: 1, size: 0.35 }); else if (big && Math.random() < 0.5) game.fx.debris('stone', wp, 5, { dir: PASS.set(0, 1, 0), speed: 6, spread: 1, size: 0.22 }); game.audio.play(wood ? 'woodBreak' : 'stoneHit', wp, { volume: big ? 0.7 : 0.4, pitch: rand(0.7, 1) }); if (big) game.cameraCtl?.shake?.(0.08, wp);
  }
  function stepBodies(h) {
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i]; if (b.delay > 0) { b.delay -= h; continue; } b.v.y -= GRAV * h; b.p.addScaledVector(b.v, h); b.q.premultiply(_q.setFromAxisAngle(b.w, b.spin * h)); toWorld(b.ent, b.p, _w); const big = heavy(b.c.kind), rest = big ? Math.min(b.c.size.y, b.c.size.z) * 0.42 : 0.36, gy = W.heightAt(_w.x, _w.z) + rubble.heightAt(_w.x, _w.z) + rest;
      if (_w.y <= gy) {
        const keep = b.ent.kind === 'keep', lies = !big && !keep && b.c.kind !== 'roof';
        if (!lies || b.bounce > 3) { bodies.splice(i, 1); b.p.y += gy - _w.y; shatter(b, _w.setY(gy).clone()); continue; }
        b.p.y += gy - _w.y; b.bounce++; const sp = Math.abs(b.v.y); b.v.y = sp > 1.4 ? sp * 0.28 : 0; b.v.x *= 0.55; b.v.z *= 0.55; b.spin *= 0.45; if (sp > 3) { game.fx.spawn('dust', _w.clone(), { scale: 1.2 }); game.audio.play('stoneHit', _w, { volume: 0.4, pitch: rand(0.85, 1.15) }); }
        if (sp < 1.5) { bodies.splice(i, 1); b.state = 3; pose(b, b.p, b.q); continue; }
      }
      pose(b, b.p, b.q);
    }
    for (let i = returning.length - 1; i >= 0; i--) { const r = returning[i]; r.t += h * 1.7; if (r.t < 0) continue; if (!r.shown) show(r, true); const k = 1 - Math.min(1, r.t), e = k * k * k; if (r.t >= 1) { returning.splice(i, 1); r.state = 0; pose(r, null, null, false); toWorld(r.ent, _v.copy(r.c.center).setZ(r.c.center.z + (r.ent.kind === 'wall' ? r.c.size.z * 0.5 : 0)), _w); game.fx.spawn('repairDust', _w.clone(), { scale: 1.1 }); } else { _v.copy(r.c.center); _v.y += e * 1.1; _v.z += e * (r.c.center.z >= 0 ? 0.7 : -0.7); pose(r, _v, _q.setFromAxisAngle(_ax.set(1, 0, 0), e * 0.35)); } }
  }
  function comeBack(rec, delay) { if (rec.state === 0 || rec.state === 5) return; if (rec.state === 1) { rec.state = 0; pose(rec, null, null, false); return; } if (rec.state === 2) { const i = bodies.indexOf(rec); if (i >= 0) bodies.splice(i, 1); } if (rec.state === 3) { pose(rec, null, null, false); show(rec, false); } rec.state = 5; rec.t = -delay; returning.push(rec); }
  function loosen(rec, amt) { if (rec.state !== 0) return; rec.state = 1; const s = rec.seed; _v.copy(rec.c.center); _v.z += amt * (0.35 + s * 0.65) * (rec.seed2 > 0.25 ? 1 : -1); _v.x += amt * (rec.seed2 - 0.5) * 0.5; _v.y -= amt * 0.12; pose(rec, _v, _q.setFromAxisAngle(_ax.set(s - 0.2, (rec.seed2 - 0.5) * 0.7, (s - 0.5) * 0.8).normalize(), amt * 0.32)); }

  // ---------------------------------------------------------------------------------------------------------------- walls
  const walls = W.walls; rubble.initMound(walls.length, { def: { x: KEEP.x, z: KEEP.z, yaw: 0.2 }, position: { y: PLATEAU_Y }, kx: 3.3, ky: 3.4 });
  for (const w of walls) {
    w.row = dmg.alloc(); adopt(w.mesh, w.row, 'stone', { name: 'wallDmg' }); w.gapHalf = 2.35; w.sill = 0.7; rubble.initMound(w.index, w); const hero = 1 + Math.floor(rng() * 3), side = rng() < 0.5 ? -1 : 1; w.recs = w.chunks.map((c) => {
      const mid = c.col >= 1 && c.col <= 3, near = Math.abs(c.col - hero), r = rng(); let fallAt = 0, backAt = 0.3, loose = 0;
      if (c.kind === 'merlon') { fallAt = near === 0 ? 0.68 : near === 1 ? (r < 0.5 ? 0.56 : 0.33) : r < 0.4 ? 0.2 : 0.001; backAt = 0.80 + r * 0.12; loose = 0.62; } else if (c.kind === 'parapet') { fallAt = near === 0 ? 0.46 : near === 1 ? 0.3 : mid ? 0.12 : r < 0.5 ? 0.08 : 0; backAt = 0.7 + r * 0.05; loose = 0.5; }
      else if (c.kind === 'walk') { fallAt = near === 0 ? 0.33 : mid ? 0.001 : c.col === (side < 0 ? 0 : 4) ? 0.001 : 0; backAt = 0.62; loose = 0.36; } else if (c.kind === 'body') { fallAt = c.row === 3 && near === 0 ? 0.31 : mid ? 0.001 : c.row === 3 && c.col === (side < 0 ? 0 : 4) ? 0.001 : 0; backAt = [0.3, 0.32, 0.42, 0.52][c.row]; loose = c.row === 3 ? 0.35 : c.row === 2 && near <= 1 ? 0.24 : 0; } else if (c.kind === 'foundation') { fallAt = mid ? 0.001 : 0; backAt = 0.3; }
      return { ent: w, mesh: w.mesh, c, row: w.row, state: 0, shown: true, fallAt, backAt, loose, seed: rng(), seed2: rng() };
    });
    w.onDamage = (a, src, info) => hitWall(w, a, src, info); w.onHeal = () => syncWall(w, false);
  }
  function point(ent, info, src, out, yDefault) { if (info && info.point && info.point !== ent.position) return local(ent, info.point, out); if (src && src.position) { local(ent, src.position, out); out.y = yDefault + (src.height || 2) * 0.5 - 0.6; return out; } return out.set(rand(-2, 2), rand(1, 6), 3); }
  function hitWall(w, a, src, info) {
    const L = w.def.length / 2; point(w, info, src, _v, 1.2); _v.x = clamp(_v.x, -L, L); _v.y = clamp(_v.y, 0.3, 10.4); _v.z = _v.z >= 0 ? 1.66 : -1.6; const area = info && info.area;
    if (a >= 5) dmg.addHit(w.row, _v.x, _v.y, _v.z, clamp(0.75 + a * 0.013, 0.8, 3.4) * (area ? 0.7 : 1)); const t = info && info.type; if (t === 'fire' || (t === 'magic' && a > 20)) dmg.addBurn(w.row, _v.x, _v.y, _v.z, 2.1); w.lastHit = _v.x; w.lastFrom = _v.z;
    if (a >= 45 && !area) { toWorld(w, _v, _w); game.fx.debris('stone', _w.clone(), 6, { dir: PASS.set(w.def.normal.x, 0.7, w.def.normal.z), speed: 6, spread: 0.8, size: 0.2 }); game.fx.spawn('dust', _w.clone(), { scale: 1.5 }); }
    syncWall(w, true);
  }
  function syncWall(w, hurt) {
    const f = w.hp / w.maxHp; dmg.set(w.row, w.breached || f <= 0 ? 1 : 1 - f, 0, 0); if (!hurt) dmg.shrink(w.row, lerp(0.997, 0.93, f));
    if (f <= 0) return;                                            // the collapse is driven by the breach event
    if (hurt) for (const r of w.recs) { if (r.fallAt > f && r.state < 2) { const out = r.seed2 > 0.3 ? 1 : -1; launch(r, rand(-0.8, 0.8), rand(0.4, 1.6), out * rand(1.6, 3.4), rand(1.5, 4)); } else if (r.loose > f && r.state === 0) loosen(r, r.c.kind === 'body' ? 0.16 : 0.12); }
    else { if (!w.breached) { let d = 0; for (const r of w.recs) { if (r.state === 0 || r.state === 5) continue; if (f >= (r.state === 1 ? r.loose + 0.12 : r.backAt)) { comeBack(r, d); d += 0.07; } } rubble.setMound(w.index, clamp(1 - (f - CLOSE_AT) / 0.35) * (w.ruin ? 1 : 0)); if (f >= 0.66) w.ruin = false; rubble.clearOwner(w.index, clamp((f - 0.28) / 0.5)); } if (f >= 0.999) { for (const r of w.recs) if (r.state !== 0 && r.state !== 5) comeBack(r, 0); rubble.clearOwner(w.index, 1.1); dmg.clear(w.row); w.ruin = false; rubble.setMound(w.index, 0); } }
  }
  bus.on(EV.WALL_STAGE, ({ wall, stage, prev }) => { if (stage > prev && stage < 3) { for (let i = 0; i < 3; i++) { toWorld(wall, _v.set(rand(-3, 3), rand(5, 10), 1.8), _w); game.fx.spawn('dust', _w.clone(), { scale: stage === 2 ? 2.4 : 1.6 }); } game.audio.play('stoneCollapse', wall.position, { volume: 0.35 * stage, pitch: 1.25 }); game.cameraCtl?.shake?.(0.1 * stage, wall.position); } });
  function collapse(w) {
    dmg.set(w.row, 1, 0, 0); w.ruin = true; rubble.setMound(w.index, 1); const out = (w.lastFrom ?? 1) >= 0 ? -1 : 1;
    for (const r of w.recs) { if (r.fallAt <= 0) { if (r.loose > 0) loosen(r, 0.22); continue; } const row = r.c.kind === 'body' ? r.c.row : r.c.kind === 'foundation' ? 0 : 4 + (r.c.kind === 'walk' ? 0 : 0.5), lean = (r.seed < 0.62 ? out : -out); launch(r, rand(-0.9, 0.9) - Math.sign(r.c.center.x) * 0.5, rand(-0.4, 0.8), lean * (0.6 + row * 0.62) * rand(0.6, 1.25), rand(0.5, 1.9) * (0.5 + row * 0.25), row * 0.055 + r.seed * 0.14 + Math.abs(r.c.col - 2) * 0.07); }
    for (let i = 0; i < 5; i++) { toWorld(w, _v.set(-3.4 + i * 1.7, 1 + (i % 2) * 3.5, (i % 2 ? 1 : -1) * 2.2), _w); game.fx.spawn('dustBig', _w.clone(), { scale: 1.7 }); } toWorld(w, _v.set(0, 4.5, 0), _w); game.fx.spawn('stoneBurst', _w.clone(), { scale: 2.2 }); game.fx.debris('stone', _w.clone(), 26, { dir: PASS.set(w.def.normal.x * 0.4, 0.7, w.def.normal.z * 0.4), speed: 9, spread: 1, size: 0.34 });
    after(0.55, () => { for (let i = 0; i < 4; i++) { toWorld(w, _v.set(-3 + i * 2, 0.6, (i % 2 ? 1 : -1) * 4.2), _w); game.fx.spawn('dustBig', _w.clone(), { scale: 2 }); } game.cameraCtl?.shake?.(0.5, w.position); }); game.audio.play('stoneCollapse', w.position, { volume: 1 }); game.cameraCtl?.shake?.(0.75, w.position); game.cameraCtl?.wallCollapse?.(w);
  }
  bus.on(EV.WALL_BREACH, ({ wall }) => collapse(wall));

  // ---------------------------------------------------------------------------------------------------------------- gate
  const gate = W.gate, D = gate.doors.map((d) => ({ ...d, row: dmg.alloc(), a: 0, av: 0, fall: 0, fv: 0, base: d.pivot.position.clone() })), port = gate.portcullis, pBase = port.position.clone(), G = { burst: 0, shake: 0, vel: 0, bulge: 0, bulgeT: 0, ramY: 2.1, open: 0, portT: 0, sally: 0, sallyT: 0 }; gate.row = D[0].row;
  const HOLES = 'if(s.dist<140.){ vec4 hc=texture2D(uCrackTex,s.uv*vec2(.31,.22)+vRow*.37); if(vDmg.x>.62&&hc.a+vDmg.x*.55>1.22) discard; }';
  for (const d of D) { adopt(d.mesh, d.row, 'wood', { name: 'doorDmg', vert: DOOR_VERT, extraFrag: HOLES }); aux(d.row, d.side, 0, -1.1); d.mesh.geometry.setAttribute('aChunk', new THREE.Float32BufferAttribute(new Float32Array(d.mesh.geometry.attributes.position.count).fill(-1), 1)); }
  function aux(row, x, y, z, w = 0) { const o = (row * (dmg.data.length / dmg.rows)) + 4, a = dmg.data; if (a[o] === x && a[o + 1] === y && a[o + 2] === z && a[o + 3] === w) return; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = w; dmg.dirty = true; }
  // iron-bound gate upgrade: riveted bands that share the leaf's deformation
  const bandMat = createIronMaterial({ name: 'gateBands', objectSpace: true, rust: 0.25, layers: [{ ...CHUNK_VERT, uniforms: { ...dmg.uniforms, uChunkTex: uChunk }, vertexNormal: '', vertexPosition: DOOR_VERT }] }), bands = [];
  for (const d of D) for (let l = 1; l <= 3; l++) { const parts = [], ys = [[], [1.35, 3.6], [0.35, 2.45], [4.7]][l]; for (const y of ys) { const b = bevelBox(2.72, l === 2 ? 0.34 : 0.26, 0.07, 0.02); b.translate(0, y - 3.2, 0.24); parts.push(b); for (let i = 0; i < 7; i++) { const r = new THREE.SphereGeometry(0.055, 6, 4); r.translate(-1.2 + i * 0.4, y - 3.2, 0.285); parts.push(r); } } if (l === 3) for (const x of [-1.1, 1.1]) { const b = bevelBox(0.2, 4.2, 0.06, 0.02); b.translate(x, -0.8, 0.225); parts.push(b); }
    const g = mergeSimple(parts), n = g.attributes.position.count; g.setAttribute('aRow', new THREE.Uint8BufferAttribute(new Uint8Array(n).fill(d.row), 1)); g.setAttribute('aChunk', new THREE.Float32BufferAttribute(new Float32Array(n).fill(-1), 1)); const m = new THREE.Mesh(g, bandMat); m.castShadow = false; m.receiveShadow = true; m.visible = false; m.userData.level = l; d.mesh.add(m); bands.push(m); }
  gate.onDamage = (a, src, info) => {
    const f = gate.hp / gate.maxHp; if (info && info.point && info.point !== gate.position) _v.copy(info.point); else if (src && src.position) _v.set(src.position.x, PLATEAU_Y + (src.type === 'ram' ? 2 : 1.3), 0); else _v.set(rand(-2, 2), PLATEAU_Y + 2, 0); const x = clamp(_v.x, -2.7, 2.7), y = clamp(_v.y - PLATEAU_Y, 0.4, 5.6), area = info && info.area;
    if (a >= 4) for (const d of D) { const lx = x + d.side * 1.5 - d.base.x + d.side * 0 - (d.side > 0 ? 0 : 0); dmg.addHit(d.row, clamp(lx, -1.6, 1.6), y - 3.2, 0.2, clamp(0.5 + a * 0.011, 0.6, 2.4)); if (info && (info.type === 'fire' || info.type === 'magic')) dmg.addBurn(d.row, clamp(lx, -1.6, 1.6), y - 3.2, 0.2, 1.8); }
    if (a >= 40 && !area) { G.vel -= 2.4 + a * 0.012; G.ramY = lerp(G.ramY, y, 0.4); game.fx.spawn('woodHit', _w.set(x, PLATEAU_Y + y, GATE.passageZ1 - 1).clone(), { dir: PASS.set(0, 0.2, 1) }); game.fx.debris('wood', _w.clone(), 7, { dir: PASS, speed: 6, spread: 0.8, size: 0.22 }); game.fx.spawn('dust', _w.clone(), { scale: 1.5 }); } else if (a >= 8) G.vel -= 0.35;
    syncGate(f);
  };
  gate.onHeal = () => { for (const d of D) dmg.shrink(d.row, 0.985); syncGate(gate.hp / gate.maxHp); if (gate.hp >= gate.maxHp * 0.999) for (const d of D) { dmg.clear(d.row); } };
  gate.onStage = (s, p) => { if (s > p && s < 3) { _w.set(0, PLATEAU_Y + 2.4, GATE.passageZ1 - 0.8); game.fx.spawn('woodBurst', _w.clone(), { scale: 1 }); game.fx.debris('wood', _w.clone(), 16, { dir: PASS.set(0, 0.4, 1), speed: 7, spread: 1, size: 0.34 }); game.fx.debris('iron', _w.clone(), 5, { dir: PASS, speed: 6, spread: 1, size: 0.14 }); game.audio.play('woodBreak', _w, { volume: 1 }); } };
  function syncGate(f) { for (const d of D) dmg.set(d.row, gate.breached ? 0.95 : 1 - f, 0, 0); G.bulgeT = gate.breached ? 0.35 : clamp((0.8 - f) / 0.8) * 0.62; }
  bus.on(EV.GATE_BREACH, () => {
    G.open = 1; syncGate(0); _w.set(0, PLATEAU_Y + 3, GATE.passageZ1 - 1); game.fx.spawn('woodBurst', _w.clone(), { scale: 2.2 }); game.fx.spawn('dustBig', _w.clone(), { scale: 1.6 }); game.fx.debris('wood', _w.clone(), 30, { dir: PASS.set(0, 0.35, -1), speed: 11, spread: 0.9, size: 0.45 }); game.fx.debris('iron', _w.clone(), 12, { dir: PASS, speed: 9, spread: 1, size: 0.2 }); game.audio.play('gateBreak', _w, { volume: 1 }); game.cameraCtl?.shake?.(0.7, _w); after(0.5, () => { game.audio.play('portcullis', pBase, { volume: 0.9 }); game.fx.spawn('sparks', pBase.clone().setY(PLATEAU_Y + 4), { count: 26 }); }); after(1.05, () => { game.cameraCtl?.shake?.(0.35, pBase); game.fx.spawn('dustBig', _w.set(0, PLATEAU_Y + 0.6, 32).clone(), { scale: 1.3 }); game.audio.play('woodHit', _w, { volume: 1, pitch: 0.6 }); });
  });
  bus.on(EV.GATE_REPAIRED, () => { G.open = 0; syncGate(gate.hp / gate.maxHp); game.audio.play('portcullis', pBase, { volume: 0.7 }); game.fx.spawn('repairDust', _w.set(0, PLATEAU_Y + 3, 38).clone(), { scale: 2 }); });
  function stepGate(h) {
    G.vel += (-260 * G.shake - 13 * G.vel) * h; G.shake += G.vel * h; G.bulge += (G.bulgeT - G.bulge) * Math.min(1, h * 5);
    if (G.sallyT > 0) G.sallyT -= h; G.sally += ((G.sallyT > 0 && !G.open ? 1 : 0) - G.sally) * (1 - Math.exp(-2.6 * h)); if (G.sally < 0.002) G.sally = 0;      // opened for friends
    for (const d of D) {
      const flat = d.side > 0; // the right leaf is torn off its hinges, the left one swings wide and hangs crooked
      if (G.open) { if (flat) { d.fv += Math.sin(Math.min(1.5, d.fall) + 0.12) * 7.5 * h; d.fall += d.fv * h; if (d.fall > 1.5) { d.fall = 1.5; d.fv = d.fv > 0.6 ? -d.fv * 0.24 : 0; } } else { d.av += (9 * (1 - d.a / 1.75) - d.av * 1.1) * h; d.a += d.av * h; if (d.a > 1.72) { d.a = 1.72; d.av *= -0.3; } d.fall = Math.min(0.075, d.fall + h * 0.1); } }
      else { const k = 1 - Math.exp(-3.2 * h); d.a += (1.5 * G.sally - d.a) * (G.sally ? 1 - Math.exp(-6 * h) : k); d.fall += (0 - d.fall) * k; d.av = d.fv = 0; if (d.a < 0.002) d.a = 0; if (d.fall < 0.002) d.fall = 0; }
    }
    const pt = G.open ? 1 : 0; G.portT += (pt - G.portT) * (1 - Math.exp(-(pt ? 1.2 : 3) * h)); if (Math.abs(pt - G.portT) < 0.002) G.portT = pt;
  }
  function drawGate() {
    const j = G.shake; for (const d of D) { const p = d.pivot; p.rotation.order = 'YXZ'; p.rotation.y = -d.side * (d.a + Math.max(0, -j) * 0.035); p.rotation.x = -d.fall - j * 0.012 * (G.open ? 0 : 1); p.rotation.z = d.side < 0 && G.open ? -d.fall : 0; p.position.set(d.base.x, d.base.y + (d.side > 0 ? smoothstep(0.9, 1.5, d.fall) * 0.42 : 0), d.base.z + (G.open ? 0 : j * 0.06)); aux(d.row, d.side, G.bulge + Math.max(0, -j) * 0.25, G.ramY - 3.2); }
    const t = G.portT, dr = t < 0.35 ? 0 : (t - 0.35) / 0.65; port.position.set(pBase.x + (t > 0 ? Math.sin(t * 40) * 0.05 * (1 - t) : 0), pBase.y - smoothstep(0, 0.25, t) * 0.5 + smoothstep(0.5, 1, t) * 0.65 + smoothstep(0, 1, G.sally) * 4.6, pBase.z - dr * 0.6); port.rotation.set(-1.44 * dr * dr, 0, 0.16 * smoothstep(0, 0.3, t) * (1 - dr * 0.7));
  }

  // ---------------------------------------------------------------------------------------------------------------- keep
  const keep = W.keep; keep.row = dmg.alloc(); (keep.meshes || [keep.mesh]).forEach((m, i) => adopt(m, keep.row, i ? 'wood' : 'stone', { name: i ? 'keepRoofDmg' : 'keepDmg', vert: KEEP_VERT + ' vMoved=max(vMoved,ckA.x);', extraFrag: 'if(vMoved>.02){ vec3 a=dFdx(s.P),b=dFdy(s.P),c=dFdx(vWPos),d=dFdy(vWPos); if(dot(c,c)>4.*dot(a,a)||dot(d,d)>4.*dot(b,b)) discard; }' }));
  keep.recs = (keep.chunks || []).filter((c) => c.index < MAXC).map((c, i) => { const s = (i * 0.618 + 0.13) % 1; return { ent: keep, mesh: c.mesh || keep.mesh, c, row: keep.row, state: 0, shown: true, fallAt: c.kind === 'merlon' ? 0.12 + s * 0.68 : c.kind === 'balcony' ? 0.5 : c.kind === 'turret' ? 0.08 + s * 0.35 : 0.1 + s * 0.6, backAt: 0, loose: 0, seed: s, seed2: (s * 7.3) % 1 }; });
  // stone and roof meshes number their chunks separately: give the roof mesh its own pose row
  { const rowOf = new Map(); for (const r of keep.recs) { if (!rowOf.has(r.mesh)) { if (r.mesh === keep.mesh) rowOf.set(r.mesh, keep.row); else { const nr = dmg.alloc(); rowOf.set(r.mesh, nr); r.mesh.geometry.attributes.aRow.array.fill(nr); } } r.row = rowOf.get(r.mesh); r.backAt = Math.min(0.97, r.fallAt + 0.12); } keep.rows = [...new Set([keep.row, ...rowOf.values()])]; }
  const FIRE_SPOTS = [[9.4, 9.5, 3.2], [-9.4, 14, -2.4], [3.4, 17, 9.4], [-5.6, 11, 9.4], [6.2, 20.5, 9.2]], burning = []; let fall = 0;
  keep.onDamage = (a, src, info) => {
    const f = keep.hp / keep.maxHp; point(keep, info, src, _v, 1.2); const H = KEEP.half; const ax = Math.abs(_v.x), az = Math.abs(_v.z); if (ax > az) { _v.x = Math.sign(_v.x) * H; _v.z = clamp(_v.z, -H, H); } else { _v.z = Math.sign(_v.z) * H; _v.x = clamp(_v.x, -H, H); } _v.y = clamp(_v.y, 0.5, 23); if (a >= 6) dmg.addHit(keep.row, _v.x, _v.y, _v.z, clamp(1 + a * 0.014, 1, 4)); if (info && (info.type === 'fire' || info.type === 'magic')) dmg.addBurn(keep.row, _v.x, _v.y, _v.z, 2.6);
    if (a >= 40 && !(info && info.area)) { toWorld(keep, _v, _w); game.fx.debris('stone', _w.clone(), 8, { dir: PASS.set(Math.sign(_v.x) * (ax > az ? 1 : 0), 0.6, Math.sign(_v.z) * (ax > az ? 0 : 1)), speed: 7, spread: 0.8, size: 0.26 }); game.fx.spawn('dust', _w.clone(), { scale: 2 }); } syncKeep(f, true);
  };
  keep.onHeal = () => { dmg.shrink(keep.row, 0.99); syncKeep(keep.hp / keep.maxHp, false); };
  function syncKeep(f, hurt) {
    for (const r of keep.rows) dmg.set(r, (1 - f) * 0.92, f < 0.6 ? (0.6 - f) * 0.9 : 0, f < 0.35 ? 0.6 : 0); keep.stage = f <= 0 ? 3 : f < 0.35 ? 2 : f < 0.7 ? 1 : 0;
    if (hurt) { for (const r of keep.recs) if (r.fallAt > f && r.state < 2) { _v.copy(r.c.center).setY(0); const l = _v.length() || 1; launch(r, (_v.x / l) * rand(2, 4.4), rand(0.5, 2.2), (_v.z / l) * rand(2, 4.4), rand(1, 3), rand(0, 0.25)); } } else { let d = 0; for (const r of keep.recs) if (r.state >= 2 && r.state < 5 && f >= r.backAt) { comeBack(r, d); d += 0.06; } if (f > 0.999) dmg.clear(keep.row); }
    const want = f <= 0 ? 0 : f < 0.2 ? 5 : f < 0.35 ? 3 : f < 0.5 ? 2 : f < 0.65 ? 1 : 0; while (burning.length > want) for (const h of burning.pop()) h?.stop?.();
    while (burning.length < want) { const s = FIRE_SPOTS[burning.length]; toWorld(keep, _v.set(...s), _w); burning.push([game.fx.fire?.(_w.clone(), { scale: 1.9, kind: 'burning' }), game.fx.spawn('smokeColumn', _w.clone(), { duration: 9999, scale: 1.7 })]); game.fx.spawn('fireburst', _w.clone(), { scale: 1 }); }
  }
  function keepCollapse() {
    if (fall > 0) return; fall = 1e-3; after(0.9, () => rubble.setMound(walls.length, 1)); while (burning.length) for (const h of burning.pop()) h?.stop?.(); game.audio.play('stoneCollapse', keep.position, { volume: 1, pitch: 0.7 }); game.cameraCtl?.shake?.(1, keep.position); for (const r of keep.recs) if (r.state < 2) { _v.copy(r.c.center).setY(0); const l = _v.length() || 1; launch(r, (_v.x / l) * rand(1, 5), rand(1, 5), (_v.z / l) * rand(1, 5), rand(1, 3), rand(0, 0.8)); }
    for (let k = 0; k < 7; k++) after(k * 0.32, () => { for (let i = 0; i < 3; i++) { const a = rand(0, 6.28); _w.set(KEEP.x + Math.sin(a) * 9, PLATEAU_Y + rand(1, 16) * (1 - k / 8), KEEP.z + Math.cos(a) * 9); game.fx.spawn('dustBig', _w.clone(), { scale: 2.6 }); } game.fx.debris('stone', _w.clone(), 14, { dir: PASS.set(0, 0.8, 0), speed: 11, spread: 1, size: 0.6 }); game.cameraCtl?.shake?.(0.6, keep.position); for (let i = 0; i < 26; i++) { const a = rand(0, 6.28), d = rand(1, 12), sp = rand(1, 7); rubble.spawn(-1, KEEP.x + Math.sin(a) * d, PLATEAU_Y + rand(3, 16), KEEP.z + Math.cos(a) * d, Math.sin(a) * sp, rand(0, 5), Math.cos(a) * sp, rand(0.6, 2.1)); } if (k % 2 === 0) game.audio.play('stoneCollapse', keep.position, { volume: 0.8, pitch: 0.8 + k * 0.05 }); if (k === 1) game.fx.spawn('explosion', _w.set(KEEP.x, PLATEAU_Y + 6, KEEP.z + 8).clone(), { scale: 1.6 }); });
  }
  bus.on(EV.KEEP_DESTROYED, keepCollapse);

  // ---------------------------------------------------------------------------------------------------------------- castle upgrades, timers, reset
  const anchors = (() => { const parts = []; for (const r of [0.75, -0.75]) { const b = bevelBox(0.13, 1.25, 0.09, 0.025); b.rotateZ(r); parts.push(b); } const h = new THREE.SphereGeometry(0.13, 8, 6); h.translate(0, 0, 0.05); parts.push(h); const m = new THREE.InstancedMesh(mergeSimple(parts), createIronMaterial({ name: 'wallAnchors', objectSpace: true, rust: 0.3 }), walls.length * 6); m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true; m.name = 'anchors'; game.scene.add(m); return m; })();
  function layAnchors(level) { let n = 0; const m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1); for (const w of walls) for (let l = 0; l < level; l++) for (const x of [-3.05, 3.05]) { toWorld(w, _v.set(x * (w.def.length / 7.75), [3.35, 5.6, 7.45][l], 1.66), _w); anchors.setMatrixAt(n++, m4.compose(_w, _q.setFromAxisAngle(_ax.set(0, 1, 0), w.def.yaw), one)); } anchors.count = n; anchors.visible = n > 0; anchors.instanceMatrix.needsUpdate = true; }
  const timers = []; function after(t, fn) { timers.push({ t, fn }); }
  // ---------------------------------------------------------------------------------------------------------------- a siege that is closed and continued
  // stones: '0' in place, '1' loosened, '4' gone (what still flew or lay about is cleared away)
  const code = (L) => { let s = ''; for (const r of L) s += r.state === 0 || r.state === 5 ? '0' : r.state === 1 ? '1' : '4'; return /[14]/.test(s) ? s : ''; }, part = (t) => Math.round((t.hp / t.maxHp) * 1e5) / 1e5, share = (v) => clamp(Number(v) || 0);
  function stones(L, s, w) { if (typeof s === 'string' && s.length === L.length) L.forEach((r, i) => { if (s[i] === '4') { show(r, false); r.state = 4; } else if (s[i] === '1') loosen(r, w && w.breached ? 0.22 : r.c.kind === 'body' ? 0.16 : 0.12); }); }
  const keepSelf = () => ({ walls: walls.map((w) => [part(w), w.breached ? 1 : 0, w.ruin ? 1 : 0, code(w.recs)]), gate: [part(gate), gate.breached ? 1 : 0], keep: [part(keep), code(keep.recs)] });
  // everything as it was, without the noise of its fall
  function restore(q) {
    S.refreshHp();
    walls.forEach((w, i) => { const [f0, b, ruin, s] = q.walls?.[i] || [1, 0, 0, '']; const f = b ? share(f0) : Math.max(0.01, share(f0)); w.hp = f * w.maxHp; w.breached = !!b; w.alive = !b; w.ruin = !!(b || ruin); w.stage = b ? 3 : stageFor(f); stones(w.recs, s, w); dmg.set(w.row, b ? 1 : 1 - f, 0, 0); if (w.ruin) rubble.lay(w.index, b ? 1 : clamp(1 - (f - CLOSE_AT) / 0.35)); });
    { const [f0, b] = q.gate || [1, 0], f = b ? share(f0) : Math.max(0.01, share(f0)); gate.hp = f * gate.maxHp; gate.breached = !!b; gate.alive = !b; gate.stage = b ? 3 : stageFor(f); if (b) { G.open = G.portT = 1; for (const d of D) if (d.side > 0) d.fall = 1.5; else { d.a = 1.72; d.fall = 0.075; } } syncGate(f); G.bulge = G.bulgeT; }
    { const [f0, s] = q.keep || [1, ''], f = Math.max(0.01, share(f0)); keep.hp = f * keep.maxHp; stones(keep.recs, s); if (f < 0.9999) syncKeep(f, false); }
  }
  const S = {
    keep: keepSelf, restore,
    rubble, bodies, keepCollapse, gateAnim: G, after,
    // friends at the gate: call it every step while somebody of ours is in or near the passage. Returns true once the way is clear
    passGate() { if (gate.breached) return true; if (G.sallyT <= 0 && G.sally < 0.05) game.audio.play('portcullis', pBase, { volume: 0.45, pitch: 1.1 }); G.sallyT = 1.4; return G.sally > 0.55; },
    get collapsing() { return fall; },
    // hit points of the masonry: base, bought upgrades, then the realm's modifiers
    refreshHp() { const M = game.mods, U = game.defense?.upgrades || { walls: 0, gate: 0 }, s = M.mul('structure.hp'), set = (t, m) => { if (Math.abs(t.maxHp - m) > 0.5) damage.setMaxHp(t, m); }; const mw = HP.wall * (CASTLE_UPGRADES.walls.values[U.walls] || 1) * s * M.mul('wall.hp'); for (const w of walls) set(w, mw); set(gate, HP.gate * (CASTLE_UPGRADES.gate.values[U.gate] || 1) * s * M.mul('gate.hp')); set(keep, HP.keep * s * M.mul('keep.hp')); },
    setUpgrade(key, level) { if (key === 'walls') { const m = (CASTLE_UPGRADES.walls.values[level] || 1) * game.mods.mul('structure.hp') * game.mods.mul('wall.hp'); for (const w of walls) damage.setMaxHp(w, HP.wall * m); layAnchors(level); } else if (key === 'gate') { damage.setMaxHp(gate, HP.gate * (CASTLE_UPGRADES.gate.values[level] || 1) * game.mods.mul('structure.hp') * game.mods.mul('gate.hp')); for (const b of bands) b.visible = b.userData.level <= level; } },
    fixedUpdate(h) {
      stepBodies(h); rubble.fixedUpdate(h); stepGate(h); for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= h) <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } if (fall > 0 && fall < 1) { fall = Math.min(1, fall + h / 2.9); for (const r of keep.rows) aux(r, fall, 0, 0); }
    },
    update() { drawGate(); rubble.update(); if (texDirty) { tex.needsUpdate = true; texDirty = false; } },
    reset() {
      bodies.length = returning.length = timers.length = 0; data.fill(0); tex.needsUpdate = true; for (const [g, o] of idxOrig) { g.index.array.set(o); g.index.clearUpdateRanges(); g.index.needsUpdate = true; } while (burning.length) for (const h of burning.pop()) h?.stop?.(); fall = 0;
      for (const list of [...walls.map((w) => w.recs), keep.recs]) for (const r of list) { r.state = 0; r.shown = true; }
      for (const t of [...walls, gate, keep]) { t.maxHp = t.kind === 'wall' ? HP.wall : t.kind === 'gate' ? HP.gate : HP.keep; t.hp = t.maxHp; t.alive = true; t.breached = false; t.stage = 0; t.ruin = false; t.lastFrom = 1; dmg.clear(t.row); } for (const d of D) { dmg.clear(d.row); d.a = d.av = d.fall = d.fv = 0; } for (const r of keep.rows) dmg.clear(r);
      Object.assign(G, { shake: 0, vel: 0, bulge: 0, bulgeT: 0, ramY: 2.1, open: 0, portT: 0, sally: 0, sallyT: 0 }); rubble.reset(); S.setUpgrade('walls', 0); S.setUpgrade('gate', 0); drawGate();
    },
  };
  return S;
}
function mergeSimple(list) { const P = [], N = [], U = [], I = []; let b = 0; for (const g of list) { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(u.getX(i), u.getY(i)); } if (g.index) for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); else for (let i = 0; i < p.count; i++) I.push(b + i); b += p.count; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; }
