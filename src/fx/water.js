import { RINGS } from '../world/weatherSurface.js';
import * as THREE from 'three';
import { WORLD, PLATEAU_Y, KEEP } from '@core/config.js';
import { withShared, GLSL_NOISE, GLSL_SHARED, GLSL_ATMOS } from '@core/shared.js';
import { bakeTexture } from '@core/bake.js';
// ============================================================================
// RIVER — one flat ribbon along WORLD.river at WORLD.waterLevel, cut off by the real banks.
//   river space: x = arc length downstream (m), y = lateral offset from the centreline (m, + = left bank looking downstream)
//   uBed    river-space texture: R depth, G foam collar around boulders, B wake behind them
//   uSky    horizon map: for every bearing (x) at 4 lateral slices of the river (y) the slope of the skyline of banks, trees and castle (R),
//           how much of it is canopy (G) and how far away it stands (B). One bilinear lookup gives continuous mirrored silhouettes.
//   uWave   tileable ripple slopes (RG), height (B) and squared slope (A, so the mips keep the lost roughness and distant glitter never shimmers)
// ============================================================================
const LEVEL = WORLD.waterLevel, ACROSS = 28, STEP = 1.45, HALF = 27, BED_W = 2048, BED_H = 108, SKY_LAT = 12;

function centreline(step) {                 // same Catmull-Rom as the terrain carves its bed with, resampled to equal arc length
  const pts = WORLD.river, raw = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)], n = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]));
    for (let k = 0; k < n; k++) { const t = k / n, a = t * t, b = a * t, f = (q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * a + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * b); raw.push([f(0), f(1)]); }
  }
  raw.push(pts[pts.length - 1]);
  const out = []; let d = 0, next = 0;
  for (let i = 0; i < raw.length - 1; i++) { const [ax, az] = raw[i], [bx, bz] = raw[i + 1], L = Math.hypot(bx - ax, bz - az); while (next <= d + L) { const t = (next - d) / L; out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, s: next, tx: 0, tz: 0, l: 0, r: 0 }); next += step; } d += L; }
  const R = Math.round(7 / step);            // tangents over +-7 m: smooth bends without pinching
  out.forEach((p, i) => { const a = out[Math.max(0, i - R)], b = out[Math.min(out.length - 1, i + R)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; });
  return out;
}

