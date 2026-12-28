import * as THREE from 'three';
import { createSurfaceMaterial } from '@core/surface.js';
import { TEX, LAYER } from './textures.js';
import { TILE_W, TILE_H, TRIM } from './masonry.js';
import { WX } from './weather.js';
// ============================================================================
// WORLD MATERIALS. Everyone uses these so the whole game shares one stone, one oak, one iron.
//   createStoneMaterial({ name, layers, base, objectSpace, scale, tint, trim })
//   createWoodMaterial ({ name, layers, base, objectSpace, scale, tint, grain:'v'|'u', char })     char: {value:0..1} uniform (scorching)
//   createIronMaterial ({ name, layers, base, objectSpace, scale, tint, rust })
//   createRoofMaterial ({ name, layers, base, objectSpace, scale, tint })
//   createPropMaterial ({ name, layers, base, side })  multi-material (attribute aSt.x = LAYER index) used by the world's merged props
// `layers` are appended after ours. objectSpace:true makes the pattern stick to moving / instanced objects.
// Optional geometry attribute  aSt (vec3) = (mode, occlusion 0..1, tint -1..1).  Missing attribute = 0 = automatic box mapping.
//   stone modes: 0 automatic box mapping   1 masonry from mesh uv (metres)   2 dressed stone without joints from mesh uv   3 rubble core
//   wood  modes: 0 automatic (mesh uv, grain along v)   1 mesh uv in metres with u ALONG the grain (see grainUV)
// ============================================================================
const v3 = (c) => { const k = new THREE.Color(c === undefined ? 0xffffff : c); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };
const f = (x) => Number(x).toFixed(4);
export const TEX_UNIFORMS = TEX;

// shared helpers: gradients, cotangent frame, box projection, slope-normal application
export const GLSL_MAP = /* glsl */`
#ifndef CS_MAP
#define CS_MAP
uniform sampler2D uGround;
float groundY(vec2 xz){ return texture2D(uGround,xz/640.+.5).r; }
void cotFrame(vec3 N,vec3 dpx,vec3 dpy,vec2 dux,vec2 duy,out vec3 T,out vec3 B){ vec3 a=cross(dpy,N),b=cross(N,dpx); T=a*dux.x+b*duy.x; B=a*dux.y+b*duy.y; float m=max(dot(T,T),dot(B,B)); m=m>0.?inversesqrt(m):0.; T*=m; B*=m; }
vec3 slopeNormal(vec3 N,vec3 T,vec3 B,vec2 rg,float k){ vec2 g=(rg-.5)*4.*k; return normalize(N+T*g.x+B*g.y); }
vec2 boxUV(vec3 p,vec3 n){ vec3 a=abs(n); return a.y>max(a.x,a.z)*1.05 ? p.xz : (a.x>a.z ? p.zy : p.xy); }
vec2 mirrorFold(vec2 x,vec2 h,out vec2 sg){ vec2 m=mod(x+h,4.*h)-2.*h; sg=vec2(m.x<0.?1.:-1.,m.y<0.?1.:-1.); return h-abs(m); }
#endif
`;
const ST_VARY = 'varying vec3 vSt;';
const ST_VERT = { varyings: ST_VARY, vertexPars: 'attribute vec3 aSt;', vertexMain: 'vSt=aSt;' };

