import * as THREE from 'three';
import { GLSL_NOISE, SHARED } from './shared.js';
// ============================================================================
// PROCEDURAL TEXTURE BAKER — run a GLSL function over a quad into a mip-mapped, anisotropic, tileable texture.
//   bakeTexture(renderer, { size, glsl, uniforms, repeat, aniso, format }) -> THREE.Texture
//   glsl must define:  vec4 bake(vec2 uv)      // uv 0..1, must tile when repeat=true (use pvnoise/pfbm/voronoi(per))
// ============================================================================
const _scene = new THREE.Scene(), _cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const _quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); _quad.frustumCulled = false; _scene.add(_quad);
export function bakeTexture(renderer, { size = 512, width, height, glsl, uniforms = {}, repeat = true, aniso = 8, half = false, mipmaps = true, name = 'bake' }) {
  const w = width || size, h = height || size;
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace,
    minFilter: mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: mipmaps,
    wrapS: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, wrapT: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    depthBuffer: false, stencilBuffer: false,
  });
  rt.texture.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy()); rt.texture.name = name;
  const mat = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `precision highp float; varying vec2 vUv;\n${GLSL_NOISE}\n${glsl}\nvoid main(){ gl_FragColor=bake(vUv); }` });
  _quad.material = mat;
  const prev = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = true;
  renderer.setRenderTarget(rt); renderer.render(_scene, _cam); renderer.setRenderTarget(prev); renderer.autoClear = ac;
  mat.dispose();
  return rt.texture;
}
// Shared base textures, available to every shader as uNoiseTex / uCellTex
export function bakeSharedTextures(renderer) {
  // R: fbm (soft clouds)  G: ridged fbm  B: mid-frequency fbm (different seed)  A: fine grain
  SHARED.uNoiseTex.value = bakeTexture(renderer, { size: 512, name: 'noise', glsl: `
    vec4 bake(vec2 uv){
      float a=pfbm(uv*4.,4.,7);
      float r=0.,am=.5,n=0.,per=5.; vec2 p=uv*5.; for(int i=0;i<6;i++){ float v=1.-abs(pvnoise(p+.31,per)*2.-1.); r+=am*v*v; n+=am; p*=2.; per*=2.; am*=.5; }
      float b=pfbm(uv*16.+.5,16.,5);
      float g=pfbm(uv*96.,96.,2)*.6+hash21(floor(uv*512.))*.4;
      return vec4(smoothstep(.2,.8,a),r/n,smoothstep(.15,.85,b),g); }` });
  // R: voronoi F1  G: voronoi edge distance  B: cell id  A: small-pebble voronoi edge
  SHARED.uCellTex.value = bakeTexture(renderer, { size: 512, name: 'cells', glsl: `
    vec4 bake(vec2 uv){ vec2 w=vec2(pfbm(uv*8.,8.,3),pfbm(uv*8.+.5,8.,3))-.5; vec3 v=voronoi(uv*8.+w*.5,8.,.95); vec3 s=voronoi(uv*32.+w,32.,.9); return vec4(v.x,sat(v.y*2.),v.z,sat(s.y*2.)); }` });
}