function buildRiver(world) {
  const H = (x, z) => world.heightAt(x, z); let line = centreline(STEP);
  for (const p of line) for (const side of [1, -1]) { let far = 0; for (let d = 0; d < HALF - 2; d += 0.5) if (H(p.x + p.tz * d * side, p.z - p.tx * d * side) < LEVEL) far = d; if (side > 0) p.l = far; else p.r = far; }
  let a = line.findIndex((p) => p.l + p.r > 0), b = line.length - 1; while (b > a && line[b].l + line[b].r <= 0) b--; if (a < 0) return null;
  line = line.slice(Math.max(0, a - 3), b + 4); const n = line.length, s0 = line[0].s, length = line[n - 1].s - s0;
  const smooth = (k) => line.map((_, i) => { let m = 0; for (let j = -3; j <= 3; j++) m = Math.max(m, line[Math.min(n - 1, Math.max(0, i + j))][k]); return Math.min(HALF - 0.5, m + 1.6); });
  const wl = smooth('l'), wr = smooth('r'), width = line.map((p) => p.l + p.r); let mean = 0; for (const w of width) mean += w / n;
  const narrow = width.map((_, i) => { let s = 0, c = 0; for (let j = -5; j <= 5; j++) { const w = width[i + j]; if (w > 4) { s += w; c++; } } return c ? THREE.MathUtils.clamp((mean / (s / c) - 0.92) * 3, 0, 1) : 0; });

  const cols = ACROSS + 1, P = new Float32Array(n * cols * 3), A = new Float32Array(n * cols * 4), F = new Float32Array(n * cols * 2), idx = [];
  for (let i = 0; i < n; i++) { const p = line[i]; for (let j = 0; j < cols; j++) {
    const u = (j / ACROSS) * 2 - 1, e = u * 0.45 + Math.sin((u * Math.PI) / 2) * 0.55, t = e > 0 ? e * wl[i] : e * wr[i], x = p.x + p.tz * t, z = p.z - p.tx * t, o = i * cols + j;   // denser toward the shores
    P[o * 3] = x; P[o * 3 + 1] = LEVEL; P[o * 3 + 2] = z; A[o * 4] = p.s - s0; A[o * 4 + 1] = t; A[o * 4 + 2] = LEVEL - H(x, z); A[o * 4 + 3] = narrow[i]; F[o * 2] = p.tx; F[o * 2 + 1] = p.tz;
    if (i < n - 1 && j < ACROSS) idx.push(o, o + 1, o + cols, o + 1, o + cols + 1, o + cols);
  } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aRiver', new THREE.BufferAttribute(A, 4)); g.setAttribute('aFlow', new THREE.BufferAttribute(F, 2)); g.setIndex(idx); g.computeBoundingSphere();
  return { geometry: g, line, s0, length, n };
}

const hf = THREE.DataUtils.toHalfFloat;
function halfTexture(data, w, h, format, mip) {
  const t = new THREE.DataTexture(data, w, h, format, THREE.HalfFloatType); t.magFilter = THREE.LinearFilter; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mip; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}
// every scattered thing the world placed: calls fn(x, y, z, scaleX, scaleY, geometryBox, materialName)
function eachInstance(world, fn) {
  for (const m of world.nature?.meshes || []) {
    if (!m.isInstancedMesh || !m.instanceMatrix) continue; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const M = m.instanceMatrix.array, B = m.geometry.boundingBox, name = m.material?.name || '';
    for (let i = 0; i < m.count; i++) { const o = i * 16; fn(M[o + 12], M[o + 13], M[o + 14], Math.hypot(M[o], M[o + 1], M[o + 2]), Math.hypot(M[o + 4], M[o + 5], M[o + 6]), B, name); }
  }
}
function bakeBed(world, river) {
  const { line, length, s0 } = river, W = BED_W, Hh = BED_H, D = new Float32Array(W * Hh * 4), ds = length / W, dt = (HALF * 2) / Hh, step = line[1].s - line[0].s;
  const at = (s, o) => { const f = Math.min(line.length - 1.001, Math.max(0, s / step)), i = f | 0, k = f - i, a = line[i], b = line[i + 1]; o.x = a.x + (b.x - a.x) * k; o.z = a.z + (b.z - a.z) * k; const tx = a.tx + (b.tx - a.tx) * k, tz = a.tz + (b.tz - a.tz) * k, l = Math.hypot(tx, tz); o.tx = tx / l; o.tz = tz / l; return o; }, c = {};
  for (let i = 0; i < W; i++) { at((i + 0.5) * ds, c); for (let j = 0; j < Hh; j++) { const t = -HALF + (j + 0.5) * dt; D[(i + j * W) * 4] = LEVEL - world.heightAt(c.x + c.tz * t, c.z - c.tx * t); } }
  let rocks = 0;
  eachInstance(world, (x, y, z, sx, sy, B, name) => {
    if (name !== 'rock') return; const ry = Math.max(0.05, B.max.y * sy), k = (LEVEL - y) / ry; if (k > 1.25 || k < -0.9) return;
    let best = 1e9, bi = 0; for (let i = 0; i < line.length; i++) { const d = (line[i].x - x) ** 2 + (line[i].z - z) ** 2; if (d < best) { best = d; bi = i; } } if (best > HALF * HALF) return;
    const p = line[bi], s = p.s - s0 + (x - p.x) * p.tx + (z - p.z) * p.tz, t = (x - p.x) * p.tz - (z - p.z) * p.tx, r = Math.max(0.25, B.max.x * sx * Math.sqrt(Math.max(0.12, 1 - k * k))), sunk = k > 0.95 ? 0.4 : 1; rocks++;
    const reach = r * 9 + 1; for (let i = Math.max(0, Math.floor((s - r - 1) / ds)); i <= Math.min(W - 1, Math.ceil((s + reach) / ds)); i++) for (let j = Math.max(0, Math.floor((t - r * 2.4 - 1 + HALF) / dt)); j <= Math.min(Hh - 1, Math.ceil((t + r * 2.4 + 1 + HALF) / dt)); j++) {
      const u = (i + 0.5) * ds - s, v = -HALF + (j + 0.5) * dt - t, d = Math.hypot(u, v), o = (i + j * W) * 4, ring = Math.max(0, 1 - Math.max(0, d - r) / 0.75) * sunk, w = r * (0.75 + Math.max(0, u) * 0.10 / r), tail = u > 0 ? Math.exp(-u / (r * 3.2)) * Math.exp(-(v * v) / (w * w)) * Math.min(1, r * 1.6) : 0;
      D[o + 1] = Math.max(D[o + 1], ring); D[o + 2] = Math.max(D[o + 2], tail);
    }
  });
  const out = new Uint16Array(D.length); for (let i = 0; i < D.length; i++) out[i] = hf(Math.max(-6, Math.min(6, D[i]))); river.rocks = rocks; return halfTexture(out, W, Hh, THREE.RGBAFormat, true);
}
const SHADE = { x: -340, z: -350, w: 490, h: 700, nx: 280, nz: 400 };
function bakeShade(world) {
  const { x: X, z: Z, w, h, nx, nz } = SHADE, cx = w / nx, cz = h / nz, T = new Float32Array(nx * nz), C = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) T[i + j * nx] = world.heightAt(X + (i + 0.5) * cx, Z + (j + 0.5) * cz);
  const stamp = (x, z, r, top, canopy) => { for (let j = Math.max(0, Math.floor((z - r - Z) / cz)); j <= Math.min(nz - 1, (z + r - Z) / cz); j++) for (let i = Math.max(0, Math.floor((x - r - X) / cx)); i <= Math.min(nx - 1, (x + r - X) / cx); i++) { const d = Math.hypot(X + (i + 0.5) * cx - x, Z + (j + 0.5) * cz - z) / r; if (d > 1) continue; const o = i + j * nx, y = canopy ? top - (top - T[o]) * d * d * 0.55 : top; if (y > T[o]) { T[o] = y; C[o] = canopy; } } };
  eachInstance(world, (x, y, z, sx, sy, B, name) => { if (name === 'rock' || name === 'grass') return; const top = B.max.y * sy; if (top > 3) stamp(x, z, Math.max(1.6, Math.min(4, B.max.x * sx * 0.85)), y + top * 0.92, 1); });
  if (world.isInsideCastle) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = X + (i + 0.5) * cx, z = Z + (j + 0.5) * cz; if (Math.abs(x) < 60 && Math.abs(z) < 60 && world.isInsideCastle(x, z)) T[i + j * nx] = PLATEAU_Y + (Math.max(Math.abs(x - KEEP.x), Math.abs(z - KEEP.z)) < KEEP.half ? KEEP.height : 9); }
  for (const t of world.castleTowers || []) stamp(t.x, t.z, t.r, PLATEAU_Y + (t.height || 13), 0);
  const out = new Uint16Array(nx * nz * 2); for (let i = 0; i < nx * nz; i++) { out[i * 2] = hf(T[i]); out[i * 2 + 1] = hf(C[i]); } return halfTexture(out, nx, nz, THREE.RGFormat, false);
}

