import * as THREE from 'three';
import { SHARED, withShared } from '@core/shared.js';
import { FXU, GLSL_FX, HEAD, TAIL, PREMULT } from './common.js';
// Magic wards: fresnel dome with a hexagonal lattice, drifting energy, impact ripples and a glow where the dome cuts the ground. One instanced draw.
const CAP = 12;
export class Shields {
  constructor() {
    const mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.a = mk(); this.b = mk(); this.c = mk(); this.d = mk(); this.slots = new Array(CAP).fill(null); this.first = true;
    const s = new THREE.IcosahedronGeometry(1, 5), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', s.attributes.position); if (s.index) g.index = s.index; g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.setAttribute('iC', this.c); g.setAttribute('iD', this.d); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ uniforms: withShared({ ...FXU }), depthTest: false, side: THREE.DoubleSide, ...PREMULT, vertexShader: /* glsl */`${HEAD}
      attribute vec4 iA,iB,iC,iD; varying vec3 vO,vP; varying vec4 vCol,vHit; varying vec3 vT; varying float vZ;
      void main(){ gl_Position=vec4(2.,2.,2.,1.); vO=position; if(iA.w<=0.) return; float grow=clamp((uTime-iD.x)/.45,0.,1.); grow=1.-pow(1.-grow,3.); float hitA=uTime-iC.w; float bump=hitA<1.?-.05*exp(-hitA*7.)*exp(-pow(acos(clamp(dot(position,iC.xyz),-1.,1.))*2.4,2.)):0.; vec3 p=iA.xyz+position*iA.w*(grow+bump); vP=p; vCol=vec4(iB.rgb,iB.a); vHit=vec4(iC.xyz,hitA); vT=vec3(uTime-iD.x,iD.y,iD.z); vec4 vp=viewMatrix*vec4(p,1.); vZ=-vp.z; gl_Position=projectionMatrix*vp; }`,
      fragmentShader: /* glsl */`precision highp float; ${HEAD}${GLSL_FX} varying vec3 vO,vP; varying vec4 vCol,vHit; varying vec3 vT; varying float vZ;
      float hexE(vec2 p){ p=abs(p); return max(dot(p,vec2(.5,.8660254)),p.x); }
      vec2 hex(vec2 p){ vec2 s=vec2(1.,1.7320508); vec4 c=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5; vec4 h=vec4(p-c.xy*s,p-(c.zw+.5)*s); vec4 r=dot(h.xy,h.xy)<dot(h.zw,h.zw)?vec4(h.xy,c.xy):vec4(h.zw,c.zw+.5); return vec2(.5-hexE(r.xy),hash21(r.zw)); }
      void main(){ float sz=sceneZ(); float dz=sz-vZ; if(dz<0.) discard; vec3 N=normalize(vO),V=normalize(cameraPosition-vP); float f=max(1.-abs(dot(N,V)),0.); float fr=pow(f,3.2);
        vec3 w=pow(abs(N),vec3(5.)); w/=w.x+w.y+w.z; float S=5.5; vec2 hx=w.y>.5?hex(N.xz*S):w.x>.5?hex(N.zy*S):hex(N.xy*S); float e=1.-smoothstep(.015,.07,hx.x);
        vec4 n=texture2D(uNoiseTex,vec2(atan(N.z,N.x)*.318,N.y*.45-uTime*.045)); float sweep=pow(.5+.5*sin(N.y*5.-uTime*1.7+n.r*4.),8.); float rim=fr*(1.-smoothstep(.86,1.,f)*.75); float I=rim*.62*(.6+.8*n.r)+e*(.04+.30*sweep*n.r+rim*.35)+n.g*n.g*rim*.5;
        float da=acos(clamp(dot(N,vHit.xyz),-1.,1.)),h=vHit.w; if(h<1.4){ float rp=exp(-pow((da-h*2.1)*7.,2.))*exp(-h*2.6); I+=rp*(1.2+e*2.4)+exp(-da*da*18.)*exp(-h*6.)*2.; }
        I+=exp(-dz*3.2)*.55*(.6+.8*n.b); float k=vT.y>0.?1.-smoothstep(vT.y-.5,vT.y,vT.x):1.; k*=smoothstep(0.,.25,vT.x); I*=k*vCol.a*(gl_FrontFacing?1.:.45)*(1.-atmosphereAmount(vP)); I*=1.+1.2*exp(-vT.x*4.);
        vec3 c=vCol.rgb*I; gl_FragColor=vec4(c,clamp(I*.18,0.,.35)); ${TAIL} }` });
    m.name = 'fx-shields'; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false;
  }
  add(ref, { radius = 2.5, color = 0x7fb8ff, duration = 0, strength = 1 } = {}) {
    let i = this.slots.indexOf(null); if (i < 0) i = 0; const c = new THREE.Color(color), now = SHARED.uTime.value, o = i * 4, s = { i, ref, on: true, end: 0, r: radius }; this.slots[i] = s; this.b.array.set([c.r * 2.2, c.g * 2.2, c.b * 2.2, strength], o); this.c.array.set([0, 1, 0, -100], o); this.d.array.set([now, duration, 0, 0], o); if (duration) s.end = now + duration; this.a.array.set([ref.x, ref.y, ref.z, radius], o); this._flush();
    const self = this; return { stop() { if (!s.on || self.slots[i] !== s) return; s.on = false; const a = SHARED.uTime.value - now; if (!s.end || s.end > SHARED.uTime.value + 0.5) { s.end = SHARED.uTime.value + 0.5; self.d.array[o + 1] = a + 0.5; self.d.needsUpdate = true; } }, setPosition(p) { if (self.slots[i] === s) s.ref = p; }, hit(p) { if (self.slots[i] !== s) return; const dx = p.x - s.ref.x, dy = p.y - s.ref.y, dz = p.z - s.ref.z, l = Math.hypot(dx, dy, dz) || 1; self.c.array.set([dx / l, dy / l, dz / l, SHARED.uTime.value], o); self.c.needsUpdate = true; } };
  }
  _flush() { this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = this.d.needsUpdate = true; }
  update() { const now = SHARED.uTime.value; let h = 0; for (let i = 0; i < CAP; i++) { const s = this.slots[i]; if (!s) continue; if (s.end && now >= s.end) { this.slots[i] = null; this.a.array[i * 4 + 3] = 0; continue; } const o = i * 4; this.a.array[o] = s.ref.x; this.a.array[o + 1] = s.ref.y; this.a.array[o + 2] = s.ref.z; h = i + 1; } if (h) this.a.needsUpdate = true; this.mesh.geometry.instanceCount = h; this.mesh.visible = h > 0 || this.first; }
  clear() { this.slots.fill(null); this.a.array.fill(0); this._flush(); this.update(); }
}
