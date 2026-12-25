import * as THREE from 'three';
import { bakeTexture } from '@core/bake.js';
// ============================================================================
// DAMAGE LAYER — cracks, spalling, soot and dust for every structure in the game.
// One float texture holds a row per structure: [state][aux][8 impact points][4 scorch points]. Geometry selects its row with attribute aRow
// (per vertex on walls/keep/gate, per instance on towers), so all structures share a few shader programs and zero per-object uniforms.
// Row 0 is always pristine.
// ============================================================================
export const HITS = 8, BURNS = 4, ROW_W = 2 + HITS + BURNS;
export class DamageMap {
  constructor(renderer, rows = 128) {
    this.rows = rows; this.data = new Float32Array(ROW_W * rows * 4); this.used = new Uint8Array(rows); this.used[0] = 1; this.hitAt = new Uint8Array(rows); this.burnAt = new Uint8Array(rows); this.dirty = false;
    this.tex = new THREE.DataTexture(this.data, ROW_W, rows, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.crack = bakeTexture(renderer, { size: 1024, name: 'cracks', glsl: /* glsl */`
      // R distance to the big fissure network, G order in which fissures open, B hairline network, A spall mask
      vec4 bake(vec2 uv){
        vec2 w=vec2(pfbm(uv*6.,6.,5),pfbm(uv*6.+.5,6.,5))-.5, w2=vec2(pfbm(uv*32.,32.,3),pfbm(uv*32.+.5,32.,3))-.5;
        float a=voronoi(uv*4.+w*1.15+w2*.16,4.,.98).y, b=voronoi(uv*13.+w*2.+w2*.4,13.,.95).y;
        float rank=smoothstep(.28,.72,pfbm(uv*5.+.3,5.,3)); float sp=pfbm(uv*7.+.7,7.,6);
        return vec4(sat(a/.3),rank,sat(b/.3),smoothstep(.2,.8,sp)); }` });
    this.uniforms = { uDmgTex: { value: this.tex }, uCrackTex: { value: this.crack } };
  }
  alloc() { for (let i = 1; i < this.rows; i++) if (!this.used[i]) { this.used[i] = 1; this.clear(i); return i; } return 0; }
  free(i) { if (i > 0) { this.used[i] = 0; this.clear(i); } }
  clear(i) { this.data.fill(0, i * ROW_W * 4, (i + 1) * ROW_W * 4); this.hitAt[i] = this.burnAt[i] = 0; this.dirty = true; }
  set(i, damage, soot = 0, heat = 0, flash = 0) { if (!i) return; const o = i * ROW_W * 4, d = this.data; if (d[o] === damage && d[o + 1] === soot && d[o + 2] === heat && d[o + 3] === flash) return; d[o] = damage; d[o + 1] = soot; d[o + 2] = heat; d[o + 3] = flash; this.dirty = true; }
  // Nearby repeat hits widen the existing wound instead of burning a new slot
  _spot(i, base, n, cursor, x, y, z, r, max) {
    const d = this.data, o = (i * ROW_W + base) * 4; let slot = -1;
    for (let k = 0; k < n; k++) { const q = o + k * 4; if (d[q + 3] > 0 && Math.hypot(d[q] - x, d[q + 1] - y, d[q + 2] - z) < d[q + 3] * 0.55) { slot = k; break; } }
    if (slot >= 0) { const q = o + slot * 4; d[q] += (x - d[q]) * 0.25; d[q + 1] += (y - d[q + 1]) * 0.25; d[q + 2] += (z - d[q + 2]) * 0.25; d[q + 3] = Math.min(max, Math.max(d[q + 3] + r * 0.12, r)); }
    else { slot = cursor[i] % n; cursor[i]++; const q = o + slot * 4; d[q] = x; d[q + 1] = y; d[q + 2] = z; d[q + 3] = r; }
    this.dirty = true;
  }
  addHit(i, x, y, z, r) { if (i) this._spot(i, 2, HITS, this.hitAt, x, y, z, r, 5.5); }
  addBurn(i, x, y, z, r) { if (i) this._spot(i, 2 + HITS, BURNS, this.burnAt, x, y, z, r, 4.5); }
  // wounds shrink while masons work; k = fraction kept
  shrink(i, k) { const d = this.data, o = (i * ROW_W + 2) * 4; for (let q = o + 3; q < o + (HITS + BURNS) * 4; q += 4) { d[q] *= k; if (d[q] < 0.12) d[q] = 0; } this.dirty = true; }
  commit() { if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; } }

