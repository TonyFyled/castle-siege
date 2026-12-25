import * as THREE from 'three';
import { GLSL_NOISE, GLSL_SHARED, GLSL_ATMOS } from '@core/shared.js';
// Uniforms shared by every effect: scene depth for soft intersections, terrain height field, pooled flash lights.
export const FXU = {
  tDepth: { value: null },
  uDepthP: { value: new THREE.Vector3(0.4, 4200, 0) },        // near, far, fragCoord -> depth texel scale (0 = no depth texture)
  uHeightTex: { value: null },
  uHeightP: { value: new THREE.Vector4(-200, -200, 1 / 400, 0) },  // origin x,z, 1/size
  uFlashPos: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },   // xyz, range
  uFlashCol: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
};
export const GLSL_FX = /* glsl */`
uniform highp sampler2D tDepth; uniform vec3 uDepthP; uniform sampler2D uHeightTex; uniform vec4 uHeightP;
float sceneZ(){ if(uDepthP.z<=0.) return 1e6; float d=texelFetch(tDepth,ivec2(gl_FragCoord.xy*uDepthP.z),0).x; return uDepthP.x*uDepthP.y/(uDepthP.y-d*(uDepthP.y-uDepthP.x)); }
float terrainH(vec2 xz){ return textureLod(uHeightTex,(xz-uHeightP.xy)*uHeightP.z,0.).x; }
// black-body flavoured ramp, t 0..1 -> linear HDR colour
vec3 fireRamp(float t){ t=max(t,0.); return vec3(3.3,.62,.045)*smoothstep(.02,.5,t)*t + vec3(1.7,1.25,.16)*smoothstep(.42,1.,t)*t + vec3(.8,.95,.8)*smoothstep(.92,1.4,t); }
`;
export const GLSL_FX_VERT = /* glsl */`
uniform sampler2D uHeightTex; uniform vec4 uHeightP; uniform vec4 uFlashPos[4]; uniform vec3 uFlashCol[4];
float terrainH(vec2 xz){ return textureLod(uHeightTex,(xz-uHeightP.xy)*uHeightP.z,0.).x; }
vec3 flashLight(vec3 p){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec3 d=uFlashPos[i].xyz-p; float r=max(uFlashPos[i].w,.1),q=clamp(1.-dot(d,d)/(r*r),0.,1.); s+=uFlashCol[i]*q*q; } return s; }
`;
export const HEAD = `${GLSL_NOISE}\n${GLSL_SHARED}\n${GLSL_ATMOS}\n`;
export const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const PREMULT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

// Terrain height field as a filterable half-float texture. Ground effects and particles read it in shaders.
export function bakeHeightField(world, half = 200, size = 384) {
  const t0 = performance.now(); let n = size; const probe = () => { const a = performance.now(); let s = 0; for (let i = 0; i < 2000; i++) s += world.heightAt((i % 50) * 7 - 170, ((i / 50) | 0) * 8 - 160); return (performance.now() - a) / 2000 + s * 0; };
  if (probe() * size * size > 900) n = 256;
  const data = new Uint16Array(n * n), step = (half * 2) / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[i + j * n] = THREE.DataUtils.toHalfFloat(world.heightAt(-half + (i + 0.5) * step, -half + (j + 0.5) * step));
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 2; tex.needsUpdate = true;
  FXU.uHeightTex.value = tex; FXU.uHeightP.value.set(-half, -half, 1 / (half * 2), step); return performance.now() - t0;
}
export const rnd = (a = 0, b = 1) => a + (b - a) * Math.random();
export const srnd = (a = 1) => (Math.random() * 2 - 1) * a;
export const _c = new THREE.Color();
export function rgb(c, out) { out.set(c === undefined ? 0xffffff : c); return out; }