export function createStoneMaterial({ name = 'stone', layers = [], base = {}, objectSpace = false, scale = 1, tint, trim = false } = {}) {
  const layer = {
    ...ST_VERT, uniforms: { uStoneA: TEX.uStoneA, uStoneN: TEX.uStoneN, uGround: TEX.uGround },
    fragmentPars: `${GLSL_MAP}\nuniform sampler2D uStoneA,uStoneN;`,
    fragment: /* glsl */`
      vec3 mp=${objectSpace ? 's.O' : 's.P-vec3(0.,12.,0.)'}, mn=${objectSpace ? 's.ON' : 's.Ng'}; vec3 dpx=dFdx(s.P),dpy=dFdy(s.P);
      vec3 qx=dFdx(mp),qy=dFdy(mp); vec2 ux=dFdx(s.uv),uy=dFdy(s.uv);
      float mode=floor(vSt.x+.5), occ=sat(vSt.y), tv=vSt.z; vec2 uv; 
      if(mode<.5){ uv=boxUV(mp,mn)*${f(scale)}; ux=boxUV(qx,mn)*${f(scale)}; uy=boxUV(qy,mn)*${f(scale)}; ${trim ? 'mode=2.;' : ''} } else uv=s.uv;
      vec2 mu=uv; vec2 sg=vec2(1.);
      if(mode>1.5&&mode<2.5){ uv=vec2(${f(TRIM.cx)},${f(TRIM.cy)})+mirrorFold(uv*1.15,vec2(${f(TRIM.hw)},${f(TRIM.hh)}),sg); ux*=sg; uy*=sg; }
      if(mode>2.5){ uv*=1.7; ux*=1.7; uy*=1.7; }
      vec2 iT=vec2(${f(1 / TILE_W)},${f(1 / TILE_H)});
      vec4 A=textureGrad(uStoneA,uv*iT,ux*iT,uy*iT), N=textureGrad(uStoneN,uv*iT,ux*iT,uy*iT);
      vec3 T,B; cotFrame(s.Ng,dpx,dpy,ux,uy,T,B);
      vec4 n1=texture2D(uNoiseTex,mu*.027+vec2(.31,.17)), n2=texture2D(uNoiseTex,mu*vec2(.19,.021)+.4), n3=texture2D(uNoiseTex,mu*.16);
      vec3 al=A.rgb*A.rgb*${v3(tint)}*vec3(1.06,.985,.86); float nk=1.+min(s.dist*.006,.8);
      s.normal=slopeNormal(s.Ng,T,B,N.rg,mode>1.5&&mode<2.5?.6:nk); s.roughness=N.b; float cav=N.a; s.ao*=mix(1.,cav,.85);
      if(mode>2.5){ vec4 c=texture2D(uCellTex,mu*.21); al=mix(vec3(.17,.145,.11),vec3(.30,.27,.22)*(.6+.7*c.b),smoothstep(.06,.24,c.g))*(.7+.5*n3.r)*(.6+.6*A.a); s.ao*=mix(.45,1.,smoothstep(.0,.3,c.g)); s.normal=perturbNormal(s.normal,s.P,(smoothstep(.0,.45,c.g)+.4*n3.b)*.10); }
      // two scales of tonal drift + hue drift so 9 m of pattern never reads as a tile
      al*=mix(.70,1.26,n1.r)*mix(.86,1.14,n3.b); al*=mix(vec3(1.07,1.,.90),vec3(.93,.99,1.05),n1.b); al*=1.+.30*tv; al=mix(al,al*vec3(1.10,1.02,.86),sat(tv));
      float side=1.-abs(s.Ng.y), up=sat(s.Ng.y);
      // rain streaks below ledges
      float st=smoothstep(.46,.80,n2.r+.35*occ)*side; al*=1.-.42*st; s.roughness-=.10*st;
      al*=1.-.42*occ; s.ao*=1.-.55*occ;
      // contact with the ground: splashed earth, damp, moss
      ${objectSpace ? 'float hag=30.;' : 'float hag=max(s.P.y-groundY(s.P.xz),0.);'}
      float g=exp(-hag*.95), gg=exp(-hag*.28); al=mix(al,al*vec3(.62,.53,.40)+vec3(.012,.008,.004),sat(g*(.45+.75*n3.r))); al*=1.-.16*gg;
      float north=sat(-s.Ng.z)*.30; float mm=max(gg*.62,up*.42*(1.-step(.5,abs(mode-2.))*.0))+north*side+(1.-cav)*.38+st*.18;
      float moss=smoothstep(.62,.90,mm*(.35+1.05*n1.g)+n3.g*.42-.10+(A.a-.6)*-.35);
      al=mix(al,mix(vec3(.050,.062,.018),vec3(.118,.122,.036),n3.r)*(.65+.7*A.a),moss*.80); s.roughness=mix(s.roughness,1.,moss);
      float wet=uWet*(.55+.45*n3.r)*(.6+.4*(1.-cav)); al*=1.-.30*wet; s.roughness=mix(s.roughness,.42,wet*.62*(1.-moss));
      s.albedo*=al;`,
  };
  return createSurfaceMaterial({ name, base: { color: 0xffffff, roughness: 0.92, ...base }, layers: [layer, ...layers] });
}

