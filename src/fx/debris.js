import * as THREE from 'three';
import { createSurfaceMaterial } from '@core/surface.js';
import { GeoBuilder, bevelBox, rockGeometry, limb } from '@core/geo.js';
import { makeRng } from '@core/utils.js';
import { rnd, srnd } from './common.js';
// Pooled tumbling chunks (stone, wood, iron, bone, ice) with bounce, friction, settling and burial, plus ice crystals that grow out of the ground.
const LAYER = {
  varyings: 'varying vec3 vTint; varying float vKind; varying vec3 vSeed;', vertexPars: 'attribute vec4 iTint; attribute vec3 iScale;',
  vertexMain: 'vTint=iTint.rgb; vKind=iTint.a; vSeed=vec3(fract(float(gl_InstanceID)*.618),fract(float(gl_InstanceID)*.414),fract(float(gl_InstanceID)*.732));',
  fragment: /* glsl */`vec3 q=s.O+vSeed*3.; vec3 w=triWeights(s.ON,4.); s.albedo=vTint;
    if(vKind<.5){ vec4 n=triTex(uNoiseTex,q*.23,w); vec4 g=triTex(uNoiseTex,q*.9,w); float h=n.r*.6+g.b*.4; s.albedo*=mix(.55,1.35,h)*mix(1.,.72,n.g*n.g); s.normal=perturbNormal(s.normal,s.P,(h*.05+g.a*.008)*(1.-smoothstep(25.,70.,s.dist))); s.roughness=.93; s.ao=mix(.7,1.,h); }
    else if(vKind<1.5){ vec4 g=texture2D(uNoiseTex,vec2(q.y*.05,(q.x+q.z)*.55)); vec4 k=texture2D(uNoiseTex,vec2(q.y*.35,(q.x-q.z)*1.6)); float h=g.b*.55+k.r*.45; float end=smoothstep(.55,.95,abs(s.ON.y)); s.albedo*=mix(.45,1.4,h); s.albedo=mix(s.albedo,s.albedo*vec3(1.9,1.65,1.25),end*.7+.25*step(.62,h)); s.normal=perturbNormal(s.normal,s.P,h*.02*(1.-smoothstep(20.,60.,s.dist))); s.roughness=.86; }
    else if(vKind<2.5){ vec4 n=triTex(uNoiseTex,q*.6,w); s.albedo=mix(vec3(.17,.17,.18),vec3(.17,.075,.035),smoothstep(.45,.75,n.r)); s.metalness=mix(.9,.2,smoothstep(.45,.75,n.r)); s.roughness=mix(.42,.85,n.b); }
    else if(vKind<3.5){ vec4 n=triTex(uNoiseTex,q*.5,w); s.albedo*=mix(.6,1.1,n.r); s.roughness=.7; }
    else { vec4 n=triTex(uNoiseTex,q*.45,w); float f=pow(max(1.-abs(dot(s.normal,s.V)),0.),2.5); s.albedo=mix(vec3(.22,.42,.58),vec3(.75,.88,.95),clamp(n.g*.8+f*.6,0.,1.)); s.roughness=mix(.08,.4,n.r); s.emissive=vec3(.03,.09,.15)*(f+n.g*.5)*(1.+uNight*1.2); s.normal=perturbNormal(s.normal,s.P,n.r*.02); }`,
};
const KIND = { stone: 0, wood: 1, iron: 2, bone: 3, ice: 4 };
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _s = new THREE.Vector3(), _ax = new THREE.Vector3(), _col = new THREE.Color();
class Bank {
  constructor(geo, mat, cap) { this.cap = cap; this.mesh = new THREE.InstancedMesh(geo, mat, cap); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.tint.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iTint', this.tint); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0; this.live = []; this.free = []; for (let i = 0; i < cap; i++) this.free.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(), r: 0.2, t: 0, life: 6, rest: false, kind: 0, c: new THREE.Color(), grow: 0, sink: 0 }); this.dirty = false; }
  get() { let d = this.free.pop(); if (!d) { d = this.live.shift(); } this.live.push(d); return d; }
}
export class Debris {
  constructor(game) {
    this.game = game; const rng = makeRng(77), rock = rockGeometry(rng, 1, 0.55); rock.deleteAttribute('uv'); rock.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(rock.attributes.position.count * 2), 2));
    const pb = new GeoBuilder(); pb.add(bevelBox(0.5, 1.7, 0.22, 0.05, rng, 0.22), {}); pb.add(bevelBox(0.22, 1.1, 0.2, 0.03, rng, 0.2), { pos: [0.18, 0.62, 0.02], rot: [0.05, 0, -0.12] }); const plank = pb.build();
    const cb = new GeoBuilder(); for (const [x, z, h, r, tx, tz] of [[0, 0, 1.7, 0.26, 0.05, 0.04], [0.26, 0.1, 1.1, 0.18, 0.1, -0.38], [-0.22, 0.14, 0.95, 0.17, 0.32, 0.36], [0.02, -0.26, 0.8, 0.15, -0.42, 0.05]]) cb.add(limb(h, [[-0.1, r], [0.55, r * 0.92], [0.78, r * 0.7], [1, 0.012]], 6), { pos: [x, 0, z], rot: [tx, rng() * 3, tz] }); const crystal = cb.build().toNonIndexed(); crystal.computeVertexNormals();
    const mat = createSurfaceMaterial({ name: 'fxDebris', layers: [LAYER] }), ice = createSurfaceMaterial({ name: 'fxIce', layers: [LAYER], base: { roughness: 0.2 } });
    this.rock = new Bank(rock, mat, 260); this.plank = new Bank(plank, mat, 170); this.ice = new Bank(crystal, ice, 72); this.ice.mesh.castShadow = false; this.banks = [this.rock, this.plank, this.ice]; for (const b of this.banks) game.scene.add(b.mesh);
  }
  spawn(kind, pos, count = 8, { dir, speed = 7, spread = 0.7, size = 0.3, life = 7, color } = {}) {
    const k = KIND[kind]; if (k === undefined) return false; const bank = k === 1 || k === 3 ? this.plank : this.rock, qs = this.game.quality?.particles ?? 1, n = Math.max(1, Math.round(count * Math.min(1, 0.45 + qs * 0.55)));
    for (let i = 0; i < n; i++) {
      const d = bank.get(), a = Math.random() * 6.283, e = Math.random(), sp = speed * rnd(0.45, 1.15); d.p.set(pos.x + srnd(0.35), pos.y + rnd(0, 0.5), pos.z + srnd(0.35)); d.v.set(Math.cos(a) * spread, 0.35 + e * 0.95, Math.sin(a) * spread).normalize(); if (dir) { d.v.multiplyScalar(spread).addScaledVector(dir, 1).normalize(); d.v.y += 0.18; } d.v.multiplyScalar(sp);
      const s = size * (0.35 + Math.pow(Math.random(), 1.8) * 1.15); if (k === 1) d.s.set(s * rnd(0.5, 1), s * rnd(0.8, 1.7), s * rnd(0.5, 1)); else if (k === 3) d.s.set(s * 0.28, s * rnd(0.6, 1), s * 0.5); else if (k === 2) d.s.set(s * 0.9, s * 0.35, s * 0.7); else d.s.set(s * rnd(0.7, 1.1), s * rnd(0.55, 0.95), s * rnd(0.7, 1.1)); d.r = Math.min(d.s.x, d.s.y, d.s.z) * (k === 1 ? 0.35 : 0.75);
      d.q.set(srnd(), srnd(), srnd(), srnd()).normalize(); d.w.set(srnd(9), srnd(9), srnd(9)); d.t = 0; d.life = life * rnd(0.75, 1.25); d.rest = false; d.kind = k; d.grow = 0; if (color !== undefined) d.c.set(color); else { const v = rnd(0.75, 1.15); if (k === 0) d.c.setRGB(0.30 * v, 0.275 * v, 0.235 * v); else if (k === 1) d.c.setRGB(0.15 * v, 0.095 * v, 0.05 * v); else if (k === 3) d.c.setRGB(0.5 * v, 0.45 * v, 0.34 * v); else d.c.setRGB(1, 1, 1); } bank.dirty = true;
    } return true;
  }
  crystals(pos, radius, count, duration) { const W = this.game.world; for (let i = 0; i < count; i++) { const d = this.ice.get(), a = i * 2.39996 + srnd(0.3), r = radius * Math.sqrt((i + 0.6) / count) * rnd(0.8, 1), x = pos.x + Math.cos(a) * r, z = pos.z + Math.sin(a) * r, s = rnd(0.45, 1.25) * (0.6 + 0.6 * (r / radius)); d.p.set(x, W.heightAt(x, z) - 0.12, z); d.v.set(0, 0, 0); d.s.set(s * 0.9, s * rnd(0.8, 1.35), s * 0.9); d.q.setFromEuler(new THREE.Euler(srnd(0.22) + Math.sin(a) * 0.2, Math.random() * 6, srnd(0.22) - Math.cos(a) * 0.2)); d.t = -0.03 - (r / radius) * 0.42; d.life = duration * rnd(0.82, 1); d.rest = true; d.kind = 4; d.grow = 1; d.c.setRGB(1, 1, 1); } this.ice.dirty = true; }
  update(dt) {
    const W = this.game.world;
    for (const b of this.banks) {
      const L = b.live; if (!L.length) { if (b.mesh.count) b.mesh.count = 0; b.mesh.visible = !!this.first; continue; } let moved = b.dirty, sub = dt > 0.03 ? 2 : 1, h = dt / sub;
      if (dt > 0) for (let i = L.length - 1; i >= 0; i--) {
        const d = L[i]; d.t += dt; if (d.t > d.life + 1.6) { L[i] = L[L.length - 1]; L.pop(); b.free.push(d); moved = true; continue; } if (d.grow || d.t > d.life) moved = true; if (d.rest) continue; moved = true;
        for (let s = 0; s < sub; s++) {
          d.v.y -= 17 * h; d.p.addScaledVector(d.v, h); const w = d.w, wl = w.length(); if (wl > 0.01) { _dq.setFromAxisAngle(_ax.copy(w).divideScalar(wl), wl * h); d.q.premultiply(_dq); }
          const g = W.heightAt(d.p.x, d.p.z) + d.r; if (d.p.y < g) { d.p.y = g; const im = -d.v.y; if (im > 1.3) { d.v.y = im * (d.kind === 2 ? 0.42 : 0.3); d.v.x *= 0.62; d.v.z *= 0.62; w.multiplyScalar(0.6); w.x += srnd(im * 0.5); w.z += srnd(im * 0.5); } else { d.v.y = 0; const e = 0.35; const sx = W.heightAt(d.p.x + e, d.p.z) - W.heightAt(d.p.x - e, d.p.z), sz = W.heightAt(d.p.x, d.p.z + e) - W.heightAt(d.p.x, d.p.z - e); d.v.x = d.v.x * 0.86 - sx * 2.6 * h * 10 * 0.35; d.v.z = d.v.z * 0.86 - sz * 2.6 * h * 10 * 0.35; w.multiplyScalar(0.8); if (d.v.x * d.v.x + d.v.z * d.v.z < 0.05) { d.rest = true; break; } } }
        }
      }
      if (moved || b.dirty) { const M = b.mesh, T = b.tint.array; for (let i = 0; i < L.length; i++) { const d = L[i]; let k = 1, y = 0; if (d.grow) { const u = Math.max(0, d.t) / 0.22; k = u < 1 ? 1 - Math.pow(1 - u, 3) : 1; if (d.t > d.life) k *= Math.max(0, 1 - (d.t - d.life) / 1.5); } else if (d.t > d.life) y = -((d.t - d.life) / 1.6) * (d.r * 2 + 0.3); _p.copy(d.p); _p.y += y; _s.copy(d.s).multiplyScalar(Math.max(k, 0.0001)); _m.compose(_p, d.q, _s); M.setMatrixAt(i, _m); T[i * 4] = d.c.r; T[i * 4 + 1] = d.c.g; T[i * 4 + 2] = d.c.b; T[i * 4 + 3] = d.kind; }
        M.count = L.length; M.instanceMatrix.clearUpdateRanges(); M.instanceMatrix.addUpdateRange(0, L.length * 16); M.instanceMatrix.needsUpdate = true; b.tint.clearUpdateRanges(); b.tint.addUpdateRange(0, L.length * 4); b.tint.needsUpdate = true; b.dirty = false; }
      b.mesh.visible = L.length > 0 || !!this.first;
    }
  }
  clear() { for (const b of this.banks) { for (const d of b.live) b.free.push(d); b.live.length = 0; b.mesh.count = 0; } }
}
