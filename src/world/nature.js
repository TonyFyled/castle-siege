import * as THREE from 'three';
import { createSurfaceMaterial, createSurfaceDepthMaterial } from '@core/surface.js';
import { makeRng, fbm2, smoothstep, clamp, TAU } from '@core/utils.js';
import { rockGeometry } from '@core/geo.js';
import { TEX, LAYER } from './textures.js';
import { ARRAY_PARS, arrUniforms } from './materials.js';
import { heightAt, forestDensity, laneDist, castleDist, riverDist, cliffMask, masks, RIVER_S } from './terrainfn.js';
// ============================================================================
// VEGETATION AND ROCKS — instanced trees (two LODs re-sorted as the camera travels), camera-following grass, shrubs, boulders and crags.
// ============================================================================
class TB {           // tiny builder: position, crown normal, uv, aLeaf (0 bark / 1 leaf, occlusion)
  constructor(seed) { this.P = []; this.N = []; this.U = []; this.L = []; this.I = []; this.rng = makeRng(seed); }
  v(x, y, z, nx, ny, nz, u, v, leaf, ao) { this.P.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; this.N.push(nx / l, ny / l, nz / l); this.U.push(u, v); this.L.push(leaf, ao); return this.P.length / 3 - 1; }
  limb(a, b, r0, r1, seg = 6) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), D = d.map((q) => q / L), s = Math.abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], X = crossN(s, D), Y = crossN(D, X), base = this.P.length / 3, vo = this.rng() * 5, k = Math.max(0.5, Math.round(r0 * 6));
    for (let i = 0; i <= seg; i++) { const t = (i / seg) * TAU, c = Math.cos(t), m = Math.sin(t), n = [X[0] * c + Y[0] * m, X[1] * c + Y[1] * m, X[2] * c + Y[2] * m]; this.v(a[0] + n[0] * r0, a[1] + n[1] * r0, a[2] + n[2] * r0, ...n, (i / seg) * k, vo, 0, 1); this.v(b[0] + n[0] * r1, b[1] + n[1] * r1, b[2] + n[2] * r1, ...n, (i / seg) * k, vo + L, 0, 1); }
    for (let i = 0; i < seg; i++) { const q = base + i * 2; this.I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  // leaf card: centre c, half axes U and V, atlas tile (tx,ty), crown centre for soft normals
  card(c, U, V, tx, ty, crown, ao = 1, kind = 1) { const base = this.P.length / 3, m = 0.004; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [c[0] + U[0] * a + V[0] * b, c[1] + U[1] * a + V[1] * b, c[2] + U[2] * a + V[2] * b]; this.v(...p, p[0] - crown[0], (p[1] - crown[1]) * 1.1 + 0.25, p[2] - crown[2], (tx + (a > 0 ? 1 - m : m)) * 0.5, (ty + (b > 0 ? 1 - m : m)) * 0.5, kind, ao); } this.I.push(base, base + 1, base + 2, base, base + 2, base + 3); }
  build() { const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('uv', f(this.U, 2)); g.setAttribute('aLeaf', f(this.L, 2)); g.setIndex(this.I); g.computeBoundingSphere(); return g; }
}
function crossN(a, b) { const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...c) || 1; return c.map((q) => q / l); }
function broadleaf(seed, { h = 8.5, r = 3.4, ry = 3.0, trunk = 0.34, cards = 60, size = 1.55, slim = 1, far = false }) {
  const t = new TB(seed), g = t.rng, c0 = [0, h - ry * 0.92, 0], segs = far ? 1 : 3, topY = c0[1] + ry * 0.2; let p = [0, -0.4, 0];
  for (let i = 1; i <= segs; i++) { const f = i / segs, q = [(g() - 0.5) * 0.5 * f, -0.4 + (topY + 0.4) * f, (g() - 0.5) * 0.5 * f]; t.limb(p, q, trunk * (1.25 - 0.85 * (f - 1 / segs)) * (i === 1 ? 1.15 : 1), trunk * (1.25 - 0.85 * f), far ? 3 : 6); p = q; }
  if (!far) for (let i = 0; i < 6; i++) { const a = i * 2.4 + g(), y = c0[1] - ry * 0.55 + g() * ry * 0.8; t.limb([0, y - 0.7, 0], [Math.cos(a) * r * 0.72 * slim, y + ry * (0.35 + 0.3 * g()), Math.sin(a) * r * 0.72 * slim], trunk * 0.42, trunk * 0.10, 4); }
  // the crown is several lobes, cards sit on their surface
  const lobes = [], nl = far ? 5 : 8; for (let i = 0; i < nl; i++) { const a = i * 2.399 + g() * 0.5, f = i / nl, k = r * 0.52 * slim * (1 - f * 0.45); lobes.push([Math.cos(a) * k, c0[1] + (f - 0.38) * ry * 1.35, Math.sin(a) * k, r * (0.50 + 0.16 * g()) * (slim < 1 ? 0.8 : 1)]); }
  for (let i = 0; i < cards; i++) {
    const L = lobes[i % nl], y = 1 - 2 * ((i * 0.618) % 1), a = i * 2.39996, q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y * 0.85 + 0.1, Math.sin(a) * q], s = size * (0.8 + 0.45 * g()), c = [L[0] + d[0] * L[3] * 0.78, L[1] + d[1] * L[3] * 0.78, L[2] + d[2] * L[3] * 0.78];
    const n = crossN(crossN(d, [g() - 0.5, 1, g() - 0.5]), d).map((v, j) => d[j] + v * (g() - 0.5) * 1.1), U = crossN([0.1, 1, 0.05], n), V = crossN(n, U), k = g() * TAU, cu = Math.cos(k), su = Math.sin(k), A = U.map((v, j) => (v * cu + V[j] * su) * s), B = U.map((v, j) => (-v * su + V[j] * cu) * s), depth = Math.hypot(c[0], c[1] - c0[1], c[2]) / r;
    t.card(c, A, B, 0, 0, c0, clamp(0.35 + 0.65 * depth) * (0.72 + 0.28 * clamp((c[1] - c0[1]) / ry + 0.6)));
  }
  return t.build();
}
function spruce(seed, { h = 12, r = 2.7, whorls = 10, per = 6, far = false }) {
  const t = new TB(seed), g = t.rng; t.limb([0, -0.4, 0], [0, h * 0.94, 0], 0.27, 0.03, far ? 3 : 6);
  // crossed core planes carry the silhouette (the branch tile is itself fir shaped), drooping boughs give the depth
  const cores = far ? 3 : 4; for (let i = 0; i < cores; i++) { const a = (i / cores) * Math.PI + 0.3, s = r * (far ? 1.16 : 0.92); t.card([0, h * 0.545, 0], [Math.cos(a) * s, 0, Math.sin(a) * s], [0, h * 0.475, 0], 1, 0, [0, h * 0.25, 0], far ? 0.92 : 0.60, 2); }
  for (let w = 0; w < whorls; w++) { const f = w / (whorls - 1), y = h * (0.17 + 0.74 * f), R = r * (1.08 - f * 0.90) * (0.88 + 0.24 * g()), a0 = g() * TAU; for (let i = 0; i < per; i++) { const a = a0 + (i / per) * TAU + (g() - 0.5) * 0.35, dr = -0.62 + 0.40 * f - g() * 0.16, d = [Math.cos(a), dr, Math.sin(a)], s = R * (0.85 + 0.3 * g()), roll = (i % 2 ? 1 : -1) * (0.45 + 0.35 * g()), cr = Math.cos(roll), sr = Math.sin(roll), k = s * (far ? 0.80 : 0.58), U = [-Math.sin(a) * cr * k, sr * k, Math.cos(a) * cr * k]; t.card([d[0] * s * 0.5, y + dr * s * 0.5, d[2] * s * 0.5], U, [d[0] * s * 0.54, dr * s * 0.54, d[2] * s * 0.54], 1, 0, [0, y - r * 0.5, 0], 0.62 + 0.38 * f); } }
  return t.build();
}
function deadTree(seed) {
  const t = new TB(seed), g = t.rng;
  const grow = (p, d, L, r, lv) => { let q = p; const n = lv === 0 ? 4 : 2; for (let i = 0; i < n; i++) { const e = [q[0] + (d[0] * L) / n, q[1] + (d[1] * L) / n, q[2] + (d[2] * L) / n], r1 = r * (1 - (0.55 * (i + 1)) / n); t.limb(q, e, r * (1 - (0.55 * i) / n), r1, lv === 0 ? 7 : lv === 1 ? 4 : 3); q = e; d = [d[0] + (g() - 0.5) * 0.55, d[1] + (g() - 0.35) * 0.3, d[2] + (g() - 0.5) * 0.55]; const l = Math.hypot(...d); d = d.map((v) => v / l); if (lv < 3 && (lv > 0 || i > 0)) for (let k = 0; k < 2; k++) { const a = g() * TAU, e2 = [d[0] * 0.5 + Math.cos(a) * 0.8, d[1] * 0.5 + 0.35 * g() + 0.1, d[2] * 0.5 + Math.sin(a) * 0.8], m = Math.hypot(...e2); grow(q, e2.map((v) => v / m), L * (0.42 + 0.2 * g()), r1 * 0.6, lv + 1); } } };
  grow([0, -0.3, 0], [0.05, 1, 0.03], 5.2, 0.30, 0); return t.build();
}
const leafLayer = (wind) => ({
  uniforms: { ...arrUniforms, uLeafA: TEX.uLeafA }, varyings: 'varying vec3 vCN; varying vec2 vLf; varying vec2 vLuv; varying float vTv; uniform sampler2D uLeafA;', vertexPars: 'attribute vec2 aLeaf;',
  vertexPosition: /* glsl */`{ vLf=aLeaf; vLuv=uv; vec3 ip=vec3(0.); mat3 im=mat3(1.);
    #ifdef USE_INSTANCING
      ip=instanceMatrix[3].xyz; im=mat3(instanceMatrix);
    #endif
    vTv=fract(ip.x*.317+ip.z*.713); vCN=normalize(im*normal); float hh=max(position.y,0.); float t=uTime*1.25; float gust=.55+.45*sin(t*.42+ip.x*.021+ip.z*.017); float sw=sin(t+ip.x*.13+ip.z*.17)*.5+.5; transformed.xz+=uWind.xy*uWind.z*gust*sw*hh*hh*.0018*${wind.toFixed(2)};
    if(aLeaf.x>.5){ float q=t*3.1+dot(position,vec3(1.7,2.3,1.9))+ip.x; transformed+=vec3(sin(q),sin(q*1.31+1.)*.7,cos(q*.87))*.045*uWind.z*gust; } }`,
});
const LEAF_DEPTH = { alphaFragment: 'if(vLf.x>.5&&texture2D(uLeafA,vLuv).a<.5) discard;' };
// a whole spruce on one card: drooping tiers with ragged tips, lit from above and dark under each bough
const SPRUCE_TIERS = /* glsl */`
vec4 spruceTiers(vec2 luv,float sd,out float a){
  vec2 q=vec2((luv.x-.5)*4.-1.,luv.y*2.); float side=q.x<0.?.47:0.,x=abs(q.x); float n1=texture2D(uNoiseTex,vec2(q.x*.9+sd*3.,q.y*2.2+sd)).r,n2=texture2D(uNoiseTex,vec2(q.x*3.7+sd,q.y*8.1)).g;
  float N=mix(9.,13.,sd); float v=(q.y+x*.15+(n1-.5)*.055)*N+side; float f=1.-fract(v); float k=floor(v); float len=.74+.40*fract(sin(k*12.99+side*7.+sd*40.)*437.5);
  float w=(1.02-q.y)*(.40+.60*f*f)*len*(.80+.42*n2)+.012; a=.5+(w-x)*7.; a=min(a,.5+(q.y-.055)*40.);
  float lit=mix(1.,.30,smoothstep(.35,1.,f))*(.72+.5*n2)*(.62+.50*smoothstep(0.,.9,x/max(w,.02))); return vec4(sqrt(vec3(.040,.066,.026)*lit*1.25),1.);
}`;
function foliageMaterial(name, tint, wind) {
  return createSurfaceMaterial({ name, base: { color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }, layers: [{ ...leafLayer(wind), fragmentPars: ARRAY_PARS + SPRUCE_TIERS, fragment: /* glsl */`
      if(vLf.x>.5){ vec4 c=texture2D(uLeafA,vLuv); float a=c.a+min(s.dist*.0011,.27); if(vLf.x>1.5) c=spruceTiers(vLuv,vTv,a); if(a<.5) discard; vec3 al=c.rgb*c.rgb*${tint}*1.18; al*=mix(vec3(.80,.94,.86),vec3(1.22,1.06,.82),vTv)*(.82+.36*fract(vTv*7.3)); s.albedo=al; s.roughness=.82; s.normal=normalize(vCN+s.Ng*.25); s.ao=vLf.y; float tr=pow(sat(dot(-s.V,uSunDir)),3.)*.55+.10; s.emissive=al*uSunColor*tr*vLf.y*.24; }
      else { vec2 uv=s.uv; arr(${LAYER.BARK}.,uv,dFdx(uv),dFdy(uv)); s.albedo=gA.rgb*1.15; s.roughness=gN.b; s.ao*=gN.a; s.normal=perturbNormal(normalize(vCN),s.P,gA.a*.035); }` }] });
}
const ROCK_FRAG = /* glsl */`
      vec3 wv=pow(abs(s.Ng),vec3(4.)); wv/=wv.x+wv.y+wv.z; vec3 c=vec3(0.),dn=vec3(0.); float hr=0.,rr=0.,a2=0.; vec3 q=s.P*.19,qx=dFdx(q),qy=dFdy(q);
      if(wv.x>.1){ arr(${LAYER.ROCK}.,q.zy,qx.zy,qy.zy); c+=gA.rgb*wv.x; hr+=gA.a*wv.x; rr+=gN.b*wv.x; a2+=gN.a*wv.x; vec2 g=(gN.rg-.5)*4.; dn+=vec3(0.,g.y,g.x)*wv.x; }
      if(wv.z>.1){ arr(${LAYER.ROCK}.,q.xy,qx.xy,qy.xy); c+=gA.rgb*wv.z; hr+=gA.a*wv.z; rr+=gN.b*wv.z; a2+=gN.a*wv.z; vec2 g=(gN.rg-.5)*4.; dn+=vec3(g.x,g.y,0.)*wv.z; }
      if(wv.y>.1){ arr(${LAYER.ROCK}.,q.xz,qx.xz,qy.xz); c+=gA.rgb*wv.y; hr+=gA.a*wv.y; rr+=gN.b*wv.y; a2+=gN.a*wv.y; vec2 g=(gN.rg-.5)*4.; dn+=vec3(g.x,0.,g.y)*wv.y; }
      float tw=wv.x*step(.1,wv.x)+wv.y*step(.1,wv.y)+wv.z*step(.1,wv.z); c/=tw; hr/=tw; vec4 n=texture2D(uNoiseTex,s.P.xz*.037+s.P.y*.05),n2=texture2D(uNoiseTex,s.P.xz*.19+.6); c*=mix(.74,1.22,n.r); s.normal=normalize(s.Ng+dn/tw*.9); s.ao=mix(1.,a2/tw,.85);
      float g=exp(-max(s.P.y-groundY(s.P.xz),0.)*1.4); float moss=smoothstep(.55,.80,sat(s.normal.y)*.62+n2.g*.35+n.g*.22+g*.18-.12); c=mix(c,vec3(.075,.088,.026)*(.55+.9*hr),moss*.85); c*=1.-.35*g; s.albedo=c*(1.-.22*uWet); s.roughness=mix(rr/tw,.5,uWet*.4*(1.-moss));`;
