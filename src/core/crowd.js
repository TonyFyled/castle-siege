import * as THREE from 'three';
import { createSurfaceDepthMaterial } from './surface.js';
// ============================================================================
// CROWD — GPU-instanced skinned characters. One draw call per crowd (+1 for shadows).
// Bone matrices live in a float texture; the CPU evaluates the skeleton from a compact pose array.
//
// skeleton = [{ name:'hips', parent:-1, pos:[0,1,0] }, { name:'spine', parent:0, pos:[0,.15,0] }, ...]   (parent index < own index; pos = offset from parent in rest pose, no rest rotation)
// geometry: built with GeoBuilder in REST POSE / character space (feet at y=0, facing +Z), aSkin attribute = bones.
// material: createSurfaceMaterial({... layers:[ crowdLayer(crowd?) ... ]}) -> use  Crowd.material(factoryFn)  see constructor.
//
//   const crowd = new Crowd({ name, geometry, skeleton, capacity, makeMaterial: (crowdLayer) => createSurfaceMaterial({ name, layers:[crowdLayer, armorLayer] }) });
//   scene.add(crowd.mesh);
//   const i = crowd.alloc();                                  // -1 when full
//   crowd.setRoot(i, x, y, z, yaw, scale, pitch=0, roll=0);
//   const p = crowd.pose; crowd.clearPose();                   // Float32Array(bones*6): rx,ry,rz (radians, order YXZ: yaw*pitch*roll), px,py,pz (extra offset)
//   p[crowd.bone.head*6+1] = .3;  ... crowd.writePose(i);
//   crowd.setFx(i, hitFlash, frost, burn, fade);               // each 0..1. fade 1 = fully dissolved
//   crowd.setTint(i, r,g,b, seed);                             // team/variation tint
//   crowd.socket(i, crowd.bone.handR, outVec3, [ox,oy,oz]);    // world position of a point given in that bone's rest-local frame
//   crowd.socketMatrix(i, bone, outMatrix4);
//   crowd.free(i);  crowd.commit();                            // commit once per frame after writing poses
// In layer GLSL you get: varying vec4 vFx (hit,frost,burn,fade), varying vec4 vTint (rgb,seed), varying float vMat, varying vec3 vCol
// ============================================================================
const M = 12;
export const crowdGLSL = {
  varyings: 'varying vec4 vFx; varying vec4 vTint; varying float vMat; varying vec3 vCol;',
  vertexPars: /* glsl */`
    uniform highp sampler2D uBoneTex; uniform int uBoneCount; attribute vec3 aSkin; attribute float aMat; 
    #ifndef USE_COLOR
      attribute vec3 color;
    #endif
    vec4 cR0,cR1,cR2;`,
  vertexMain: /* glsl */`
    { int ba=int(aSkin.x+.5)*3, bb=int(aSkin.y+.5)*3, row=gl_InstanceID; float w=aSkin.z;
      cR0=texelFetch(uBoneTex,ivec2(ba,row),0)*w; cR1=texelFetch(uBoneTex,ivec2(ba+1,row),0)*w; cR2=texelFetch(uBoneTex,ivec2(ba+2,row),0)*w;
      if(w<.999){ float v=1.-w; cR0+=texelFetch(uBoneTex,ivec2(bb,row),0)*v; cR1+=texelFetch(uBoneTex,ivec2(bb+1,row),0)*v; cR2+=texelFetch(uBoneTex,ivec2(bb+2,row),0)*v; }
      vFx=texelFetch(uBoneTex,ivec2(uBoneCount*3,row),0); vTint=texelFetch(uBoneTex,ivec2(uBoneCount*3+1,row),0); vMat=aMat; vCol=color; }`,
  vertexNormal: 'objectNormal=vec3(dot(cR0.xyz,objectNormal),dot(cR1.xyz,objectNormal),dot(cR2.xyz,objectNormal));',
  vertexPosition: 'transformed=vec3(dot(cR0,vec4(transformed,1.)),dot(cR1,vec4(transformed,1.)),dot(cR2,vec4(transformed,1.)));',
};
export class Crowd {
  constructor({ name = 'crowd', geometry, skeleton, capacity = 64, makeMaterial, castShadow = true, receiveShadow = true, depthAlpha = 'if(vFx.w>.97) discard;' }) {
    this.name = name; this.capacity = capacity; this.skeleton = skeleton; const nb = (this.nb = skeleton.length);
    this.bone = {}; skeleton.forEach((b, i) => (this.bone[b.name] = i));
    this.parent = new Int16Array(nb); this.off = new Float32Array(nb * 3); this.rest = new Float32Array(nb * 3);
    skeleton.forEach((b, i) => { this.parent[i] = b.parent; for (let k = 0; k < 3; k++) { this.off[i * 3 + k] = b.pos[k]; this.rest[i * 3 + k] = b.pos[k] + (b.parent >= 0 ? this.rest[b.parent * 3 + k] : 0); } });
    this.texW = nb * 3 + 2; this.data = new Float32Array(this.texW * 4 * capacity);
    this.tex = new THREE.DataTexture(this.data, this.texW, capacity, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.world = new Float32Array(nb * M * capacity);           // bone world matrices, row-major 3x4
    this.root = new Float32Array(M * capacity); this.scale = new Float32Array(capacity).fill(1);
    this.pose = new Float32Array(nb * 6); this.used = new Uint8Array(capacity); this.high = 0;
    this.layer = Object.assign({ uniforms: { uBoneTex: { value: this.tex }, uBoneCount: { value: nb } } }, crowdGLSL);
    this.material = makeMaterial(this.layer);
    const ig = new THREE.InstancedBufferGeometry(); ig.index = geometry.index; for (const k in geometry.attributes) ig.setAttribute(k, geometry.attributes[k]); ig.instanceCount = 0; this.geometry = ig;
    this.mesh = new THREE.Mesh(ig, this.material); this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.castShadow = castShadow; this.mesh.receiveShadow = receiveShadow;
    this.mesh.customDepthMaterial = createSurfaceDepthMaterial(this.material, { alphaFragment: depthAlpha }); this.mesh.visible = false;
  }
  alloc() { for (let i = 0; i < this.capacity; i++) if (!this.used[i]) { this.used[i] = 1; if (i >= this.high) this.high = i + 1; this.setFx(i, 0, 0, 0, 0); this.setTint(i, 1, 1, 1, Math.random()); return i; } return -1; }
  free(i) { if (i < 0) return; this.used[i] = 0; const o = i * this.texW * 4; this.data.fill(0, o, o + this.nb * 12); while (this.high > 0 && !this.used[this.high - 1]) this.high--; }
  freeAll() { this.used.fill(0); this.high = 0; this.data.fill(0); }
  clearPose() { this.pose.fill(0); }
  setRoot(i, x, y, z, yaw, s = 1, pitch = 0, roll = 0) { rot(this.root, i * M, pitch, yaw, roll, s); const r = this.root, o = i * M; r[o + 3] = x; r[o + 7] = y; r[o + 11] = z; this.scale[i] = s; }
  writePose(i) {
    const { nb, pose, off, rest, parent, world, root, data } = this, wo = i * nb * M, ro = i * M; let to = i * this.texW * 4;
    for (let b = 0; b < nb; b++) {
      const k = b * 6; rot(_l, 0, pose[k], pose[k + 1], pose[k + 2], 1);
      const tx = off[b * 3] + pose[k + 3], ty = off[b * 3 + 1] + pose[k + 4], tz = off[b * 3 + 2] + pose[k + 5];
      const A = parent[b] < 0 ? root : world, a = parent[b] < 0 ? ro : wo + parent[b] * M, w = wo + b * M;
      for (let r = 0; r < 3; r++) {
        const a0 = A[a + r * 4], a1 = A[a + r * 4 + 1], a2 = A[a + r * 4 + 2], a3 = A[a + r * 4 + 3], q = w + r * 4;
        const m0 = a0 * _l[0] + a1 * _l[4] + a2 * _l[8], m1 = a0 * _l[1] + a1 * _l[5] + a2 * _l[9], m2 = a0 * _l[2] + a1 * _l[6] + a2 * _l[10], m3 = a0 * tx + a1 * ty + a2 * tz + a3;
        world[q] = m0; world[q + 1] = m1; world[q + 2] = m2; world[q + 3] = m3;
        data[to] = m0; data[to + 1] = m1; data[to + 2] = m2; data[to + 3] = m3 - m0 * rest[b * 3] - m1 * rest[b * 3 + 1] - m2 * rest[b * 3 + 2]; to += 4;
      }
    }
  }
  setFx(i, hit, frost, burn, fade) { const o = (i * this.texW + this.nb * 3) * 4, d = this.data; d[o] = hit; d[o + 1] = frost; d[o + 2] = burn; d[o + 3] = fade; }
  setTint(i, r, g, b, seed) { const o = (i * this.texW + this.nb * 3 + 1) * 4, d = this.data; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = seed; }
  socket(i, b, out, l) { const o = (i * this.nb + b) * M, w = this.world, x = l ? l[0] : 0, y = l ? l[1] : 0, z = l ? l[2] : 0; return out.set(w[o] * x + w[o + 1] * y + w[o + 2] * z + w[o + 3], w[o + 4] * x + w[o + 5] * y + w[o + 6] * z + w[o + 7], w[o + 8] * x + w[o + 9] * y + w[o + 10] * z + w[o + 11]); }
  socketMatrix(i, b, m) { const o = (i * this.nb + b) * M, w = this.world; return m.set(w[o], w[o + 1], w[o + 2], w[o + 3], w[o + 4], w[o + 5], w[o + 6], w[o + 7], w[o + 8], w[o + 9], w[o + 10], w[o + 11], 0, 0, 0, 1); }
  commit() { this.geometry.instanceCount = this.high; this.mesh.visible = this.high > 0; if (this.high > 0) this.tex.needsUpdate = true; }
}
const _l = new Float32Array(M);
// row-major 3x4 rotation*scale into arr at o: R = Ry(yaw)*Rx(pitch)*Rz(roll)
function rot(arr, o, pitch, yaw, roll, s) {
  const cx = Math.cos(pitch), sx = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), cz = Math.cos(roll), sz = Math.sin(roll);
  arr[o] = (cy * cz + sy * sx * sz) * s; arr[o + 1] = (-cy * sz + sy * sx * cz) * s; arr[o + 2] = sy * cx * s;
  arr[o + 4] = cx * sz * s; arr[o + 5] = cx * cz * s; arr[o + 6] = -sx * s;
  arr[o + 8] = (-sy * cz + cy * sx * sz) * s; arr[o + 9] = (sy * sz + cy * sx * cz) * s; arr[o + 10] = cy * cx * s;
}
