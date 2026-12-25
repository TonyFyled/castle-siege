import * as THREE from 'three';
import { LANES } from '@core/config.js';
import { damp } from '@core/utils.js';
// ============================================================================
// GROUND OVERLAYS — range ring, selection decal, spell reticles and lane ribbons.
// All of them drape over the terrain in the vertex shader by sampling one baked height map, so moving them costs nothing on the CPU.
// Each overlay is drawn twice: normally where it is visible, and very faintly where a tower or wall hides it.
// ============================================================================
const SPAN = 384, RES = 384, LIFT = 0.32;
export const TONE = {
  ok: new THREE.Color(0.86, 0.60, 0.26), bad: new THREE.Color(0.95, 0.13, 0.07), foe: new THREE.Color(0.98, 0.22, 0.10),
  frost: new THREE.Color(0.42, 0.78, 1.05), meteor: new THREE.Color(1.15, 0.42, 0.10), lane: new THREE.Color(0.78, 0.075, 0.035),
};
const VERT_HEAD = /* glsl */`
uniform sampler2D uHeight; uniform float uLift;
float groundAt(vec2 p){ return texture2D(uHeight, p/${SPAN.toFixed(1)}+.5).r; }
`;
const FRAG_TAIL = /* glsl */`
  gl_FragColor=vec4(col,a*uA*uX);
  if(gl_FragColor.a<.003) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

export function createOverlays(game) {
  const { scene, world } = game; const shared = { uHeight: { value: null }, uT: { value: 0 }, uLift: { value: LIFT } }; const items = [];
  function bakeHeights() {
    const d = new Uint16Array(RES * RES), cell = SPAN / RES; for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) d[j * RES + i] = THREE.DataUtils.toHalfFloat(world.heightAt((i + 0.5) * cell - SPAN / 2, (j + 0.5) * cell - SPAN / 2));
    const t = new THREE.DataTexture(d, RES, RES, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; shared.uHeight.value = t;
  }
  bakeHeights();
  function overlay(geo, vertexShader, fragmentShader, uniforms, order) {
    const u = { ...shared, uA: { value: 0 }, uColor: { value: TONE.ok.clone() }, ...uniforms };
    const mk = (xray) => {
      const m = new THREE.ShaderMaterial({ uniforms: { ...u, uX: { value: xray ? 0.13 : 1 } }, vertexShader: VERT_HEAD + vertexShader, fragmentShader: 'uniform float uA,uX,uT; uniform vec3 uColor;\n' + fragmentShader + FRAG_TAIL + '}', transparent: true, depthWrite: false, depthTest: true, depthFunc: xray ? THREE.GreaterDepth : THREE.LessEqualDepth, side: THREE.DoubleSide });
      const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = order; o.visible = false; o.castShadow = o.receiveShadow = false; o.name = 'uiOverlay'; o.raycast = () => {}; scene.add(o); return o;
    };
    const meshes = [mk(false), mk(true)];
    const it = { u, target: 0, rate: 12, show(v = 1) { it.target = v; }, hide() { it.target = 0; }, snap(v) { it.target = v; u.uA.value = v; sync(); }, step(rdt) { const a = u.uA.value; if (a !== it.target) { const n = damp(a, it.target, it.rate, rdt); u.uA.value = Math.abs(n - it.target) < 0.004 ? it.target : n; } sync(); } };
    const sync = () => { const v = u.uA.value > 0.001; if (meshes[0].visible !== v) meshes[0].visible = meshes[1].visible = v; }; items.push(it); return it;
  }

  // ---- polar disc for range rings
  const stops = [0, 0.12, 0.25, 0.38, 0.5, 0.61, 0.71, 0.8, 0.87, 0.925, 0.965, 1, 1.03], SEG = 160, pos = [], idx = [];
  for (let r = 0; r < stops.length; r++) for (let i = 0; i <= SEG; i++) { const a = (i / SEG) * Math.PI * 2; pos.push(Math.sin(a) * stops[r], 0, Math.cos(a) * stops[r]); }
  for (let r = 0; r < stops.length - 1; r++) for (let i = 0; i < SEG; i++) { const a = r * (SEG + 1) + i, b = a + SEG + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const disc = new THREE.BufferGeometry(); disc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); disc.setIndex(idx);
  const range = overlay(disc, /* glsl */`
    uniform vec2 uC; uniform float uR; varying vec2 vU;
    void main(){ vU=position.xz; vec2 w=uC+position.xz*uR; gl_Position=projectionMatrix*viewMatrix*vec4(w.x,groundAt(w)+uLift,w.y,1.); }`, /* glsl */`
    uniform float uR; varying vec2 vU;
    void main(){ float r=length(vU), d=(1.-r)*uR, px=fwidth(d);
      float w=max(.16,px*.9), line=1.-smoothstep(w,w+px*1.2+.05,abs(d-.25));
      float ang=atan(vU.x,vU.y)/6.28318+.5, n=floor(uR*1.05)*2., tk=abs(fract(ang*n+uT*.05*n/uR)-.5);
      float tick=(1.-smoothstep(.06,.10,tk))*smoothstep(0.,.1,d-.3)*(1.-smoothstep(1.2,1.5,d))*step(px,.6);
      float glow=exp(-max(d,0.)*.42)*step(0.,d)*.30, breathe=.85+.15*sin(uT*2.2);
      float a=line*.95+tick*.6+glow*breathe+.035*step(0.,d); vec3 col=uColor*(1.+line*.35);`, { uC: { value: new THREE.Vector2() }, uR: { value: 10 } }, 20);

  // ---- square decal: selection outline and reticles, all drawn as distance fields
  const plane = new THREE.PlaneGeometry(2, 2, 44, 44); plane.rotateX(-Math.PI / 2);
  const DECAL_V = /* glsl */`
    uniform vec2 uC, uHalf; uniform float uYaw, uPad; varying vec2 vL;
    void main(){ vec2 l=position.xz*(uHalf+uPad); vL=l; float c=cos(uYaw), s=sin(uYaw); vec2 w=uC+vec2(l.x*c+l.y*s,-l.x*s+l.y*c);
      gl_Position=projectionMatrix*viewMatrix*vec4(w.x,groundAt(w)+uLift+.06,w.y,1.); }`;
  const decalU = () => ({ uC: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(3, 3) }, uYaw: { value: 0 }, uPad: { value: 1.2 }, uBox: { value: 0 }, uKind: { value: 0 } });
  const select = overlay(plane, DECAL_V, /* glsl */`
    uniform vec2 uHalf; uniform float uBox; varying vec2 vL;
    float sdBox(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
    void main(){ float d=uBox>.5? sdBox(vL,uHalf,1.1) : length(vL)-uHalf.x; float px=fwidth(d);
      float l1=1.-smoothstep(px*.8,px*2.+.04,abs(d)-.05), l2=(1.-smoothstep(px*.6,px*1.6+.03,abs(d-.45)-.02))*.55;
      float notch=1.; if(uBox<.5){ float an=atan(vL.x,vL.y)/6.28318*4.+uT*.10; notch=smoothstep(.05,.075,abs(fract(an)-.5)); l2*=1.-smoothstep(.2,.24,abs(fract(an+.5)-.5)); }
      float glow=exp(-abs(d)*2.2)*.22; float a=l1*notch+l2+glow; vec3 col=uColor*(1.+l1*.3);`, decalU(), 21);
  const reticle = overlay(plane, DECAL_V, /* glsl */`
    uniform vec2 uHalf; uniform float uKind; varying vec2 vL;
    float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
    void main(){ float R=uHalf.x, r=length(vL)/R, px=fwidth(r); vec2 p=vL/R; float t=uT*(uKind<.5?.12:-.18); p=mat2(cos(t),-sin(t),sin(t),cos(t))*p;
      float lw=max(.007,px*.9); float a=0.;
      a+=1.-smoothstep(lw,lw+px*1.4,abs(r-.985)); a+=.5*(1.-smoothstep(lw*.6,lw*.6+px*1.4,abs(r-.9)));
      float n=uKind<.5?6.:5.; float an=atan(p.x,p.y), sec=6.28318/n; float q=mod(an+sec*.5,sec)-sec*.5; vec2 f=vec2(sin(q),cos(q))*length(p); f.x=abs(f.x); float d;
      if(uKind<.5){ d=seg(f,vec2(0.,.12),vec2(0.,.86)); d=min(d,seg(f,vec2(0.,.42),vec2(.13,.55))); d=min(d,seg(f,vec2(0.,.60),vec2(.12,.72))); }
      else { d=seg(f,vec2(0.,.90),vec2(sin(sec*.5)*.36,cos(sec*.5)*.36)); d=min(d,abs(length(p)-.24)); }
      a+=.8*(1.-smoothstep(lw*.8,lw*.8+px*1.5,d));
      float pulse=fract(uT*.55); if(uKind>.5) pulse=1.-pulse; a+=.35*(1.-smoothstep(0.,.05,abs(r-pulse)))*(1.-pulse*.6)*step(r,.985);
      a+=(.10+.05*sin(uT*3.))*smoothstep(1.,.2,1.-r)*step(r,.985)+.05*step(r,.985); a*=1.-smoothstep(1.,1.02,r); a=min(a,1.); vec3 col=uColor*(1.+a*.4);`, decalU(), 22);

  // ---- lane ribbons
  const lanes = {};
  for (const id in LANES) {
    const src = LANES[id].points, a = src[0], b = src[1], ext = [a[0] * 1.03 + (a[0] - b[0]) * 0.08, a[1] * 1.03 + (a[1] - b[1]) * 0.08];
    const curve = new THREE.CatmullRomCurve3([ext, ...src].map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), L = curve.getLength(), n = Math.ceil(L / 1.6), P = [], S = [], I = [], W = 4;
    const pt = new THREE.Vector3(), tg = new THREE.Vector3();
    for (let i = 0; i <= n; i++) { curve.getPointAt(i / n, pt); curve.getTangentAt(i / n, tg); for (let k = 0; k <= W; k++) { const s = (k / W) * 2 - 1; P.push(pt.x + tg.z * s * 2.6, 0, pt.z - tg.x * s * 2.6); S.push((i / n) * L, s); } }
    for (let i = 0; i < n; i++) for (let k = 0; k < W; k++) { const q = i * (W + 1) + k, w = q + W + 1; I.push(q, w, q + 1, q + 1, w, w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2)); g.setIndex(I);
    const o = overlay(g, /* glsl */`attribute vec2 aS; varying vec2 vS; void main(){ vS=aS; gl_Position=projectionMatrix*viewMatrix*vec4(position.x,groundAt(position.xz)+uLift+.1,position.z,1.); }`, /* glsl */`
      uniform float uLen; varying vec2 vS;
      void main(){ float s=vS.x, k=abs(vS.y), wide=mix(1.,.72,smoothstep(uLen-14.,uLen,s)); k/=wide; float px=fwidth(k);
        float c=fract((s-k*2.4)/5.2-uT*.55), cp=fwidth((s-k*2.4)/5.2)+.02; float chev=smoothstep(.0,cp*2.,c)*(1.-smoothstep(.40,.40+cp*2.,c));
        float body=1.-smoothstep(.78-px,.80+px,k); float edge=(1.-smoothstep(.05,.05+px*2.,abs(k-.95)));
        float ends=smoothstep(0.,22.,s)*(1.-smoothstep(uLen-2.,uLen,s)), surge=.7+.3*sin(s*.06-uT*1.7);
        float a=(chev*body*.62*surge+edge*.55+body*.07)*ends*step(k,1.02); vec3 col=uColor*(1.+chev*.25);`, { uLen: { value: L } }, 19);
    o.u.uColor.value.copy(TONE.lane); o.rate = 5; o.marks = []; for (let i = 0; i <= 12; i++) { curve.getPointAt(0.1 + (i / 12) * 0.86, pt); o.marks.push(new THREE.Vector3(pt.x, world.heightAt(pt.x, pt.z) + 4.5, pt.z)); } lanes[id] = o;
  }
  return {
    range, select, reticle, lanes, groundTexture: shared.uHeight,
    setRange(x, z, r, tone) { range.u.uC.value.set(x, z); range.u.uR.value = r; range.u.uColor.value.copy(tone); range.show(); },
    setReticle(kind, x, z, r) { reticle.u.uC.value.set(x, z); reticle.u.uHalf.value.set(r, r); reticle.u.uPad.value = 0.4; reticle.u.uKind.value = kind === 'frost' ? 0 : 1; reticle.u.uColor.value.copy(kind === 'frost' ? TONE.frost : TONE.meteor); reticle.show(); },
    update(rdt) { shared.uT.value += rdt; for (const it of items) it.step(rdt); },
    reset() { for (const it of items) it.snap(0); },
  };
}
