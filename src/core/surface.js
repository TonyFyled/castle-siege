import * as THREE from 'three';
import { SHARED, GLSL_NOISE, GLSL_SHARED, GLSL_ATMOS } from './shared.js';
import { WEATHER_SURFACE } from '@world/weatherSurface.js';
// ============================================================================
// SURFACE MATERIAL FRAMEWORK — custom GLSL surfaces with real PBR lighting.
// Builds on MeshStandardMaterial (so sun shadows, point lights, IBL, instancing and tone mapping all work) and lets a stack of GLSL
// "layers" author the surface. Fog is replaced by the shared atmosphere.
//
// createSurfaceMaterial({
//   name: 'stone',                       // debug name
//   base: { color, roughness, metalness, side, transparent, ... }, // MeshStandardMaterial params
//   layers: [ layer, ... ],              // applied in order
//   defines: {}, })
//
// layer = {
//   uniforms: { uFoo:{value} },          // merged by reference
//   varyings: 'varying float vX;',       // declared in both stages
//   vertexPars: 'attribute float aX;',   // vertex-only declarations / functions
//   vertexMain: '',                      // runs first in main()
//   vertexNormal: '',                    // may modify  vec3 objectNormal
//   vertexPosition: '',                  // may modify  vec3 transformed   (also used by the shadow depth material)
//   fragmentPars: 'float f(){...}',      // fragment functions
//   fragment: 's.albedo *= 0.5;',        // may modify  Surface s
// }
//
// struct Surface {
//   vec3 P;        // world position (read)
//   vec3 O;        // object-space position BEFORE skinning/instancing (read) — use for patterns that must stick to moving things
//   vec3 ON;       // object-space normal (read)
//   vec3 Ng;       // geometric world normal, faces the viewer (read)
//   vec3 V;        // world direction toward the camera (read)
//   vec2 uv;       // mesh uv (0 if the geometry has none)
//   float dist;    // camera distance (read) — fade micro detail with it
//   vec3 albedo; float roughness; float metalness; vec3 emissive; float ao; float alpha;   // write (linear)
//   vec3 normal;   // world shading normal (write) — use perturbNormal() below
// };
// Helpers inside `fragment`:
//   vec3 triWeights(vec3 n, float sharp)
//   vec4 triTex(sampler2D t, vec3 p, vec3 w)                       // triplanar colour/data sample
//   vec3 perturbNormal(vec3 n, vec3 P, float height)               // bump from a scalar height in METRES via screen derivatives
//   vec3 triNormal(sampler2D t, vec3 p, vec3 w, vec3 n, float k)   // whiteout-blended triplanar normal map (rg=xy*.5+.5)
//   + all GLSL_NOISE functions, SHARED uniforms and uNoiseTex/uCellTex
// ============================================================================
const SURFACE_PARS = /* glsl */`
struct Surface { vec3 P; vec3 O; vec3 ON; vec3 Ng; vec3 V; vec2 uv; float dist; vec3 albedo; float roughness; float metalness; vec3 emissive; float ao; float alpha; vec3 normal; };
varying vec3 vWPos; varying vec3 vOPos; varying vec3 vONrm; varying vec2 vSUv;
float gSurfAO;
vec3 triWeights(vec3 n,float k){ vec3 w=pow(abs(n),vec3(k)); return w/(w.x+w.y+w.z+1e-5); }
vec4 triTex(sampler2D t,vec3 p,vec3 w){ vec4 c=vec4(0.); 
  vec2 dx1=dFdx(p.zy),dy1=dFdy(p.zy),dx2=dFdx(p.xz),dy2=dFdy(p.xz),dx3=dFdx(p.xy),dy3=dFdy(p.xy);
  if(w.x>.01) c+=w.x*textureGrad(t,p.zy,dx1,dy1); if(w.y>.01) c+=w.y*textureGrad(t,p.xz,dx2,dy2); if(w.z>.01) c+=w.z*textureGrad(t,p.xy,dx3,dy3); return c; }
vec3 perturbNormal(vec3 n,vec3 P,float h){ vec3 sx=dFdx(P),sy=dFdy(P); vec3 r1=cross(sy,n),r2=cross(n,sx); float det=dot(sx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); float ad=abs(det),m=length(g)/max(ad,1e-9); g/=sqrt(1.+m*m*.7); vec3 r=ad*n-g; float l=length(r); return l>1e-12? r/l : n; }
vec3 triNormal(sampler2D t,vec3 p,vec3 w,vec3 n,float k){
  vec2 a=(texture2D(t,p.zy).xy*2.-1.)*k,b=(texture2D(t,p.xz).xy*2.-1.)*k,c=(texture2D(t,p.xy).xy*2.-1.)*k;
  vec3 nx=vec3(a.xy+n.zy,abs(n.x)),ny=vec3(b.xy+n.xz,abs(n.y)),nz=vec3(c.xy+n.xy,abs(n.z));
  nx.z*=sign(n.x); ny.z*=sign(n.y); nz.z*=sign(n.z);
  return normalize(nx.zyx*w.x+ny.xzy*w.y+nz.xyz*w.z); }
`;
let _key = 0;
function join(layers, k) { return layers.map((l) => l && l[k] ? l[k] : '').join('\n'); }
function patchVertex(shader, layers, forDepth) {
  let v = shader.vertexShader;
  const pars = `${GLSL_NOISE}\n${GLSL_SHARED}\n${forDepth ? '' : 'varying vec3 vWPos; varying vec3 vOPos; varying vec3 vONrm; varying vec2 vSUv;'}\n${join(layers, 'varyings')}\n${join(layers, 'vertexPars')}\n`;
  v = v.replace('void main() {', `${pars}\nvoid main() {\n${join(layers, 'vertexMain')}\n`);
  if (!forDepth) v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${join(layers, 'vertexNormal')}\n`);
  v = v.replace('#include <begin_vertex>', `#include <begin_vertex>\n${join(layers, 'vertexPosition')}\n`);
  if (!forDepth) v = v.replace('#include <project_vertex>', `#include <project_vertex>
    { vec4 cs_wp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        cs_wp=instanceMatrix*cs_wp;
      #endif
      vWPos=(modelMatrix*cs_wp).xyz; vOPos=position; vONrm=normal;
      vSUv=uv;
    }`);
  shader.vertexShader = v;
}
// weather:false = never collects snow or rain (things that glow, burn or live indoors)
export function createSurfaceMaterial({ name = 'surface', base = {}, layers = [], defines = {}, weather = true }) {
  layers = layers.filter(Boolean);
  const mat = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: 0.9, metalness: 0 }, base));
  mat.name = name; mat.fog = false;
  mat.defines = Object.assign(mat.defines || {}, defines);
  const uniforms = Object.assign({}, SHARED); for (const l of layers) Object.assign(uniforms, l.uniforms || {});
  mat.userData.uniforms = uniforms; mat.userData.layers = layers;
  const key = `cs_${name}_${_key++}`; mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    patchVertex(shader, layers, false);
    let f = shader.fragmentShader;
    f = f.replace('void main() {', `${GLSL_NOISE}\n${GLSL_SHARED}\n${GLSL_ATMOS}\n${SURFACE_PARS}\n${join(layers, 'varyings')}\n${join(layers, 'fragmentPars')}\nvoid main() {`);
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      Surface s; s.P=vWPos; s.O=vOPos; s.ON=vONrm; s.uv=vSUv; s.V=normalize(cameraPosition-vWPos); s.dist=distance(cameraPosition,vWPos);
      s.Ng=normalize(inverseTransformDirection(normal,viewMatrix)); s.normal=s.Ng; s.albedo=diffuseColor.rgb; s.alpha=diffuseColor.a; s.roughness=roughnessFactor; s.metalness=metalnessFactor; s.emissive=totalEmissiveRadiance; s.ao=1.;
      ${layers.map((l) => (l.fragment ? `{\n${l.fragment}\n}` : '')).join('\n')}
      ${weather ? WEATHER_SURFACE : ''}
      diffuseColor=vec4(max(s.albedo,0.),s.alpha); roughnessFactor=clamp(s.roughness,.045,1.); metalnessFactor=clamp(s.metalness,0.,1.); totalEmissiveRadiance=s.emissive; gSurfAO=clamp(s.ao,0.,1.);
      normal=normalize((viewMatrix*vec4(s.normal,0.)).xyz);
    `);
    f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.indirectDiffuse*=gSurfAO; reflectedLight.indirectSpecular*=gSurfAO*mix(1.,gSurfAO,.5); reflectedLight.directDiffuse*=mix(1.,gSurfAO,.35);`);
    f = f.replace('#include <opaque_fragment>', `outgoingLight=applyAtmosphere(outgoingLight,vWPos);\n#include <opaque_fragment>`);
    shader.fragmentShader = f; mat.userData.shader = shader;
  };
  return mat;
}
// Shadow depth material sharing the same vertex deformation. Assign to mesh.customDepthMaterial.
export function createSurfaceDepthMaterial(surfaceMat, { alphaFragment = '' } = {}) {
  const layers = surfaceMat.userData.layers, m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: surfaceMat.side });
  const key = `csd_${surfaceMat.name}_${_key++}`; m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, surfaceMat.userData.uniforms); patchVertex(shader, layers, true);
    if (alphaFragment) shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${GLSL_NOISE}\n${GLSL_SHARED}\n${join(layers, 'varyings')}\nvoid main() {\n${alphaFragment}\n`);
    else shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${join(layers, 'varyings')}\nvoid main() {`);
  };
  return m;
}
