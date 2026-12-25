import * as THREE from 'three';
import { SHARED, withShared } from '@core/shared.js';
import { LIMITS } from '@core/config.js';
import { FXU, GLSL_FX, GLSL_FX_VERT, HEAD, TAIL, PREMULT } from './common.js';
// ============================================================================
// GPU PARTICLES. Spawn state lives in one float texture (8 texels per particle, partial row uploads). Motion is a closed-form function
// of age evaluated in the vertex shader. The CPU only writes spawns and, per frame, the list of live ids (smoke is depth sorted).
//   smoke : lit premultiplied puffs, optional internal heat (fireballs that cool into smoke). Rendered to a half-res target.
//   glow  : sparks, embers, glows, magic, droplets, motes. Full resolution.
//   heat  : refraction mask.
// ============================================================================
export const K = { WISP: 0, BILLOW: 1, MIST: 2, GLOW: 10, STREAK: 11, EMBER: 12, MAGIC: 13, DROP: 14, MOTE: 15, FLASH: 16, FLAKE: 17, LICK: 18, HEAT: 30 };
const COLS = 128, TEX = 8, ROWS = 64, MAX = COLS * ROWS, STRIDE = TEX * 4;
const PART = [{ from: 0, n: 3072 }, { from: 3072, n: 4608 }, { from: 7680, n: 512 }];

