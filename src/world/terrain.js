import * as THREE from 'three';
import { createSurfaceMaterial } from '@core/surface.js';
import { smoothstep } from '@core/utils.js';
import { TEX, LAYER } from './textures.js';
import { ARRAY_PARS, arrUniforms } from './materials.js';
import { WX } from './weather.js';
import { RINGS } from './weatherSurface.js';
import { grassDensity } from './nature.js';
import { LINES, NL, CX, CZ, gridHeight, heightAt, initHeights, masks } from './terrainfn.js';
// ============================================================================
// TERRAIN MESH + MATERIAL. One seamless tensor grid out to the mountains; inner part casts shadows.
// ============================================================================
export function buildTerrain(scene, renderer) {
  initHeights(); const n = NL, P = new Float32Array(n * n * 3), N = new Float32Array(n * n * 3), A = new Float32Array(n * n * 4), B = new Float32Array(n * n * 4), m = new Float32Array(8);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = i + j * n, x = LINES[i] + CX, z = LINES[j] + CZ, i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(n - 1, j + 1); P[o * 3] = x; P[o * 3 + 1] = gridHeight(i, j); P[o * 3 + 2] = z;
    const gx = (gridHeight(i1, j) - gridHeight(i0, j)) / (LINES[i1] - LINES[i0]), gz = (gridHeight(i, j1) - gridHeight(i, j0)) / (LINES[j1] - LINES[j0]), l = Math.hypot(gx, 1, gz); N[o * 3] = -gx / l; N[o * 3 + 1] = 1 / l; N[o * 3 + 2] = -gz / l;
    masks(x, z, m); A[o * 4] = m[0]; A[o * 4 + 1] = m[1]; A[o * 4 + 2] = m[2]; A[o * 4 + 3] = m[3]; B[o * 4] = m[4]; B[o * 4 + 1] = m[5]; B[o * 4 + 2] = m[6]; B[o * 4 + 3] = m[7];
  }
  const near = [], far = [[], [], [], []], inR = (v, c) => Math.abs(v - c) < 118; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = i + j * n, b = a + 1, c = a + n, d = c + 1; (inR(LINES[i], 0) && inR(LINES[j], 0) ? near : far[(LINES[i] < 0 ? 0 : 1) + (LINES[j] < 0 ? 0 : 2)]).push(a, c, b, b, c, d); }
  const mk = (idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', bp); g.setAttribute('normal', bn); g.setAttribute('aMaskA', ba); g.setAttribute('aMaskB', bb); g.setIndex(new THREE.Uint32BufferAttribute(idx, 1)); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const q of idx) for (let k = 0; k < 3; k++) { const v = P[q * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } g.boundingBox = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g; };   // the quarters share vertices, so bounds come from their own indices
  const bp = new THREE.BufferAttribute(P, 3), bn = new THREE.BufferAttribute(N, 3), ba = new THREE.BufferAttribute(A, 4), bb = new THREE.BufferAttribute(B, 4);
  const mat = terrainMaterial(), inner = new THREE.Mesh(mk(near), mat), outer = far.map((q) => { const m2 = new THREE.Mesh(mk(q), mat); m2.name = 'terrainFar'; m2.receiveShadow = true; scene.add(m2); return m2; }); inner.name = 'terrain'; inner.receiveShadow = true; inner.frustumCulled = false; scene.add(inner);
  // ground height texture for contact effects and vegetation: 512 texels over 640 m
  const S = 512, F = new Float32Array(S * S), d = new Uint16Array(S * S * 4), hf = THREE.DataUtils.toHalfFloat, one = hf(1); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) F[i + j * S] = heightAt(-320 + (i + 0.5) * 1.25, -320 + (j + 0.5) * 1.25);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const o = i + j * S, x = -320 + (i + 0.5) * 1.25, z = -320 + (j + 0.5) * 1.25, h = F[o], sl = Math.hypot(F[Math.min(i + 1, S - 1) + j * S] - h, F[i + Math.min(j + 1, S - 1) * S] - h) / 1.25; d[o * 4] = hf(h); d[o * 4 + 1] = hf(Math.hypot(x, z) < 260 ? grassDensity(x, z, h, sl) : 0.4); d[o * 4 + 3] = one; }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; TEX.uGround.value = t;
  return { inner, outer };
}
function terrainMaterial() {
  return createSurfaceMaterial({ name: 'terrain', weather: false, base: { color: 0xffffff, roughness: 0.95 }, layers: [{
    uniforms: { ...arrUniforms, uPools: WX.uPools, uTracks: WX.uTracks }, varyings: 'varying vec4 vMA; varying vec4 vMB;', vertexPars: 'attribute vec4 aMaskA; attribute vec4 aMaskB;', vertexMain: 'vMA=aMaskA; vMB=aMaskB;',
    fragmentPars: ARRAY_PARS + /* glsl */`
      uniform float uPools; uniform sampler2D uTracks;
      float hblend(float w,float hl,float hb,float n){ float e=4.*w*(1.-w); return smoothstep(.22,.78,w+((hl-hb)*.80+(n-.5)*.60)*e); }`,
    fragment: /* glsl */`
      vec2 p=s.P.xz, px=dFdx(p), py=dFdy(p); vec4 n0=texture2D(uNoiseTex,p*.0061), n1=texture2D(uNoiseTex,p*.037+.3), n2=texture2D(uNoiseTex,mat2(.8,.6,-.6,.8)*p*.151+(n0.rg+n1.gb)*1.3+.6), n3=texture2D(uNoiseTex,mat2(.5,.866,-.866,.5)*p*.41+(n1.rg+n2.bg)*1.1+.2); float bn=n2.r*.5+n3.b*.5;
      float near=1.-smoothstep(120.,420.,s.dist), slope=1.-s.Ng.y; vec3 T=normalize(vec3(s.Ng.y,-s.Ng.x,0.)),B=normalize(vec3(0.,-s.Ng.z,s.Ng.y));
      // --- meadow: two rotated scales so no tile shows
      float mixg=smoothstep(.35,.65,n1.b); vec2 g1=p*.3846, g2=mat2(.8,.6,-.6,.8)*p*.29;
      vec3 al; float h; vec2 sl; float ro;
      if(mixg<.5) arr(${LAYER.GRASS}.,g1,px*.3846,py*.3846); else arr(${LAYER.GRASS}.,g2,mat2(.8,.6,-.6,.8)*px*.29,mat2(.8,.6,-.6,.8)*py*.29);
      al=mix(vec3(.066,.072,.022),gA.rgb,near); h=gA.a*near; sl=mix(vec2(.5),gN.rg,near*.58); ro=gN.b; float ao=mix(1.,gN.a,near*.75);
      float dry=smoothstep(.28,.80,n0.r*.45+n1.r*.33+n2.g*.22+s.Ng.x*-.05); al*=mix(vec3(.90,1.04,.70),vec3(1.58,1.30,.80),dry)*mix(.78,1.24,n1.r)*mix(.80,1.20,n2.r); al*=mix(1.,mix(.72,1.20,smoothstep(.30,.62,n3.r*.6+n2.b*.4)),1.-.6*smoothstep(60.,220.,s.dist)); al=mix(al,al*vec3(.80,.94,.70),smoothstep(.45,.8,n0.b)*.5); al*=1.56;
      vec4 MA=vMA; float w;
      #define LAY(L,W,SC,TINT) w=W; if(w>.012){ arr(L,p*SC,px*SC,py*SC); float k=hblend(sat(w),gA.a,h,bn); al=mix(al,gA.rgb*TINT,k); h=mix(h,gA.a,k); sl=mix(sl,gN.rg,k); ro=mix(ro,gN.b,k); ao=mix(ao,gN.a,k); }
      LAY(${LAYER.FOREST}.,vMB.x*.92,.357,vec3(.92)*mix(.7,1.2,n1.r))
      // --- earth: trampled ground, road, bailey
      float road=MA.x, court=MA.z; float bare=max(max(vMB.y*(.40+.75*n1.g),road),court); bare=max(bare,smoothstep(.10,.24,slope)*(.55+.4*n1.r)*(1.-court)); bare=sat(bare*(.62+.62*n3.r)+(bn-.5)*.35*step(.05,bare));
      LAY(${LAYER.DIRT}.,bare,.3125,vec3(.86,.74,.60)*mix(.68,1.16,n1.b)*mix(.8,1.1,n0.g))
      // --- churned mud with cart ruts and puddles
      float lat=vMB.z, wob=(n1.r-.5)*.9; float r1=abs(abs(lat+wob)-.86); float rut=road*smoothstep(.34,.08,r1)*(1.-smoothstep(12.,60.,s.dist)*.5); float mud=max(MA.y,road*(.30+.55*smoothstep(.40,.65,n1.b)));
      LAY(${LAYER.MUD}.,sat(mud*.92+rut*.35),.25,vec3(1.45,1.32,1.12)*mix(.75,1.2,n2.b))
      al*=1.-.38*rut; h-=.30*rut; sl+=vec2(0.);
      LAY(${LAYER.COBBLE}.,MA.w,.3333,vec3(.98,.95,.90)*mix(.74,1.16,n1.r))
      // --- rock on steep ground, box mapped on the vertical planes
      float rk=smoothstep(.20,.36,slope+(n1.g-.5)*.16+(n2.r-.5)*.08)*(1.-MA.w); vec3 rockN=s.Ng; float rkk=0.;
      if(rk>.01){ vec3 wv=pow(abs(s.Ng),vec3(3.)); wv/=wv.x+wv.y+wv.z; vec3 c=vec3(0.); vec3 dn=vec3(0.); float hr=0.,rr=0.,a2=0.; vec3 q=s.P*.1429,qx=dFdx(q),qy=dFdy(q);
        if(wv.x>.08){ arr(${LAYER.ROCK}.,q.zy,qx.zy,qy.zy); c+=gA.rgb*wv.x; hr+=gA.a*wv.x; rr+=gN.b*wv.x; a2+=gN.a*wv.x; vec2 g=(gN.rg-.5)*4.; dn+=vec3(0.,g.y,g.x)*wv.x; }
        if(wv.z>.08){ arr(${LAYER.ROCK}.,q.xy,qx.xy,qy.xy); c+=gA.rgb*wv.z; hr+=gA.a*wv.z; rr+=gN.b*wv.z; a2+=gN.a*wv.z; vec2 g=(gN.rg-.5)*4.; dn+=vec3(g.x,g.y,0.)*wv.z; }
        if(wv.y>.08){ arr(${LAYER.ROCK}.,q.xz,qx.xz,qy.xz); c+=gA.rgb*wv.y; hr+=gA.a*wv.y; rr+=gN.b*wv.y; a2+=gN.a*wv.y; vec2 g=(gN.rg-.5)*4.; dn+=vec3(g.x,0.,g.y)*wv.y; }
        float tw=max(wv.x*step(.08,wv.x)+wv.z*step(.08,wv.z)+wv.y*step(.08,wv.y),.1); c/=tw; hr/=tw; rkk=hblend(rk,hr,h,n2.b); c*=mix(.72,1.20,n1.r)*mix(vec3(1.05,1.,.93),vec3(.95,1.,1.03),n0.b); c=mix(c,vec3(.075,.085,.03)*(.6+.8*hr),smoothstep(.50,.72,n2.g*.5+n1.r*.5)*sat(s.Ng.y*1.5-.35)*.7); al=mix(al,c,rkk); ro=mix(ro,rr/tw,rkk); ao=mix(ao,a2/tw,rkk); rockN=normalize(s.Ng+dn/tw); h=mix(h,hr,rkk); }
      // --- far country: only tone, no texture
      vec4 nf=texture2D(uNoiseTex,p*.0125+.7); vec3 farc=mix(vec3(.078,.094,.030),vec3(.190,.152,.060),smoothstep(.30,.70,n0.r*.6+nf.r*.4)); float wood=smoothstep(.40,.60,vMB.x+(nf.r-.5)*1.1*step(.02,vMB.x)+(n1.b-.5)*.5*step(.02,vMB.x)); farc=mix(farc,vec3(.024,.040,.015)*mix(.45,1.65,n2.r*.6+n1.r*.4),wood*.95); farc=mix(farc,vec3(.17,.16,.15),smoothstep(.16,.40,slope)); farc=mix(farc,vec3(.40,.42,.46),smoothstep(230.,330.,s.P.y+(n0.r-.5)*140.)*smoothstep(.75,.45,slope)); farc*=mix(.62,1.38,texture2D(uNoiseTex,p*.0013).r)*mix(.8,1.2,n0.r); al=mix(farc,al,near);
      // --- shore and wetness
      float shore=smoothstep(-1.2,-2.9,s.P.y); al=mix(al,vec3(.120,.098,.066)*mix(.7,1.2,n2.r),shore*.85); al*=1.-.45*smoothstep(-2.7,-3.3,s.P.y);
      s.normal=normalize(mix(slopeNormal(s.Ng,T,B,sl,near*1.1),rockN,rkk));
      { float fm=smoothstep(200.,900.,s.dist); if(fm>.01){ vec2 e=vec2(.004,0.); vec2 fp=p*.0021; float c0=texture2D(uNoiseTex,fp).g; vec2 gr=vec2(texture2D(uNoiseTex,fp+e.xy).g-c0,texture2D(uNoiseTex,fp+e.yx).g-c0); s.normal=normalize(s.normal+vec3(-gr.x,0.,-gr.y)*fm*(.9+6.*smoothstep(60.,220.,s.P.y))); } }
      vec2 cs_ring=vec2(0.); float cs_drop=0.; float trod=0.; if(uPools+uSnow>.002){ vec2 tw=texture2D(uNoiseTex,p*.19).rb-.5+(texture2D(uNoiseTex,p*.71+.3).gr-.5)*.45; vec2 tq=(p+tw*1.5-vec2(-96.,-60.))/256.; const vec2 te=vec2(.0021,.0); trod=texture2D(uTracks,tq).r*.4+(texture2D(uTracks,tq+te.xy).r+texture2D(uTracks,tq-te.xy).r+texture2D(uTracks,tq+te.yx).r+texture2D(uTracks,tq-te.yx).r)*.15; trod=smoothstep(.04,.85,trod+(tw.x+tw.y)*.22*step(.004,trod)); }
      // rain fills every hollow: the puddles of the road widen, new ones stand in the meadow and where boots have churned the ground
      float pool=0.; if(uPools>.002){ float wn=texture2D(uNoiseTex,p*.052+.21).r*.62+n2.b*.38; float th=mix(.96,.585,uPools)-.10*sat(max(mud,MA.z*.7))-.05*trod; pool=smoothstep(th,th+.045,wn-h*.10+rut*.12)*smoothstep(.0085,.0025,slope)*(1.-smoothstep(150.,330.,s.dist))*(1.-MA.w*.5)*smoothstep(-2.6,-1.6,s.P.y); al=mix(al,al*vec3(.55,.50,.46)+vec3(.012,.008,.004),sat(mud+trod)*uPools*.55); }
      float pud=smoothstep(.70,.80,mud*.46+n1.r*.40+n2.b*.16+rut*.12-h*.36)*smoothstep(.0030,.0012,slope)*near*(1.-MA.w)*step(.12,mud); s.normal=normalize(mix(s.normal,vec3(0.,1.,0.),pud*.96)); al=mix(al,al*.48,pud); ro=mix(ro,.07,pud); ao=mix(ao,1.,pud);
      if(pool>0.){ s.normal=normalize(mix(s.normal,vec3(0.,1.,0.),pool*.97)); al=mix(al,al*.40+vec3(.004,.004,.003),pool); ro=mix(ro,.055,pool); ao=mix(ao,1.,pool); pud=max(pud,pool); }
      if(uRain>.002){ float nr=smoothstep(70.,30.,s.dist); if(nr>0.){ ${RINGS} s.normal=normalize(s.normal+vec3(cs_ring.x,0.,cs_ring.y)*uRain*nr*mix(.10,.34,pud)); al+=vec3(.09,.095,.10)*cs_drop*uRain*nr*(.35+.65*pud); } al*=1.-.20*uRain*(1.-.80*uNight); ro=mix(ro,.42,uRain*.5*(1.-pud)); }
      float wet=uWet*(.4+.6*sat(max(mud,MA.w)+.2)); ro=mix(ro,.45,wet*.55*(1.-pud)); al*=1.-.24*uWet*(1.-.80*uNight*max(uRain,uPools));
      // snow: drifts first in the lee and the hollows, then everywhere; roads and trodden ground show through as grey slush
      if(uSnow>.002){ float dn=n0.r*.34+n1.r*.33+n2.b*.33; float keep=sat(1.15-slope*1.9)*(1.-.46*road*smoothstep(.15,.85,n1.b*.45+n2.b*.55)-.22*rut); float lay=smoothstep(.02,.34,uSnow*1.28*keep-(1.-uSnow)*.55*dn-.16-h*.12*(1.-uSnow)); float cut=trod*(.45+.55*smoothstep(.30,.70,n3.r+trod*.35)); vec3 sn=mix(vec3(.43,.505,.63),vec3(.68,.72,.785),smoothstep(.30,.70,dn))*(.93+.12*n3.b); vec3 slush=mix(al*1.15,vec3(.27,.29,.32),.52); float k=lay*(1.-.72*cut)*(1.-.8*pud*step(uSnow,.5)); al=mix(al,slush,lay*cut*.9); al=mix(al,sn,k*.965); ro=mix(ro,.60,k); ao=mix(ao,1.,k*.8);
        float hb=(n2.r*.5+n1.r*1.3)*.30-cut*.10; vec3 bn=perturbNormal(s.Ng,s.P,hb*smoothstep(170.,40.,s.dist)); s.normal=normalize(mix(s.normal,bn,k*.92)); if(s.dist<30.){ vec3 gp=floor(s.P*50.); float g=step(.985,hash31(gp))*k*smoothstep(30.,8.,s.dist); ro=mix(ro,.12,g); s.normal=normalize(s.normal+(hash33(gp+1.7)-.5)*g); } }
      s.albedo=al; s.roughness=ro; s.ao=mix(1.,ao,.85); s.metalness=0.;` }] });
}
