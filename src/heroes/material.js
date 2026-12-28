import * as THREE from 'three';
import { createArmorMaterial } from '@enemies/armor.js';
// ============================================================================
// HERO MATERIAL — the armour material of all characters plus a layer only heroes wear. Patterns (GeoBuilder `chunk`):
//   20 steel with gold scrollwork        21 cloth with an embroidered hem (uv.y -> 1) and side borders (uv.x -> 0/1)
//   22 dragon scales                     23 polished silver                     24 star cloth
//   25 blade with glowing runes along z  26 face (lips, stubble, scars, age)    27 eye (uv.y 1 = pupil)
//   28 cape: flutters, embroidered edge  29 glowing glyph band at uv.y .3-.7    30 cut crystal (vertex colour glows)
//   31 tooled leather                    32 sun device drawn in uv 0..1         33 plain cape (flutters, no embroidery)
// Uniforms per hero: glow colour of the equipped weapon, charge (ultimate ready), a soft studio light for the hero page and films.
// ============================================================================
const PARS = /* glsl */`
uniform vec3 uHGlow; uniform float uHGlowK; uniform vec3 uHAura; uniform float uHCharge; uniform vec3 uHTrim; uniform vec4 uHFace; uniform vec3 uHLip; uniform vec4 uHStage; uniform vec3 uHKey; uniform float uHHeal;
float hSeg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
// scrolls: one spiral per cell, mirrored at random, joined by tendrils
float hScroll(vec2 p){ vec2 c=floor(p), f=fract(p)-.5; float h=hash21(c+3.1); if(h>.5) f.x=-f.x; if(fract(h*7.)>.5) f.y=-f.y; float r=length(f), a=atan(f.y,f.x)/6.2831853; float s=abs(fract(a+r*2.6)-.5)/2.6; s=mix(s,.2,smoothstep(.36,.46,r)+smoothstep(.07,.03,r)); float t=min(abs(f.x+.32*sin(f.y*3.1416)),abs(f.y-.30*sin(f.x*3.1416+1.6))); return min(s,mix(.2,t,smoothstep(.30,.40,r))); }
float hGlyph(vec2 f, float r){ float d=hSeg(f,vec2(0.,-.36),vec2(0.,.36)); float a=fract(r*3.7),b=fract(r*9.1),c=fract(r*17.3); d=min(d,hSeg(f,vec2(0.,mix(.36,.05,a)),vec2(.22*(b>.5?1.:-1.),mix(.12,.34,c)))); d=min(d,hSeg(f,vec2(0.,mix(-.30,.10,b)),vec2(.22*(c>.5?1.:-1.),mix(-.34,-.05,a)))); if(a>.55) d=min(d,abs(length(f-vec2(0.,.08))-.13)); return d; }
`;
const VERT = /* glsl */`
  if((aChunk>27.5&&aChunk<28.5)||(aChunk>32.5&&aChunk<33.5)){ float k=uv.y*uv.y, t=uTime*2.1+uv.x*5.; float a=sin(t-uv.y*6.)*.6+sin(t*1.63+uv.x*8.-uv.y*4.)*.4;
    transformed+=(vec3(uWind.x,0.,uWind.y)*(.35+.65*a)+vec3(0.,.16*a,0.))*(k*.075*uWind.z); }`;