  // surface layer. kind 'stone' | 'wood' | 'iron'. rowFromRig: the vertex row varying is already written by another layer
  layer(kind = 'stone', { rowFromRig = false, scale = 0.24, flat = false } = {}) {
    return {
      uniforms: this.uniforms,
      varyings: `${rowFromRig ? '' : 'varying float vRow; varying vec4 vDmg;'} `,
      vertexPars: rowFromRig ? '' : 'attribute float aRow; uniform highp sampler2D uDmgTex;',
      vertexMain: rowFromRig ? '' : 'vRow=aRow; vDmg=texelFetch(uDmgTex,ivec2(0,int(aRow+.5)),0);',
      fragmentPars: `uniform highp sampler2D uDmgTex; uniform sampler2D uCrackTex;\n${kind === 'stone' ? STONE_PARS : ''}`,
      fragment: `if(vDmg.x+vDmg.y>.004){ ${COMMON} ${kind === 'stone' ? STONE : kind === 'wood' ? WOOD : IRON} }`.replace(/@SCALE@/g, scale.toFixed(3)).replace('@TX@', rowFromRig && !flat ? 'normalize(vec3(h.z,0.,-h.x)+vec3(1e-4,0.,0.))' : '(abs(h.x)>8.?vec3(0.,0.,1.):vec3(1.,0.,0.))'),
    };
  }
}
// local damage field: overall state + distance to recorded impacts
const COMMON = /* glsl */`
  int row=int(vRow+.5); vec3 op=s.O; vec4 nz=texture2D(uNoiseTex,(abs(s.ON.y)>.7?op.xz:abs(s.ON.x)>.7?op.zy:op.xy)*.21);
  float loc=0.,soot=vDmg.y*smoothstep(.35,.75,nz.r*.7+nz.b*.4);
  for(int i=0;i<${HITS};i++){ vec4 h=texelFetch(uDmgTex,ivec2(2+i,row),0); if(h.w>0.){ float q=distance(op,h.xyz)/h.w; loc=max(loc,1.-smoothstep(.12,1.,q+(nz.b-.5)*.55)); } }
  for(int i=0;i<${BURNS};i++){ vec4 h=texelFetch(uDmgTex,ivec2(${2 + HITS}+i,row),0); if(h.w>0.){ vec3 dd=op-h.xyz; dd.y*=dd.y>0.?.55:1.2; float q=length(dd)/h.w; soot=max(soot,1.-smoothstep(.15,1.,q+(nz.r-.5)*.8)); } }
  float D=clamp(vDmg.x*(.98-.26*vDmg.x)+loc*(.34+.5*vDmg.x),0.,1.25);
`;
const STONE_PARS = /* glsl */`
  // small irregular stones bedded in mortar: what the inside of a medieval wall looks like
  vec3 rubbleCore(vec3 p,vec3 w,out float gap){ vec4 c=triTex(uCellTex,p*.46+3.1,w),n=triTex(uNoiseTex,p*.9,w); gap=1.-smoothstep(.03,.17,c.g); vec3 st=mix(vec3(.17,.145,.112),vec3(.335,.30,.24),c.b)*(.70+.5*n.b); return mix(st,vec3(.215,.185,.14)*(.7+.5*n.r),gap*.8); }
  float cover(float d,float w,float px){ return clamp((w-d)/px+.5,0.,1.)*min(1.,2.*w/px); }
`;
// main fissures radiate from the recorded impacts; thin ones branch off them along the baked network; hairlines are rare
const STONE = /* glsl */`
  vec3 w=triWeights(s.ON,8.); float px=max(length(fwidth(op))*.6,.0006); vec4 c=triTex(uCrackTex,(op+vec3(vRow*3.17,vRow*1.31,vRow*2.23))*@SCALE@,w); float dmgK=vDmg.x;
  vec3 pw=op+vRow*2.7; vec4 l1=triTex(uNoiseTex,pw*.085,w), l2=triTex(uNoiseTex,pw*.34+.3,w); float warp=(l1.r-.5)*1.7+(l1.b-.5)*.9+(l2.r-.5)*.42+(l2.b-.5)*.16; bool core=vSt.x>2.5;
  float mainD=9.,ck=0.,tone=0.,lip=0.,spall=0.,streak=0.;
  if(!core) for(int i=0;i<${HITS};i++){ vec4 h=texelFetch(uDmgTex,ivec2(2+i,row),0); if(h.w<=0.) continue; vec3 dv=op-h.xyz; float len=h.w*1.25+.9; if(dot(dv,dv)>len*len*2.2) continue;
    vec3 tx=@TX@; vec2 q=vec2(dot(dv,tx),abs(s.ON.y)>.8?dv.z:dv.y); float sd=fract(sin(dot(h.xyz,vec3(12.9,78.2,37.7)))*4371.5), rq=length(dv)/h.w, near=1.-smoothstep(.05,.36,rq+(l2.b-.5)*.5+(c.a-.5)*.25); spall=max(spall,near*smoothstep(.12,.45,dmgK+.12*h.w));
    if(q.y<0.) streak=max(streak,(1.-smoothstep(.25,1.,abs(q.x)/(h.w*.42)))*(1.-smoothstep(0.,h.w*1.7,-q.y))*smoothstep(.42,.72,texture2D(uNoiseTex,vec2(q.x*.55+sd*7.,op.y*.035)).b));
    int rays=2+int(clamp(dmgK*3.2,0.,2.)); for(int k=0;k<4;k++){ if(k>=rays) break; float fk=float(k),ang=sd*6.283+fk*1.9+sin(sd*40.+fk*2.7)*.55; vec2 d=vec2(cos(ang),sin(ang)); float al=dot(q,d),ln=len*(.62+.38*fract(sd*13.+fk*.37)); if(al<0.||al>ln) continue;
      float pr=dot(q,vec2(-d.y,d.x))+warp*smoothstep(.0,1.1,al)*(.35+.4*al/ln), tp=1.-al/ln, wd=mix(.017,.036,clamp(h.w*.3*(.4+dmgK),0.,1.))*pow(tp,.55)*(.65+.7*l2.g), ad=abs(pr); mainD=min(mainD,ad+(1.-tp)*.25); float cv=cover(ad,wd,px); float up=sign(pr*d.x+1e-5); if(cv>ck){ ck=cv; tone=clamp(up*pr/wd*sign(pr)*.5+.5,0.,1.); } float ed=cover(ad,wd+.022,px)*(1.-cv); lip+=ed*up*tp; } }
  // secondary cracks: one centimetre, only close to a main fissure (or where the whole structure is failing)
  float zone=(1.-smoothstep(.10,.85,mainD))*.9+smoothstep(.45,1.,dmgK)*.5; float sec=cover(c.r*.31,.0055+.005*dmgK,px)*smoothstep(c.g*.9+.02,c.g*.9+.16,zone); float hair=cover(c.b*.096,.0028,px)*smoothstep(.62,.9,zone*(.35+c.a))*.55; if(core) sec=hair=0.;
  // a few long structural cracks even without a recorded impact
  float gen=core?0.:cover(c.r*.31,.012+.016*dmgK,px)*smoothstep(c.g+.22,c.g+.34,dmgK*.78);
  ck=max(ck,gen); float thin=max(sec,hair)*(1.-ck);
  // dressed face knocked off: pale raw stone with chip facets, rubble core in the deepest part
  float gap=0.; vec3 rc=vec3(0.); float cm=0.; if(core||spall>.01){ rc=rubbleCore(op,w,gap); cm=core?1.:smoothstep(.45,.62,spall*(.55+.6*dmgK)+(l2.r-.5)*.3); } float sp=smoothstep(.08,.36,spall); vec4 fc=triTex(uCellTex,op*.75+1.7,w); vec3 raw=vec3(.375,.33,.26)*(.74+.42*fc.b)*(.85+.3*l2.b);
  s.albedo=mix(s.albedo,mix(raw,rc,cm),max(sp,core?1.:0.)); s.roughness=mix(s.roughness,.96,max(sp,cm)); s.ao=mix(s.ao,1.-.38*gap*cm,max(sp,cm));
  // crushed-mortar dust: halo round the wound, streaks running down from it, a film along the cracks
  float dust=clamp(loc*.42+streak*.62*smoothstep(.05,.3,dmgK+.1)+(1.-smoothstep(.0,.16,mainD))*.22,0.,1.)*(.45+.75*l2.b)*(1.-sp*.7); s.albedo=mix(s.albedo,vec3(.475,.435,.365),dust*.55); s.roughness=mix(s.roughness,.98,dust*.6);
  vec3 dark=mix(vec3(.040,.032,.025),vec3(.105,.085,.064),tone*.8+.2*l2.b); s.albedo=mix(s.albedo,dark,ck*.93); s.ao*=1.-.55*ck; s.albedo=mix(s.albedo,s.albedo*.36+vec3(.012,.010,.008),thin*.85); s.albedo*=1.-.26*clamp(lip,0.,1.); s.albedo=mix(s.albedo,vec3(.50,.455,.375),clamp(-lip,0.,1.)*.42);
  float nf=1.-smoothstep(14.,55.,s.dist); float fa=fc.b*37.; vec3 tilt=vec3(cos(fa),sin(fa*1.7),sin(fa)); s.normal=normalize(s.normal+(tilt-s.normal*dot(tilt,s.normal))*sp*.34*(1.-cm*.5)*nf); float hgt=-(1.-smoothstep(.0,.07,mainD))*.010; s.normal=perturbNormal(s.normal,s.P,hgt*nf);
  s.albedo*=mix(1.,.16,clamp(soot,0.,1.)*(.6+.4*nz.b)); s.roughness=mix(s.roughness,.98,soot);
`;
const WOOD = /* glsl */`
  vec3 w=triWeights(s.ON,8.); vec4 c=triTex(uCrackTex,(op*vec3(1.,.22,1.)+vRow*2.3)*.62,w); float vis=smoothstep(c.g*.8,c.g*.8+.25,D);
  float ck=vis*(1.-smoothstep(.03,.04+.24*D*D,c.b)); float gr=texture2D(uNoiseTex,vec2((op.x+op.z)*1.9,op.y*.12)).b; float splin=smoothstep(.0,.22,loc*.75+D*.25-.52+(gr-.5)*.9)*smoothstep(.15,.4,D);
  s.albedo=mix(s.albedo,vec3(.215,.145,.082)*(.45+1.1*gr),splin*.62); s.albedo*=1.-.93*ck; s.ao*=1.-.6*ck; s.normal=perturbNormal(s.normal,s.P,(-ck*.035-splin*.03*gr)*(1.-smoothstep(50.,120.,s.dist)));
  float ch=clamp(soot,0.,1.); vec3 al=vec3(.018,.016,.015)*(.6+1.4*c.b); s.albedo=mix(s.albedo,al,ch*.93); s.roughness=mix(s.roughness,.8,ch);
  s.emissive+=vec3(1.6,.32,.03)*vDmg.z*ch*pow(1.-c.b,5.)*(.6+.4*sin(uTime*3.+nz.r*30.));
`;
const IRON = /* glsl */`
  float ch=clamp(max(soot,D*.5),0.,1.); s.albedo=mix(s.albedo,vec3(.16,.07,.035)*(.5+nz.b),ch*.55*nz.r); s.roughness=mix(s.roughness,.85,ch*.6); s.metalness*=1.-ch*.45;
`;
