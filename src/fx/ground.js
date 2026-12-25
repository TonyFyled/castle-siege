import * as THREE from 'three';
import { SHARED, withShared } from '@core/shared.js';
import { FXU, GLSL_FX, HEAD, PREMULT } from './common.js';
// Ground effects as depth-projected volumes: they hug the rendered terrain exactly, ignore walls and characters, and are relit from the scene
// colour underneath, so shadows survive. Scorch, craters, frost, cracks, oil, rune circles, shockwaves. ONE instanced draw.
export const G = { scorch: 0, crater: 1, frost: 2, crack: 3, oil: 4, summon: 10, meteor: 11, cast: 12, shock: 13, nova: 14 };
const DEC = 64, CAP = 96;
export class GroundFx {
  constructor() {
    const mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.a = mk(); this.b = mk(); this.c = mk(); this.end = new Float64Array(CAP); this.gen = new Uint32Array(CAP); this.first = true; this.curD = 0; this.curE = DEC;
    const g = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(2, 2, 2); g.index = box.index; g.setAttribute('position', box.attributes.position); g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.setAttribute('iC', this.c); g.instanceCount = 0;
    this.input = { value: null };
    const m = new THREE.ShaderMaterial({ uniforms: withShared({ ...FXU, tScene: this.input }), depthTest: false, side: THREE.BackSide, ...PREMULT, vertexShader: /* glsl */`${HEAD}
      attribute vec4 iA,iB,iC; varying vec3 vW; varying vec4 vA,vB,vC;
      void main(){ gl_Position=vec4(2.,2.,2.,1.); vW=vec3(0.); vA=iA; vB=iB; vC=iC; if(iA.w<=0.||uTime>=iB.y+iB.z||uTime<iB.y) return; vW=iA.xyz+position*vec3(iA.w*1.04,iA.w*.55+2.2,iA.w*1.04); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      fragmentShader: /* glsl */`precision highp float; ${HEAD}${GLSL_FX}
      uniform sampler2D tScene; varying vec3 vW; varying vec4 vA,vB,vC;
      float line(float d,float w,float aa){ return 1.-smoothstep(w,w+aa,abs(d)); }
      float segd(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,e=b-a; return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.)); }
      float ngon(vec2 p,float n,float r,float rot){ float a=atan(p.y,p.x)+rot,s=6.28318/n; return cos(floor(.5+a/s)*s-a)*length(p)-r; }
      float star(vec2 p,float n,float m,float r,float rot){ float d=1e3; for(int i=0;i<9;i++){ if(float(i)>=n) break; float a=rot+6.28318*float(i)/n,b=rot+6.28318*(float(i)+m)/n; d=min(d,segd(p,r*vec2(cos(a),sin(a)),r*vec2(cos(b),sin(b)))); } return d; }
      // one invented glyph per angular cell: three strokes between hashed grid points
      float glyphs(vec2 p,float r0,float r1,float n,float rot,float seed){ float r=length(p),a=atan(p.y,p.x)+rot; float c=a/6.28318*n,id=floor(c); vec2 q=vec2(fract(c)*1.7-.35,(r-r0)/(r1-r0)); id=mod(id,n)+seed*37.; float d=9.;
        for(int i=0;i<4;i++){ vec2 h=floor(hash22(vec2(id,float(i)))*vec2(3.,3.99))/vec2(2.,3.),k=floor(hash22(vec2(id+.5,float(i)+7.))*vec2(3.,3.99))/vec2(2.,3.); if(length(h-k)<.1) k=vec2(1.-h.x,h.y); d=min(d,segd(q,h*.8+.1,k*.8+.1)); } return q.x<-.05||q.x>1.05||q.y<-.1||q.y>1.1?1.:d*(r1-r0); }
      void main(){
        float z=sceneZ(); vec3 ray=vW-cameraPosition; vec3 fw=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); vec3 P=cameraPosition+ray*(z/dot(ray,fw));
        vec2 q=P.xz-vA.xz; float R=vA.w,r=length(q)/R; if(r>=1.) discard; float hh=terrainH(P.xz); float sl=abs(terrainH(P.xz+vec2(1.2,0.))-hh)+abs(terrainH(P.xz+vec2(0.,1.2))-hh); float on=1.-smoothstep(.35+sl*.6,.75+sl,abs(P.y-hh)); if(on<=0.) discard;
        float ty=vB.x,age=uTime-vB.y,u=age/vB.z,seed=vB.w; float px=z*uDepthP.x*.0+z*.0022/R; vec2 n2=q*.11+seed*vec2(7.3,3.1); vec4 n=texture2D(uNoiseTex,n2); vec4 nf=texture2D(uNoiseTex,n2*3.7);
        vec3 dst=texelFetch(tScene,ivec2(gl_FragCoord.xy),0).rgb; float irr=clamp(dot(dst,vec3(.3,.55,.15))/.085,.05,9.); vec3 col=vec3(0.),em=vec3(0.); float a=0.; float fade=1.-smoothstep(.72,1.,u);
        if(ty<.5){ float m=1.-smoothstep(.2,.92,r+(n.r-.5)*.42+(nf.b-.5)*.34); float ang=texture2D(uNoiseTex,vec2(atan(q.y,q.x)*.16+seed,r*.12)).g; m=max(m,(1.-smoothstep(.35,1.,r))*smoothstep(.45,.75,ang)*.65); a=m*.88*fade; col=dst*vec3(.10,.085,.075)+vec3(.012,.010,.008)*irr*nf.r;
          float cl=smoothstep(.52,.8,nf.r*.5+texture2D(uNoiseTex,q*.31+seed).b*.5); float ck=(1.-smoothstep(.0,.2,texture2D(uCellTex,q*.42+n.rb*.2+seed).g))*.6+smoothstep(.55,.9,nf.a*nf.b*1.6); em=fireRamp(.5*ck*cl*m*(.75+.25*sin(uTime*3.+nf.r*30.)))*exp(-age*.75)*.8; }
        else if(ty<1.5){ float w=r+(n.r-.5)*.34+(nf.b-.5)*.1; float rim=exp(-pow((w-.62)*6.5,2.)); vec2 gd=q/max(length(q),.01); float sll=w<.62? (w/.62)*1.15 : -(1.-smoothstep(.62,.95,w))*1.1; vec3 N=normalize(vec3(-gd.x*sll+(nf.r-.5)*.8,1.,-gd.y*sll+(nf.b-.5)*.8)); float sh=clamp(dot(N,uSunDir),0.,1.)/max(uSunDir.y,.18); float m=1.-smoothstep(.72,1.,w); vec3 dirt=vec3(.105,.074,.048)*irr*.62; col=mix(dirt,dst,.25)*mix(.55,clamp(sh,.25,1.9),.8)*(1.-.45*(1.-smoothstep(.0,.55,w)))*(.7+.6*nf.r); col+=dirt*rim*.25; a=m*.96*fade; }
        else if(ty<2.5||ty>13.5){ float front=ty>13.5? 1.-pow(1.-clamp(age/.55,0.,1.),3.) : smoothstep(0.,.35,age); float e=r+(n.r-.5)*.22*smoothstep(0.,.5,r)+(nf.r-.5)*.12+.07; float cov=1.-smoothstep(front*.98-.2,front*.98,e); cov*=1.-smoothstep(.9,1.,r); float melt=smoothstep(.62,1.,u); cov*=smoothstep(melt*1.15-.12,melt*1.15+.03,1.14-(texture2D(uNoiseTex,rot2(.7)*q*.27+seed).r*.5+n.b*.4)-r*.12);
          vec3 v1=voronoi(q*.62+seed*9.,0.,.95),v2=voronoi(q*2.1+seed*5.,0.,.9); float ed=1.-smoothstep(.0,.055,v1.y); float ed2=1.-smoothstep(.0,.09,v2.y); float feather=texture2D(uNoiseTex,vec2(dot(q,vec2(cos(v1.z*6.3),sin(v1.z*6.3)))*.9,v1.y*.6)).g;
          vec3 N=normalize(vec3((v1.z-.5)*.7+(v2.z-.5)*.45,1.,(fract(v1.z*7.)-.5)*.7+(fract(v2.z*5.)-.5)*.45)); float sp=pow(max(dot(reflect(normalize(ray),N),uSunDir),0.),42.); vec3 ice=mix(vec3(.30,.44,.58),vec3(.72,.84,.93),clamp(feather*.75+ed*.6+ed2*.25,0.,1.));
          float fr2=texture2D(uNoiseTex,rot2(1.1)*q*.9).g; ed*=.55+.45*n.b; a=cov*(.42+.46*clamp(feather*.7+ed*.5+fr2*.4,0.,1.)); col=ice*(.8+.35*fr2)*irr*.42*(.75+.5*max(dot(N,uSunDir),0.))+sp*uSunColor*1.1; float rimF=smoothstep(front-.2,front-.03,e)*(1.-smoothstep(front-.03,front+.02,e)); em=vec3(.16,.42,.72)*(ed*.45+ed2*.12)*cov*exp(-age*1.1)+vec3(.45,.85,1.25)*rimF*exp(-age*3.2)*1.3; }
        else if(ty<3.5){ vec2 w=q+(n.rb-.5)*1.1; float c1=texture2D(uCellTex,w*.052+seed).g,c2=texture2D(uCellTex,w*.052+seed+uSunDir.xz*.0035).g; float th=mix(.10,.012,smoothstep(.1,1.,r)); float ck=1.-smoothstep(th*.35,th,c1); float hi=(1.-smoothstep(th*.35,th,c2))*(1.-ck); float m=(1.-smoothstep(.55,1.,r+(n.b-.5)*.3)); a=clamp(ck*.92+hi*.25,0.,1.)*m*fade; col=ck>.05?dst*.12:dst*1.5; }
        else if(ty<4.5){ float grow=1.-pow(1.-clamp(age/1.1,0.,1.),2.); float e=r+(n.r-.5)*.5+(nf.r-.5)*.12; float m=1.-smoothstep(grow*.92-.09,grow*.92,e); vec3 N=normalize(vec3((nf.r-.5)*.12,1.,(nf.b-.5)*.12)); vec3 V=normalize(ray),Rf=reflect(V,N); float fr=.04+.96*pow(1.-max(dot(-V,N),0.),5.); float sp=pow(max(dot(Rf,uSunDir),0.),160.); a=m*.93*fade; float thin=smoothstep(.75,.98,e/max(grow*.92,.01)); col=dst*mix(vec3(.10,.065,.035),vec3(.42,.27,.13),thin)+vec3(.030,.013,.004)*irr*(.6+.8*nf.r)+mix(uFogColor,uAmbSky,clamp(Rf.y*1.6,0.,1.))*vec3(1.,.72,.45)*min(fr,.32)*.42+uSunColor*sp*2.2; }
        else if(ty<12.5){ // ------------------------------------------------ rune circles
          float draw=clamp(age/.7,0.,1.),out_=1.-smoothstep(.86,1.,u); vec2 p=q/R; float an=atan(p.y,p.x); float arms=abs(fract((an/6.28318+seed)*6.)-.5)*2.; float reveal=smoothstep(0.,.3,draw*1.5-arms*.5-(1.-r)*.45-(nf.r-.4)*.3); float d=1.,aa=px*1.1+.003,w=.002+px*.2; vec3 base=vC.rgb,hot=mix(base,vec3(dot(base,vec3(.4))),.04); float t=uTime;
          if(ty<10.5){ d=min(abs(r-.955),abs(r-.895)); d=min(d,abs(r-.62)); d=min(d,glyphs(p,.67,.85,18.,t*.10,seed)); d=min(d,star(p,7.,3.,.615,-t*.14)); d=min(d,abs(r-.235)); d=min(d,glyphs(p,.10,.20,5.,-t*.3,seed+.3)); d=min(d,abs(length(p-vec2(cos(floor(an/6.28318*7.+.5)*6.28318/7.-t*0.),sin(floor(an/6.28318*7.+.5)*6.28318/7.))*.775)-.085)+.004); }
          else if(ty<11.5){ d=min(abs(r-.96)-.004,abs(r-.80)); d=min(d,glyphs(p,.825,.935,24.,-t*.16,seed)); d=min(d,abs(ngon(p,3.,.39,t*.12))); d=min(d,abs(ngon(p,3.,.39,t*.12+3.14159))); d=min(d,abs(r-.30)); float sp=abs(fract((an+t*.12)/6.28318*12.)-.5)/12.*6.28318*r; if(r>.30&&r<.42) d=min(d,sp); d=min(d,max(abs(r-.785),0.)); }
          else { d=min(abs(r-.95),abs(r-.70)); d=min(d,glyphs(p,.745,.905,14.,t*.22,seed)); d=min(d,abs(ngon(p,4.,.49,-t*.2))); d=min(d,abs(ngon(p,4.,.49,-t*.2+.7854))); d=min(d,abs(r-.22)); }
          float er=smoothstep(.30,.62,nf.r*.55+n.b*.45+reveal*.35-(1.-out_)*.7); float ln=(1.-smoothstep(w,w+aa,d))*er; float gl=exp(-max(d,0.)*30.)*.26; float pulse=.72+.55*pow(.5+.5*sin(r*13.-t*5.2),6.); float fill=(1.-smoothstep(.2,1.,r))*.05*(.6+nf.b);
          float k=reveal*out_; em=(hot*ln*1.2*pulse+base*(gl+fill)*pulse)*k*(1.+1.6*exp(-pow((age-.55)*5.,2.))); a=clamp(ln*.55+(1.-smoothstep(.75,1.,r))*.22,0.,1.)*k; col=dst*.35; }
        else { float e=1.-pow(1.-u,2.6); float w=mix(.10,.26,u); float d=(r-e*.9+(n.r-.5)*.09)/w; float rays=texture2D(uNoiseTex,vec2(atan(q.y,q.x)*.955+seed,r*.35-u*.5)).r; float ring=exp(-d*d*4.)*(d>0.?1.-smoothstep(0.,.7,d):1.)*(.35+rays)*(1.-smoothstep(.88,1.,r)); float wake=smoothstep(-2.6,0.,d)*step(d,0.)*.32; float k=pow(1.-u,1.6); em=vC.rgb*(ring*.5+wake*rays*.5)*k; a=ring*k*.5; col=mix(dst,vec3(.24,.19,.14)*irr*.6,.5); }
        a*=on; em*=on*(1.-atmosphereAmount(P)); gl_FragColor=vec4(col*a+em,a); }` });
    m.name = 'fx-ground'; m.toneMapped = false; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false;
  }
  add(type, x, y, z, radius, duration, color, delay = 0) {
    const emis = type >= 10 && type !== 14, lo = emis ? DEC : 0, hi = emis ? CAP : DEC, now = SHARED.uTime.value; let c = emis ? this.curE : this.curD, id = -1, best = 1e18; for (let i = lo; i < hi; i++) { const s = lo + ((c - lo + i - lo) % (hi - lo)); if (this.end[s] <= now) { id = s; break; } if (this.end[s] < best) { best = this.end[s]; id = s; } }
    if (emis) this.curE = id + 1 >= hi ? lo : id + 1; else this.curD = id + 1 >= hi ? lo : id + 1;
    const o = id * 4, A = this.a.array, B = this.b.array, C = this.c.array; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = radius; B[o] = type; B[o + 1] = now + delay; B[o + 2] = duration; B[o + 3] = Math.random(); if (color) { C[o] = color.r; C[o + 1] = color.g; C[o + 2] = color.b; } this.end[id] = now + delay + duration; this.gen[id]++; this._flush(); return id;
  }
  stop(id, gen, t = 0.6) { if (this.gen[id] !== gen) return; const now = SHARED.uTime.value, o = id * 4, B = this.b.array, el = now - B[o + 1]; if (this.end[id] - now <= t) return; B[o + 2] = Math.max(el + t, el / 0.86 + 0.05); this.end[id] = B[o + 1] + B[o + 2]; this._flush(); }
  move(id, gen, p) { if (this.gen[id] !== gen) return; const o = id * 4, A = this.a.array; A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; this.a.needsUpdate = true; }
  _flush() { this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; }
  update() { const now = SHARED.uTime.value; let h = 0; for (let i = CAP - 1; i >= 0; i--) if (this.end[i] > now) { h = i + 1; break; } this.mesh.geometry.instanceCount = h; this.mesh.visible = h > 0 || this.first; }
  clear() { this.end.fill(0); this.a.array.fill(0); this._flush(); this.update(); }
}
