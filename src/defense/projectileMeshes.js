import * as THREE from 'three';
import { GeoBuilder, limb, rockGeometry, weldNormals } from '@core/geo.js';
import { createSurfaceMaterial } from '@core/surface.js';
import { withShared, GLSL_NOISE, GLSL_SHARED, GLSL_ATMOS } from '@core/shared.js';
import { makeRng } from '@core/utils.js';
// Instanced looks for everything that flies. All geometry points along local +Z (flight direction).

function arrowGeometry() {
  const b = new GeoBuilder(), L = 1.35, X = [Math.PI / 2, 0, 0];
  b.add(limb(L, [[0, 0.02], [0.5, 0.024], [1, 0.02]], 5), { rot: X, pos: [0, 0, -L], color: 0x9a7646, mat: 0 });
  b.add(limb(0.2, [[0, 0.018], [0.18, 0.052, 0.018], [1, 0.002]], 4), { rot: X, pos: [0, 0, -0.03], color: 0x8b8f96, mat: 1 });
  b.add(limb(0.08, [[0, 0.028], [1, 0.024]], 5), { rot: X, pos: [0, 0, -0.1], color: 0x3a2a1a, mat: 0 });
  for (let i = 0; i < 3; i++) {                                                   // three swept feather vanes, double sided
    const a = (i / 3) * Math.PI * 2, s = new THREE.BufferGeometry(), h = 0.085;
    const P = [0, 0.018, -L + 0.3, 0, h, -L + 0.13, 0, h * 0.9, -L + 0.02, 0, 0.018, -L + 0.04]; const Q = P.concat(P);
    s.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); s.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0], 3)); s.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
    b.add(s, { rot: [0, 0, a], color: i ? 0xd8d2c2 : 0x9c2f26, mat: 2 });
  }
  return b.build();
}
function boulderGeometry(seed, detail) { const g = weldNormals(rockGeometry(makeRng(seed), detail, 0.4)); const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(new Float32Array(n).fill(0), 1)); return g; }

const LAYER = (frag) => ({ varyings: 'varying float vPM; varying vec3 vPC;', vertexPars: 'attribute float aMat;\n#ifndef USE_COLOR\nattribute vec3 color;\n#endif', vertexMain: 'vPM=aMat; vPC=color;', fragment: frag });
export function createProjectileMeshes(capacity, stuckCapacity) {
  const arrowMat = createSurfaceMaterial({ name: 'arrow', layers: [LAYER('s.albedo=vPC*(.8+.35*texture2D(uNoiseTex,s.O.xz*vec2(9.,1.3)).b); bool st=vPM>.5&&vPM<1.5; s.metalness=st?.85:0.; s.roughness=st?.38:.8; if(vPM>1.5) s.albedo*=.75+.4*step(.5,fract(s.O.z*38.));')] });
  // cast iron ball: pitted, scorched, a touch of heat right after leaving the barrel
  const ballMat = createSurfaceMaterial({ name: 'cannonball', base: { color: 0x2c2b2d }, layers: [{ fragment: 'vec3 w=triWeights(s.ON,4.); vec4 n=triTex(uNoiseTex,s.O*.6,w); s.metalness=.75; s.roughness=.45+.35*n.b; s.albedo*=.6+.7*n.r; s.normal=perturbNormal(s.normal,s.P,n.b*.02); s.emissive=vec3(1.,.22,.03)*pow(1.-n.r,3.)*.9;' }] });
  const rockLayer = 'vec3 w=triWeights(s.ON,4.); vec4 n=triTex(uNoiseTex,s.O*.35,w); vec4 c=triTex(uCellTex,s.O*.22,w); s.albedo=mix(vec3(.17,.155,.14),vec3(.36,.33,.29),n.r)*(.55+.6*c.g); s.roughness=.93; s.normal=perturbNormal(s.normal,s.P,(n.b*.5+c.g*.5)*.09);';
  const rockMat = createSurfaceMaterial({ name: 'flyRock', layers: [{ fragment: rockLayer }] });
  // pitch-soaked boulder: soot, and embers breathing in the fissures
  const boulderMat = createSurfaceMaterial({ name: 'flyBoulder', layers: [{ fragment: `${rockLayer} float soot=smoothstep(.25,.75,n.g*.6+n.b*.5); s.albedo*=mix(1.,.16,soot); float ck=1.-smoothstep(.0,.42,c.g); float br=.65+.35*sin(uTime*9.+n.r*20.); s.emissive=mix(vec3(.9,.09,.01),vec3(2.4,.95,.18),ck)*ck*br*3.2+vec3(.8,.12,.01)*soot*n.r*.7;` }] });
  const fireMat = new THREE.ShaderMaterial({
    uniforms: withShared({}), transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${GLSL_NOISE}\n${GLSL_SHARED}\nvarying vec3 vO,vN,vW; varying float vSeed;
      void main(){ vec3 p=position; vSeed=float(gl_InstanceID)*7.3; float tail=smoothstep(.3,-1.,p.z);
        float n=vnoise(p*2.6+vec3(0.,vSeed,uTime*7.)); p*=1.+(n-.45)*.5; p.z-=tail*(1.1+.9*n); p.xy*=1.-tail*.42*n;
        vec4 w=modelMatrix*instanceMatrix*vec4(p,1.); vW=w.xyz; vO=position; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${GLSL_NOISE}\n${GLSL_SHARED}\n${GLSL_ATMOS}\nvarying vec3 vO,vN,vW; varying float vSeed;
      void main(){ vec3 V=normalize(cameraPosition-vW); float f=pow(clamp(dot(normalize(vN),V),0.,1.),1.15);
        float n=fbm(vO*2.4+vec3(vSeed,0.,uTime*4.5)); float vein=1.-abs(fbm(vO*4.+vec3(uTime*1.6,vSeed,uTime*3.))*2.-1.);
        float h=f*1.25+n*.85-.62; float tail=smoothstep(.2,-1.,vO.z); h-=tail*.28;
        vec3 c=mix(vec3(.5,.03,.0),vec3(2.6,.55,.05),smoothstep(.05,.55,h)); c=mix(c,vec3(5.2,2.5,.6),smoothstep(.5,.95,h)); c+=vec3(3.6,2.6,1.1)*pow(vein,9.)*f;
        float a=smoothstep(.02,.4,h); float at=1.-atmosphereAmount(vW); gl_FragColor=vec4(c*a*at,a*.75);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mk = (geo, mat, cap, shadow) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };
  const cast = capacity;
  const meshes = {
    arrow: mk(arrowGeometry(), arrowMat, cast + stuckCapacity, false),
    cannonball: mk(new THREE.IcosahedronGeometry(1, 3), ballMat, 48, false),
    boulder: mk(boulderGeometry(5, 3), boulderMat, 32, true),
    rock: mk(boulderGeometry(9, 2), rockMat, 48, true),
    fireball: mk(new THREE.IcosahedronGeometry(1, 4), fireMat, 48, false),
  };
  for (const k in meshes) meshes[k].name = 'proj_' + k; meshes.fireball.renderOrder = 6;
  return meshes;
}
