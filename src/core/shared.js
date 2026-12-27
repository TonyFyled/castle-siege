import * as THREE from 'three';
// ============================================================================
// SHARED UNIFORMS — one object, referenced (never cloned) by every shader.
// WorldManager drives them; everyone else only reads.
// ============================================================================
export const SHARED = {
  uTime:       { value: 0 },                                   // seconds, sim-scaled
  uNight:      { value: 0 },                                   // 0 = golden day, 1 = deep night
  uWind:       { value: new THREE.Vector3(0.8, 0.35, 1.0) },   // xy = direction (x,z) normalised, z = strength
  uSunDir:     { value: new THREE.Vector3(-0.7, 0.42, 0.35).normalize() }, // direction TOWARD the key light (sun by day, moon by night)
  uSunColor:   { value: new THREE.Color(1.0, 0.78, 0.52) },    // linear key light colour * intensity
  uAmbSky:     { value: new THREE.Color(0.35, 0.42, 0.55) },   // linear ambient from above (for unlit/ShaderMaterial fx)
  uAmbGround:  { value: new THREE.Color(0.18, 0.14, 0.10) },   // linear ambient from below
  uFogColor:   { value: new THREE.Color(0.62, 0.56, 0.48) },   // linear
  uFogSun:     { value: new THREE.Color(1.0, 0.72, 0.42) },    // inscatter colour toward the sun
  uFogDensity: { value: 0.0016 },
  uFogHeight:  { value: 0.028 },                               // exponential height falloff
  uWet:        { value: 0.0 },                                 // dampness 0..1 (night dew)
  uSnow:       { value: 0.0 },                                 // 0..1 snow lying on up-facing surfaces (blizzard)
  uRain:       { value: 0.0 },                                 // 0..1 rain falling: ripples, streaks, splashes
  uStorm:      { value: 0.0 },                                 // 0..1 heavy cloud cover, dulls the key light
  uBlood:      { value: 0.0 },                                 // 0..1 Blood Moon
  uArcane:     { value: 0.0 },                                 // 0..1 Arcane Storm
  uEclipse:    { value: 0.0 },                                 // 0..1 Solar Eclipse
  uNoiseTex:   { value: null },                                // baked tileable noise, see bake.js
  uCellTex:    { value: null },
};

// ---------------------------------------------------------------------------
// GLSL: noise + helpers. Prefer the baked textures (uNoiseTex/uCellTex, mip-mapped => no shimmering) in materials;
// use the analytic functions for bakes, fire, smoke, runes, sky...
// ---------------------------------------------------------------------------
export const GLSL_NOISE = /* glsl */`
#ifndef CS_NOISE
#define CS_NOISE
float hash11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float hash21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2  hash22(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float hash31(vec3 p3){ p3=fract(p3*.1031); p3+=dot(p3,p3.zyx+31.32); return fract((p3.x+p3.y)*p3.z); }
vec3  hash33(vec3 p3){ p3=fract(p3*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yxz+33.33); return fract((p3.xxy+p3.yxx)*p3.zyx); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y); }
float vnoise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash31(i),hash31(i+vec3(1,0,0)),f.x),mix(hash31(i+vec3(0,1,0)),hash31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash31(i+vec3(0,0,1)),hash31(i+vec3(1,0,1)),f.x),mix(hash31(i+vec3(0,1,1)),hash31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }
float fbm(vec3 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+vec3(11.7,3.1,7.9); a*=.5; } return s; }
// periodic (tileable) variants: per = integer period in cells
float pvnoise(vec2 p, float per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  #define PH(o) hash21(mod(i+o,per)+per*.37)
  return mix(mix(PH(vec2(0,0)),PH(vec2(1,0)),f.x),mix(PH(vec2(0,1)),PH(vec2(1,1)),f.x),f.y); }
float pfbm(vec2 p, float per, int oct){ float s=0.,a=.5,n=0.; for(int i=0;i<8;i++){ if(i>=oct) break; s+=a*pvnoise(p,per); n+=a; p=p*2.; per*=2.; a*=.5; } return s/n; }
// voronoi: returns (F1 distance, edge distance, cell id hash). per<=0 => not periodic
vec3 voronoi(vec2 x, float per, float jitter){ vec2 n=floor(x),f=fract(x),mg=vec2(0.),mr=vec2(0.); float md=8.,id=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 c=n+g; if(per>0.) c=mod(c,per); vec2 o=hash22(c+3.7)*jitter+(1.-jitter)*.5; vec2 r=g+o-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; id=hash21(c+19.19);} }
  float ed=8.; for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(float(i),float(j)); vec2 c=n+g; if(per>0.) c=mod(c,per); vec2 o=hash22(c+3.7)*jitter+(1.-jitter)*.5; vec2 r=g+o-f; if(dot(mr-r,mr-r)>1e-5) ed=min(ed,dot(.5*(mr+r),normalize(r-mr))); }
  return vec3(sqrt(md),ed,id); }
float sat(float x){ return clamp(x,0.,1.); }
vec3  sat(vec3 x){ return clamp(x,0.,1.); }
float remap(float v,float a,float b){ return clamp((v-a)/(b-a),0.,1.); }
mat2  rot2(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
#endif
`;

// declarations of the shared uniforms for GLSL
export const GLSL_SHARED = /* glsl */`
#ifndef CS_SHARED
#define CS_SHARED
uniform float uTime, uNight, uFogDensity, uFogHeight, uWet, uSnow, uRain, uStorm, uBlood, uArcane, uEclipse;
uniform vec3 uWind, uSunDir, uSunColor, uAmbSky, uAmbGround, uFogColor, uFogSun;
uniform sampler2D uNoiseTex, uCellTex;
#endif
`;

// Atmospheric perspective: analytic exponential height fog + sun inscatter. Every lit surface AND every transparent effect uses it.
export const GLSL_ATMOS = /* glsl */`
#ifndef CS_ATMOS
#define CS_ATMOS
float atmosphereAmount(vec3 wp){
  vec3 d=wp-cameraPosition; float dist=length(d); float ry=d.y/max(dist,1e-3); float b=uFogHeight;
  float k=ry*b*dist; float integral=abs(k)<1e-3 ? dist : (1.-exp(-k))/(ry*b);
  float od=uFogDensity*exp(-b*max(cameraPosition.y,-20.))*integral*2.2 + dist*uFogDensity*.12;
  return 1.-exp(-max(od,0.));
}
vec3 atmosphereColor(vec3 rd){ float s=max(dot(rd,uSunDir),0.); return mix(uFogColor,uFogSun,.75*pow(s,5.)+.12*s); }
vec3 applyAtmosphere(vec3 col, vec3 wp){ return mix(col,atmosphereColor(normalize(wp-cameraPosition)),atmosphereAmount(wp)); }
#endif
`;

// returns an object with all shared uniforms merged with extra ones (by reference)
export function withShared(extra = {}) { return Object.assign({}, SHARED, extra); }
