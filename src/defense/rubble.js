import * as THREE from 'three';
import { bevelBox, displace } from '@core/geo.js';
import { clamp, fbm2, makeRng, rand, smoothstep } from '@core/utils.js';
import { createStoneMaterial } from '@world/materials.js';
// ============================================================================
// RUBBLE — loose stones with simple rigid-body motion (one instanced mesh) and the talus mounds that fill a breach (another one).
// Stones belong to an owner (wall index or -1) so a repaired wall can take its stones back.
// ============================================================================
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _ax = new THREE.Vector3(), _e = new THREE.Euler();
// broken blocks: crisp grain, chipped pale edges and mortar dust lying on every upward face
const DUST = { fragment: /* glsl */`vec3 w=triWeights(s.ON,6.); vec4 n=triTex(uNoiseTex,s.O*.55+s.P*.11,w),m=triTex(uNoiseTex,s.O*2.1,w); float g=dot(s.albedo,vec3(.3,.5,.2)); s.albedo=mix(vec3(g)*vec3(1.06,1.,.86),s.albedo,.35)*(.50+.4*m.b); float up=smoothstep(.15,.85,s.Ng.y); float d=clamp(up*.55+smoothstep(.45,.75,n.r)*.45,0.,1.)*(.4+.8*m.r); s.albedo=mix(s.albedo,vec3(.30,.262,.20),d*.6); s.roughness=.96; s.normal=perturbNormal(s.normal,s.P,(m.b*.006+n.b*.016)*(1.-smoothstep(12.,40.,s.dist)));` };
const CORE = { fragment: /* glsl */`vec3 w=triWeights(s.ON,5.); vec3 p=s.P; vec4 c=triTex(uCellTex,p*.40,w),k=triTex(uCellTex,p*1.15+.3,w),n=triTex(uNoiseTex,p*.35,w); float g=smoothstep(.02,.16,c.g),g2=smoothstep(.02,.2,k.g); vec3 st=mix(vec3(.15,.128,.10),vec3(.31,.275,.22),c.b)*(.65+.5*n.b); vec3 mo=mix(vec3(.125,.102,.075),vec3(.245,.21,.16),k.b)*(.7+.3*g2); s.albedo=mix(mo,st,g*step(.35,fract(c.b*7.3))); s.albedo=mix(s.albedo,vec3(.27,.235,.18),smoothstep(.5,.8,n.r)*.4); s.ao*=mix(.62,1.,max(g,g2*.7)); s.roughness=.97; float fa=c.b*37.,fb=k.b*51.; vec3 tl=vec3(cos(fa),sin(fa*1.7),sin(fa))*.42*g+vec3(cos(fb),0.,sin(fb))*.25*(1.-g); s.normal=normalize(s.normal+(tl-s.normal*dot(tl,s.normal))*(1.-smoothstep(25.,80.,s.dist))); s.albedo*=mix(.5,1.,max(g,g2*.6));` };
export const MOUND = { hx: 4.4, hz: 6.4, h: 1.25 };
// height of a unit mound at local coordinates (x along the wall, z outward), 0..1. Low saddle in the middle so soldiers can climb through.
export function moundShape(x, z) { const u = x / MOUND.hx, v = z / MOUND.hz, r = Math.hypot(u, v); if (r >= 1) return 0; const base = Math.pow(1 - r, 0.85) * (1 - 0.35 * smoothstep(0.7, 0, Math.abs(u))) * 1.25; return Math.max(0, Math.min(1.1, base)); }
function stSet(g, mode, tint = 0) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = mode; a[i * 3 + 2] = tint; } g.setAttribute('aSt', new THREE.BufferAttribute(a, 3)); return g; }

