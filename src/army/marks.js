import * as THREE from 'three';
import { SHARED } from '@core/shared.js';
// ============================================================================
// MARKS — everything the army paints on the ground, in one instanced draw call: rings under selected men (with their health), the place each man of a planned formation
// will take, order seals, the front of a squad, the rally flag. Fill between begin() and commit() every frame.
//   add(kind, x, y, z, size, yaw, alpha, value, [r,g,b])   kinds: RING 0 (value = health), SPOT 1, SEAL 2 (value = 0..1 age), FRONT 3 (value = width), SWORDS 4 (value = age), FLAG 5
// ============================================================================
export const RING = 0, SPOT = 1, SEAL = 2, FRONT = 3, SWORDS = 4, FLAG = 5, GOLD = [1.0, 0.70, 0.24], RED = [0.95, 0.20, 0.13], PALE = [0.93, 0.87, 0.72];
const CAP = 260, VERT = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; varying vec2 vP; varying vec4 vB; varying vec4 vC;
void main(){ float c=cos(iB.y), s=sin(iB.y); vP=position.xz*2.; vB=iB; vC=iC; vec2 q=position.xz*iA.w*2.; if(iB.x>2.5&&iB.x<3.5) q=vec2(position.x*(iB.w+1.6),position.z*2.4); vec3 p=vec3(iA.x+q.x*c+q.y*s, iA.y, iA.z-q.x*s+q.y*c);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); gl_Position.z-=.00035*gl_Position.w; }`;
const FRAG = /* glsl */`
uniform float uTime; varying vec2 vP; varying vec4 vB; varying vec4 vC;
float sat1(float x){ return clamp(x,0.,1.); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
void main(){ int k=int(vB.x+.5); vec2 p=vP; float r=length(p), px=max(fwidth(r),1e-3), a=0.; vec3 c=vC.rgb;
  #define ST(d,w) (1.-smoothstep((w)-px,(w)+px,abs(d)))
  if(k==0){ float an=atan(p.x,-p.y)/6.2831853+.5; float full=step(an,vB.w); a=ST(r-.82,.075); c=mix(vec3(.42,.05,.03),mix(vec3(.95,.24,.12),c,smoothstep(.25,.6,vB.w)),full); a*=mix(.75,1.,full); a=max(a,.55*(1.-smoothstep(.02,.10+px,seg(p,vec2(0.,.80),vec2(0.,.98))-.02))); float g=1.-smoothstep(.55,1.,r); a=max(a,g*.10); }
  else if(k==1){ float t=ST(r-.62,.07); float an=abs(fract(atan(p.x,p.y)/6.2831853*4.+.125)-.5); a=t*step(.13,an)+.32*(1.-smoothstep(.16,.16+px*2.,r)); a=max(a,.9*(1.-smoothstep(.03,.03+px*2.,seg(p,vec2(0.,.72),vec2(0.,.95))))); }
  else if(k==2){ float g=vB.w, R=mix(1.,.55,sat1(g*2.5)); a=ST(r-R*.8,.045)+ST(r-R*.60,.02); vec2 q=abs(p); float ch=0.; for(int i=0;i<4;i++){ vec2 w=i<2?p:p.yx; float s=(i==0||i==2)?1.:-1.; w.y*=s; float d=abs(w.x)+(w.y-R*.92); ch=max(ch,(1.-smoothstep(.0,.03+px,abs(d+.10)-.045))*step(abs(w.x),.2)*step(0.,w.y)); } a=max(a,ch); a*=1.-smoothstep(.72,1.,g); }
  else if(k==3){ float w=(vB.w+1.6)*.5; vec2 q=vec2(p.x*w, p.y*1.2); float d=max(abs(q.x)-w+.55,abs(q.y)-.03); float P2=max(fwidth(q.y),1e-3); a=.85*(1.-smoothstep(0.,P2*1.5,d)); float t=abs(q.x); float ar=max(t*.9+(q.y-.95),.25-q.y); a=max(a,1.-smoothstep(0.,P2*1.5,ar)); }
  else if(k==4){ float g=vB.w; float s=mix(1.35,1.,sat1(g*4.)); vec2 q=p*s; float d=min(seg(q,vec2(-.5,-.5),vec2(.5,.5)),seg(q,vec2(.5,-.5),vec2(-.5,.5))); float gd=min(seg(q,vec2(-.52,-.24),vec2(-.24,-.52)),seg(q,vec2(.52,-.24),vec2(.24,-.52))); a=(1.-smoothstep(.055,.055+px*2.,d)); a=max(a,1.-smoothstep(.05,.05+px*2.,gd)); a=max(a,ST(r-.84,.05)); a*=1.-smoothstep(.72,1.,g); }
  else { float w=sin(uTime*2.2+p.x*4.)*.05; float pole=1.-smoothstep(.045,.045+px*2.,seg(p,vec2(-.28,-.7),vec2(-.28,.75))); vec2 q=p-vec2(.10,.42+w); float fl=max(abs(q.x)-.38,abs(q.y)-.26+.10*step(.0,q.x)*q.x); a=max(pole,1.-smoothstep(0.,px*2.,fl)); a=max(a,.7*ST(r-.88,.05)); }
  a*=vC.a; if(a<.01) discard; gl_FragColor=vec4(c*1.15,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Marks {
  constructor(game) {
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), g = (this.geo = new THREE.InstancedBufferGeometry()); g.index = plane.index; g.setAttribute('position', plane.attributes.position); this.n = 0; for (const k of ['a', 'b', 'c']) { this[k] = new Float32Array(CAP * 4); const at = new THREE.InstancedBufferAttribute(this[k], 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('i' + k.toUpperCase(), at); } g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'armyMarks', uniforms: { uTime: SHARED.uTime }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.mesh.name = 'armyMarks'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false; game.scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(kind, x, y, z, size, yaw = 0, alpha = 1, value = 1, col = GOLD) { if (this.n >= CAP) return; const o = this.n++ * 4, { a, b, c } = this; a[o] = x; a[o + 1] = y + 0.07; a[o + 2] = z; a[o + 3] = size; b[o] = kind; b[o + 1] = yaw; b[o + 2] = 1; b[o + 3] = value; c[o] = col[0]; c[o + 1] = col[1]; c[o + 2] = col[2]; c[o + 3] = alpha; }
  commit() { this.mesh.visible = this.n > 0; this.geo.instanceCount = this.n; if (this.n) for (const k of ['iA', 'iB', 'iC']) { const t = this.geo.attributes[k]; t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; } }
}