const VERT_COMMON = /* glsl */`
uniform highp sampler2D uData; attribute float aId; 
vec4 D(int k){ int id=int(aId+.5); return texelFetch(uData,ivec2((id%128)*8+k,id/128),0); }
struct Part { vec3 p,v; float age,u,life,size; vec4 d3,d4,d5,d6,d7; };
bool simulate(out Part o){
  vec4 d0=D(0),d1=D(1),d2=D(2); o.d3=D(3); o.d4=D(4); o.d5=D(5); o.d6=D(6); o.d7=D(7);
  o.age=uTime-d0.w; o.life=d1.w; o.u=o.age/max(o.life,1e-3); if(o.u<0.||o.u>=1.) return false;
  float k=d2.z,t=o.age, ek=exp(-k*t), e=k>1e-3?(1.-ek)/k:t;
  o.p=d0.xyz+d1.xyz*e; o.v=d1.xyz*ek;
  o.p.y+=d2.w*(k>1e-3?(t-e)/k:.5*t*t); o.v.y+=d2.w*e;
  float w=o.d5.x*uWind.z; vec2 wv=uWind.xy*w; float we=(1.-exp(-1.1*t))/1.1; o.p.xz+=wv*(t-we); o.v.xz+=wv*(1.-exp(-1.1*t));
  float tu=o.d5.y; if(tu>0.){ float s=o.d4.w*61.; float g=tu*min(t,1.+t*.35);
    vec3 n1=textureLod(uNoiseTex,d0.xz*.013+vec2(t*.031+uTime*.006,s*.37),0.).xyz-.5; vec3 n2=vec3(sin(t*1.7+s),sin(t*1.31+s*1.7),cos(t*1.53+s*2.3));
    o.p+=g*(n1.xzy*vec3(2.4,1.2,2.4)+n2*vec3(.32,.2,.32)); }
  float gr=max(o.d7.x,.01); o.size=mix(d2.x,d2.y,(1.-exp(-gr*o.u))/(1.-exp(-gr)));
  if(o.d7.y>.5){ float h=terrainH(o.p.xz); float m=h+o.size*(o.d7.y>1.5?.05:.32); if(o.p.y<m){ o.p.y=m; o.v.y*=.0; } }
  return true; }
float envelope(Part o){ float a=smoothstep(0.,max(o.d5.w,1e-3),o.u); float f=1.-o.u; return a*(f*f*(3.-2.*f)*.55+f*.45); }
`;
const SMOKE_VERT = /* glsl */`
${HEAD}${GLSL_FX_VERT}
${VERT_COMMON}
varying vec2 vC; varying vec4 vRot; varying vec4 vColA; varying vec3 vSun,vAmbT,vAmbB,vGlow,vL,vNc; varying vec4 vMisc; varying vec4 vAtm; varying vec3 vK;
void main(){
  Part o; gl_Position=vec4(2.,2.,2.,1.); vC=vec2(0.); if(!simulate(o)) return;
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),fw=cross(right,up);
  vec4 vp=viewMatrix*vec4(o.p,1.); float z=-vp.z; vC=position.xy;
  float a=o.d3.a*envelope(o)*smoothstep(o.size*.35+.5,o.size*1.4+2.,z); if(a<.004) return;
  gl_Position=projectionMatrix*(vp+vec4(position.xy*o.size,0.,0.));
  float an=o.d4.y+o.d4.z*o.age*exp(-o.u*1.2); vRot=vec4(cos(an),sin(an),fract(o.d4.w*7.13),fract(o.d4.w*3.71)*5.);
  vColA=vec4(o.d3.rgb,a); vK=vec3(o.d4.x,o.size,z);
  vL=vec3(dot(uSunDir,right),dot(uSunDir,up),dot(uSunDir,fw)); vec3 cv=normalize(o.v+vec3(0.,.8,0.)); vNc=vec3(dot(cv,right),dot(cv,up),dot(cv,fw));
  float under=exp(-o.u*2.6); vSun=uSunColor; vAmbT=uAmbSky*1.25; vAmbB=uAmbGround*1.1; vGlow=o.d6.rgb*under+flashLight(o.p);
  vMisc=vec4(o.u,o.d5.z,max(o.d7.z,.05),o.d7.w);
  vAtm=vec4(atmosphereColor(normalize(o.p-cameraPosition)),atmosphereAmount(o.p)); }
`;
const SMOKE_FRAG = /* glsl */`
precision highp float;
${HEAD}${GLSL_FX}
varying vec2 vC; varying vec4 vRot; varying vec4 vColA; varying vec3 vSun,vAmbT,vAmbB,vGlow,vL,vNc; varying vec4 vMisc; varying vec4 vAtm; varying vec3 vK;
vec2 field(vec2 q){ vec2 t=vec2(q.x*vRot.x-q.y*vRot.y,q.x*vRot.y+q.y*vRot.x); float bil=step(.5,vK.x)*(1.-step(1.5,vK.x));
  float sc=mix(.21,.17,bil); vec2 b=t*sc+vRot.zw; vec4 n1=texture2D(uNoiseTex,b+vec2(0.,vMisc.x*.045)); vec4 n2=texture2D(uNoiseTex,b*2.7+n1.rb*.16-vec2(vMisc.x*.07,0.));
  float soft=n1.r*.6+n2.b*.4, lump=(1.-n1.g)*.68+(1.-n2.g)*.32; return vec2(mix(soft,lump,bil),n2.r); }
float dens(vec2 q,float n){ float r=length(q); float bil=step(.5,vK.x)*(1.-step(1.5,vK.x)); float er=vMisc.x*vMisc.x*.55;
  float edge=1.-r; float v=edge*1.55+(n-.52)*mix(1.25,1.15,bil)-er*.75; return smoothstep(.02,mix(.95,.52,bil)*vMisc.w,v)*smoothstep(0.,.22,edge); }
void main(){
  float r2=dot(vC,vC); if(r2>=1.) discard;
  vec2 f=field(vC); float d=dens(vC,f.x); float a=d*vColA.a; if(a<.003) discard;
  float zc=sqrt(1.-r2); float z=vK.z-zc*vK.y*.5; float sz=sceneZ(); float soft=clamp((sz-z)/(vK.y*.75+.15),0.,1.); soft*=soft*(3.-2.*soft); a*=soft; if(a<.003) discard;
  vec2 lq=vC+vL.xy*.3; vec2 f2=field(lq); float d2=dens(lq,f2.x);
  vec3 N=normalize(vec3(vC*.9+(f.x-f2.x)*vL.xy*1.8,zc*.8+.2)); vec3 Nm=normalize(mix(N,vNc,.4));
  float ndl=clamp(dot(Nm,vL)*.55+.45,0.,1.); ndl*=mix(.6,1.,ndl); float occ=exp(-d2*1.25)*.8+.2; float relief=clamp(1.+(f.x-f2.x)*1.7,.45,1.7);
  float fwd=pow(max(-vL.z,0.),2.)*(1.-d*.75)*.7;
  vec3 lit=vSun*(ndl*occ*relief+fwd*occ)+mix(vAmbB,vAmbT,clamp(Nm.y*.55+.5,0.,1.))*mix(.75,1.1,f.x)*mix(1.,.72,d2);
  lit+=vGlow*mix(1.,.35,clamp(N.y*.5+.5,0.,1.))*(.6+.5*f.x);
  vec3 c=vColA.rgb*lit;
  float heat=vMisc.y; vec3 em=vec3(0.);
  if(heat>.001){ float cool=1.-smoothstep(0.,vMisc.z,vMisc.x); float t=heat*cool*(.26+zc*.42)+(1.-f.x)*heat*cool*.62-(1.-cool)*.25-f.y*.28; em=fireRamp(t)*heat*.62; c*=mix(1.,.55,clamp(t*2.,0.,1.)); a=max(a,min(a*1.25,1.)*clamp(t,0.,1.)); }
  c=mix(c,vAtm.rgb,vAtm.a); em*=1.-vAtm.a;
  gl_FragColor=vec4((c+em)*a,a);
  ${TAIL}
}`;
const GLOW_VERT = /* glsl */`
${HEAD}${GLSL_FX_VERT}
${VERT_COMMON}
varying vec2 vC; varying vec4 vColA; varying vec4 vMisc; varying vec3 vK; varying vec3 vLit;
void main(){
  Part o; gl_Position=vec4(2.,2.,2.,1.); vC=vec2(0.); if(!simulate(o)) return; float k=o.d4.x;
  vec4 vp=viewMatrix*vec4(o.p,1.); float z=-vp.z; vC=position.xy; float a=o.d3.a; float px=z*uPix; float sz=o.size; float thin=1.;
  if(k>10.5&&k<12.5||k>13.5&&k<15.5||k>16.5&&k<17.5){ float m=px*(k<11.5?.62:.75); if(sz<m){ thin=sz/m; sz=m; } }        // never thinner than a pixel: fade instead (no shimmer)
  if(k>10.5&&k<11.5||k>13.5&&k<14.5||k>17.5&&k<18.5){                                                                 // stretched along velocity
    vec3 vv=(viewMatrix*vec4(o.v,0.)).xyz; float len=length(vv.xy); vec2 ax=len>1e-3?vv.xy/len:vec2(0.,1.); float st=max(sz,min(length(o.v)*o.d6.w,sz*40.)); st=max(st*(len/max(length(o.v),1e-3)),sz);
    vec2 pr=vec2(-ax.y,ax.x); vp.xy+=ax*(position.y*.5-.5)*st*1.+pr*position.x*sz; if(k>17.) vp.xy+=ax*st*.5; }
  else { float an=o.d4.y+o.d4.z*o.age; vec2 q=vec2(position.x*cos(an)-position.y*sin(an),position.x*sin(an)+position.y*cos(an)); if(k>16.5&&k<17.5) q.x*=abs(sin(o.age*(3.+o.d4.w*5.)+o.d4.w*20.))*.85+.15; vp.xy+=q*sz; }
  float env=k>15.5&&k<16.5?pow(1.-o.u,2.):envelope(o); if(k>11.5&&k<12.5||k>10.5&&k<11.5) env*=.72+.28*sin(uTime*(17.+o.d4.w*23.)+o.d4.w*50.);
  a*=env*thin; if(a<.0015) return; gl_Position=projectionMatrix*vp;
  vec3 c=mix(o.d3.rgb,o.d6.rgb,o.u); vColA=vec4(c,a); vMisc=vec4(o.u,fract(o.d4.w*7.13),fract(o.d4.w*3.71),o.d5.z); vK=vec3(k,o.size,z);
  float at=atmosphereAmount(o.p); vLit=uSunColor*.75+uAmbSky*.9+uAmbGround*.4+flashLight(o.p); vColA.a*=1.-at; }
`;
const GLOW_FRAG = /* glsl */`
precision highp float;
${HEAD}${GLSL_FX}
varying vec2 vC; varying vec4 vColA; varying vec4 vMisc; varying vec3 vK; varying vec3 vLit;
void main(){
  float k=vK.x,r2=dot(vC,vC),I=0.,al=0.; vec3 c=vColA.rgb; if(k<10.5||k>11.5&&k<13.5||k>14.5&&k<16.5){ if(r2>=1.) discard; }
  float sz=sceneZ(),dz=sz-vK.z; 
  if(k<10.5){ float g=1.-r2; I=(exp(-r2*6.)*.8+g*g*.2)*g; I*=clamp(dz/(vK.y*.6+.05)+.35,0.,1.); }
  else { if(dz<-.02) discard;
    if(k<11.5){ float y=vC.y*.5+.5; float w=1.-abs(vC.x); I=w*w*(1.4*w)*smoothstep(0.,.85,y)*smoothstep(1.02,.9,y); c=mix(c,c+vec3(dot(c,vec3(.33))),smoothstep(.75,.97,y)*w*.8); }
    else if(k<12.5){ I=pow(1.-r2,1.5)*1.3; }
    else if(k<13.5){ vec2 q=vC*.24+vMisc.yz; float n=texture2D(uNoiseTex,q+vec2(vMisc.x*.12,0.)).r*.6+texture2D(uNoiseTex,q*2.3-vec2(0.,vMisc.x*.2)).g*.4; float e=1.-sqrt(r2); I=smoothstep(.28,.95,e*1.05+(n-.5)*1.1-vMisc.x*.25)*e*1.6; I*=clamp(dz/(vK.y*.5+.05),0.,1.); }
    else if(k<14.5){ float y=vC.y*.5+.5; float w=1.-abs(vC.x); float s=w*smoothstep(0.,.5,y)*smoothstep(1.,.7,y); al=min(s*1.6,1.); c*=vLit; }
    else if(k<15.5){ float s=pow(1.-r2,1.5); al=s; c*=vLit; }
    else if(k<16.5){ float g=1.-r2; float an=atan(vC.y,vC.x); float ray=pow(texture2D(uNoiseTex,vec2(an*.31+vMisc.y,vMisc.z)).b,2.)*1.4+.35; I=g*g*g*ray*1.2+pow(g,9.)*2.2; I*=clamp(dz/(vK.y*.5+.05)+.3,0.,1.); }
    else if(k<17.5){ vec2 q=vC*vec2(1.,.62); float s=1.-smoothstep(.35,.6,abs(q.x)+q.y*q.y*1.4); al=s; c*=vLit*(.7+.5*vC.x*.5); }
    else { float y=vC.y*.5+.5; vec2 q=vec2(vC.x*.22+vMisc.y,y*.4-vMisc.x*.7+vMisc.z); float n=texture2D(uNoiseTex,q).r*.6+texture2D(uNoiseTex,q*2.1).b*.4; float w=(1.-y*.55)*smoothstep(0.,.25,y); float e=w-abs(vC.x)-(n-.35)*(.35+y*.9)-vMisc.x*.35; float t=smoothstep(0.,.55,e); c=fireRamp(t*(1.15-vMisc.x*.55))*c; I=t; al=t*.35; } }
  float a=vColA.a; vec3 o=k>13.5&&k<15.5||k>16.5&&k<17.5 ? c*al*a : c*I*a; gl_FragColor=vec4(o,al*a);
  ${TAIL}
}`;
const HEAT_VERT = /* glsl */`
${HEAD}${GLSL_FX_VERT}
${VERT_COMMON}
varying vec2 vC; varying vec4 vM; varying vec2 vZ;
void main(){ Part o; gl_Position=vec4(2.,2.,2.,1.); vC=vec2(0.); if(!simulate(o)) return; vec4 vp=viewMatrix*vec4(o.p,1.); vC=position.xy; vZ=vec2(-vp.z,o.size); vp.xy+=position.xy*o.size; gl_Position=projectionMatrix*vp; vM=vec4(o.d3.a*envelope(o)*clamp(o.size/max(vZ.x,.1)*9.,0.,1.),o.d4.w,o.age,o.d5.z); }
`;
const HEAT_FRAG = /* glsl */`
precision highp float;
${HEAD}${GLSL_FX}
varying vec2 vC; varying vec4 vM; varying vec2 vZ;
void main(){ float r2=dot(vC,vC); if(r2>=1.) discard; if(sceneZ()<vZ.x-vZ.y*.3) discard; float g=(1.-r2); vec2 o;
  if(vM.w>.5){ float r=sqrt(r2); float w=smoothstep(.55,.85,r)*smoothstep(1.,.88,r); o=normalize(vC+1e-4)*w*1.6; }
  else { vec2 q=vC*.35+vM.y*vec2(7.1,3.3)+vec2(0.,-vM.z*.35); o=(texture2D(uNoiseTex,q).rb-.5)*2.*g*g; }
  gl_FragColor=vec4(o*vM.x,0.,1.); }`;

