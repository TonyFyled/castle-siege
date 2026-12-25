import * as THREE from 'three';
import { withShared, GLSL_NOISE, GLSL_SHARED, GLSL_ATMOS } from '@core/shared.js';
import { TAU } from '@core/utils.js';
// ============================================================================
// FIRELIGHT WITHOUT LIGHTS — the props are static, so the light of every brazier, torch and forge is baked once into a vertex attribute
// (aFire = irradiance / pi) and faded in by the night uniform. Ground around the fires gets additive pools that follow the terrain.
// light = { x, y, z, I (candela), R (cut-off), pool (radius of the ground pool, 0 = none) }
// ============================================================================
export const FIRE_LAYER = {
  varyings: 'varying float vFire;', vertexPars: 'attribute float aFire;', vertexMain: 'vFire=aFire;',
  fragment: 's.emissive+=s.albedo*vec3(1.,.47,.17)*vFire*smoothstep(.15,.6,uNight)*(.88+.12*sin(uTime*8.7+s.P.x*.21)*sin(uTime*12.9+s.P.z*.17))*mix(.45,1.,s.ao);',
};
export function bakeFire(geo, lights) {
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, S = geo.attributes.aSt.array, n = P.length / 3, F = new Float32Array(n); geo.computeBoundingBox(); const b = geo.boundingBox;
  const near = lights.filter((l) => l.x > b.min.x - l.R && l.x < b.max.x + l.R && l.z > b.min.z - l.R && l.z < b.max.z + l.R);
  for (const l of near) { const R2 = l.R * l.R; for (let i = 0; i < n; i++) { const a = i * 3, dx = l.x - P[a], dz = l.z - P[a + 2]; if (dx * dx + dz * dz > R2) continue; const dy = l.y - P[a + 1], d2 = dx * dx + dy * dy + dz * dz; if (d2 > R2) continue; const d = Math.max(0.45, Math.sqrt(d2)), c = (dx * N[a] + dy * N[a + 1] + dz * N[a + 2]) / d, cloth = S[a] === 5 || S[a] === 14; const k = c > 0 ? c * 0.88 + 0.12 : cloth ? -c * 0.5 + 0.12 : Math.max(0, 0.12 + c * 0.5), w = 1 - d2 / R2; F[i] += (l.I * k * w * w) / (Math.PI * Math.pow(d, 1.55)); } }
  for (let i = 0; i < n; i++) if (F[i] > 3) F[i] = 3 + (F[i] - 3) * 0.15; geo.setAttribute('aFire', new THREE.BufferAttribute(F, 1)); return geo;
}
export function buildPools(lights, heightAt) {
  const P = [], E = [], I = [], RG = [0.07, 0.18, 0.34, 0.54, 0.76, 1], SG = 18; let base = 0;
  for (const l of lights) { if (!l.pool) continue; const put = (x, z, r) => { const y = heightAt(x, z), h = Math.max(0.5, l.y - y), d2 = r * r + h * h, d = Math.sqrt(d2), w = Math.max(0, 1 - (r / l.pool) ** 2); P.push(x, y + 0.05 + 0.10 * Math.min(1, r / 3), z); E.push(Math.min(2.4, ((l.I * (h / d + 0.10)) / (Math.PI * Math.pow(d, 1.55))) * w * w)); };
    put(l.x, l.z, 0); for (const q of RG) for (let i = 0; i < SG; i++) { const a = (i / SG) * TAU, r = q * l.pool; put(l.x + Math.sin(a) * r, l.z + Math.cos(a) * r, r); }
    for (let i = 0; i < SG; i++) { const j = (i + 1) % SG; I.push(base, base + 1 + i, base + 1 + j); for (let k = 0; k < RG.length - 1; k++) { const a = base + 1 + k * SG; I.push(a + i, a + SG + i, a + SG + j, a + i, a + SG + j, a + j); } } base += 1 + RG.length * SG; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 1)); g.setIndex(I); g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({ name: 'firePools', uniforms: withShared({}), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -40,
    vertexShader: 'attribute float aE; varying float vE; varying vec3 vP; void main(){ vE=aE; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `${GLSL_NOISE}\n${GLSL_SHARED}\n${GLSL_ATMOS}\nvarying float vE; varying vec3 vP; void main(){ float n=smoothstep(.15,.6,uNight); if(n<=.003) discard; vec4 a=texture2D(uNoiseTex,vP.xz*.31),b=texture2D(uNoiseTex,vP.xz*.055+.3); vec3 al=vec3(.150,.112,.074)*mix(.55,1.45,a.r)*mix(.75,1.25,b.g); float fl=.88+.12*sin(uTime*8.7+vP.x*.21)*sin(uTime*12.9+vP.z*.17); vec3 c=al*vec3(1.,.47,.17)*vE*n*fl*(1.-atmosphereAmount(vP)); gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'firePools'; mesh.renderOrder = 0; return mesh;
}
