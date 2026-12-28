import * as THREE from 'three';
import { MB, mat4 } from '@world/build.js';
import { createPropMaterial } from '@world/materials.js';
import { createSurfaceDepthMaterial } from '@core/surface.js';
import { L, wood, iron, detail, grid, ball, barrel, crate, sack, wheel, CANVAS, FRAME } from '../props/kit.js';
import { TAU, clamp } from '@core/utils.js';
// ============================================================================
// WAGONS — covered supply wagons, each drawn by a yoke of oxen. One instanced mesh; wheels, legs and heads move in the vertex shader.
//   const w = wagons.add();  w.place(x, z, yaw, {pitch, roll})  w.go(distance rolled, gait 0..1)  w.team = 0|1 (oxen in the yoke)  w.wreck = 0..1 (charred, cover burnt off)
//   aRig = pivot xyz + kind: 0 body · 1 wheel · 2..2.99 leg (fraction = stride phase) · 3 ox · 4 ox head · 5 canvas.   aGo = distance, gait, team, wreck
// ============================================================================
const CAP = 6, W = 1.62, D = 3.3, Y = 1.02, R0 = 0.72, R1 = 0.86, OX = [[-0.56, 0x9a6a42], [0.56, 0xcbb491]], OZ = 3.75;

function build() {
  const m = new MB(71, 24000), rig = []; const part = (px, py, pz, kind, fn) => { const v0 = m.n; fn(); rig.push([v0, m.n, px, py, pz, kind]); };
  // --- the wagon -----------------------------------------------------------
  wood(m, FRAME); m.box(0, Y - 0.02, 0, W, 0.1, D, { b: 0.02 }); for (const s of [-1, 1]) { m.box(s * 0.45, Y - 0.14, 0, 0.13, 0.15, D + 0.2, { b: 0.02 }); }
  detail(m, () => { m.box(0, R1, -1.12, W + 0.5, 0.14, 0.15, { b: 0.02 }); m.box(0, R0, 1.12, W + 0.5, 0.14, 0.15, { b: 0.02 }); });
  for (const s of [-1, 1]) { for (const y of [0.17, 0.41, 0.64]) { wood(m, 0x8f7a66, (m.rng() - 0.5) * 0.45); m.box(s * (W / 2 + 0.03 + y * 0.07), Y + y, 0, 0.05, 0.22, D, { b: 0.012, rz: -s * 0.08 }); } wood(m, FRAME); detail(m, () => { for (let i = 0; i < 5; i++) m.box(s * (W / 2 + 0.11), Y + 0.38, -D / 2 + 0.12 + (i * (D - 0.24)) / 4, 0.07, 0.92, 0.09, { rz: -s * 0.08, lite: true }); }); }
  wood(m, 0x8f7a66); m.box(0, Y + 0.38, D / 2, W, 0.72, 0.06, { b: 0.014 }); m.box(0, Y + 0.17, -D / 2, W, 0.3, 0.06, { b: 0.014 });
  // the driver's bench, the pole, the yoke
  wood(m, 0xa48b6e); m.box(0, Y + 0.72, D / 2 + 0.12, W * 0.92, 0.07, 0.42, { b: 0.015 }); m.box(0, Y + 0.05, D / 2 + 0.42, W * 0.8, 0.06, 0.4, { b: 0.015, rx: 0.5 }); wood(m, FRAME); m.beam([0, 0.80, D / 2 - 0.3], [0, 0.98, OZ + 1.0], 0.11, 0.12, { b: 0.02 });
  part(0, 0, 0, 3, () => { wood(m, 0x7a6248); m.box(0, 1.50, OZ + 0.66, 1.75, 0.13, 0.15, { b: 0.04 }); detail(m, () => { for (const [x] of OX) for (const s of [-1, 1]) m.beam([x + s * 0.22, 1.5, OZ + 0.66], [x + s * 0.13, 0.82, OZ + 0.72], 0.04, 0.04, { lite: true }); }); });
  // cargo that shows at the open tail
  crate(m, -0.36, Y + 0.05, -1.12, 0.66, 0.55, 0.7, 0.08); barrel(m, 0.42, Y + 0.05, -1.18, 0.72); sack(m, -0.28, Y + 0.62, -1.1, 0.75); sack(m, 0.1, Y + 0.05, -0.55, 0.9); crate(m, 0.3, Y + 0.05, 0.4, 0.8, 0.7, 0.9, -0.1);
  detail(m, () => { iron(m, -0.2); m.beam([0.55, Y + 1.32, -D / 2 - 0.08], [0.55, Y + 1.08, -D / 2 - 0.12], 0.03, 0.03, { lite: true }); m.box(0.55, Y + 1.08, -D / 2 - 0.12, 0.2, 0.03, 0.2, { lite: true }); m.box(0.55, Y + 0.80, -D / 2 - 0.12, 0.2, 0.03, 0.2, { lite: true }); m.rgb(1, 1, 1).set(L.GLASS, 0.3); m.box(0.55, Y + 0.94, -D / 2 - 0.12, 0.15, 0.25, 0.15, { lite: true }); });
  // hoops and the cover, with the painted band of the royal road office
  detail(m, () => { wood(m, 0xb7a68f); for (let i = 0; i < 4; i++) { const z = -D / 2 + 0.15 + (i * (D - 0.3)) / 3; for (let k = 0; k < 8; k++) { const a = ((k / 8) - 0.5) * Math.PI, b = (((k + 1) / 8) - 0.5) * Math.PI, r = W / 2 + 0.02; m.beam([Math.sin(a) * r, Y + 0.74 + Math.cos(a) * 1.02, z], [Math.sin(b) * r, Y + 0.74 + Math.cos(b) * 1.02, z], 0.05, 0.05, { lite: true }); } } });
  part(0, Y, 0, 5, () => { const sheet = (u0, u1, col, tint) => { m.color(col).set(L.CLOTH, tint); grid(m, Math.max(1, Math.round((u1 - u0) * 12)), 10, (u, v, i) => { const q = u0 + (u1 - u0) * u, a = (v - 0.5) * Math.PI * 1.04, sag = 0.055 * Math.abs(Math.sin(q * Math.PI * 3)), r = W / 2 + 0.1 - sag; return [Math.sin(a) * r, Y + 0.74 + Math.cos(a) * (1.1 - sag * 1.3), (q - 0.5) * (D + 0.4)]; }, { both: true, su: 4 * (u1 - u0), sv: 4 }); }; sheet(0, 0.36, CANVAS, 0); sheet(0.36, 0.45, 0x27406e, -0.1); sheet(0.45, 0.55, CANVAS, 0); sheet(0.55, 0.64, 0x27406e, -0.1); sheet(0.64, 1, CANVAS, 0.05); });
  for (const s of [-1, 1]) for (const [z, r] of [[-1.12, R1], [1.12, R0]]) part(0, r, z, 1, () => wheel(m, mat4(s * (W / 2 + 0.24), r, z, Math.PI / 2, 0, m.rng() * 3), r, { spokes: 10 }));
  // --- the oxen --------------------------------------------------------------
  const loft = (rows, seg, o = {}) => grid(m, seg, rows.length - 1, (u, v, i, j) => { const [z, y, rx, ry] = rows[j], a = u * TAU, s = Math.sin(a), c = Math.cos(a), sq = 1 + 0.10 * (1 - Math.abs(c)) * (o.box ?? 1); return [(o.x || 0) - s * rx * sq, y + c * ry * (c < 0 ? o.belly ?? 1 : 1), z]; }, { wrap: true, su: 2, sv: 2.4, occ: (u) => (Math.cos(u * TAU) < -0.5 ? 0.35 : 0) });
  for (const [x, hide] of OX) {
    const col = (t = 0) => m.color(hide).set(L.PLASTER, t), z = OZ;
    part(x, 1, z, 3, () => {
      col(); loft([[z - 1.17, 1.06, 0.02, 0.03], [z - 1.13, 1.06, 0.20, 0.24], [z - 0.98, 1.04, 0.31, 0.37], [z - 0.68, 1.00, 0.37, 0.43], [z - 0.2, 0.96, 0.42, 0.45], [z + 0.25, 0.98, 0.40, 0.47], [z + 0.6, 1.06, 0.34, 0.47], [z + 0.86, 1.13, 0.26, 0.38], [z + 1.02, 1.17, 0.19, 0.28]], 12, { x, belly: 1.05 });
      detail(m, () => { m.color(0x4a3524).set(L.PLASTER, -0.2); m.beam([x, 1.18, z - 1.14], [x + 0.03, 0.62, z - 1.24], 0.045, 0.05, { lite: true }); ball(m, x + 0.03, 0.55, z - 1.24, 0.075, { nu: 5, nv: 3, sy: 1.5 }); });
    });
    part(x, 1.18, z + 0.85, 4, () => {
      col(0.05); loft([[z + 0.82, 1.15, 0.22, 0.32], [z + 1.08, 1.22, 0.165, 0.24], [z + 1.28, 1.29, 0.14, 0.185]], 10, { x }); col(-0.05); loft([[z + 1.12, 1.36, 0.02, 0.02], [z + 1.16, 1.36, 0.135, 0.14], [z + 1.30, 1.33, 0.145, 0.155], [z + 1.46, 1.23, 0.11, 0.125], [z + 1.64, 1.10, 0.085, 0.09]], 10, { x, box: 1.6 });
      m.color(0x3a2a22).set(L.PLASTER, -0.3); loft([[z + 1.63, 1.10, 0.088, 0.092], [z + 1.71, 1.05, 0.085, 0.082], [z + 1.76, 1.03, 0.05, 0.05], [z + 1.77, 1.03, 0.003, 0.003]], 8, { x });
      detail(m, () => { for (const s of [-1, 1]) { m.color(0xcfc3a4).set(L.PLASTER, 0.2); m.beam([x + s * 0.10, 1.45, z + 1.2], [x + s * 0.33, 1.52, z + 1.22], 0.065, 0.065, { lite: true }); m.beam([x + s * 0.32, 1.51, z + 1.22], [x + s * 0.43, 1.70, z + 1.27], 0.045, 0.045, { lite: true }); m.beam([x + s * 0.425, 1.69, z + 1.27], [x + s * 0.42, 1.82, z + 1.33], 0.024, 0.024, { lite: true }); m.color(hide).set(L.PLASTER, -0.25); m.with(mat4(x + s * 0.21, 1.36, z + 1.17, 0, 0, -s * 0.35), () => ball(m, 0, 0, 0, 0.09, { nu: 6, nv: 3, sy: 0.42 })); m.color(0x0c0806).set(L.IRON, 0); ball(m, x + s * 0.125, 1.345, z + 1.375, 0.026, { nu: 5, nv: 3 }); } });
    });
    for (const [dz, ph] of [[0.62, 0], [-0.78, 0.5]]) for (const s of [-1, 1]) part(x + s * 0.21, 0.98, z + dz, 2 + ((ph + (s > 0 ? 0.25 : 0.72)) % 1) * 0.98, () => {
      const lx = x + s * 0.21, back = dz < 0 ? 1 : 0; col(-0.05); const leg = [[0.98, back ? 0.17 : 0.14, back ? 0.24 : 0.17, 0], [0.74, back ? 0.12 : 0.105, back ? 0.17 : 0.12, 0.01], [0.5, 0.075, 0.09, back ? -0.05 : 0.01], [0.44, 0.075, 0.085, back ? -0.055 : 0.015], [0.26, 0.052, 0.058, back ? -0.02 : 0], [0.13, 0.06, 0.066, 0]]; grid(m, 8, leg.length - 1, (u, v, i, j) => { const q = leg[j], a = u * TAU; return [lx + Math.sin(a) * q[1], q[0], z + dz + q[3] + Math.cos(a) * q[2]]; }, { wrap: true, flip: true, su: 1, sv: 1 });
      m.color(0x2c221a).set(L.PLASTER, -0.3); m.cyl(lx, 0, z + dz + 0.015, 0.082, 0.062, 0.14, 8, { cap: false });
    });
  }
  const g = m.build({ color: true }), A = new Float32Array(m.n * 4); for (const [a, b, x, y, z, k] of rig) for (let i = a; i < b; i++) { A[i * 4] = x; A[i * 4 + 1] = y; A[i * 4 + 2] = z; A[i * 4 + 3] = k; } g.setAttribute('aRig', new THREE.BufferAttribute(A, 4)); return g;
}
const RIG = {
  varyings: 'varying float vWreck;',
  vertexPars: /* glsl */`attribute vec4 aRig,aGo;
    void rigTurn(float a,vec2 pv,inout vec3 p){ float c=cos(a),s=sin(a); vec2 q=p.yz-pv; p.yz=pv+vec2(q.x*c-q.y*s,q.x*s+q.y*c); }`,
  vertexNormal: /* glsl */`{ if(aRig.w>.5&&aRig.w<1.5){ float a=aGo.x/aRig.y,c=cos(a),s=sin(a); objectNormal.yz=vec2(objectNormal.y*c-objectNormal.z*s,objectNormal.y*s+objectNormal.z*c); } }`,
  vertexPosition: /* glsl */`{ float k=aRig.w; vWreck=aGo.w;
      if(k>.5&&k<1.5) rigTurn(aGo.x/aRig.y,aRig.yz,transformed);
      else if(k>=2.&&k<3.){ float t=clamp((aRig.y-transformed.y)/aRig.y,0.,1.),f=6.2832*(aGo.x*.62+(k-2.)/.98); transformed.z+=sin(f)*.34*pow(t,1.15)*aGo.y; transformed.y+=max(0.,cos(f))*.15*t*aGo.y; transformed.z-=max(0.,cos(f))*.10*sin(t*3.14)*aGo.y; }
      if(k>=3.&&k<4.5&&aRig.x!=0.){ float f=6.2832*aGo.x*1.24+aRig.x*3.; transformed.y+=sin(f)*.018*aGo.y+sin(uTime*1.7+aRig.x*4.)*.006; }
      if(k>3.5&&k<4.5){ float f=6.2832*aGo.x*.62+aRig.x*2.; rigTurn(sin(f)*.06*aGo.y+sin(uTime*.6+aRig.x*3.+instanceMatrix[3][0])*.05*(1.-aGo.y)+.10*(1.-aGo.y),aRig.yz,transformed); }
      if(k>=2.&&k<4.5&&aGo.z<.5) transformed=vec3(0.,.9,0.); if(k>4.5&&aGo.w>.5) transformed=vec3(0.,1.,0.); }`,
  fragment: /* glsl */`if(vWreck>.01){ vec4 wn=texture2D(uNoiseTex,s.uv*.6+s.P.y*.2); float ch=smoothstep(.75-.75*vWreck,.95-.55*vWreck,wn.g); s.albedo=mix(s.albedo,vec3(.012,.010,.009)*(.6+wn.r),ch*.92); s.roughness=mix(s.roughness,.95,ch); s.metalness*=1.-ch; }`,
};