export function buildNature(game, scene) {
  const rng = makeRng(4242), q = game.quality, meshes = [], place = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const instanced = (g, mat, n, shadow) => { const m = new THREE.InstancedMesh(g, mat, Math.max(1, n)); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = shadow; scene.add(m); meshes.push(m); return m; };
  // ---- species
  const oakM = foliageMaterial('oak', 'vec3(.98,1.02,.95)', 1), firM = foliageMaterial('spruce', 'vec3(1.35,1.32,1.20)', 0.7), birchM = foliageMaterial('birch', 'vec3(1.34,1.20,.74)', 1.3), leafDepth = createSurfaceDepthMaterial(oakM, LEAF_DEPTH);
  const birch = { h: 9.5, r: 2.3, ry: 3.6, trunk: 0.17, slim: 0.8 }, species = [
    { mat: oakM, near: broadleaf(1, { cards: 72 }), far: broadleaf(1, { cards: 13, size: 2.9, far: true }) },
    { mat: firM, near: spruce(2, {}), far: spruce(2, { whorls: 4, per: 3, far: true }) },
    { mat: firM, near: spruce(3, { h: 9, r: 2.9, whorls: 8 }), far: spruce(3, { h: 9, r: 2.9, whorls: 3, per: 3, far: true }) },
    { mat: birchM, near: broadleaf(5, { ...birch, cards: 52, size: 1.05 }), far: broadleaf(5, { ...birch, cards: 11, size: 2.05, far: true }) },
  ];
  const trees = species.map(() => []), want = q.level === 'low' ? 1700 : 3500, cell = new Map(); let tries = 0, total = 0;
  while (total < want && tries++ < 90000) {
    const near = rng() < 0.66, R = near ? 60 + 190 * Math.sqrt(rng()) : 230 + 270 * Math.sqrt(rng()), a = rng() * TAU, x = Math.cos(a) * R, z = 10 + Math.sin(a) * R;
    if (rng() > forestDensity(x, z)) { if (rng() > 0.0022 || laneDist(x, z) < 16 || castleDist(x, z) < 40 || riverDist(x, z) < 20) continue; }
    const y = heightAt(x, z), sl = Math.abs(heightAt(x + 1.5, z) - y) + Math.abs(heightAt(x, z + 1.5) - y); if (sl > 1.9 || y < -2.6) continue; const ck = Math.floor(x / 4.2) * 4096 + Math.floor(z / 4.2); if (cell.has(ck)) continue; cell.set(ck, 1);
    const f = fbm2(x * 0.012 + 70, z * 0.012 + 20, 3) + (rng() - 0.5) * 0.16, k = f > 0.53 ? (rng() < 0.6 ? 1 : 2) : f > 0.43 ? 0 : 3, s = (0.72 + rng() * 0.62) * (k === 1 ? 1.1 : 1); trees[k].push({ x, y: y - 0.12, z, s, r: rng() * TAU, sy: 0.88 + rng() * 0.3 }); total++;
  }
  const lods = species.map((sp, k) => {
    const n = trees[k].length, M = new Float32Array(n * 16); trees[k].forEach((t, i) => { place.compose(P3.set(t.x, t.y, t.z), Q.setFromEuler(E.set((rng() - 0.5) * 0.07, t.r, (rng() - 0.5) * 0.07)), S3.set(t.s, t.s * t.sy, t.s)); place.toArray(M, i * 16); });
    const a = instanced(sp.near, sp.mat, Math.min(n, 130), true), b = instanced(sp.far, sp.mat, n, false); a.customDepthMaterial = leafDepth; for (const m of [a, b]) { m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); } return { M, n, a, b, near: new Uint8Array(n) };
  });
  const last = new THREE.Vector3(1e9, 0, 0);
  function sortTrees(c) {
    if (Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z) < 7) return; last.copy(c);
    for (const l of lods) { let i0 = 0, i1 = 0; const A = l.a.instanceMatrix.array, B = l.b.instanceMatrix.array, cap = l.a.instanceMatrix.count; for (let i = 0; i < l.n; i++) { const o = i * 16, dx = l.M[o + 12] - c.x, dy = l.M[o + 13] - c.y, dz = l.M[o + 14] - c.z, nr = dx * dx + dy * dy + dz * dz < (l.near[i] ? 92 * 92 : 84 * 84) && i0 < cap; l.near[i] = nr ? 1 : 0; const T = nr ? A : B, w = (nr ? i0++ : i1++) * 16; for (let k = 0; k < 16; k++) T[w + k] = l.M[o + k]; } l.a.count = i0; l.b.count = i1; l.a.instanceMatrix.needsUpdate = l.b.instanceMatrix.needsUpdate = true; }
  }
  // ---- dead trees on the battlefield
  { const L = [[-34, 96, 1.0], [30, 108, 1.15], [62, 64, 0.95], [-58, 62, 1.1], [-19, 118, 0.8], [22, 76, 0.85], [-96, 74, 1.1], [98, 84, 1.0], [-16, 150, 1.05], [48, 140, 0.9], [-104, 30, 0.9], [70, 0, 0.8], [-44, 132, 0.95], [82, 128, 1.05]].filter(([x, z]) => laneDist(x, z) > 7), m = instanced(deadTree(9), oakM, L.length, true); m.customDepthMaterial = leafDepth; L.forEach(([x, z, s], i) => m.setMatrixAt(i, place.compose(P3.set(x, heightAt(x, z) - 0.1, z), Q.setFromEuler(E.set(rng() * 0.12, rng() * TAU, rng() * 0.12)), S3.setScalar(s)))); }
  // ---- shrubs
  { const t = new TB(21); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI + 0.2, s = 0.85; t.card([Math.cos(a + 1.57) * 0.12, 0.72, Math.sin(a + 1.57) * 0.12], [Math.cos(a) * s, 0, Math.sin(a) * s], [0, 0.78, 0], 1, 1, [0, -0.1, 0], 0.9); } for (let i = 0; i < 5; i++) { const a = i * 1.257; t.card([Math.cos(a) * 0.42, 0.55 + (i % 2) * 0.25, Math.sin(a) * 0.42], [-Math.sin(a) * 0.5, 0.12, Math.cos(a) * 0.5], [Math.cos(a) * 0.25, 0.46, Math.sin(a) * 0.25], 0, 0, [0, 0, 0], 0.75); }
    const L = []; let k = 0; while (L.length < 1500 && k++ < 24000) { const a = rng() * TAU, R = 44 + 170 * Math.sqrt(rng()), x = Math.cos(a) * R, z = 12 + Math.sin(a) * R; if (laneDist(x, z) < 8 || castleDist(x, z) < 14 || riverDist(x, z) < 15) continue; if (rng() > forestDensity(x, z) * 0.75 && fbm2(x * 0.05 + 80, z * 0.05 + 4, 3) < 0.56 && rng() > 0.04) continue; L.push([x, z, 0.55 + rng() * 0.95]); }
    const m = instanced(t.build(), oakM, L.length, false); L.forEach(([x, z, s], i) => m.setMatrixAt(i, place.compose(P3.set(x, heightAt(x, z) - 0.08, z), Q.setFromAxisAngle(up, rng() * TAU), S3.set(s, s * (0.7 + rng() * 0.5), s)))); }
  // ---- reeds along the river shore
  { const t = new TB(33); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; t.card([Math.cos(a + 1.57) * 0.2, 0.95, Math.sin(a + 1.57) * 0.2], [Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6], [0, 1, 0], 0, 1, [0, -2, 0], 0.9); }
    const L = []; let k = 0; while (L.length < 650 && k++ < 30000) { const i = (rng() * (RIVER_S.length - 1)) | 0, a = RIVER_S[i], x = a[0] + (rng() - 0.5) * 46, z = a[1] + (rng() - 0.5) * 46, y = heightAt(x, z); if (y < -4.1 || y > -2.5 || Math.hypot(x, z) > 300 || fbm2(x * 0.06, z * 0.06 + 40, 2) < 0.44) continue; L.push([x, y, z, 0.7 + rng() * 0.7]); }
    const m = instanced(t.build(), oakM, L.length, false); L.forEach(([x, y, z, s], i) => m.setMatrixAt(i, place.compose(P3.set(x, y - 0.12, z), Q.setFromAxisAngle(up, rng() * TAU), S3.set(s, s * (0.9 + rng() * 0.5), s)))); }
  // ---- crags and boulders
  const rockMat = createSurfaceMaterial({ name: 'rock', base: { color: 0xffffff }, layers: [{ uniforms: arrUniforms, fragmentPars: ARRAY_PARS, fragment: ROCK_FRAG }] });
  const rocks = (seed, det, list, shadow) => { const m = instanced(rockGeometry(makeRng(seed), det, 0.45), rockMat, list.length, shadow); list.forEach((r, i) => m.setMatrixAt(i, place.compose(P3.set(r.x, r.y, r.z), Q.setFromEuler(E.set(r.a, r.b, r.c)), S3.set(r.sx, r.sy, r.sz)))); };
  const crag = [[], []], bould = [[], []]; let k = 0;
  while (crag[0].length + crag[1].length < 155 && k++ < 12000) {
    const a = rng() * TAU, d0 = 10.5 + rng() * rng() * 40, x0 = Math.cos(a), z0 = Math.sin(a); let R = 34; while (castleDist(x0 * R, -6 + z0 * R) < d0 && R < 130) R += 1; const x = x0 * R, z = -6 + z0 * R, ld = laneDist(x, z); if (ld < 13) continue;
    const y = heightAt(x, z), gx = heightAt(x + 2, z) - heightAt(x - 2, z), gz = heightAt(x, z + 2) - heightAt(x, z - 2), sl = Math.hypot(gx, gz) / 4; if (rng() > cliffMask(x, z, d0, ld) * smoothstep(0.22, 0.7, sl) + (z < 0 ? 0.02 : 0)) continue; const s = 1.5 + rng() * rng() * 3.4, yaw = Math.atan2(-gx, -gz);
    crag[k % 2].push({ x, y: y - s * 0.30, z, a: (rng() - 0.5) * 0.35, b: yaw + (rng() - 0.5) * 0.7, c: (rng() - 0.5) * 0.35, sx: s * (0.9 + rng() * 0.6), sy: s * (0.75 + rng() * 0.75), sz: s * (0.6 + rng() * 0.35) });
  }
  k = 0; while (bould[0].length + bould[1].length < 520 && k++ < 9000) { const a = rng() * TAU, R = 40 + 170 * Math.sqrt(rng()), x = Math.cos(a) * R, z = 8 + Math.sin(a) * R, ld = laneDist(x, z), rd = riverDist(x, z); if (ld < 5.5 || castleDist(x, z) < 11) continue; const bank = rd < 20 && rd > 8; if (!bank && fbm2(x * 0.06 + 12, z * 0.06 + 91, 3) < 0.55 && rng() > 0.10) continue; const s = (0.18 + rng() * rng() * 1.1) * (bank ? 1.2 : 1) * (ld < 9 ? 0.6 : 1); bould[k % 2].push({ x, y: heightAt(x, z) - s * 0.18, z, a: rng() * 3, b: rng() * 6, c: rng() * 3, sx: s * (0.8 + rng() * 0.6), sy: s * (0.55 + rng() * 0.4), sz: s * (0.8 + rng() * 0.5) }); }
  rocks(31, 2, crag[0], true); rocks(47, 2, crag[1], true); rocks(5, 1, bould[0], false); rocks(8, 1, bould[1], false);
  // ---- grass: two camera-following rings, one draw call each, heights and density read from the ground texture
  const grass = [];
  const ring = (n, size, hgt, seed, reach) => {
    const t = new TB(seed); for (let i = 0; i < 2; i++) { const a = (i / 2) * Math.PI + 0.3; t.card([Math.cos(a + 1.57) * 0.10, 0.5, Math.sin(a + 1.57) * 0.10], [Math.cos(a) * 0.66, 0, Math.sin(a) * 0.66], [0, 0.5, 0], 0, 1, [0, -3, 0], 1); }
    const b = t.build(), g = new THREE.InstancedBufferGeometry(); for (const key of ['position', 'normal', 'uv', 'aLeaf']) g.setAttribute(key, b.getAttribute(key)); g.setIndex(b.index); const o = new Float32Array(n * 4), r2 = makeRng(seed); for (let i = 0; i < n * 4; i++) o[i] = r2(); g.setAttribute('aOff', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
    const u = { uCentre: { value: new THREE.Vector3() }, uRing: { value: new THREE.Vector4(size, hgt, reach, 1) } };
    const mat = createSurfaceMaterial({ name: 'grass', base: { color: 0xffffff, side: THREE.DoubleSide }, layers: [{
      uniforms: { ...arrUniforms, uLeafA: TEX.uLeafA, ...u }, varyings: 'varying vec3 vG; varying vec2 vLuv; varying vec4 vR; uniform sampler2D uLeafA,uGround; uniform vec3 uCentre; uniform vec4 uRing;', vertexPars: 'attribute vec4 aOff;',
      vertexPosition: /* glsl */`{ float S=uRing.x; vec2 b=(aOff.xy-.5)*S; vec2 wp=b+floor((uCentre.xz-b)/S+.5)*S; vec4 gd=texture2D(uGround,wp/640.+.5); vec4 a0=texture2D(uNoiseTex,wp*.0061),a1=texture2D(uNoiseTex,wp*.037+.3); float dc=distance(wp,uCentre.xz)/(S*.5); float cd=distance(vec3(wp.x,gd.r,wp.y),cameraPosition); float fade=smoothstep(1.,.74,dc)*smoothstep(uRing.z,uRing.z*.72,cd);
        float clump=smoothstep(.30,.62,texture2D(uNoiseTex,wp*.071+.13).b); float dens=gd.g*(.35+.85*clump); float k=smoothstep(aOff.z*.92,aOff.z*.92+.10,dens)*fade; float sc=k*(.62+.75*aOff.w)*uRing.y; float an=aOff.w*43.; mat2 r=mat2(cos(an),sin(an),-sin(an),cos(an)); vec3 q=transformed*vec3(1.,.62+.6*a1.g,1.)*sc; q.xz=r*q.xz; float tip=step(.5,position.y);
        float gu=texture2D(uNoiseTex,wp*.012-uWind.xy*uTime*.045).r; float bend=(gu*gu*1.1+.12*sin(uTime*3.+wp.x*.9+wp.y*1.3))*uWind.z*tip*sc; q.xz+=uWind.xy*bend*.42; q.y-=bend*.10;
        if(uSnow>0.) q*=1.-.55*uSnow*(.6+.6*a1.r); transformed=q+vec3(wp.x,gd.r-.03,wp.y); vLuv=uv; float dry=smoothstep(.40,.72,a0.r*.62+a1.r*.38); vG=mix(vec3(.80,1.0,.72),vec3(1.62,1.32,.88),dry)*mix(.62,1.40,a1.r); vR=vec4(aOff.zw,position.y,k); }`,
      fragment: /* glsl */`vec4 c=texture2D(uLeafA,vLuv); float a=c.a+min(s.dist*.0012,.18); vec3 al=c.rgb*c.rgb*vG*1.22;
        if(vR.y>.90){ vec2 q=(vLuv-vec2(0.,.5))*2.*vec2(6.,5.)+vR.x*9.; vec2 i=floor(q); float r=hash21(i); float d=length(fract(q)-.5-(hash22(i)-.5)*.5); float pt=smoothstep(.20,.13,d)*step(.60,r)*step(.55,vR.z); if(pt>.4&&s.dist<90.){ a=1.; al=mix(vec3(.62,.58,.50),vec3(.60,.42,.06),step(.965,vR.y)); al=mix(al,vec3(.42,.035,.02),step(.988,vR.y)); al*=.7+.5*smoothstep(.16,.02,d); } }
        if(a<.5||vR.w<.05) discard; s.albedo=al*(.50+.62*vR.z); s.roughness=.9; s.normal=normalize(vec3(0.,1.,0.)+s.Ng*.22); s.ao=.55+.45*vR.z; if(uSnow>0.) s.albedo=mix(s.albedo,vec3(.66,.71,.78),uSnow*smoothstep(.05,.75,vR.z)*.80); s.emissive=al*uSunColor*(pow(sat(dot(-s.V,uSunDir)),4.)*.30+.04)*vR.z*(1.-uSnow);` }] });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); meshes.push(m); grass.push({ m, u, n, size, g });
  };
  ring(14000, 74, 0.62, 61, 95); ring(15000, 210, 1.05, 62, 330);
  let dens = 1; const setGrass = (d) => { dens = clamp(d, 0.2, 1); }; setGrass(q.grass);   // thinned further when the camera is high above it
  const fw = new THREE.Vector3();
  return { meshes, trees: total, setGrass, update() { const c = game.camera, p = c.position; sortTrees(p); c.getWorldDirection(fw); const l = Math.hypot(fw.x, fw.z) || 1, t = fw.y < -0.02 ? Math.max(1, p.y - 8) / -fw.y : 1e3; for (const g of grass) { const reach = Math.min(t * l, g.size * 0.40); g.u.uCentre.value.set(p.x + (fw.x / l) * reach, 0, p.z + (fw.z / l) * reach); g.g.instanceCount = Math.round(g.n * dens * (1 - 0.6 * smoothstep(22, 62, p.y - 10))); } } };
}
// grass density for the ground texture (0 on roads, mud, bailey, rock, river bed)
const _m = new Float32Array(8);
export function grassDensity(x, z, h, slope) {
  masks(x, z, _m); const d = castleDist(x, z); let g = (1 - _m[0]) * (1 - clamp(_m[1] * 1.5)) * (1 - 0.72 * _m[5]) * (1 - 0.6 * _m[4]);
  if (d < 1.6) g = d < -2.6 ? clamp(0.55 - _m[2] * 0.9) * (1 - _m[3]) * 0.8 : 0; else if (d < 7.2) g *= smoothstep(4.6, 7.2, d);
  return clamp(g * (1 - smoothstep(0.32, 0.62, slope)) * smoothstep(-2.5, -1.4, h));
}
