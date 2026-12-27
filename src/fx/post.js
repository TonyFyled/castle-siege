import * as THREE from 'three';
import { SHARED, GLSL_NOISE } from '@core/shared.js';
import { EV } from '@core/events.js';
import { damp, clamp } from '@core/utils.js';
import { FXU } from './common.js';
// ============================================================================
// POST PIPELINE
//   scene -> HDR (MSAA + depth) -> AO + copy -> projected ground effects -> half-res lit smoke (depth-aware upsample) -> glow effects
//   -> bloom -> refraction, light shafts, exposure, ACES, grading, vignette, grain -> (FXAA) -> screen
// Everything stays linear until the last pass, which writes sRGB exactly once.
// ============================================================================
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const LINZ = 'uniform highp sampler2D tDepth; uniform vec2 uNF; float linZ(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }';
const mat = (uniforms, fs, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...extra });

export function createPost(game, layers) {
  const { renderer: R, scene, camera } = game;
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const fsScene = new THREE.Scene(), fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsQuad = new THREE.Mesh(tri); fsQuad.frustumCulled = false; fsScene.add(fsQuad); fsScene.matrixWorldAutoUpdate = false;
  const pass = (m, target, clear = false) => { fsQuad.material = m; R.setRenderTarget(target); R.autoClear = clear; R.render(fsScene, fsCam); };
  const nf = { value: new THREE.Vector2(camera.near, camera.far) }, depth = { value: null }, aoTex = { value: null };
  let hdr = null, comp = null, smokeRT = null, heatRT = null, aoRT = null, aoRT2 = null, ldr = null; const bloom = []; let W = 1, H = 1, ok = false, warm = 0;

  // ---- AO ------------------------------------------------------------------
  const aoMat = mat({ tDepth: depth, uNF: nf, uProj: { value: new THREE.Vector4() }, uRes: { value: new THREE.Vector2() } }, /* glsl */`
    ${LINZ} uniform vec4 uProj; uniform vec2 uRes;
    vec3 vp(vec2 uv){ float z=linZ(textureLod(tDepth,uv,0.).x); return vec3((uv*2.-1.)*uProj.xy*z,-z); }
    float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    void main(){ vec2 px=1./uRes; vec3 P=vp(vUv); if(-P.z>320.){ gl_FragColor=vec4(1.,-P.z,0.,1.); return; }
      vec3 r=vp(vUv+vec2(px.x,0.))-P,l=P-vp(vUv-vec2(px.x,0.)),t=vp(vUv+vec2(0.,px.y))-P,b=P-vp(vUv-vec2(0.,px.y)); vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
      float rad=mix(1.1,2.6,smoothstep(15.,120.,-P.z)); vec2 rs=min(vec2(rad)/(uProj.xy*-P.z)*.5,vec2(.09)); float an=ign(gl_FragCoord.xy)*6.2832,occ=0.; 
      for(int i=0;i<10;i++){ float f=(float(i)+.5)/10.; float a=an+float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*sqrt(f)*rs; vec3 v=vp(vUv+o)-P; float d=dot(v,v); float h=max(dot(v,N)-.03-.0016*-P.z,0.); occ+=h/sqrt(d+1e-4)*max(0.,1.-d/(rad*rad*2.2)); }
      gl_FragColor=vec4(mix(clamp(1.-occ/10.*2.3,0.,1.),1.,smoothstep(170.,320.,-P.z)),-P.z,0.,1.); }`);
  const aoBlur = mat({ tAO: { value: null }, uDir: { value: new THREE.Vector2() } }, `uniform sampler2D tAO; uniform vec2 uDir; void main(){ vec2 c=textureLod(tAO,vUv,0.).xy; float s=c.x*.28,w=.28; for(int i=1;i<=3;i++){ float g=exp(-float(i*i)*.16)*.25; for(int k=0;k<2;k++){ vec2 q=textureLod(tAO,vUv+uDir*float(i)*(k==0?1.:-1.),0.).xy; float ww=g*exp(-abs(q.y-c.y)*(9./(1.+c.y*.08))); s+=q.x*ww; w+=ww; } } gl_FragColor=vec4(s/w,c.y,0.,1.); }`);
  // ---- composite helpers ---------------------------------------------------
  const copyMat = mat({ tSrc: { value: null }, tAO: aoTex, uAO: { value: 0 } }, `uniform sampler2D tSrc,tAO; uniform float uAO; void main(){ vec3 c=textureLod(tSrc,vUv,0.).rgb; c=min(max(c,0.),vec3(64.)); if(uAO>0.){ float a=textureLod(tAO,vUv,0.).x; c*=mix(vec3(1.),mix(vec3(a*a*.35+a*.65),vec3(a),clamp(c*1.4,0.,1.)),uAO); } gl_FragColor=vec4(c,1.); }`);
  const smokeUp = mat({ tSmoke: { value: null }, tDepth: depth, uNF: nf, uHalf: { value: new THREE.Vector2() } }, /* glsl */`
    ${LINZ} uniform sampler2D tSmoke; uniform vec2 uHalf;
    void main(){ ivec2 fp=ivec2(gl_FragCoord.xy); float z=linZ(texelFetch(tDepth,fp,0).x); vec2 h=gl_FragCoord.xy*.5-.5; ivec2 b=ivec2(floor(h)); vec2 f=fract(h); vec4 s=vec4(0.); float w=0.; ivec2 mx=ivec2(uHalf)-1,fm=textureSize(tDepth,0)-1;
      for(int j=0;j<2;j++) for(int i=0;i<2;i++){ ivec2 q=clamp(b+ivec2(i,j),ivec2(0),mx); float zz=linZ(texelFetch(tDepth,min(q*2,fm),0).x); float bw=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y); float ww=(bw+.002)/(.02+abs(zz-z)/(z*.03+.1)); s+=texelFetch(tSmoke,q,0)*ww; w+=ww; }
      gl_FragColor=s/w; }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  // ---- bloom (dual filter, soft knee) ---------------------------------------
  const bloomDown = mat({ tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, /* glsl */`
    uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst;
    // the first step drops broken pixels: one NaN here would grow into a black patch over half the screen
    vec3 S(vec2 o){ vec3 c=textureLod(tSrc,vUv+o*uPx,0.).rgb; if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); float k=clamp(l-.75,0.,.7); k=k*k/1.4; c*=max(k,l-1.1)/max(l,1e-4); c/=1.+max(c.r,max(c.g,c.b))*.10; if(isnan(c.r+c.g+c.b)||isinf(c.r+c.g+c.b)) c=vec3(0.); } return c; }
    void main(){ vec3 c=S(vec2(0.))*4.; c+=S(vec2(1.))+S(vec2(-1.))+S(vec2(1.,-1.))+S(vec2(-1.,1.)); gl_FragColor=vec4(c/8.,1.); }`);
  const bloomUp = mat({ tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } }, `uniform sampler2D tSrc; uniform vec2 uPx; uniform float uK; vec3 S(float x,float y){ return textureLod(tSrc,vUv+vec2(x,y)*uPx,0.).rgb; } void main(){ vec3 c=S(-2.,0.)+S(2.,0.)+S(0.,-2.)+S(0.,2.)+2.*(S(1.,1.)+S(-1.,1.)+S(1.,-1.)+S(-1.,-1.)); gl_FragColor=vec4(c/12.*uK,1.); }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  // ---- final ----------------------------------------------------------------
  const F = { tSrc: { value: null }, tBloom: { value: null }, tHeat: { value: null }, tDepth: depth, uBloom: { value: 0.0 }, uHeat: { value: 0 }, uExposure: { value: 1 }, uNight: SHARED.uNight, uRT: { value: 0 }, uPulse: { value: 0 }, uBars: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1 }, uSun: { value: new THREE.Vector4(0, 0, 0, 0) }, uSunCol: SHARED.uFogSun, uChill: { value: 0 }, uLDR: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uMood: { value: new THREE.Vector4(1, 1, 1, 0) } };
  const finalMat = mat(F, /* glsl */`
    ${GLSL_NOISE}
    uniform sampler2D tSrc,tBloom,tHeat; uniform highp sampler2D tDepth; uniform float uBloom,uHeat,uExposure,uNight,uRT,uPulse,uBars,uFade,uAspect,uLDR; uniform vec4 uSun; uniform vec3 uSunCol,uTint; uniform vec4 uMood; // mood: saturation, contrast, vignette, shimmer
    vec3 aces(vec3 c){ const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c=A*(c/.6); c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(B*c,0.,1.); }
    vec3 toSRGB(vec3 c){ return mix(pow(c,vec3(.41666))*1.055-.055,c*12.92,vec3(lessThanEqual(c,vec3(.0031308)))); }
    void main(){ vec2 uv=vUv; if(uHeat>0.){ vec2 h=textureLod(tHeat,uv,0.).xy; uv+=clamp(h,-1.,1.)*vec2(.0085/uAspect,.0085); uv=clamp(uv,vec2(.0005),vec2(.9995)); }
      if(uMood.w>0.){ float dz=smoothstep(.985,.9995,textureLod(tDepth,uv,0.).x); uv+=(vec2(sin(uv.y*90.+uRT*5.3)+sin(uv.y*37.-uRT*3.1),sin(uv.x*70.+uRT*4.1))*.5)*uMood.w*.0016*(.25+dz); uv=clamp(uv,vec2(.0005),vec2(.9995)); }
      vec3 c=textureLod(tSrc,uv,0.).rgb;
      if(uSun.z>0.){ vec2 d=(uSun.xy-uv); float s=0.,j=hash21(gl_FragCoord.xy+fract(uRT)*61.); for(int i=0;i<12;i++){ float f=(float(i)+j)/12.; s+=step(.99999,textureLod(tDepth,uv+d*f*.85,0.).x)*(1.-f*.55); } float r=length(d*vec2(uAspect,1.)); c+=uSunCol*(s/12.)*uSun.z*exp(-r*2.3); }
      c+=textureLod(tBloom,uv,0.).rgb*uBloom;
      c*=uExposure;
      // scene-referred grade: gentle white balance, then split toning after the curve
      c*=mix(vec3(1.02,1.0,.97),vec3(.95,1.,1.08),uNight*(1.-smoothstep(.15,1.2,c.r)));
      vec3 t=aces(c); float l=dot(t,vec3(.2126,.7152,.0722)); 
      vec3 sh=mix(vec3(-.010,.004,.012),vec3(-.010,-.002,.020),uNight),hi=mix(vec3(.030,.010,-.024),vec3(.022,.004,-.016),uNight); t+=sh*(1.-smoothstep(0.,.35,l))*smoothstep(0.,.05,l+.02)+hi*smoothstep(.25,.95,l)*(1.-l*.6);
      t=mix(vec3(l),t,mix(1.07,1.02,uNight)*uMood.x); t=(t-.18)*uMood.y+.18; t=max(t*uTint,0.);
      vec2 q=(vUv-.5)*vec2(mix(1.,uAspect,.35),1.); float vg=1.-smoothstep(.34,1.02,length(q)*1.22)*min(.9,mix(.36,.46,uNight)*uMood.z); t*=vg;
      if(uPulse>0.){ float e=smoothstep(.22,.85,length(q)*1.25); t=mix(t,vec3(.42,.035,.015)*(.35+l),e*uPulse*.75); }
      vec3 o=toSRGB(t); float g=hash21(gl_FragCoord.xy+vec2(fract(uRT*7.13)*317.,fract(uRT*3.71)*191.))+hash21(gl_FragCoord.yx+vec2(fract(uRT*5.31)*211.,17.))-1.; o+=g*mix(.011,.016,uNight)*(1.-.55*dot(o,vec3(.333)))+0.;
      if(uBars>0.){ float b=uBars*.115; o*=smoothstep(b-.0015,b+.0015,vUv.y)*smoothstep(b-.0015,b+.0015,1.-vUv.y); }
      o*=1.-uFade; gl_FragColor=vec4(o,uLDR>.5?dot(o,vec3(.299,.587,.114)):1.); }`);
  const fxaaMat = mat({ tSrc: { value: null }, uPx: { value: new THREE.Vector2() } }, /* glsl */`
    uniform sampler2D tSrc; uniform vec2 uPx;
    void main(){ float nw=textureLod(tSrc,vUv+vec2(-1.,-1.)*uPx,0.).a,ne=textureLod(tSrc,vUv+vec2(1.,-1.)*uPx,0.).a,sw=textureLod(tSrc,vUv+vec2(-1.,1.)*uPx,0.).a,se=textureLod(tSrc,vUv+vec2(1.,1.)*uPx,0.).a; vec4 m=textureLod(tSrc,vUv,0.); float mn=min(m.a,min(min(nw,ne),min(sw,se))),mx=max(m.a,max(max(nw,ne),max(sw,se)));
      if(mx-mn<max(.04,mx*.1)){ gl_FragColor=vec4(m.rgb,1.); return; }
      vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.25*.125,1./128.); float rc=1./(min(abs(d.x),abs(d.y))+rd); d=clamp(d*rc,-8.,8.)*uPx;
      vec3 A=.5*(textureLod(tSrc,vUv+d*(1./3.-.5),0.).rgb+textureLod(tSrc,vUv+d*(2./3.-.5),0.).rgb); vec4 B4=textureLod(tSrc,vUv+d*-.5,0.),B5=textureLod(tSrc,vUv+d*.5,0.); vec3 B=A*.5+.25*(B4.rgb+B5.rgb); float lb=dot(B,vec3(.299,.587,.114)); gl_FragColor=vec4(lb<mn||lb>mx?A:B,1.); }`);

  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, ...o });
  function dispose() { for (const t of [hdr, comp, smokeRT, heatRT, aoRT, aoRT2, ldr, ...bloom]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } hdr = comp = smokeRT = heatRT = aoRT = aoRT2 = ldr = null; bloom.length = 0; }
  const gl = R.getContext(), canHDR = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  function build() {
    dispose(); ok = false; FXU.uDepthP.value.z = 0; const s = R.getDrawingBufferSize(new THREE.Vector2()); W = Math.max(2, s.x); H = Math.max(2, s.y); const q = game.quality;
    if (!canHDR || game.params.has('nopost')) { R.setRenderTarget(null); setHardwareDepth(true); return; }
    try {
      const dt = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
      hdr = rt(W, H, { depthBuffer: true, depthTexture: dt, samples: q.msaa || 0 }); R.initRenderTarget(hdr); const st = (R.setRenderTarget(hdr), gl.checkFramebufferStatus(gl.FRAMEBUFFER)); if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('incomplete HDR framebuffer ' + st);
      comp = rt(W, H); smokeRT = rt(Math.ceil(W / 2), Math.ceil(H / 2)); if (q.ao) { aoRT = rt(Math.ceil(W / 2), Math.ceil(H / 2)); aoRT2 = rt(Math.ceil(W / 2), Math.ceil(H / 2)); } if (q.heat) heatRT = rt(W / 3, H / 3); if (!q.msaa) ldr = rt(W, H, { type: THREE.UnsignedByteType });
      if (q.bloom) { let w = W, h = H; for (let i = 0; i < 6; i++) { w = Math.ceil(w / 2); h = Math.ceil(h / 2); if (Math.min(w, h) < 6) break; bloom.push(rt(w, h)); } }
      depth.value = dt; FXU.tDepth.value = dt; ok = true; setHardwareDepth(false); R.setRenderTarget(hdr);      // leave the HDR target bound so compile() builds the linear, un-tonemapped program variants
    } catch (e) { console.warn('post pipeline unavailable, rendering directly:', e.message); dispose(); ok = false; R.setRenderTarget(null); setHardwareDepth(true); }
  }
  function setHardwareDepth(on) { for (const l of [layers.smoke, layers.glow]) l.traverse((o) => { if (o.material && o.material.depthTest !== on) { o.material.depthTest = on; o.material.needsUpdate = true; } }); }
  const _sun = new THREE.Vector3(), _sz = new THREE.Vector2();
  function anyVisible(s) { for (const o of s.children) if (o.visible) return true; return false; }

  const moods = new Map(); let moodExp = 1;
  function stepMoods(dt) {
    const T = F.uTint.value.set(1, 1, 1), M = F.uMood.value.set(1, 1, 1, 0); moodExp = 1; if (!moods.size) return;
    for (const [id, e] of moods) { e.k = e.to > e.k ? Math.min(1, e.k + dt * e.v) : Math.max(0, e.k - dt * e.v); if (e.k <= 0 && !e.to) { moods.delete(id); continue; } const k = e.k * e.k * (3 - 2 * e.k), m = e.m, f = (v) => 1 + (v - 1) * k; T.x *= f(m.tint[0]); T.y *= f(m.tint[1]); T.z *= f(m.tint[2]); M.x *= f(m.sat); M.y *= f(m.contrast); M.z *= f(m.vignette); M.w += m.shimmer * k; moodExp *= f(m.exposure); }
  }
  const post = {
    exposure: 1, bloomStrength: 0.085, aoStrength: 0.8, letterbox: 0, fade: 0, pulse: 0, enabled: true, get active() { return ok; }, targets: () => ({ hdr, comp, smokeRT, heatRT, aoRT, bloom }),
    render() {
      layers.prepare(camera, H);
      if (!ok || !post.enabled) { FXU.uDepthP.value.z = 0; R.setRenderTarget(null); R.autoClear = true; R.render(scene, camera); R.autoClear = false; R.render(layers.smoke, camera); R.render(layers.glow, camera); R.autoClear = true; if (ok) { R.setRenderTarget(hdr); } return; }
      const ac = R.autoClear; nf.value.set(camera.near, camera.far); FXU.uDepthP.value.set(camera.near, camera.far, 1);
      R.setRenderTarget(hdr); R.autoClear = true; R.render(scene, camera);
      if (aoRT) { const t = Math.tan((camera.fov * Math.PI) / 360); aoMat.uniforms.uProj.value.set(t * camera.aspect, t, 0, 0); aoMat.uniforms.uRes.value.set(aoRT.width, aoRT.height); pass(aoMat, aoRT); aoBlur.uniforms.tAO.value = aoRT.texture; aoBlur.uniforms.uDir.value.set(1 / aoRT.width, 0); pass(aoBlur, aoRT2); aoBlur.uniforms.tAO.value = aoRT2.texture; aoBlur.uniforms.uDir.value.set(0, 1 / aoRT.height); pass(aoBlur, aoRT); aoTex.value = aoRT.texture; copyMat.uniforms.uAO.value = post.aoStrength; } else copyMat.uniforms.uAO.value = 0;
      copyMat.uniforms.tSrc.value = hdr.texture; pass(copyMat, comp); const force = warm < 2;
      if (force || anyVisible(layers.ground)) { layers.groundInput.value = hdr.texture; R.setRenderTarget(comp); R.autoClear = false; R.render(layers.ground, camera); }
      if (force || anyVisible(layers.smoke)) { FXU.uDepthP.value.z = 2; R.setRenderTarget(smokeRT); R.setClearColor(0x000000, 0); R.autoClear = true; R.render(layers.smoke, camera); R.setClearColor(0x000000, 1); FXU.uDepthP.value.z = 1; smokeUp.uniforms.tSmoke.value = smokeRT.texture; smokeUp.uniforms.uHalf.value.set(smokeRT.width, smokeRT.height); pass(smokeUp, comp); }
      if (force || anyVisible(layers.glow)) { R.setRenderTarget(comp); R.autoClear = false; R.render(layers.glow, camera); }
      if (heatRT && (force || anyVisible(layers.heat))) { FXU.uDepthP.value.z = W / heatRT.width; R.setRenderTarget(heatRT); R.setClearColor(0x000000, 0); R.autoClear = true; R.render(layers.heat, camera); R.setClearColor(0x000000, 1); FXU.uDepthP.value.z = 1; F.tHeat.value = heatRT.texture; F.uHeat.value = 1; } else F.uHeat.value = 0;
      if (bloom.length) {
        let src = comp; for (let i = 0; i < bloom.length; i++) { bloomDown.uniforms.tSrc.value = src.texture; bloomDown.uniforms.uPx.value.set(0.5 / bloom[i].width, 0.5 / bloom[i].height); bloomDown.uniforms.uFirst.value = i === 0 ? 1 : 0; pass(bloomDown, bloom[i]); src = bloom[i]; }
        for (let i = bloom.length - 1; i > 0; i--) { bloomUp.uniforms.tSrc.value = bloom[i].texture; bloomUp.uniforms.uPx.value.set(0.5 / bloom[i].width, 0.5 / bloom[i].height); bloomUp.uniforms.uK.value = 0.92; pass(bloomUp, bloom[i - 1]); }
        F.tBloom.value = bloom[0].texture; F.uBloom.value = post.bloomStrength;
      } else F.uBloom.value = 0;
      _sun.copy(SHARED.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera); const on = _sun.z < 1 && _sun.z > -1 && Math.abs(_sun.x) < 1.5 && Math.abs(_sun.y) < 1.5; F.uSun.value.set(_sun.x * 0.5 + 0.5, _sun.y * 0.5 + 0.5, on ? 0.34 * clamp((1.5 - Math.max(Math.abs(_sun.x), Math.abs(_sun.y))) * 2) * (1 - 0.8 * SHARED.uNight.value) : 0, 0);
      F.tSrc.value = comp.texture; F.uExposure.value = post.exposure * moodExp; F.uRT.value = game.realTime % 97; F.uPulse.value = post.pulse; F.uBars.value = post.letterbox; F.uFade.value = post.fade; F.uAspect.value = W / H; F.uLDR.value = ldr ? 1 : 0;
      if (ldr) { pass(finalMat, ldr); fxaaMat.uniforms.tSrc.value = ldr.texture; fxaaMat.uniforms.uPx.value.set(1 / W, 1 / H); pass(fxaaMat, null); } else pass(finalMat, null);
      R.autoClear = ac; R.setRenderTarget(hdr); if (warm < 2 && ++warm === 2) layers.warmed();
    },
    // moods: how a blood moon, an eclipse or a burning host colours the picture. post.mood('bloodMoon', { tint:[1.12,.86,.84], sat:.9, contrast:1.06, vignette:1.3, shimmer:0, exposure:.95 }, 4); post.mood('bloodMoon', null, 3)
    mood(id, m, fade = 2) { let e = moods.get(id); if (!m) { if (e) { e.to = 0; e.v = 1 / Math.max(0.01, fade); } return; } if (!e) moods.set(id, (e = { k: 0 })); e.m = { tint: [1, 1, 1], sat: 1, contrast: 1, vignette: 1, shimmer: 0, exposure: 1, ...m }; e.to = 1; e.v = 1 / Math.max(0.01, fade); },
    update(dt, realDt) { stepMoods(realDt); post.pulse = post.pulse > 0.004 ? damp(post.pulse, 0, 2.2, realDt) : 0; },
    onResize() { const s = R.getDrawingBufferSize(_sz); if (hdr && s.x === W && s.y === H && hdr.samples === (game.quality.msaa || 0) && !!aoRT === !!game.quality.ao && !!heatRT === !!game.quality.heat) return; build(); },
    onQuality() { dispose(); ok = false; },
    postInit() { game.bus.on(EV.KEEP_DAMAGED, () => { post.pulse = Math.min(0.75, post.pulse + 0.22); }); game.bus.on(EV.KEEP_DESTROYED, () => { post.pulse = 1; }); },
    reset() { post.pulse = 0; post.fade = 0; moods.clear(); stepMoods(0); },
    flushCompile() { for (const l of [layers.ground, layers.smoke, layers.glow, layers.heat]) R.compile(l, camera); },
  };
  return post;
}