// one layer of the detail array, applied to s
const ARRAY_PARS = `${GLSL_MAP}\nuniform sampler2DArray uMatA,uMatN; vec4 gA,gN;
void arr(float l,vec2 uv,vec2 dx,vec2 dy){ gA=textureGrad(uMatA,vec3(uv,l),dx,dy); gN=textureGrad(uMatN,vec3(uv,l),dx,dy); gA.rgb*=gA.rgb; }`;
const arrUniforms = { uMatA: TEX.uMatA, uMatN: TEX.uMatN, uGround: TEX.uGround };
export { ARRAY_PARS, arrUniforms };

export function createWoodMaterial({ name = 'wood', layers = [], base = {}, objectSpace = false, scale = 1, tint, grain = 'v', char: uChar = { value: 0 } } = {}) {
  return createSurfaceMaterial({ name, base: { color: 0xffffff, roughness: 0.85, ...base }, layers: [{
    ...ST_VERT, uniforms: { ...arrUniforms, uChar }, fragmentPars: `${ARRAY_PARS}\nuniform float uChar;`,
    fragment: /* glsl */`
      vec2 uv=s.uv,ux=dFdx(s.uv),uy=dFdy(s.uv); if(vSt.x<.5&&${grain === 'v' ? 'true' : 'false'}){ uv=uv.yx; ux=ux.yx; uy=uy.yx; } vec2 sc=vec2(.4167,1.25)*${f(scale)};
      if(vSt.x<.5) uv+=vec2(s.ON.x*.37+s.ON.z*.71,s.ON.z*.33+s.ON.x*.19);
      vec3 T,B; cotFrame(s.Ng,dFdx(s.P),dFdy(s.P),ux,uy,T,B); arr(${LAYER.WOOD}.,uv*sc,ux*sc,uy*sc);
      vec4 n=texture2D(uNoiseTex,${objectSpace ? 's.O.xy*.11+s.O.z*.07' : 's.P.xy*.11+s.P.z*.07'});
      vec3 al=gA.rgb*${v3(tint)}*1.12*(1.+.45*vSt.z)*mix(.74,1.24,n.r); s.normal=slopeNormal(s.Ng,T,B,gN.rg,1.1); s.roughness=gN.b; s.ao*=mix(1.,gN.a,.8)*(1.-.55*vSt.y); al*=1.-.45*vSt.y;
      al=mix(al,vec3(dot(al,vec3(.36,.42,.22)))*vec3(1.12,1.06,.96)*1.15,sat(.25+.45*s.Ng.y)*smoothstep(.35,.75,n.b));   // silvered by weather
      ${objectSpace ? '' : 'float g=exp(-max(s.P.y-groundY(s.P.xz),0.)*1.6); al*=1.-.42*g*(.5+.5*n.r); al=mix(al,vec3(.05,.058,.02),smoothstep(.62,.8,g*.5+n.g*.5)*.55);'}
      float ch=sat(uChar*1.35-.35*n.r); al=mix(al,vec3(.012,.010,.009)*(.5+gA.a),ch); s.roughness=mix(s.roughness,.97,ch);
      s.roughness=mix(s.roughness,.45,uWet*.45*(1.-ch)); al*=1.-.2*uWet; s.albedo*=al;` }, ...layers] });
}
export function createIronMaterial({ name = 'iron', layers = [], base = {}, objectSpace = false, scale = 1, tint, rust = 0.5 } = {}) {
  return createSurfaceMaterial({ name, base: { color: 0xffffff, roughness: 0.45, metalness: 0.9, ...base }, layers: [{
    ...ST_VERT, uniforms: arrUniforms, fragmentPars: ARRAY_PARS,
    fragment: /* glsl */`
      vec3 mp=${objectSpace ? 's.O' : 's.P'},mn=${objectSpace ? 's.ON' : 's.Ng'}; vec2 uv=boxUV(mp,mn)*${f(scale)},ux=boxUV(dFdx(mp),mn)*${f(scale)},uy=boxUV(dFdy(mp),mn)*${f(scale)};
      vec3 T,B; cotFrame(s.Ng,dFdx(s.P),dFdy(s.P),ux,uy,T,B); arr(${LAYER.IRON}.,uv,ux,uy); float n=texture2D(uNoiseTex,uv*.23).r;
      float ru=sat(smoothstep(.62,.9,gN.b)*(${f(rust * 1.7)})*(.35+n)); vec3 steel=vec3(.30,.305,.315)*(.62+.7*gA.a); s.albedo*=mix(steel,gA.rgb,ru)*${v3(tint)}*(1.+.4*vSt.z)*(1.-.4*vSt.y); s.metalness=mix(s.metalness,.12,ru); s.roughness=mix(min(gN.b,.62),.92,ru); s.normal=slopeNormal(s.Ng,T,B,gN.rg,.9); s.ao*=mix(1.,gN.a,.6)*(1.-.5*vSt.y); s.roughness=mix(s.roughness,.3,uWet*.3);` }, ...layers] });
}
export function createRoofMaterial({ name = 'roof', layers = [], base = {}, objectSpace = false, scale = 1, tint, side } = {}) {
  return createSurfaceMaterial({ name, base: { color: 0xffffff, roughness: 0.8, ...(side !== undefined ? { side } : {}), ...base }, layers: [{
    ...ST_VERT, uniforms: arrUniforms, fragmentPars: ARRAY_PARS,
    fragment: /* glsl */`
      vec2 uv,ux,uy; vec3 mp=${objectSpace ? 's.O' : 's.P'},mn=${objectSpace ? 's.ON' : 's.Ng'};
      if(vSt.x>.5){ uv=s.uv; ux=dFdx(uv); uy=dFdy(uv); } else { vec3 q=mp,dx=dFdx(mp),dy=dFdy(mp); float k=1./max(length(vec2(mn.x,mn.z)),.35); bool ax=abs(mn.x)>abs(mn.z); uv=vec2(ax?q.z:q.x,q.y*k); ux=vec2(ax?dx.z:dx.x,dx.y*k); uy=vec2(ax?dy.z:dy.x,dy.y*k); }
      float sc=.4167*${f(scale)}; vec3 T,B; cotFrame(s.Ng,dFdx(s.P),dFdy(s.P),ux,uy,T,B); arr(${LAYER.SLATE}.,uv*sc,ux*sc,uy*sc); vec4 n=texture2D(uNoiseTex,uv*.045),n2=texture2D(uNoiseTex,uv*vec2(.31,.05)+.3);
      vec3 al=gA.rgb*${v3(tint)}*1.25*mix(.66,1.30,n.r)*(1.+.4*vSt.z)*(1.-.4*vSt.y); al=mix(al,vec3(.075,.085,.030)*(.6+.8*gA.a),smoothstep(.58,.80,n.g*.6+n2.g*.4+sat(-s.Ng.z)*.12)*.65); al*=1.-.25*smoothstep(.5,.8,n2.r);
      s.normal=slopeNormal(s.Ng,T,B,gN.rg,1.+min(s.dist*.004,.6)); s.roughness=gN.b; s.ao*=mix(1.,gN.a,.8)*(1.-.5*vSt.y); s.roughness=mix(s.roughness,.34,uWet*.55); al*=1.-.25*uWet; s.albedo*=al;` }, ...layers] });
}