// skyline seen from the water, traced once on the GPU through the height map
const AZ = 256, ALONG = 320, SLICES = 4;
function bakeSkyline(renderer, world, river, half) {
  const { line } = river, n = line.length, L = new Float32Array(n * 4); line.forEach((p, i) => L.set([p.x, p.z, p.tx, p.tz], i * 4));
  const lt = new THREE.DataTexture(L, n, 1, THREE.RGBAFormat, THREE.FloatType); lt.minFilter = lt.magFilter = THREE.NearestFilter; lt.needsUpdate = true; const shade = bakeShade(world);
  const t = bakeTexture(renderer, { width: AZ, height: ALONG * SLICES, half, mipmaps: false, aniso: 1, name: 'riverSkyline', uniforms: { tLine: { value: lt }, tShade: { value: shade } }, glsl: /* glsl */`
    uniform sampler2D tLine,tShade;
    vec4 bake(vec2 uv){ float y=uv.y*${SLICES}.,sl=floor(y),f=fract(y)*${n - 1}.; int i=int(f); vec4 l=mix(texelFetch(tLine,ivec2(i,0),0),texelFetch(tLine,ivec2(min(i+1,${n - 1}),0),0),fract(f)); float lat=(sl/${SLICES - 1}.*2.-1.)*${SKY_LAT}.;
      vec2 P=l.xy+vec2(l.w,-l.z)*lat; float a=uv.x*6.28318; vec2 d=vec2(cos(a),sin(a)); float t=3.,m=0.,c=0.,at=300.;
      for(int k=0;k<110;k++){ vec2 h=texture2D(tShade,(P+d*t-vec2(${SHADE.x}.,${SHADE.z}.))/vec2(${SHADE.w}.,${SHADE.h}.)).rg; float e=(h.x-(${LEVEL}))/t; if(e>m){ m=e; c=h.y; at=t; } t+=max(1.3,t*.028); }
      return vec4(min(m,1.5)/1.5,c,at/400.,1.); }` });
  lt.dispose(); shade.dispose(); t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// 44 gently sharpened sine waves with integer wave vectors, mostly travelling along x, bent by a little tileable turbulence
const WAVE_GLSL = /* glsl */`
float hgt(vec2 uv){ vec2 p=uv+(vec2(pfbm(uv*4.,4.,2),pfbm(uv*4.+1.5,4.,2))-.5)*.030; float h=0.;
  for(int i=0;i<44;i++){ float f=float(i); vec3 r=hash33(vec3(f*1.31+2.,f*2.17+5.,11.)); float k=mix(3.,23.,pow(r.x,1.15)),a=(r.y-.5)*2.2+(i%3==0?3.1416:0.); vec2 kv=floor(k*vec2(cos(a),sin(a))+.5); float l=max(length(kv),1.); float w=sin(6.28318*dot(kv,p)+r.z*6.28318); h+=(exp(w-1.)*.75+w*.22)/l; }
  return h; }
vec4 bake(vec2 uv){ float e=1./512.; vec2 s=vec2(hgt(uv+vec2(e,0.))-hgt(uv-vec2(e,0.)),hgt(uv+vec2(0.,e))-hgt(uv-vec2(0.,e)))/(2.*e)*.018; s=clamp(s,-1.,1.); return vec4(s*.5+.5,sat(hgt(uv)*.42+.05),dot(s,s)*.5); }`;

const VERT = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
attribute vec4 aRiver; attribute vec2 aFlow; varying vec4 vRiver; varying vec2 vFlow; varying vec3 vP, vVP;
void main(){ vRiver=aRiver; vFlow=aFlow; vec4 worldPosition=modelMatrix*vec4(position,1.); vP=worldPosition.xyz; vec4 mvPosition=viewMatrix*worldPosition; vVP=mvPosition.xyz; vec3 transformedNormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
  #include <shadowmap_vertex>
  gl_Position=projectionMatrix*mvPosition; }`;

const FRAG = /* glsl */`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${GLSL_NOISE}
${GLSL_SHARED}
${GLSL_ATMOS}
uniform sampler2D uWave,uBed,uSky; uniform float uLen,uFlash; uniform vec3 uZen,uHor,uGlow,uSunPos,uMoonPos;
varying vec4 vRiver; varying vec2 vFlow; varying vec3 vP, vVP;
float gVar;                                  // slope variance lost to the mips
vec2 slopeOf(vec4 t,float k){ vec2 s=t.rg*2.-1.; gVar+=max(t.a*2.-dot(s,s),0.)*k*k; return s*k; }
// two overlapping advection phases: the current may shear between fast midstream and slow banks without ever stretching the pattern
struct Adv { float a,b,w,n; };
Adv advect(float v,float period,float off){ float p=fract(uTime/period+off),q=fract(p+.5); Adv r; r.a=v*(p-.5)*period; r.b=v*(q-.5)*period; r.w=abs(1.-2.*p); r.n=1./sqrt(r.w*r.w+(1.-r.w)*(1.-r.w)); return r; }
vec2 waves(vec2 q,Adv d,float tile,float k){ q/=tile; vec4 A=texture2D(uWave,q-vec2(d.a/tile,0.)),B=texture2D(uWave,q-vec2(d.b/tile,0.)+vec2(.37,.61)); float v0=gVar; vec2 a=slopeOf(A,k)*(1.-d.w); float va=gVar-v0; gVar=v0; vec2 b=slopeOf(B,k)*d.w; float vb=gVar-v0; gVar=v0+mix(va,vb,d.w); return (a+b)*d.n; }
// the sky dome's own gradient and cloud deck, smoothed for a rippled mirror
vec3 skyMirror(vec3 rd,float rough){
  float u=max(rd.y,0.),ss=dot(rd,uSunPos),sm=dot(rd,uMoonPos); vec3 hz=mix(uHor,uGlow,pow(sat(ss*.5+.5),4.)*.85); vec3 c=mix(uZen,hz,exp(-u*4.2)); c=mix(c,hz*1.08,exp(-u*16.)*.7);
  c+=uGlow*(pow(sat(ss),10.)*.30)*(1.-uNight)+vec3(.035,.048,.079)*pow(sat(sm),24.)*uNight;
  vec2 q=rd.xz/(u+.16)*.052+uWind.xy*uTime*.00065+.17; float d=texture2D(uNoiseTex,q,1.5+rough*8.).r*.62+texture2D(uNoiseTex,q*2.7+.31,1.5+rough*8.).r*.38; float den=smoothstep(.46,.72,d)*smoothstep(.02,.16,u);
  c=mix(c,mix(uGlow*.95+vec3(.12)+uZen*.4,vec3(.055,.080,.140),uNight),den*.62); return c+uFlash*(vec3(.28,.34,.50)+den*vec3(.7,.8,1.)); }
// banks, woods and castle against that sky: x coverage, y canopy, z distance
vec4 skyAt(float az,float along,float sl){ return texture2D(uSky,vec2(az,(sl+clamp(along,.5/${ALONG}.,1.-.5/${ALONG}.))/${SLICES}.)); }
vec4 silhouette(vec2 q,vec3 R,float soft){ float az=atan(R.z,R.x)*.1591549,lat=clamp(q.y/${SKY_LAT}.*.5+.5,0.,1.)*${SLICES - 1}.,l0=min(floor(lat),${SLICES - 2}.); az+=az<0.?1.:0.; vec2 st=vec2(q.x/uLen,lat-l0);
  vec4 h=mix(skyAt(az,st.x,l0),skyAt(az,st.x,l0+1.),st.y); float e=R.y/max(length(R.xz),1e-3); float w=.025+soft*.6; return vec4(1.-smoothstep(h.r*1.5-w,h.r*1.5+w*.7,e),h.g,h.b*400.,0.); }
float ggx(float nh,float a2){ float d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
void main(){
  float s=vRiver.x,t=vRiver.y; vec2 q=vec2(s,t); vec3 V=cameraPosition-vP; float dist=length(V); V/=dist;
  vec4 bed=texture2D(uBed,vec2(s/uLen,t/${(HALF * 2).toFixed(1)}+.5)); float depth=bed.r,collar=bed.g,wake=bed.b,narrow=vRiver.w;
  if(depth<-.06) discard; float dp=max(depth,0.);
  vec3 T=normalize(vec3(vFlow.x,0.,vFlow.y)),B=vec3(T.z,0.,-T.x);
  // ---- current: fast over the deep channel, dragged by the banks and by boulders
  float deep=sat(dp/3.6); float v=(.16+1.25*pow(deep,.7))*(1.+.45*narrow)*(1.-.55*wake);
  vec4 n0=texture2D(uNoiseTex,vP.xz*.0135-uWind.xy*uTime*.0045),n1=texture2D(uNoiseTex,vec2(s*.031-uTime*.022,t*.062));
  float gust=smoothstep(.30,.72,n0.r*.65+n1.r*.35), rough=mix(.45,1.30,gust)*(1.+.5*narrow*deep)*mix(.55,1.,smoothstep(0.,.9,dp))+wake*1.3+collar*.6;
  gVar=0.; float jit=s*.0021+t*.0035; Adv d1=advect(v,6.4,jit),d2=advect(v*1.12,3.4,jit+.27);
  vec2 g=waves(q*vec2(1.,.82),d1,15.,.105*rough); { vec2 m=waves(rot2(.35)*q,d2,4.7,.150*rough); g+=m*rot2(.35); }
  #ifdef WIND_RIPPLES
  { vec2 wd=normalize(uWind.xy+1e-4); mat2 W=mat2(wd.x,-wd.y,wd.y,wd.x); vec2 wq=W*vP.xz; vec2 m=slopeOf(texture2D(uWave,(wq-vec2(uTime*.42,uTime*.05))/1.55),.150*mix(.35,1.35,gust)*mix(.4,1.,smoothstep(0.,.5,dp))); m=m*W; g+=vec2(dot(m,T.xz),dot(m,B.xz)); }
  #endif
  // small rings lapping at the waterline
  float lap=sin(dp*19.-uTime*2.1+n1.r*9.+s*.35)*smoothstep(.75,.05,dp); g.y+=lap*.045*sign(t)*step(.02,dp);
  vec3 gw=T*g.x+B*g.y;
  // rain: rings where the drops fall, a broken mirror further off
  if(uRain>.01){ float cs_far=length(cameraPosition-vP),cs_n=smoothstep(42.,14.,cs_far); if(cs_n>0.){ vec2 cs_ring; float cs_drop; ${RINGS.replace('s.P.xz', 'vP.xz')} gw+=vec3(cs_ring.x,0.,cs_ring.y)*.45*uRain*cs_n; } gVar+=uRain*.018*(1.-.6*cs_n); }
  vec3 N=normalize(vec3(-gw.x,1.,-gw.z)); { vec3 dx=dFdx(N),dy=dFdy(N); gVar+=min(.22*(dot(dx,dx)+dot(dy,dy)),.10); }
  float nv=dot(N,V); if(nv<.04){ N=normalize(N+V*(.04-nv)); nv=.04; } float sig=sqrt(gVar);
  // ---- light
  float sh=receiveShadow?getShadowMask():1.; vec3 sunE=uSunColor*max(uSunDir.y,0.)*sh*.3183, ambE=uAmbSky*.36+mix(uHor,uZen,.45)*.42; vec3 E=sunE+ambE+uFlash*vec3(.10,.13,.20);
  // ---- body: peat-stained water over a pebbled bed
  vec3 Rf=refract(-V,N,.75); float path=dp/max(-Rf.y,.35); vec2 bq=vP.xz+Rf.xz/max(-Rf.y,.35)*dp; float Tr=exp(-path*1.05-dp*.25);
  float body=1.-Tr; vec3 alb=mix(vec3(.072,.066,.030),vec3(.030,.036,.018),smoothstep(.15,1.3,dp)); alb=mix(alb,vec3(.0085,.0125,.0085),smoothstep(.9,3.3,dp)); { float pool=texture2D(uNoiseTex,q*vec2(.011,.034)+.2).r*.65+n1.r*.35; alb=mix(alb*.70,alb*1.5+vec3(.0060,.0065,.0015),smoothstep(.28,.72,pool)); } vec3 scat=alb*(E+sunE*clamp(dot(gw,uSunDir)*-3.5,-.45,.8));
  float bank=(1.-smoothstep(.9,1.9,dp))*(1.-smoothstep(35.,120.,dist)); float stone=1.; vec3 caus=vec3(0.);
  if(bank>.01){ vec4 pe=texture2D(uCellTex,bq*.21+.1); stone=mix(1.,mix(.45,1.,smoothstep(.02,.30,pe.a))*mix(.78,1.,pe.b),bank); vec2 cu=bq+N.xz*.9; float c1=texture2D(uWave,cu/2.1+vec2(uTime*.019,uTime*.011)).b,c2=texture2D(uWave,cu.yx/2.7-vec2(uTime*.016,-uTime*.014)+.5).b; float c=1.-smoothstep(0.,.13,abs(c1-c2)); caus=vec3(.17,.14,.09)*sunE*(c*c*1.25-.10)*bank*smoothstep(.04,.30,dp)*Tr; }
  // ---- mirror
  vec3 R=reflect(-V,N); R.y=abs(R.y)+sig*.35; R=normalize(R); float F=.025+.975*pow(1.-nv,4.3)*mix(1.,.60,sat(sig*3.)); vec3 sky=skyMirror(R,sig);
  vec4 si=silhouette(q,R,sig); { vec3 rh=normalize(vec3(R.x,0.,R.z)+1e-4); float face=sat(dot(-rh,uSunDir)*.75+.25); vec3 a=mix(vec3(.105,.095,.045),vec3(.026,.036,.012),si.y); vec3 lit=a*(uSunColor*face*.3183+ambE*.55)+uFlash*a*.6; lit*=1.+.9*uNight; sky*=1.+.35*uNight; sky=mix(sky,mix(lit,atmosphereColor(R),1.-exp(-si.z*uFogDensity*2.)),si.x); }
  // ---- key light and nearby lamps on the ripples
  float a2=.0013+gVar*.9; vec3 Hh=normalize(V+uSunDir); float vh=sat(dot(V,Hh)); vec3 spec=uSunColor*min(ggx(sat(dot(N,Hh)),a2),120.)*(.02+.98*pow(1.-vh,5.))*sat(dot(N,uSunDir)*3.)/(4.*mix(nv,1.,.35))*sh*.8; spec=spec/(1.+max(spec.r,max(spec.g,spec.b))*.12);
  #if NUM_POINT_LIGHTS > 0
  { vec3 vN=normalize((viewMatrix*vec4(N,0.)).xyz),vV=normalize(-vVP); PointLight pl;
    #pragma unroll_loop_start
    for(int i=0;i<NUM_POINT_LIGHTS;i++){ pl=pointLights[i]; if(pl.color.r+pl.color.g+pl.color.b>.01){ vec3 L=pl.position-vVP; float l2=dot(L,L)+1.; L=normalize(L); vec3 h=normalize(L+vV); E+=pl.color*getDistanceAttenuation(sqrt(l2),pl.distance,pl.decay)*sat(L.y*.5+.5)*.3183; spec+=pl.color/l2*min(ggx(sat(dot(vN,h)),a2+.004),40.)*(.02+.98*pow(1.-sat(dot(vV,h)),5.))*sat(dot(vN,L)*4.)*.6*(1.-si.x*.85); } }
    #pragma unroll_loop_end
  }
  #endif
  // ---- foam: a broken line at the banks, collars and tails at the boulders, drifting scum where the channel narrows
  Adv d3=advect(v*.9,6.5,jit+.5); const float k=.42; vec2 fq=q*vec2(k,.60)+g*.12; vec4 fa=texture2D(uCellTex,fq-vec2(d3.a*k,0.)),fb=texture2D(uCellTex,fq-vec2(d3.b*k,0.)+vec2(.43,.19)); float lace=1.-smoothstep(.02,.42,mix(fa.g,fb.g,d3.w)); float fine=1.-mix(fa.a,fb.a,d3.w);
  float nz=n1.b*.55+n1.g*.45; float edge=smoothstep(0.,.13,dp)*(1.-smoothstep(.10,.38+.40*nz,dp+lap*.02)); float M=edge*smoothstep(.36,.66,nz)*.85+collar*.80+wake*.62+narrow*deep*smoothstep(.52,.74,n1.g)*.42+smoothstep(.66,.84,n1.g)*deep*.20;
  float foam=smoothstep(.58,1.25,M*(.45+.62*lace+.55*fine)+lace*.10)*smoothstep(0.,.10,dp); foam*=.45+.30*fine;
  // ---- compose, premultiplied: what is left of the bed shows through the blend
  vec3 col=scat*body+caus; float cover=1.-Tr*stone; cover=mix(cover,1.,F); col=col*(1.-F)+sky*F+spec*(1.-foam*.8); vec3 fc=vec3(.60,.585,.53)*(E*.80); col=mix(col,fc,foam); cover=mix(cover,1.,foam);
  float shoreFade=smoothstep(-.02,.20,depth); col*=shoreFade; cover*=shoreFade;
  float at=atmosphereAmount(vP); col=mix(col,atmosphereColor(-V)*cover,at);
  gl_FragColor=vec4(max(col,0.),cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createWater(game) {
  const world = game.world, renderer = game.renderer; if (!world?.heightAt || !game.scene) return {};
  const river = buildRiver(world); if (!river) return {};
  const gl = renderer.getContext(), half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const wave = bakeTexture(renderer, { size: 512, glsl: WAVE_GLSL, half, aniso: 8, name: 'riverWaves' });
  // the sky's live colours, so the mirror is always the sky above it; plain values if there is no such dome
  const S = world.sky?.dome?.material?.uniforms || {}, U = withShared(THREE.UniformsUtils.clone(THREE.UniformsLib.lights)), C = (r, g, b) => ({ value: new THREE.Color(r, g, b) });
  Object.assign(U, {
    uWave: { value: wave }, uBed: { value: bakeBed(world, river) }, uSky: { value: bakeSkyline(renderer, world, river, half) }, uLen: { value: river.length }, uFlash: { value: 0 },
    uZen: S.uZen || C(0.115, 0.235, 0.46), uHor: S.uHor || C(0.6, 0.555, 0.49), uGlow: S.uGlow || C(1.2, 0.76, 0.4), uSunPos: S.uSunPos || { value: new THREE.Vector3(-0.7, 0.46, 0.4).normalize() }, uMoonPos: S.uMoonPos || { value: new THREE.Vector3(0.5, 0.6, 0.62).normalize() },
  });
  const material = new THREE.ShaderMaterial({
    name: 'river', uniforms: U, defines: game.quality?.level === 'low' ? {} : { WIND_RIPPLES: 1 }, lights: true, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // depth is written so mist, splashes and AO meet the surface, not the bed
  });
  const mesh = new THREE.Mesh(river.geometry, material); mesh.name = 'river'; mesh.receiveShadow = true; mesh.castShadow = false; mesh.renderOrder = -10; mesh.matrixAutoUpdate = false; game.scene.add(mesh);
  let level = game.quality?.level;
  return {
    mesh, river: { length: river.length, stations: river.n, rocks: river.rocks },
    update() {
      const env = world.env; U.uFlash.value = env?.lightning || 0;
      if (game.quality?.level !== level) { level = game.quality?.level; if (level === 'low') delete material.defines.WIND_RIPPLES; else material.defines.WIND_RIPPLES = 1; material.needsUpdate = true; }
    },
  };
}