const FRAG = /* glsl */`
  int m=int(vMat+.5); float pat=floor(vArm.x+.5); vec3 O=s.O; vec2 uv=vArm.yz; float nv=max(dot(s.normal,s.V),0.), px=max(length(dFdx(O)),length(dFdy(O))), near=1.-smoothstep(7.,26.,s.dist); vec3 w=abs(s.ON); vec2 q=w.z>w.x?O.xy:O.zy; if(w.y>max(w.x,w.z)) q=O.xz;
  if(pat==20.){                                                // chased scrollwork, gilded
    float d=hScroll(q*17.), aa=px*17.; float g=smoothstep(.055+aa,.030-aa*.3,d)*(1.-smoothstep(.012,.05,px*3.)); float edge=smoothstep(.10,.055,d)*(1.-g)*near;
    s.albedo=mix(s.albedo*(1.-.35*edge),uHTrim*mix(.75,1.15,vOcc.y),g*.92); s.roughness=mix(s.roughness,.30,g); s.normal=perturbNormal(s.normal,s.P,(g*.0012-edge*.0008)*near);
  } else if(pat==23.){ s.roughness=mix(s.roughness,.20,.72)+.05*vOcc.x; s.albedo=mix(s.albedo,s.albedo*1.12+.03,.6);
  } else if(pat==22.){                                         // overlapping scales
    vec2 p=q*vec2(30.,34.); float d1=1.; vec3 col=s.albedo; float hh=0.; for(int k=0;k<2;k++){ vec2 g=p+vec2(k==1?.5:0.,k==1?.5:0.); vec2 c=floor(g), f=fract(g)-vec2(.5,.62); float r=length(f*vec2(1.05,.9)); float in1=smoothstep(.56,.50,r)*smoothstep(.55,-.35,f.y); float v=hash21(c+float(k)*17.); float h=(.55-r)+(f.y<0.?.12:0.); if(in1>.3&&h>hh){ hh=h; col=s.albedo*mix(.55,1.35,v)*mix(.55,1.3,smoothstep(.55,.1,r)); d1=r; } }
    float vis=1.-smoothstep(.004,.016,px); s.albedo=mix(s.albedo,mix(s.albedo*.28,col,smoothstep(.0,.08,hh)),vis); s.normal=perturbNormal(s.normal,s.P,hh*.010*vis); s.roughness=mix(.55,.34,smoothstep(.1,.5,hh)); s.metalness=max(s.metalness,.35); s.emissive+=uHGlow*uHGlowK*.10*smoothstep(.06,.0,hh)*vis*(.6+.4*sin(uTime*1.7+O.y*9.));
  } else if(pat==21.||pat==28.){                               // embroidered borders
    float sx=min(uv.x,1.-uv.x), hem=1.-uv.y; float bd=min(hem*1.0,sx*2.2+(pat==21.?.9:0.)); float aa=fwidth(bd)+1e-4; float line=smoothstep(aa,-aa,abs(bd-.022)-.005)+smoothstep(aa,-aa,abs(bd-.102)-.004); vec2 e=hem<sx*2.2?vec2(uv.x*46.,(bd-.022)/.08):vec2(uv.y*34.,(bd-.022)/.08);
    float inb=step(.028,bd)*step(bd,.097); vec2 cell=vec2(floor(e.x),0.), f=vec2(fract(e.x)-.5,e.y-.5); float fw=fwidth(e.x); float leaf=smoothstep(.10+fw,.04-fw*.3,abs(length(f*vec2(1.2,1.25))-.30))+smoothstep(.09+fw,.03,length(f)); leaf*=1.-smoothstep(.5,1.3,fw); float g=sat(line+leaf*inb);
    s.albedo=mix(s.albedo,s.albedo*.55,inb*.6); float th=.75+.25*sin(q.x*900.+q.y*500.)*near; s.albedo=mix(s.albedo,uHTrim*.85*th,g*.9); s.metalness=mix(s.metalness,.55,g); s.roughness=mix(s.roughness,.42,g);
  } else if(pat==24.){ vec2 p=q*26.; vec2 c=floor(p), f=fract(p)-.5; float h=hash21(c); f+=(vec2(hash21(c+7.),hash21(c+13.))-.5)*.6; float r=length(f), st=smoothstep(.13,.0,r)*step(.62,h)+smoothstep(.02,.0,abs(f.x*f.y))*smoothstep(.34,.0,r)*step(.86,h); st*=1.-smoothstep(.006,.022,px); s.albedo*=mix(.8,1.25,vnoise(q*7.)); s.emissive+=mix(vec3(.55,.7,1.),uHGlow,.5)*st*(.55+.45*sin(uTime*2.+h*40.))*1.3;
  } else if(pat==25.){                                         // runes let into the fuller
    float z=O.z, y=(O.y-.815); vec2 p=vec2(z*17.,y*42.); vec2 c=floor(p); float r=hash21(vec2(c.x,5.)); vec2 f=vec2(y*30.,fract(p.x)-.5); float d=hGlyph(f.yx.yx,r); float g=smoothstep(.075,.02,d)*step(abs(y),.030)*step(.12,z)*step(abs(O.x+O.x*0.),9.); float flow=.55+.45*sin(z*9.-uTime*3.2);
    s.albedo=mix(s.albedo,s.albedo*.35,smoothstep(.13,.05,d)*step(abs(y),.03)*step(.12,z)); s.emissive+=uHGlow*uHGlowK*g*(1.8+2.4*flow+3.*uHCharge);
  } else if(pat==26.){                                         // --- face, painted in rest space
    float ax=abs(O.x), y=O.y, fr=smoothstep(.02,.06,O.z); vec3 c=s.albedo; float n1=vnoise(O*170.), n2=vnoise(O*46.);
    c=mix(c,c*vec3(1.22,.80,.74),(.50*exp(-pow((ax-.048)/.017,2.)-pow((y-1.664)/.014,2.))+.55*exp(-pow(ax/.013,2.)-pow((y-1.652)/.012,2.)))*fr*.75);   // blood under cheeks and nose
    c=mix(c,c*vec3(.66,.58,.60),exp(-pow((ax-.031)/.019,2.)-pow((y-1.688)/.012,2.))*fr*.62);                                           // shadowed sockets
    float lipw=.0225*(1.-smoothstep(.0,.0085,abs(y-1.6225))*.85); float lip=smoothstep(.0035,-.002,ax-lipw)*step(abs(y-1.6225),.0088)*fr; c=mix(c,uHLip*mix(.8,1.1,n1),lip*.85); s.roughness=mix(s.roughness,.36,lip*.7);
    float cr=smoothstep(.0014,.0010,abs(y-1.6225))*smoothstep(.0265,.0225,ax)*fr; vec3 inside=mix(vec3(.035,.010,.010),vec3(.62,.56,.46),smoothstep(1.62275,1.62295,y)*smoothstep(.019,.017,ax)); c=mix(c,inside,cr);
    float beardZone=smoothstep(1.645,1.632,y-ax*.45)*smoothstep(1.545,1.56,y)*(1.-lip)*fr; beardZone=max(beardZone,exp(-pow((y-1.636)/.0045,2.))*smoothstep(.030,.024,ax)*fr); c=mix(c,vec3(.075,.060,.052),beardZone*uHFace.x*(.55+.45*n1));
    float wr=smoothstep(.78,.98,sin(y*640.+n2*3.+ax*22.))*smoothstep(1.716,1.726,y)*smoothstep(1.785,1.765,y)*smoothstep(.055,.03,ax); wr+=smoothstep(.72,.98,sin((y-1.692+(ax-.05)*.0)*900.+n2*2.))*smoothstep(.049,.054,ax)*smoothstep(.070,.058,ax)*exp(-pow((y-1.692)/.013,2.)); c*=1.-.30*wr*uHFace.z*fr; s.normal=perturbNormal(s.normal,s.P,-wr*.0011*uHFace.z*near);
    if(uHFace.y>.5){ float d=min(hSeg(vec2(O.x,y),vec2(.0445,1.727),vec2(.0385,1.700)),hSeg(vec2(O.x,y),vec2(.0405,1.678),vec2(.0545,1.640)))+(vnoise(O*300.)-.5)*.0014; float d2=hSeg(vec2(O.x,y),vec2(-.012,1.640),vec2(-.021,1.612))+(vnoise(O*260.)-.5)*.001; d=min(d,d2+.0006); float sc=smoothstep(.0030,.0012,d)*fr; c=mix(c,vec3(.46,.25,.20),sc*.8); c=mix(c,c*vec3(.8,.62,.58),smoothstep(.0065,.003,d)*(1.-sc)*fr*.6); s.normal=perturbNormal(s.normal,s.P,(smoothstep(.003,.0,d)*.0012-smoothstep(.0055,.003,d)*.0005)*fr); }
    if(uHFace.w>.5){ float e=length((vec2(ax-.0325,y-1.6915))*vec2(.62,1.)); c=mix(c,vec3(.10,.035,.12),smoothstep(.0145,.0085,e)*.60*fr); float gl=smoothstep(.0016,.0008,hSeg(vec2(ax,y),vec2(.0,1.728),vec2(.0,1.744)))+smoothstep(.0014,.0007,abs(length(vec2(ax,y-1.736))-.0125))*step(1.736,y); s.emissive+=uHAura*gl*fr*(1.2+.8*sin(uTime*2.4)); }
    c*=mix(.93,1.05,n1); s.albedo=c; s.roughness=min(s.roughness,.56);
    s.emissive+=c*uSunColor*vec3(.12,.035,.02)*pow(1.-nv,2.)*.6;                                                                       // light through the skin
  } else if(pat==27.){                                         // --- eye
    float r=(1.-uv.y); vec3 c=vec3(.66,.62,.58)*(1.-.35*smoothstep(.25,.6,r)); float a=atan(O.y-1.692,O.x-sign(O.x)*.0318); float ir=smoothstep(.205,.190,r); vec3 col=vCol*(.55+.9*pow(vnoise(vec2(a*7.,r*22.)),1.2)); col=mix(col,vCol*2.,smoothstep(.12,.17,r)*smoothstep(.2,.17,r)*.5); c=mix(c,col*1.25,ir); c=mix(c,vec3(.01),smoothstep(.20,.188,r)*smoothstep(.172,.19,r)*.8); c=mix(c,vec3(.004),smoothstep(.088,.076,r));
    s.albedo=c; s.roughness=.07; s.metalness=0.; s.normal=s.Ng; s.ao=.75; vec3 H=normalize(s.V+normalize(vec3(uSunDir.x,.75,uSunDir.z))); s.emissive=(uAmbSky*.5+uSunColor*.35+.12)*pow(max(dot(s.Ng,H),0.),220.)*2.2+uHAura*uHCharge*ir*1.6;
  } else if(pat==29.){ float v=(uv.y-.3)/.4; vec2 p=vec2(uv.x*26.,v); float r=hash21(vec2(floor(p.x),2.)); vec2 f=vec2(fract(p.x)-.5,v-.5); float d=hGlyph(f,r); float b=step(0.,v)*step(v,1.); float g=smoothstep(.085,.03,d)*b*(1.-smoothstep(.4,1.2,fwidth(p.x))); s.albedo=mix(s.albedo,s.albedo*.5,b*.4); s.emissive+=uHGlow*uHGlowK*g*(1.4+.9*sin(uTime*2.2-uv.x*30.)); float e=smoothstep(.04,.02,min(abs(v),abs(v-1.))); s.albedo=mix(s.albedo,uHTrim*.8,e); s.metalness=mix(s.metalness,.6,e);
  } else if(pat==30.){ float f=pow(1.-nv,2.2); float vein=vnoise(O*38.+vec3(0.,uTime*.35,0.)); s.albedo=vCol*.30; s.roughness=.08; s.metalness=.1; s.emissive=vCol*(.55+2.6*f+1.5*vein*vein+1.6*uHCharge)*(.86+.14*sin(uTime*2.6+O.y*20.));
  } else if(pat==31.){ float d=hScroll(q*11.), g=smoothstep(.07,.035,d)*(1.-smoothstep(.004,.014,px)); s.albedo*=mix(1.,.48,g); s.normal=perturbNormal(s.normal,s.P,-g*.0012*near);
  } else if(pat==32.){ vec2 p=(uv-.5)*2.; float r=length(p), a=atan(p.y,p.x); float ray=abs(fract(a/6.2831853*12.)-.5)*2.; float aa=fwidth(r)*1.5; float sun=smoothstep(aa,-aa,r-.30)+smoothstep(aa,-aa,r-mix(.44,.86,pow(1.-ray,1.25)))*smoothstep(-aa,aa,r-.36); if(sun<.5) discard; sun=sat(sun); float face=smoothstep(.02+aa,.0,abs(r-.22)-.012); s.albedo=mix(s.albedo,uHTrim,sun*(1.-face*.6)); s.metalness=mix(s.metalness,.8,sun); s.roughness=mix(s.roughness,.32,sun); s.normal=perturbNormal(s.normal,s.P,sun*.0016);
  }
  if(m==7){ float st=vnoise(vec3(O.x*420.,O.y*46.,O.z*420.)); s.albedo*=mix(.55,1.35,st); vec3 T=normalize(vec3(0.,1.,0.)+s.normal*.12); vec3 H=normalize(s.V+uSunDir); float th=dot(T,H); s.emissive+=(vCol*.7+.06)*uSunColor*pow(sqrt(max(0.,1.-th*th)),42.)*.38*max(dot(s.Ng,uSunDir)*.5+.5,0.); s.roughness=.82; }
  // charged with the ultimate, healed, or lit for a portrait
  float rim=pow(1.-max(dot(s.Ng,s.V),0.),3.); s.emissive+=uHAura*(uHCharge*rim*(1.2+.5*sin(uTime*5.+O.y*8.)))+vec3(.9,.75,.35)*uHHeal*(rim*2.+.25*smoothstep(.12,.0,abs(fract(O.y*.55-uTime*.9)-.5)));
  if(uHStage.w>.001){ vec3 N=s.normal, kd=normalize(uHStage.xyz); vec3 H=normalize(kd+s.V); float d=max(dot(N,kd)*.8+.2,0.); d*=d; vec3 k=uHKey*uHStage.w; s.emissive+=k*(s.albedo*(1.-s.metalness)*d*.55+mix(vec3(.04),s.albedo,s.metalness)*(pow(max(dot(N,H),0.),mix(160.,10.,s.roughness))*mix(2.6,.35,s.roughness)+.16*d)); s.emissive+=vec3(.35,.48,.80)*uHStage.w*pow(1.-nv,4.)*.30*max(-dot(N,kd)*.5+.6,0.); }
`;
export function createHeroMaterial(crowdLayer, name, look) {
  const u = {
    uHGlow: { value: new THREE.Color(1, 0.5, 0.2) }, uHGlowK: { value: 0 }, uHAura: { value: new THREE.Color(look.aura) }, uHCharge: { value: 0 }, uHHeal: { value: 0 }, uHTrim: { value: new THREE.Color(look.trim ?? 0xd8a94c) },
    uHFace: { value: new THREE.Vector4(...(look.face || [0, 0, 0.4, 0])) }, uHLip: { value: new THREE.Color(look.lip ?? 0x7d4338) }, uHStage: { value: new THREE.Vector4(0.5, 0.6, 0.6, 0) }, uHKey: { value: new THREE.Color(1.0, 0.86, 0.68) },
  };
  const mat = createArmorMaterial(crowdLayer, { name: 'hero-' + name, mud: 0.35, mudHeight: 0.42, accent: 0xffd9a0, layers: [{ uniforms: u, vertexPosition: VERT, fragmentPars: PARS, fragment: FRAG }] });
  mat.userData.hero = u; return mat;
}