export function createRubble(game, cap = 760, mounds = 25) {
  const rng = makeRng(77), geo = stSet(bevelBox(1, 0.72, 0.86, 0.1, rng, 0.26), 0, 0.1), mesh = new THREE.InstancedMesh(geo, createStoneMaterial({ name: 'rubbleStone', objectSpace: true, trim: true, tint: 0xe6e4e0, layers: [DUST] }), cap); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'rubble'; game.scene.add(mesh);
  const g = new THREE.PlaneGeometry(MOUND.hx * 2, MOUND.hz * 2, 26, 34).rotateX(-Math.PI / 2); displace(g, (v) => { const h = moundShape(v.x, v.z); v.y = h * (0.72 + 0.62 * fbm2(v.x * 1.1 + 5, v.z * 1.1 + 9, 4)) * MOUND.h + (h > 0 ? (fbm2(v.x * 4.1, v.z * 4.1, 2) - 0.5) * 0.36 * Math.min(1, h * 5) : -0.35); }, false); stSet(g, 3, -0.1);
  const mound = new THREE.InstancedMesh(g, createStoneMaterial({ name: 'rubbleMound', objectSpace: true, tint: 0xe2dfda, layers: [CORE] }), mounds); mound.count = mounds; mound.frustumCulled = false; mound.receiveShadow = true; mound.visible = false; mound.name = 'mound'; for (let i = 0; i < mounds; i++) mound.setMatrixAt(i, _m.makeScale(0, 0, 0)); game.scene.add(mound);
  const st = Array.from({ length: cap }, () => ({ on: false, owner: -1, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: 1, sx: 1, sy: 1, rest: true, k: 1, ttl: 0 })); let head = 0, dirty = false, awake = 0, high = 0; const moundH = new Float32Array(mounds), moundT = new Float32Array(mounds), moundM = [];
  const ground = (x, z) => game.world.heightAt(x, z) + R.heightAt(x, z);
  const R = {
    mesh, mound, stones: st,
    initMound(i, wall) { moundM[i] = { x: wall.def.x, z: wall.def.z, y: wall.position.y, yaw: wall.def.yaw, c: Math.cos(wall.def.yaw), s: Math.sin(wall.def.yaw), kx: wall.kx || 1, ky: wall.ky || 1 }; },
    setMound(i, h) { moundT[i] = h; },
    // a breach that was there before: the mound lies at its height at once, with some of its stones
    lay(i, h) { moundH[i] = moundT[i] = h; R._writeMound(i); const m = moundM[i]; for (let k = 0; k < 12 * h; k++) { const u = rand(-3, 3), v = rand(-3.6, 3.6), x = m.x + u * m.c + v * m.s, z = m.z - u * m.s + v * m.c; R.spawn(i, x, ground(x, z) + 0.3, z, 0, 0, 0, rand(0.3, 0.85)); } },
    // extra walkable height of the breach mounds at a world position
    heightAt(x, z) { let h = 0; for (let i = 0; i < moundM.length; i++) { if (moundH[i] < 0.02) continue; const m = moundM[i], dx = x - m.x, dz = z - m.z; if (dx * dx + dz * dz > 60 * m.kx * m.kx) continue; h = Math.max(h, moundShape((dx * m.c - dz * m.s) / m.kx, ((dx * m.s + dz * m.c) / m.kx) * (m.kx > 1 ? 1.45 : 1)) * MOUND.h * m.ky * moundH[i]); } return h; },
    spawn(owner, x, y, z, vx, vy, vz, size, ttl = 0) {
      const o = st[head]; head = (head + 1) % cap; if (!o.on || o.rest) awake++; o.on = true; o.owner = owner; o.p.set(x, y, z); o.v.set(vx, vy, vz); o.q.setFromEuler(_e.set(rand(0, 6), rand(0, 6), rand(0, 6))); o.w.set(rand(-6, 6), rand(-6, 6), rand(-6, 6)); o.s = size; o.sx = rand(0.7, 1.35); o.sy = rand(0.7, 1.2); o.rest = false; o.k = 1; o.ttl = ttl; o.key = Math.random(); high = Math.max(high, head === 0 ? cap : head); dirty = true;
    },
    // progress 0 (all stones lie there) .. 1 (site cleared)
    clearOwner(owner, progress) { for (let i = 0; i < high; i++) { const o = st[i]; if (o.on && o.owner === owner && o.k === 1 && o.key < progress) o.k = 0.999; } },
    fixedUpdate(h) {
      awake = 0;
      for (let i = 0; i < high; i++) { const o = st[i]; if (!o.on) continue;
        if (o.k < 1) { o.k -= h * 1.6; dirty = true; if (o.k <= 0) { o.on = false; o.k = 0; continue; } }
        if (o.rest) { if (o.ttl > 0 && (o.ttl -= h) <= 0 && o.k === 1) o.k = 0.999; continue; } awake++; dirty = true;
        o.v.y -= 15 * h; o.p.addScaledVector(o.v, h); const a = o.w.length() * h; if (a > 1e-5) o.q.premultiply(_q.setFromAxisAngle(_ax.copy(o.w).normalize(), a)); const gy = ground(o.p.x, o.p.z) + o.s * 0.2;
        if (o.p.y < gy) { o.p.y = gy; const sp = Math.abs(o.v.y); o.v.y = sp > 1.6 ? sp * 0.26 : 0; o.v.x *= 0.62; o.v.z *= 0.62; o.w.multiplyScalar(0.5); if (sp < 1.7 && Math.hypot(o.v.x, o.v.z) < 0.6) { o.rest = true; o.v.set(0, 0, 0); } }
      }
      for (let i = 0; i < moundM.length; i++) if (moundH[i] !== moundT[i]) { const d = moundT[i] - moundH[i]; moundH[i] = Math.abs(d) < 0.01 ? moundT[i] : moundH[i] + Math.sign(d) * Math.min(Math.abs(d), h * (d > 0 ? 1.1 : 0.5)); R._writeMound(i); }
    },
    _writeMound(i) { const m = moundM[i], k = moundH[i]; if (k > 0) _m.compose(_p.set(m.x, m.y - 0.12, m.z), _q.setFromEuler(_e.set(0, m.yaw, 0)), _s.set((0.75 + 0.25 * k) * m.kx, k * m.ky, ((0.7 + 0.3 * k) * m.kx) / (m.kx > 1 ? 1.45 : 1))); else _m.makeScale(0, 0, 0); mound.setMatrixAt(i, _m); mound.instanceMatrix.needsUpdate = true; let any = false; for (const v of moundH) if (v > 0) any = true; mound.visible = any; },
    update() { if (!dirty) return; dirty = false; let n = 0; for (let i = 0; i < high; i++) { const o = st[i]; if (!o.on) continue; const k = o.s * clamp(o.k * 1.4); mesh.setMatrixAt(n++, _m.compose(o.p, o.q, _s.set(k * o.sx, k * o.sy, k))); } mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; },
    get busy() { return awake; },
    reset() { for (const o of st) { o.on = false; o.rest = true; o.k = 1; } head = high = awake = 0; mesh.count = 0; mesh.visible = false; dirty = false; for (let i = 0; i < moundM.length; i++) { moundH[i] = moundT[i] = 0; R._writeMound(i); } },
  };
  return R;
}
