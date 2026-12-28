import * as THREE from 'three';
import { bevelBox } from '@core/geo.js';
import { createSurfaceMaterial, createSurfaceDepthMaterial } from '@core/surface.js';
import { withShared, GLSL_NOISE, GLSL_SHARED, GLSL_ATMOS } from '@core/shared.js';
import { createStoneMaterial, createWoodMaterial, createIronMaterial, grainUV } from '@world/materials.js';
// ============================================================================
// STRUCTURE RIG — every tower/trap of one type is an instance of a few merged meshes (stone, wood, iron, cloth, glow).
// Each part knows its own centre, the upgrade level it belongs to, the damage at which it breaks off and which joint moves it, so the vertex
// shader does construction, upgrades, aiming, recoil and the full rigid-part collapse. Shadows follow because the depth pass runs the same code.
// Part attributes:  aCtr (centre.xyz, breakAt)   aPart (track -1..2, minLevel, maxLevel, mover)
// Instance:         iState (build 0..1, collapse seconds, seed, loosen)   iLvl (track levels, damage row)   iAux (cannon: yaw,pitch,recoil,- | mage: rgb,charge)
// movers: 0 static, 1 yaw, 2 yaw+pitch+recoil, 3/4/5 orrery rings, 6 crystal, 7 orbiting shards, 8/10/11/12 great crossbow (slider, arms, string, bolt), 9 hidden core (never seen while building or falling)
// ============================================================================
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color(), _bb = new THREE.Box3();
class Buf { constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.K = []; this.R = []; this.M = []; this.I = []; this.n = 0; } }
export class Kit {
  constructor() { this.bufs = {}; this.def = {}; this.seed = 0.3; }
  // o: pos, rot, scale, color, mat, track, min, max, mover, brk, ctr, warp(v)
  p(key, g, o = {}) {
    o = Object.assign({}, this.def, o); if (key === 'wood') grainUV(g, this.seed = (this.seed * 7.13 + 0.37) % 1); const b = this.bufs[key] || (this.bufs[key] = new Buf());
    _p.fromArray(o.pos || [0, 0, 0]); if (o.rot && o.rot.isQuaternion) _q.copy(o.rot); else { const r = o.rot || [0, 0, 0]; _q.setFromEuler(_e.set(r[0], r[1], r[2], o.order || 'XYZ')); }
    if (Array.isArray(o.scale)) _s.fromArray(o.scale); else _s.setScalar(o.scale ?? 1); _m.compose(_p, _q, _s); if (o.group) _m.premultiply(o.group); _nm.getNormalMatrix(_m); const flip = _m.determinant() < 0;
    const A = g.attributes, P = A.position, N = A.normal, U = A.uv, C = A.color, base = b.n; _c.set(o.color ?? 0xffffff); _bb.makeEmpty();
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); if (o.warp) o.warp(_v); _bb.expandByPoint(_v); b.P.push(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); b.N.push(_n.x, _n.y, _n.z); if (U) b.U.push(U.getX(i), U.getY(i)); else b.U.push(0, 0);
      if (C) b.C.push(C.getX(i) * _c.r, C.getY(i) * _c.g, C.getZ(i) * _c.b); else b.C.push(_c.r, _c.g, _c.b); b.M.push(o.mat || 0);
    }
    if (o.ctr) _v.fromArray(o.ctr); else _bb.getCenter(_v);
    for (let i = 0; i < P.count; i++) { b.K.push(_v.x, _v.y, _v.z, o.brk || 0); b.R.push(o.track ?? -1, o.min ?? 0, o.max ?? 9, o.mover || 0); }
    const I = g.index, cnt = I ? I.count : P.count; for (let i = 0; i < cnt; i += 3) { const x = I ? I.getX(i) : i, y = I ? I.getX(i + 1) : i + 1, z = I ? I.getX(i + 2) : i + 2; if (flip) b.I.push(base + x, base + z, base + y); else b.I.push(base + x, base + y, base + z); }
    b.n += P.count; return this;
  }
  // beam between two points with rectangular section
  beam(key, a, b, w, h, o = {}) {
    const d = _p.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize(); const up = Math.abs(d.y) > 0.96 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(up, d).normalize(), y = new THREE.Vector3().crossVectors(d, x);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, d.clone())); return this.p(key, o.fine ? bevelBox(w, h, L, Math.min(w, h) * 0.12) : slab(w, h, L), Object.assign({ pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: q }, o));
  }
  geometry(key) {
    const b = this.bufs[key], g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', b.P, 3); f('normal', b.N, 3); f('uv', b.U, 2); f('color', b.C, 3); f('aCtr', b.K, 4); f('aPart', b.R, 4); f('aMat', b.M, 1);
    g.setIndex(b.n > 65535 ? new THREE.Uint32BufferAttribute(b.I, 1) : new THREE.Uint16BufferAttribute(b.I, 1)); g.computeBoundingSphere(); return g;
  }
  get tris() { let n = 0; for (const k in this.bufs) n += this.bufs[k].I.length / 3; return n; }
}
export const slab = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// Hand-dressed block for facades: chamfered on the +Z face only (20 triangles), optional corner jitter
export function box(w, h, d, b = 0.04, rng = null, j = 0) {
  b = Math.min(b, w * 0.4, h * 0.4, d * 0.6); const x = w / 2, y = h / 2, z = d / 2, q = () => (rng ? (rng() - 0.5) * j : 0), P = [], N = [], I = [], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const f = c.map(([sx, sy]) => [sx * (x - b) + q(), sy * (y - b) + q(), z + q()]), e = c.map(([sx, sy]) => [sx * x, sy * y, z - b]), k = c.map(([sx, sy]) => [sx * x, sy * y, -z]);
  const face = (A, B, C, D, n0, n1 = n0) => { const i = P.length / 3; P.push(...A, ...B, ...C, ...D); N.push(...n0, ...n0, ...n1, ...n1); I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  face(f[0], f[1], f[2], f[3], [0, 0, 1]); face(k[1], k[0], k[3], k[2], [0, 0, -1]); const sd = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]], r = Math.SQRT1_2;
  for (let i = 0; i < 4; i++) { const m = (i + 1) % 4, n = sd[i]; face(k[i], k[m], e[m], e[i], n); const t = [n[0] * r, n[1] * r, r]; face(e[i], e[m], f[m], f[i], t); }
  const U = []; for (let i = 0; i < P.length; i += 3) { const a = Math.abs(N[i]), g = Math.abs(N[i + 1]); if (a > 0.9) U.push(P[i + 2], P[i + 1]); else if (g > 0.9) U.push(P[i], P[i + 2]); else U.push(P[i], P[i + 1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
// Curved masonry block: closed profile [[r,y],...] (counter-clockwise, r to the right) swept from a0 to a1. Flat across the profile, smooth around the arc.
export function sector(profile, a0, a1, segs = 2) {
  const P = [], N = [], U = [], I = [], n = profile.length;
  for (let k = 0; k < n; k++) {
    const [r0, y0] = profile[k], [r1, y1] = profile[(k + 1) % n], nr = y1 - y0, ny = r0 - r1, l = Math.hypot(nr, ny) || 1, base = P.length / 3;
    for (let i = 0; i <= segs; i++) { const a = a0 + ((a1 - a0) * i) / segs, c = Math.sin(a), s = Math.cos(a); P.push(r0 * c, y0, r0 * s, r1 * c, y1, r1 * s); N.push((nr / l) * c, ny / l, (nr / l) * s, (nr / l) * c, ny / l, (nr / l) * s); U.push(a * r0, y0, a * r1, y1); }
    for (let i = 0; i < segs; i++) { const q = base + i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  for (const [a, sg] of [[a0, -1], [a1, 1]]) { const c = Math.sin(a), s = Math.cos(a), base = P.length / 3; for (const [r, y] of profile) { P.push(r * c, y, r * s); N.push(sg * s, 0, -sg * c); U.push(r, y); } for (let k = 1; k < n - 1; k++) if (sg > 0) I.push(base, base + k, base + k + 1); else I.push(base, base + k + 1, base + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
// profile of a stone with chamfered outer edges; ro0/ro1 = outer radius at bottom/top
export const stoneProfile = (ri, ro0, ro1, y0, y1, b = 0.05) => [[ri, y0], [ro0 - b, y0], [ro0, y0 + b], [ro1, y1 - b], [ro1 - b, y1], [ri, y1]];

const RIG_VERT = /* glsl */`
attribute vec4 aCtr, aPart, iState, iLvl, iAux; uniform highp sampler2D uDmgTex; uniform vec3 uPivot; uniform float uRigH; attribute float aMat;
#ifndef USE_COLOR
  attribute vec3 color;
#endif
mat3 rgR; vec3 rgT, rgC, rgP, rgL; float rgS; bool rgMove;
mat3 rgAx(vec3 a,float t){ float c=cos(t),s=sin(t),k=1.-c; return mat3(c+a.x*a.x*k,a.y*a.x*k+a.z*s,a.z*a.x*k-a.y*s, a.x*a.y*k-a.z*s,c+a.y*a.y*k,a.z*a.y*k+a.x*s, a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,c+a.z*a.z*k); }
`;
const RIG_MAIN = /* glsl */`{
  vRow=iLvl.w; vDmg=texelFetch(uDmgTex,ivec2(0,int(iLvl.w+.5)),0); vPM=aMat; vPC=color; vAux=iAux; vBuild=iState.x;
  rgS=1.; rgT=vec3(0.); rgL=vec3(0.); rgC=aCtr.xyz; rgP=vec3(0.); rgR=mat3(1.); float hs=hash31(aCtr.xyz*3.71+1.3), hs2=hash31(aCtr.zxy*5.13+7.7);
  if(aPart.x>-.5){ float L=aPart.x<.5?iLvl.x:aPart.x<1.5?iLvl.y:iLvl.z; float k=min(clamp(L-aPart.y+1.,0.,1.),clamp(aPart.z+1.-L,0.,1.)); rgS*=k*k*(3.-2.*k)*(1.+.22*sin(k*3.14159)); }
  if(aCtr.w>0.&&vDmg.x>aCtr.w) rgS=0.;
  if(aPart.w>8.5&&aPart.w<9.5){ if(iState.x<.96||iState.y>0.) rgS=0.; } else if(aPart.w>.5){ rgP=uPivot;
    if(aPart.w<1.5){ rgR=rgAx(vec3(0.,1.,0.),iAux.x); rgP=vec3(0.); }
    else if(aPart.w<2.5){ rgR=rgAx(vec3(0.,1.,0.),iAux.x)*rgAx(vec3(1.,0.,0.),-iAux.y); rgP=uPivot; rgT+=rgR*vec3(0.,0.,-iAux.z); }
    else if(aPart.w>7.5){ // the great crossbow: iAux.w = how far it is drawn. 8 slider, 10 bow arms, 11 string, 12 the bolt on the slider
      rgR=rgAx(vec3(0.,1.,0.),iAux.x)*rgAx(vec3(1.,0.,0.),-iAux.y); rgT+=rgR*vec3(0.,0.,-iAux.z); float dr=iAux.w, ax=abs(position.x), sx=sign(position.x);
      if(aPart.w<8.5) rgL=vec3(0.,0.,-1.7*dr); else if(aPart.w<10.5){ float q=clamp((ax-.45)/1.85,0.,1.); rgL=vec3(-sx*.42*q*q,0.,-.95*q*q)*dr; }
      else if(aPart.w<11.5){ float q=clamp(ax/2.3,0.,1.); rgL=vec3(-sx*.42*q,0.,mix(-1.7,-.95,q))*dr; } else { rgL=vec3(0.,0.,-1.7*dr); rgS*=smoothstep(.55,.72,dr); } }
    else { float t=uTime*(1.+2.2*iAux.w)+iState.z*40.;
      if(aPart.w<3.5) rgR=rgAx(vec3(0.,1.,0.),t*.35)*rgAx(normalize(vec3(1.,0.,.3)),.42+.1*sin(t*.5));
      else if(aPart.w<4.5) rgR=rgAx(normalize(vec3(.2,1.,.1)),-t*.55)*rgAx(vec3(0.,0.,1.),.9);
      else if(aPart.w<5.5) rgR=rgAx(normalize(vec3(1.,.4,0.)),t*.8);
      else if(aPart.w<6.5){ rgR=rgAx(vec3(0.,1.,0.),t*.45); rgS*=1.+.12*iAux.w; }
      else rgR=rgAx(vec3(0.,1.,0.),-t*.9)*rgAx(vec3(1.,0.,0.),.25);
      rgT.y+=.13*sin(t*.9); } }
  vec3 cw=rgR*(rgC-rgP)+rgP; float ct=iState.y, b=iState.x;
  if(b<1.){ float key=clamp((aCtr.y+1.5)/(uRigH+1.5),0.,1.)*.74+hs*.08, t=clamp((b-key)/.18,0.,1.), q=1.-t; rgS*=smoothstep(0.,.4,t); rgT.y+=q*q*2.4*(1.-hs*.5); rgR=rgAx(normalize(vec3(hs-.5,.3,hs2-.5)),q*.7)*rgR; }
  if(ct>0.){ // every part becomes a falling body: ballistic drop, one bounce, rest in a low heap, then it sinks away
    vec2 od=cw.xz+vec2(hs-.5,hs2-.5)*1.6; od/=max(length(od),.4); float an=iState.z*6.283; vec2 lean=vec2(sin(an),cos(an)); float hf=max(cw.y,0.)/uRigH;
    float tau=max(ct-(.05+.22*hs+.38*(1.-hf)*hs2),0.); float ff=length(vec2(cw.xz))/uRigH; float rest=.12+1.5*hs2*max(0.,1.-hf*.9)*(.4+.6*hs); float drop=max(cw.y-rest,0.02), tf=sqrt(2.*drop/15.);
    float tm=min(tau,tf), u=max(tau-tf,0.); float y=cw.y-7.5*tm*tm; if(u>0.) y=rest+max(0.,(1.2+2.2*hs)*u-7.5*u*u);
    vec2 hv=od*(.7+2.4*hs)+lean*(.4+3.4*hf*hf); vec2 dx=hv*(tm+min(u,.35)*.5); rgT.xz+=dx; rgT.y+=y-cw.y-max(0.,ct-6.5)*.55;
    vec3 ax=normalize(vec3(od.y+lean.y*.7,(hs-.5)*.8,-od.x-lean.x*.7)+1e-4); rgR=rgAx(ax,(tm+min(u,.3)*.6)*(1.2+3.6*hs2))*rgR; rgS*=1.-smoothstep(8.2,10.,ct)*step(.0,ct); }
  rgMove=true; }`;
export function rigLayer(dmg, { pivot = [0, 0, 0], height = 12, extraFrag = '' } = {}) {
  return {
    uniforms: { ...dmg.uniforms, uPivot: { value: new THREE.Vector3(...pivot) }, uRigH: { value: height } },
    varyings: 'varying float vRow; varying vec4 vDmg; varying float vPM; varying vec3 vPC; varying vec4 vAux; varying float vBuild;',
    vertexPars: RIG_VERT, vertexMain: RIG_MAIN, vertexNormal: 'objectNormal=rgR*objectNormal;',
    vertexPosition: 'transformed=(rgC-rgP); transformed=rgR*(transformed+rgL+(position-rgC)*rgS)+rgP+rgT; if(rgS<.002) transformed=vec3(0.,-60.,0.);',
    fragment: `s.albedo*=vPC; ${extraFrag}`,
  };
}
const CLOTH = /* glsl */`
  vec2 u=s.uv; float th=.5+.5*sin(u.x*260.)*sin(u.y*330.); vec3 blue=vec3(.030,.062,.20), gold=vec3(.62,.36,.075); vec3 c=blue;
  if(vPM>.5){ vec2 q=abs(u-.5); float bd=max(q.x,q.y); float aa=fwidth(bd)+.002; c=mix(c,gold,smoothstep(.41-aa,.41+aa,bd)*(1.-smoothstep(.455-aa,.455+aa,bd)));
    vec2 p=(u-.5)*vec2(1.,vPM<1.5?.62:vPM<2.5?1.55:1.08)*2.6; /* golden keep: body, three merlons, arched door */
    float body=max(abs(p.x)-.34,abs(p.y+.12)-.34); float top=max(abs(p.x)-.44,abs(p.y-.28)-.10); float mer=max(abs(abs(p.x)-.34*step(.17,abs(p.x)))-.10,abs(p.y-.44)-.09); float d=min(body,min(top,mer)); float door=max(length(vec2(p.x,max(p.y+.22,0.)))-.13,-(p.y+.47)); d=max(d,-door);
    float a2=fwidth(d)+.004; c=mix(c,gold*1.1,1.-smoothstep(-a2,a2,d)); } else c=vPC;
  vec4 nz=texture2D(uNoiseTex,u*vec2(.7,1.1)); s.albedo=c*(.62+.5*nz.r)*(.9+.14*th); s.roughness=.86; s.metalness=0.; s.normal=perturbNormal(s.normal,s.P,nz.r*.03); s.emissive+=c*pow(max(dot(-s.V,uSunDir),0.),2.)*.35*(1.-uNight);
`;
const clothLayer = {
  vertexPars: '', vertexPosition: /* glsl */`if(aMat>.5&&aMat<2.5&&iState.y<=0.){ float k=aMat<1.5?uv.x:(1.-uv.y); float ph=aMat<1.5?uv.x*7.-uTime*6.5:uv.y*5.+uTime*2.6; float am=(aMat<1.5?.26:.10)*k*uWind.z; transformed+=rgR*normal*sin(ph+iState.z*20.)*am; transformed.y-=aMat<1.5?k*k*.22:0.; }`,
  vertexNormal: /* glsl */`if(aMat>.5&&aMat<1.5) objectNormal=normalize(objectNormal+rgR*vec3(cos(uv.x*7.-uTime*6.5+iState.z*20.)*.55*uv.x,0.,0.));`, fragment: CLOTH,
};
// rune bands, lit windows, the focus crystal. vAux.rgb = colour of the spell being channelled, vAux.w = charge
const GLOW_PARS = /* glsl */`
float gSeg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,r=b-a; return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.)); }
float gRune(vec2 p,float id){ float d=gSeg(p,vec2(0.,-.36),vec2(0.,.36)); float h1=hash11(id),h2=hash11(id+3.1),h3=hash11(id+7.7);
  d=min(d,gSeg(p,vec2(0.,.36-.3*h1),vec2(.24,.1-.2*h2))); if(h2>.35) d=min(d,gSeg(p,vec2(0.,-.05),vec2(-.24,.2*h3+.08))); if(h3>.5) d=min(d,gSeg(p,vec2(.24,.1-.2*h2),vec2(0.,-.2))); if(h1>.6) d=min(d,abs(length(p-vec2(0.,.06))-.17)); return d; }
`;
const GLOW = /* glsl */`
  vec3 gc=vAux.rgb; float ch=vAux.w, nite=mix(.55,1.,uNight);
  if(vPM<.5){ vec2 u=s.uv; float n=floor(u.x*1.6); vec2 c=vec2(fract(u.x*1.6)-.5,(u.y-.5)*1.12); float d=gRune(c,n+3.); float px=fwidth(u.y)*.7+.004; float core=1.-smoothstep(.028-px,.028+px,d); float hal=exp(-max(d,0.)*11.)*.35; float edge=1.-smoothstep(.0,.03,.47-abs(u.y-.5));
    float pul=.55+.45*sin(uTime*1.7-n*.7)+ch*1.6; s.albedo*=vec3(.32,.32,.36); s.roughness=.6; s.emissive+=gc*(core*2.6+hal+edge*.5)*pul*nite; s.albedo*=1.-.7*core; s.normal=perturbNormal(s.normal,s.P,-core*.02); }
  else if(vPM<1.5){ vec3 on=normalize(s.ON); float fr=pow(1.-clamp(dot(s.normal,s.V),0.,1.),2.2); vec3 q=s.O*1.7-s.V*.55; float in1=fbm(q*1.6+vec3(0.,-uTime*.35,0.)), v=1.-abs(fbm(q*2.7+uTime*.12)*2.-1.); float facet=.55+.45*hash31(floor(on*7.+.5));
    s.albedo=mix(vec3(.05),gc,.35)*facet; s.roughness=.06; s.metalness=.1; s.emissive+=gc*(pow(v,7.)*2.4+in1*in1*1.1*facet+fr*1.5+ch*2.4*(.4+in1))*mix(.7,1.1,uNight); }
  else { vec2 u=s.uv-.5; float mull=smoothstep(.02,.035,abs(u.x))*smoothstep(.02,.035,abs(fract(u.y*3.+.5)-.5)*.5); s.albedo=vec3(.03); s.roughness=.25; s.emissive+=mix(vec3(1.7,.62,.14),gc,.35)*mull*(.18+1.15*uNight+ch)*(.85+.15*sin(uTime*5.+s.O.y*4.)); }
`;
export function createRigMaterials(dmg, name, opt) {
  const rig = (f) => rigLayer(dmg, { ...opt, extraFrag: f || '' }), L = (kind) => dmg.layer(kind, { rowFromRig: true });
  const GILD = 'if(vPM>.5){ float w=texture2D(uNoiseTex,s.O.xy*.7+s.O.z*.4).b; if(vPM<1.5){ s.albedo=vec3(.86,.55,.18)*(.72+.4*w); s.roughness=.34+.2*w; s.metalness=.62; } else if(vPM<2.5){ s.albedo=mix(vec3(.46,.30,.13),vec3(.16,.22,.16),smoothstep(.52,.85,w)*.6)*(.75+.5*w); s.roughness=.36+.25*w; s.metalness=.6; } else { s.albedo=vec3(.045,.043,.045)*(.7+.7*w); s.roughness=.55+.2*w; s.metalness=.8; } }';
  return {
    stone: () => createStoneMaterial({ tint: 0xc9c7c4, name: name + 'Stone', objectSpace: true, trim: true, layers: [rig(), L('stone')] }), wood: () => createWoodMaterial({ name: name + 'Wood', objectSpace: true, grain: 'u', layers: [rig(), L('wood')] }),
    iron: () => createIronMaterial({ name: name + 'Iron', objectSpace: true, layers: [rig(GILD), L('iron')] }),
    cloth: () => createSurfaceMaterial({ name: name + 'Cloth', base: { side: THREE.DoubleSide }, layers: [rig(), clothLayer] }), glow: () => createSurfaceMaterial({ name: name + 'Glow', base: { color: 0x6d6a66 }, layers: [rig(), { fragmentPars: GLOW_PARS, fragment: GLOW }] }),
  };
}
const SHADOW = { stone: true, wood: true, iron: false, cloth: false, glow: false };
export class RigType {
  constructor(game, dmg, kit, { name, capacity, pivot, height, shadowIron = false }) {
    this.cap = capacity; this.height = height; const mk = (n, dyn) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * n), n); if (dyn) a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.im = mk(16); this.state = mk(4, true); this.lvl = mk(4, true); this.aux = mk(4, true); this.used = new Uint8Array(capacity); this.high = 0; this.meshes = {}; this.geos = {};
    const mats = createRigMaterials(dmg, name, { pivot, height });
    for (const key in kit.bufs) {
      const g = kit.geometry(key); this.geos[key] = g; g.setAttribute('iState', this.state); g.setAttribute('iLvl', this.lvl); g.setAttribute('iAux', this.aux);
      const mat = mats[key](), m = new THREE.InstancedMesh(g, mat, 1); m.instanceMatrix = this.im; m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = SHADOW[key] || (key === 'iron' && shadowIron); m.name = name + '_' + key;
      if (m.castShadow) m.customDepthMaterial = createSurfaceDepthMaterial(mat); this.meshes[key] = m; game.scene.add(m);
    }
    this.tris = kit.tris;
  }
  alloc(pos, yaw, row, seed) { let i = 0; while (i < this.cap && this.used[i]) i++; if (i === this.cap) return -1; this.used[i] = 1; this.high = Math.max(this.high, i + 1); _m.compose(pos, _q.setFromEuler(_e.set(0, yaw, 0)), _s.setScalar(1)).toArray(this.im.array, i * 16); this.im.needsUpdate = true; this.state.setXYZW(i, 1, 0, seed, 0); this.lvl.setXYZW(i, 0, 0, 0, row); this.aux.setXYZW(i, 0, 0, 0, 0); this.touch(); return i; }
  free(i) { this.used[i] = 0; this.im.array.fill(0, i * 16, i * 16 + 16); this.im.needsUpdate = true; while (this.high > 0 && !this.used[this.high - 1]) this.high--; this.touch(); }
  touch() { this.state.needsUpdate = this.lvl.needsUpdate = this.aux.needsUpdate = true; for (const k in this.meshes) { const m = this.meshes[k]; m.count = this.high; m.visible = this.high > 0; } }
}
// ---------------------------------------------------------------------------- placement hologram, shares the tower geometry
export function createHologram(kits) {
  const holo = { transparent: true, depthWrite: false,
    vertexShader: `${GLSL_NOISE}\n${GLSL_SHARED}\nattribute vec4 aPart; varying vec3 vN,vW,vL; void main(){ vec3 p=position; bool up=aPart.x>-.5&&aPart.y>.5; vL=p; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=up?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${GLSL_NOISE}\n${GLSL_SHARED}\n${GLSL_ATMOS}\nuniform float uOk,uTop; varying vec3 vN,vW,vL; void main(){ if(vL.y<-.4) discard; vec3 V=normalize(cameraPosition-vW); vec3 N=normalize(vN); float f=pow(1.-abs(dot(N,V)),1.6);
      vec3 good=mix(vec3(.42,.95,.36),vec3(1.25,.92,.34),.5+.5*sin(vL.y*.5+uTime*.8)), bad=vec3(1.5,.16,.08); vec3 c=mix(bad,good,uOk); float scan=.6+.4*smoothstep(.25,.75,fract(vL.y*2.4-uTime*.55)); float sweep=exp(-abs(fract(vL.y/uTop*.8-uTime*.35)-.5)*22.);
      float lit=.35+.65*clamp(dot(N,uSunDir)*.5+.5,0.,1.); float a=(.34+.5*f)*scan+sweep*.3; c=c*(.16+.7*f+.42*lit)+c*sweep*.45; gl_FragColor=vec4(c,clamp(a,0.,.85));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` };
  const ringDef = { transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vQ; void main(){ vQ=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `${GLSL_SHARED}\nuniform float uOk; varying vec2 vQ; void main(){ float r=length(vQ),a=atan(vQ.x,vQ.y); float w=fwidth(r); float ring=1.-smoothstep(.05,.05+w,abs(r-.94)); float dash=(1.-smoothstep(.025,.025+w,abs(r-.82)))*step(.35,fract(a*3.8197+uTime*.25)); float fill=.14*(1.-smoothstep(.1,.95,r))+.06*step(r,.94); vec3 c=mix(vec3(1.5,.16,.08),vec3(1.05,.95,.36),uOk); gl_FragColor=vec4(c,(ring*.9+dash*.6+fill)*step(r,1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` };
  const disc = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
  return (type, radius, height) => {
    const o = new THREE.Object3D(), uniforms = withShared({ uOk: { value: 1 }, uTop: { value: height } }), m = new THREE.ShaderMaterial({ ...holo, uniforms }), z = new THREE.ShaderMaterial({ ...holo, uniforms, transparent: true, depthWrite: true, colorWrite: false }), r = new THREE.ShaderMaterial({ ...ringDef, uniforms });
    for (const g of Object.values(kits[type].geos)) for (const [mt, ro] of [[z, 7], [m, 8]]) { const mesh = new THREE.Mesh(g, mt); mesh.frustumCulled = false; mesh.renderOrder = ro; o.add(mesh); }
    const ring = new THREE.Mesh(disc, r); ring.position.y = 0.18; ring.scale.setScalar(radius * 1.15); ring.renderOrder = 9; o.add(ring);
    o.setValid = (v) => { uniforms.uOk.value = v ? 1 : 0; }; o.dispose = () => { m.dispose(); r.dispose(); z.dispose(); }; return o;
  };
}
