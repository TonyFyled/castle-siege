import * as THREE from 'three';
import { SHARED, withShared } from '@core/shared.js';
import { FXU, GLSL_FX, HEAD, TAIL, PREMULT, rnd, srnd } from './common.js';
// Persistent flames: every torch, brazier, campfire, burning patch and its halo in ONE instanced draw. Animation is entirely in the shader.
const CAP = 420;
export class Flames {
  constructor() {
    const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.a = mk(); this.b = mk(); this.c = mk(); this.free = []; for (let i = CAP - 1; i >= 0; i--) this.free.push(i); this.high = 0; this.first = true; this.dying = [];
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.setAttribute('iC', this.c); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ uniforms: withShared({ ...FXU }), depthTest: false, side: THREE.DoubleSide, ...PREMULT, vertexShader: /* glsl */`${HEAD}
      attribute vec4 iA,iB,iC; varying vec2 vQ; varying vec4 vP; varying vec4 vZ; varying vec3 vT;
      void main(){ gl_Position=vec4(2.,2.,2.,1.); vQ=position.xy; float s=iA.w; if(s<=0.) return; float born=iB.z,die=iB.w; float k=smoothstep(0.,.6,uTime-born)*(die>0.?1.-smoothstep(die-1.4,die,uTime):1.); k*=mix(iC.w,1.,uNight); if(k<=.01) return;
        float halo=step(8.5,iB.x); vec3 c=iA.xyz; vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec3 tc=normalize(cameraPosition-c); float seed=iB.y;
        float fl=.88+.12*sin(uTime*(9.+seed*7.)+seed*40.)*sin(uTime*13.7+seed*17.); vec3 p;
        if(halo>.5) p=c+(r*position.x+u*(position.y*2.-1.))*s*fl; 
        else { vec3 up=normalize(mix(vec3(0.,1.,0.),u,.25+.45*smoothstep(.55,.95,tc.y))); float h=s*2.15*(.8+.4*k)*(.92+.16*sin(uTime*(3.+seed*4.)+seed*30.)); p=c+r*position.x*s*.72+up*(position.y*h-s*.12); p.xz+=uWind.xy*uWind.z*position.y*position.y*s*.42*(.7+.5*sin(uTime*1.7+seed*20.)); }
        vec4 vp=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*vp; vP=vec4(iB.x,seed,k,s); vZ=vec4(-vp.z,1.-atmosphereAmount(c),fl,smoothstep(30.,140.,-vp.z)); vT=iC.rgb; }`,
      fragmentShader: /* glsl */`precision highp float; ${HEAD}${GLSL_FX} varying vec2 vQ; varying vec4 vP; varying vec4 vZ; varying vec3 vT;
      void main(){ float dz=sceneZ()-vZ.x; float soft=clamp(dz/(vP.w*.35+.03)+.25,0.,1.); if(soft<=0.) discard; vec3 o; float al=0.;
        if(vP.x>8.5){ vec2 q=vec2(vQ.x,vQ.y*2.-1.); float r2=dot(q,q); if(r2>=1.) discard; float g=1.-r2; o=vT*(g*g*g*.16+pow(g,14.)*.35)*vP.z*vZ.z; }
        else { float t=uTime*(1.05+vP.y*.35),x=vQ.x,y=vQ.y; vec2 s=vec2(vP.y*13.7,vP.y*5.1);
          float n0=texture2D(uNoiseTex,vec2(x*.10,y*.16-t*.30)+s).r-.5; x+=n0*(.25+y*1.5); float w=(1.-pow(clamp(y,0.,1.),1.25))*smoothstep(-.22,.16,y)*.8+.02;
          float n=texture2D(uNoiseTex,vec2(x*.17,y*.24-t*.52)+s*1.7).b*.55+texture2D(uNoiseTex,vec2(x*.32+n0*.2,y*.42-t*.86)+s*2.3).r*.45;
          float e=(w-abs(x))/max(w,.05); float d=e+(n-.62)*(.55+y*2.1)+(1.-y)*.12; float body=smoothstep(.0,.42,d)*smoothstep(0.,.05,y)*smoothstep(1.,.8,y)*smoothstep(1.,.75,abs(vQ.x)); if(body<.004) discard;
          float T=clamp(d*.72+(1.-y)*.30-.08,0.,1.12); o=fireRamp(T*.98)*body*vT*vP.z; o+=vec3(.05,.11,.42)*smoothstep(.16,.0,y)*body*.35; o*=mix(1.,1.35,vZ.w); al=body*.42*vP.z; }
        o*=soft*vZ.y; al*=soft; gl_FragColor=vec4(o,al); ${TAIL} }` });
    m.name = 'fx-flames'; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.handles = new Set();
  }
  _add(x, y, z, s, kind, birth, day, tint, gain) { const i = this.free.pop(); if (i === undefined) return -1; const o = i * 4, A = this.a.array, B = this.b.array, C = this.c.array; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = s; B[o] = kind; B[o + 1] = Math.random(); B[o + 2] = birth; B[o + 3] = 0; C[o] = tint.r * gain; C[o + 1] = tint.g * gain; C[o + 2] = tint.b * gain; C[o + 3] = day; if (i >= this.high) this.high = i + 1; this._dirty(); return i; }
  _dirty() { this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; this.mesh.geometry.instanceCount = this.high; this.mesh.visible = this.high > 0 || this.first; }
  // kinds: torch, brazier, campfire, forge, window, ground, burning
  create(pos, { scale = 1, kind = 'torch', radius = 1, day, duration = 0, color } = {}) {
    const now = SHARED.uTime.value, ids = [], off = [], tint = new THREE.Color(color === undefined ? 0xffffff : color), halo = new THREE.Color(1.0, 0.42, 0.12); if (color !== undefined) halo.copy(tint); const dk = day !== undefined ? day : { torch: 0.25, brazier: 0.75, campfire: 0.9, forge: 0.9, window: 0.05 }[kind] ?? 1;
    const add = (dx, dy, dz, s, k = 0, t = tint, gain = 1) => { const i = this._add(pos.x + dx, pos.y + dy, pos.z + dz, s, k, now + rnd(-0.6, 0), k === 9 ? dk * 0.5 : dk, t, gain); if (i >= 0) { ids.push(i); off.push(dx, dy, dz); } };
    if (kind === 'window') add(0, 0, 0, 1.5 * scale, 9, halo, 0.8);
    else if (kind === 'torch') { add(0, 0, 0, 0.42 * scale); add(0.05 * scale, 0.03, 0.05 * scale, 0.3 * scale); add(0, 0.35 * scale, 0, 2.7 * scale, 9, halo, 1); }
    else if (kind === 'ground') { const n = Math.max(4, Math.min(16, Math.round(radius * radius * 0.8 + 3))); for (let i = 0; i < n; i++) { const a = i * 2.4, r = radius * Math.sqrt((i + 0.4) / n) * 0.85; add(Math.cos(a) * r, 0, Math.sin(a) * r, rnd(0.65, 1.25) * (0.62 + 0.13 * radius) * (1.25 - 0.5 * Math.sqrt(i / n)) * scale); } add(0, 0.7, 0, 2.2 + radius * 1.5, 9, halo, 0.9); }
    else { const n = kind === 'campfire' ? 4 : 3, r = (kind === 'campfire' ? 0.34 : 0.2) * scale; for (let i = 0; i < n; i++) { const a = i * 2.2 + rnd(); add(Math.cos(a) * r * (i ? 1 : 0), srnd(0.04), Math.sin(a) * r * (i ? 1 : 0), scale * (i ? rnd(0.42, 0.62) : 0.85) * (kind === 'campfire' ? 1.05 : 0.85)); } add(0, 0.6 * scale, 0, 4.2 * scale, 9, halo, 0.9); }
    const self = this, h = { ids, off, on: true, kind, scale, setPosition(p) { if (!h.on) return; const A = self.a.array; for (let i = 0; i < ids.length; i++) { const o = ids[i] * 4; A[o] = p.x + off[i * 3]; A[o + 1] = p.y + off[i * 3 + 1]; A[o + 2] = p.z + off[i * 3 + 2]; } self.a.needsUpdate = true; }, stop(t = 1.4) { if (!h.on) return; h.on = false; const e = SHARED.uTime.value + Math.min(t, 1.4); for (const i of ids) self.b.array[i * 4 + 3] = e; self.b.needsUpdate = true; h.end = e; self.dying.push(h); self.handles.delete(h); } };
    if (duration) { const e = now + duration; for (const i of ids) this.b.array[i * 4 + 3] = e; h.end = e; h.timed = true; this.dying.push(h); } else this.handles.add(h); return h;
  }
  update() { const now = SHARED.uTime.value; let ch = false; for (let i = this.dying.length - 1; i >= 0; i--) { const h = this.dying[i]; if (now < h.end) continue; h.on = false; for (const k of h.ids) { this.a.array[k * 4 + 3] = 0; this.free.push(k); } h.ids.length = 0; this.dying.splice(i, 1); ch = true; } if (ch) { while (this.high > 0 && this.a.array[(this.high - 1) * 4 + 3] === 0) this.high--; this._dirty(); } }
  clear(keep) { for (const h of [...this.handles]) if (!keep || !keep.has(h)) h.stop(0); for (const h of this.dying) h.end = 0; this.update(); }
}