// Multi-material props: LAYER index in aSt.x (integer), uv in metres, vertex colour = tint. Metres per tile per layer below.
const TILE_M = { [LAYER.WOOD]: [2.4, 0.8], [LAYER.SLATE]: [2.4, 2.4], [LAYER.PLASTER]: [3, 3], [LAYER.THATCH]: [2, 2], [LAYER.IRON]: [1, 1], [LAYER.CLOTH]: [0.8, 0.8], [LAYER.GRASS]: [2.6, 2.6], [LAYER.DIRT]: [3.2, 3.2], [LAYER.MUD]: [4, 4], [LAYER.ROCK]: [7, 7], [LAYER.COBBLE]: [3, 3], [LAYER.FOREST]: [2.8, 2.8], [LAYER.BARK]: [1, 1] };
TILE_M[13] = [1, 1]; TILE_M[14] = [0.8, 0.8];
const TILE_GLSL = `const vec2 TILE_INV[15]=vec2[15](${Array.from({ length: 15 }, (_, i) => `vec2(${f(1 / TILE_M[i][0])},${f(1 / TILE_M[i][1])})`).join(',')});`;
export { TILE_GLSL };
export function createPropMaterial({ name = 'prop', layers = [], base = {}, side, sway = false } = {}) {
  return createSurfaceMaterial({ name, base: { color: 0xffffff, roughness: 0.9, vertexColors: true, ...(side !== undefined ? { side } : {}), ...base }, layers: [{
    ...ST_VERT, uniforms: { ...arrUniforms, uGlow: PROP_GLOW, uFlutter: WX.uFlutter }, vertexPars: 'attribute vec3 aSt; uniform float uFlutter;', fragmentPars: `${ARRAY_PARS}\n${TILE_GLSL}\nuniform float uGlow;`,
    // cloth (aSt.y in 2..3 = pinned..free) waves in the wind
    vertexPosition: sway ? /* glsl */`{ float fr=aSt.y>=2.?aSt.y-2.:0.; if(fr>0.){ vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz; float t=uTime*3.2+uFlutter; float a=sin(t+wp.x*1.3+wp.y*1.1+wp.z*1.7)*.6+sin(t*1.9+wp.x*2.9-wp.y*2.3+wp.z*2.1)*.3; vec3 wd=vec3(uWind.x,0.,uWind.y); transformed+=(normal*a*.22+wd*(.18+.10*sin(t*.7+wp.y)))*fr*uWind.z*mat3(modelMatrix); } }` : '',
    fragment: /* glsl */`
      float l=floor(vSt.x+.5); int li=int(l); float occ=vSt.y>=1.5?0.:vSt.y; vec2 sc=TILE_INV[li]; vec2 uv=s.uv*sc; float tl=min(l,12.); if(li==14){ uv=boxUV(s.P,s.Ng)*1.25; tl=${LAYER.CLOTH}.; }
      vec2 ux=dFdx(uv),uy=dFdy(uv); vec3 T,B; cotFrame(s.Ng,dFdx(s.P),dFdy(s.P),ux/sc,uy/sc,T,B); arr(tl,uv,ux,uy);
      vec4 n=texture2D(uNoiseTex,s.P.xz*.07+s.P.y*vec2(.05,.09)); float hag=max(s.P.y-groundY(s.P.xz),0.); float g=exp(-hag*1.5); float tv=li>=13?0.:vSt.z;
      s.albedo*=gA.rgb*(1.+.45*tv)*mix(.76,1.22,n.r); s.normal=slopeNormal(s.Ng,T,B,gN.rg,1.); s.roughness=gN.b; s.ao*=mix(1.,gN.a,.8)*(1.-.6*occ); s.albedo*=1.-.45*occ;
      if(li==${LAYER.WOOD}) s.albedo=mix(s.albedo,vec3(dot(s.albedo,vec3(.36,.42,.22)))*vec3(1.10,1.05,.97)*1.12,sat(.22+.5*s.Ng.y)*smoothstep(.35,.75,n.b));
      if(li==${LAYER.SLATE}){ vec4 m=texture2D(uNoiseTex,s.uv*.045); s.albedo*=1.2*mix(.74,1.24,m.r); s.albedo=mix(s.albedo,vec3(.075,.085,.030)*(.6+.8*gA.a),smoothstep(.56,.80,m.g*.6+n.g*.4+sat(-s.Ng.z)*.12)*.6); s.roughness=mix(s.roughness,.36,uWet*.4); }
      if(li==${LAYER.IRON}){ float ru=smoothstep(.62,.9,gN.b); s.metalness=.85*(1.-ru); s.roughness=mix(min(gN.b,.6),.92,ru); }
      if(li==13){ vec2 q=rot2(.785)*s.uv*6.; vec2 a=abs(fract(q)-.5); float lead=smoothstep(.42,.47,max(a.x,a.y)); float r=hash21(floor(q)+floor(vSt.z*40.)); float bars=smoothstep(.44,.47,abs(fract(s.uv.y*1.6)-.5));
        s.albedo=mix(vec3(.030,.045,.050)*(.5+r),vec3(.035,.032,.03),lead); s.roughness=mix(.16+.2*r,.7,lead); s.metalness=0.; s.normal=normalize(s.Ng+(vec3(hash21(floor(q)+3.),hash21(floor(q)+7.),hash21(floor(q)+9.))-.5)*.10*(1.-lead)); float lit=step(-.22,vSt.z); float fl=.88+.12*sin(uTime*(5.+3.*vSt.z)+vSt.z*60.)*sin(uTime*2.3+vSt.z*20.);
        s.emissive=vec3(1.,.50,.16)*(.55+.55*r)*(1.-lead*.92)*(1.-.7*bars)*lit*fl*uGlow*1.9; }
      if(li==14){ vec2 q=s.uv; vec2 e=min(q,1.-q); float bd=1.-smoothstep(.055,.065,min(e.x,q.y>.5?1.-q.y:1.)); bd=max(bd,smoothstep(.0,.012,.012-abs(e.x-.095))*.8); vec2 c=(q-vec2(.5,.60))*vec2(1.,2.1); float m;
        if(vSt.z>0.){ float bx=max(abs(c.x)-.25,abs(c.y+.14)-.17); float t0=max(abs(c.x)-.085,abs(c.y-.14)-.17); float t1=max(abs(abs(c.x)-.205)-.058,abs(c.y-.06)-.14); float cr=step(.5,fract(c.x*15.+.25)); float d=min(bx,min(t0+cr*.04*step(.27,c.y),t1+cr*.04*step(.16,c.y))); d=max(d,-max(abs(c.x)-.055,c.y+.10)); d=max(d,-(length((c-vec2(0.,.16))*vec2(1.4,1.))-.035)); m=1.-smoothstep(-.004,.010,d); }
        else { float sk=length((c-vec2(0.,.06))*vec2(1.,.92))-.19; sk=min(sk,max(abs(c.x)-.10,abs(c.y+.17)-.09)); sk=max(sk,-(length(vec2(abs(c.x)-.080,c.y-.03))-.050)); sk=max(sk,-max(abs(fract(c.x*22.)-.5)*.09-.012,abs(c.y+.21)-.05)); float h1=abs(length(vec2(abs(c.x)-.20,c.y-.32))-.13)-.035*(1.-sat((c.y-.2)*2.4)); h1=max(h1,-(abs(c.x)-.17)); m=1.-smoothstep(-.004,.010,min(sk,h1)); }
        vec3 gold=vSt.z>0.?vec3(.62,.40,.10):vec3(.50,.44,.34); s.albedo=mix(s.albedo,gold*gA.rgb*1.9,max(m,bd*(vSt.z>0.?1.:.45))); s.albedo*=mix(1.,.62,smoothstep(.35,.0,q.y)*n.g); }
      s.albedo=mix(s.albedo,s.albedo*vec3(.60,.50,.38),g*(.35+.6*n.b)); s.roughness=mix(s.roughness,.5,uWet*.4); s.albedo*=1.-.2*uWet;` }, ...layers] });
}
export const PROP_GLOW = { value: 0 };

// Rewrites the uv of a (pre-merge) part so the oak grain follows its longest axis; pair with aSt.x = 1 or createWoodMaterial({grain:'u'})
export function grainUV(g, seed = Math.random()) {
  g.computeBoundingBox(); const b = g.boundingBox, P = g.attributes.position, N = g.attributes.normal, sz = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]; const a = sz[0] >= sz[1] && sz[0] >= sz[2] ? 0 : sz[1] >= sz[2] ? 1 : 2, o = [0, 1, 2].filter((i) => i !== a);
  const uv = new Float32Array(P.count * 2), at = (A, i, k) => (k === 0 ? A.getX(i) : k === 1 ? A.getY(i) : A.getZ(i));
  for (let i = 0; i < P.count; i++) { const n0 = Math.abs(at(N, i, o[0])), n1 = Math.abs(at(N, i, o[1])); uv[i * 2] = at(P, i, a) + seed * 17; uv[i * 2 + 1] = (n0 > n1 ? at(P, i, o[1]) : at(P, i, o[0])) + seed * 9; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