export class Particles {
  constructor(renderer) {
    this.renderer = renderer; this.data = new Float32Array(MAX * STRIDE); this.tex = new THREE.DataTexture(this.data, COLS * TEX, ROWS, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.death = new Float64Array(MAX); this.dirty = new Uint8Array(ROWS); this.anyDirty = false; this.cur = [0, 0, 0]; this.cap = [0, 0, 0]; this.live = [0, 0, 0]; this.dropped = 0; this.first = true; this.setCap(1);
    const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), pos = new THREE.BufferAttribute(quad, 3), index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
    const uniforms = withShared({ ...FXU, uData: { value: this.tex }, uPix: { value: 0.001 } }); this.uniforms = uniforms;
    const mk = (part, vs, fs, extra) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pos); g.index = index; const ids = new THREE.InstancedBufferAttribute(new Float32Array(PART[part].n), 1); ids.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aId', ids); g.instanceCount = 0;
      const m = new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs, depthTest: false, ...PREMULT, ...extra }); m.name = 'fx-particles-' + part; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.ids = ids; return mesh;
    };
    this.smoke = mk(0, SMOKE_VERT, SMOKE_FRAG); this.glow = mk(1, 'uniform float uPix;\n' + GLOW_VERT, GLOW_FRAG);
    this.heat = mk(2, HEAT_VERT, HEAT_FRAG, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
    this.keys = new Uint16Array(PART[0].n); this.list = new Uint16Array(PART[0].n); this.count = new Uint32Array(1025);
    // spawn parameter block: fill the fields you need, call emit(). defaults are restored after every emit.
    this.q = {}; this.defaults();
  }
  setCap(q) { const total = LIMITS.particles * q, sum = PART.reduce((a, p) => a + p.n, 0); PART.forEach((p, i) => { this.cap[i] = Math.min(p.n, Math.max(64, Math.floor((p.n / sum) * total))); if (this.cur[i] >= this.cap[i]) this.cur[i] = 0; }); }
  defaults() { const q = this.q; q.kind = 0; q.x = q.y = q.z = q.vx = q.vy = q.vz = 0; q.life = 1; q.s0 = 0.5; q.s1 = 1; q.drag = 1; q.grav = 0; q.r = q.g = q.b = 1; q.a = 1; q.rot = Math.random() * 6.283; q.rotV = 0; q.wind = 0; q.turb = 0; q.heat = 0; q.fadeIn = 0.08; q.r2 = q.g2 = q.b2 = 0; q.stretch = 0.05; q.grow = 3; q.floor = 0; q.cool = 0.5; q.hard = 1; q.delay = 0; return q; }
  emit() {
    const q = this.q, part = q.kind < 10 ? 0 : q.kind < 30 ? 1 : 2, P = PART[part], cap = this.cap[part], now = SHARED.uTime.value, death = this.death; let c = this.cur[part], id = -1;
    for (let n = 0; n < 48; n++) { const s = P.from + c; if (++c >= cap) c = 0; if (death[s] <= now) { id = s; break; } if (n === 47) { id = s; this.dropped++; } }
    this.cur[part] = c; const o = id * STRIDE, d = this.data, b = now + q.delay;
    d[o] = q.x; d[o + 1] = q.y; d[o + 2] = q.z; d[o + 3] = b; d[o + 4] = q.vx; d[o + 5] = q.vy; d[o + 6] = q.vz; d[o + 7] = q.life; d[o + 8] = q.s0; d[o + 9] = q.s1; d[o + 10] = q.drag; d[o + 11] = q.grav;
    d[o + 12] = q.r; d[o + 13] = q.g; d[o + 14] = q.b; d[o + 15] = q.a; d[o + 16] = q.kind; d[o + 17] = q.rot; d[o + 18] = q.rotV; d[o + 19] = Math.random(); d[o + 20] = q.wind; d[o + 21] = q.turb; d[o + 22] = q.heat; d[o + 23] = q.fadeIn;
    d[o + 24] = q.r2; d[o + 25] = q.g2; d[o + 26] = q.b2; d[o + 27] = q.stretch; d[o + 28] = q.grow; d[o + 29] = q.floor; d[o + 30] = q.cool; d[o + 31] = q.hard;
    death[id] = b + q.life; this.dirty[(id / COLS) | 0] = 1; this.anyDirty = true; this.defaults(); return id;
  }
  // keep a long-lived particle glued to a moving point (head glows). The caller owns the id returned by emit().
  move(id, x, y, z, a) { const o = id * STRIDE, d = this.data; d[o] = x; d[o + 1] = y; d[o + 2] = z; if (a !== undefined) d[o + 15] = a; this.dirty[(id / COLS) | 0] = 1; this.anyDirty = true; }
  kill(id) { this.death[id] = 0; this.data[id * STRIDE + 7] = 0.0001; this.dirty[(id / COLS) | 0] = 1; this.anyDirty = true; }
  _upload() {
    if (!this.anyDirty) return; const props = this.renderer.properties.get(this.tex), gl = this.renderer.getContext(); this.anyDirty = false;
    if (!props.__webglTexture) { this.tex.needsUpdate = true; this.dirty.fill(0); return; }
    this.renderer.state.bindTexture(gl.TEXTURE_2D, props.__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const W = COLS * TEX; for (let r = 0; r < ROWS; r++) if (this.dirty[r]) { let e = r; while (e < ROWS && this.dirty[e]) this.dirty[e++] = 0; gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r, W, e - r, gl.RGBA, gl.FLOAT, this.data, r * W * 4); r = e; }
  }
  // refresh the live lists, back-to-front for smoke. Once per rendered frame.
  prepare(camera, heightPx) {
    this._upload(); const now = SHARED.uTime.value, d = this.data, death = this.death; this.uniforms.uPix.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, heightPx);
    for (let part = 1; part < 3; part++) { const mesh = part === 1 ? this.glow : this.heat, ids = mesh.userData.ids, a = ids.array, P = PART[part]; let n = 0; for (let i = P.from, e = P.from + P.n; i < e; i++) if (death[i] > now && d[i * STRIDE + 3] <= now) a[n++] = i; this._commit(mesh, ids, n, part); }
    const e = camera.matrixWorldInverse.elements, zx = -e[2], zy = -e[6], zz = -e[10], zw = -e[14], W = SHARED.uWind.value, wx = W.x * W.z, wz = W.y * W.z, keys = this.keys, list = this.list, count = this.count; let n = 0; count.fill(0);
    for (let i = 0, end = PART[0].n; i < end; i++) {
      if (death[i] <= now) continue; const o = i * STRIDE, t = now - d[o + 3]; if (t < 0) continue; const k = d[o + 10], ek = k > 1e-3 ? (1 - Math.exp(-k * t)) / k : t, w = d[o + 20] * (t - (1 - Math.exp(-1.1 * t)) / 1.1);
      const x = d[o] + d[o + 4] * ek + wx * w, y = d[o + 1] + d[o + 5] * ek + d[o + 11] * (k > 1e-3 ? (t - ek) / k : 0.5 * t * t), z = d[o + 2] + d[o + 6] * ek + wz * w, dist = x * zx + y * zy + z * zz + zw; if (dist < -20) continue;
      const q = dist <= 0 ? 1023 : 1023 - Math.min(1023, (Math.log2(1 + dist) * 110) | 0); keys[n] = q; list[n++] = i; count[q + 1]++;
    }
    for (let i = 1; i <= 1024; i++) count[i] += count[i - 1]; const ids = this.smoke.userData.ids, a = ids.array; for (let i = 0; i < n; i++) a[count[keys[i]]++] = list[i];
    this._commit(this.smoke, ids, n, 0);
  }
  _commit(mesh, ids, n, part) { this.live[part] = n; mesh.geometry.instanceCount = n; mesh.visible = n > 0 || this.first; if (n) { ids.clearUpdateRanges(); ids.addUpdateRange(0, n); ids.needsUpdate = true; } }
  clear() { this.death.fill(0); for (let i = 0; i < MAX; i++) this.data[i * STRIDE + 7] = 0.0001; this.dirty.fill(1); this.anyDirty = true; }
}