export function createWagons(game) {
  const list = [], T = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1); let mesh = null, go = null;
  // built in the background after boot, or on the spot when somebody needs it sooner
  function need() {
    if (mesh) return mesh; const g = build(), mat = createPropMaterial({ name: 'wagon', layers: [RIG] }); go = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); go.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aGo', go);
    mesh = new THREE.InstancedMesh(g, mat, CAP); mesh.name = 'wagons'; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.count = 0; mesh.visible = false; mesh.customDepthMaterial = createSurfaceDepthMaterial(mat); const n = g.userData.shadowCount; mesh.onBeforeShadow = () => { g.drawRange.count = n; }; mesh.onAfterShadow = () => { g.drawRange.count = Infinity; }; game.scene.add(mesh); return mesh;
  }
  game.jobs.add('wagons', function* () { yield; need(); yield; game.renderer.compileAsync(mesh, game.camera, game.scene); });
  return {
    list, need, meshes: () => (mesh ? [mesh] : []),
    add() { if (list.length >= CAP) return null; need(); const w = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, dist: 0, gait: 0, team: 1, wreck: 0, place(x, z, yaw, o = {}) { const s = Math.sin(yaw), c = Math.cos(yaw), H = (d) => game.paths.surfaceAt(x + s * d, z + c * d, game.world.heightAt(x, z) + 0.1), a = H(3.2), b = H(-1.2); w.x = x; w.z = z; w.yaw = yaw; w.pitch = o.pitch ?? -Math.atan2(a - b, 4.4) * 0.92; w.y = o.y ?? b + (a - b) * (1.2 / 4.4) + (o.lift || 0); w.roll = o.roll || 0; return w; } }; list.push(w); return w; },
    remove(w) { const i = list.indexOf(w); if (i >= 0) list.splice(i, 1); },
    // a point given in the wagon's own space, in the world
    point(w, x, y, z, out) { E.set(w.pitch, w.yaw, w.roll); return out.set(x, y, z).applyEuler(E).add(P.set(w.x, w.y, w.z)); },
    draw() {
      if (!mesh) return; const n = list.length; mesh.count = n; mesh.visible = n > 0; if (!n) return;
      for (let i = 0; i < n; i++) { const w = list[i]; E.set(w.pitch, w.yaw, w.roll); T.compose(P.set(w.x, w.y, w.z), Q.setFromEuler(E), S); mesh.setMatrixAt(i, T); go.setXYZW(i, w.dist, w.gait, w.team, clamp(w.wreck)); } mesh.instanceMatrix.needsUpdate = true; go.needsUpdate = true;
    },
    reset() { list.length = 0; if (mesh) { mesh.count = 0; mesh.visible = false; } },
  };
}
export const WAGON = { D, W, SEAT: [0, Y + 0.76, D / 2 + 0.1], length: OZ + 1.8 + D / 2 };
