import * as THREE from 'three';
// ============================================================================
// SURFACE PATTERNS OF THE FOUR ARMIES — one extra layer on top of the armour material, chosen per vertex by the GeoBuilder `chunk`:
//   13 iron device on shields and tabards (uv 0..1)      17 iron gonfalon   18 orc war hide   19 grave banner   23 burning banner (17-19, 23 flutter with uv.y)
//   14 molten rock: glowing cracks                       15 war paint on hide                 16 ghost: seen by its rim, fading toward the ground
//   20 stitched dead flesh                               21 orc hide                          22 charred plate, embers in the seams
//   25 old bone with witch-light in the cracks           26 blade on fire                     27 striped beast pelt
// ============================================================================
const PARS = /* glsl */`
float fcSeg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
float fcBox(vec2 p, vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
// the legion's device: a sword standing in a cog, under two bent bars
float fcIron(vec2 p){ float a=atan(p.y,p.x), r=length(p), d=abs(r-.40)-.055-.045*smoothstep(-.2,.3,cos(a*8.))*step(.40,r); d=max(d,.10-abs(p.x));
  d=min(d,fcBox(p-vec2(0.,-.06),vec2(.050,.62))); d=min(d,fcBox(p-vec2(0.,.34),vec2(.20,.040))); d=min(d,max(abs(p.x)-.05,abs(p.y+.70)-.06)); return d; }
float fcSkull(vec2 p){ float d=length(p*vec2(1.,.92)-vec2(0.,.16))-.40; d=min(d,fcBox(p-vec2(0.,-.26),vec2(.20,.16))-.05); d=max(d,.105-length((abs(p.x)*vec2(1.,0.)+vec2(0.,p.y))-vec2(.165,.10))); d=max(d,.05-length(p-vec2(0.,-.10))); return d; }
vec4 fcCell(vec3 O, vec3 w, float k){ vec2 u=w.y>max(w.x,w.z)?O.xz:w.z>w.x?O.xy:O.zy; return texture2D(uCellTex,u*k); }
`;
const VPOS = /* glsl */`
  if((aChunk>16.5&&aChunk<19.5)||(aChunk>22.5&&aChunk<23.5)){ float k=uv.y*(.35+.65*uv.y), t=uTime*2.1+vTint.w*17.;
    float a=sin(t+uv.y*4.2+uv.x*2.4)*.6+sin(t*1.7+uv.x*6.+uv.y*3.)*.4;
    transformed+=(vec3(uWind.x,0.,uWind.y)*(.5+.5*a)+vec3(.0,.10*a,.25*a))*(k*.16*uWind.z/uArDetail); }`;
const FRAG = /* glsl */`
  float pat=floor(vArm.x+.5);
  if(pat>12.5){
    float seed=vTint.w, nv=max(dot(s.normal,s.V),0.), occ=vOcc.x, edge=vOcc.y; vec3 O=s.O*uArDetail, w=triWeights(s.ON,5.); vec2 uv=vArm.yz; vec4 nA=triTex(uNoiseTex,O*.93+seed*7.,w), nB=triTex(uNoiseTex,O*4.7+seed*3.,w);
    vec3 L=vec3(.34,.40,.26), base=vCol*(vMat<.5?vTint.rgb:vec3(1.)); float shade=clamp(dot(s.albedo,L)/max(dot(base,L),.003),.0,2.2), keep=1.-max(max(vFx.y,vFx.z*.8),smoothstep(.0,.1,vFx.w)); vec3 c=s.albedo, e=vec3(0.);
    if(pat==13.||pat==17.){ vec2 p=uv*2.-1.; if(pat==17.) p.y=-p.y; float as=pat==17.?1.55:vMat>3.5?2.0:1.45, px=fwidth(p.x)*1.3+.012; vec2 q=vec2(p.x,p.y*as+(pat==17.?-.35:-.12))*1.02; vec3 f=vTint.rgb*vec3(1.), ink=vec3(.017,.016,.018), st=vec3(.36,.355,.37);
      f=mix(f,ink,smoothstep(-px,px,abs(p.x)-.80)); f=mix(f,ink,smoothstep(-px,px,abs(p.y)-.90)); float d=fcIron(q/.92); f=mix(f,ink,smoothstep(px*2.,-px,d-.05)); f=mix(f,st,smoothstep(px,-px,d)); if(pat==17.){ float b=abs(p.y*1.55+1.22-abs(p.x)*.5)-.07; f=mix(f,ink,smoothstep(px,-px,b)); }
      float chip=vMat>3.5?smoothstep(.62,.74,nB.r*.5+nA.r*.45+edge*.35-.05):0.; c=mix(f*max(shade,.35),vec3(.075,.050,.032),chip); }
    else if(pat==14.||pat==22.){ float big=pat==14.?1.:0.; vec4 ce=fcCell(O+nA.rgb*.05,w,mix(1.9,1.35,big)), c2=fcCell(O.yzx+nB.rgb*.02,w.yzx,mix(4.6,3.4,big)); float heat=smoothstep(.25,.80,nA.r*.7+nA.b*.5+occ*.35)*(.72+.28*sin(uTime*1.7+seed*30.+O.y*5.));
      float k1=smoothstep(.115,.018,ce.g), k2=smoothstep(.10,.02,c2.g)*.55; float cr=max(k1,k2*big)*mix(smoothstep(.42,.75,heat),.35+.65*heat,big); c=mix(c,c*vec3(.55,.42,.40)+vec3(.012,.004,.002),smoothstep(.30,.06,ce.g)*.8); e+=mix(vec3(1.5,.16,.02),vec3(5.2,1.75,.30),cr*cr)*cr*mix(.75,1.25,big); e+=vec3(.9,.10,.01)*smoothstep(.34,.0,ce.g)*heat*.30*big; s.roughness=mix(s.roughness,.9,smoothstep(.3,.05,ce.g)*.6); }
    else if(pat==15.||pat==21.){ vec3 g=vCol*mix(vec3(.62,.70,.58),vec3(1.22,1.12,.98),nA.r)*mix(.78,1.12,nB.r); g=mix(g,g*vec3(1.25,.86,.72),smoothstep(.55,.9,nA.b)*.45); float vein=smoothstep(.80,.93,nA.g); g=mix(g,g*vec3(.62,.72,.66),vein*.6); float scar=smoothstep(.88,.95,triTex(uNoiseTex,O*vec3(1.1,6.,1.1)+seed*9.,w).g)*smoothstep(.5,.7,nB.b); g=mix(g,vec3(.36,.22,.18),scar*.6); g*=1.-.55*occ;
      if(pat==15.){ float st=abs(fract(O.y*5.2+nB.r*.16+abs(O.x)*1.6+seed*3.)-.5), m=smoothstep(.13,.09,st)*smoothstep(.30,.42,nB.b+nA.r*.3)*step(.18,fract(seed*7.3)); vec3 pc=fract(seed*13.7)<.5?vec3(.52,.47,.38):fract(seed*13.7)<.8?vec3(.045,.040,.038):vec3(.30,.13,.045); g=mix(g,pc,m*.88); }
      c=g; s.roughness=mix(.52,.72,nB.b); }
    else if(pat==16.){ float r=pow(1.-nv,1.6), h=s.O.y*uArDetail, wv=nA.r*.6+triTex(uNoiseTex,O*1.6+vec3(0.,-uTime*.35,uTime*.1),w).r*.6; vec3 gc=vCol; c=gc*.10; e+=gc*(r*2.6+.16+.5*smoothstep(.62,.9,wv)); s.roughness=.8; s.metalness=0.; s.alpha=clamp((.16+.95*r+.35*smoothstep(.5,.9,wv))*smoothstep(-.05,.75,h),0.,.96)*(1.-vFx.w); if(vMat>5.5&&vMat<6.5) s.alpha=1.-vFx.w; }
    else if(pat==18.){ vec2 p=(uv*2.-1.)*vec2(1.,-1.35)+vec2(0.,-.18); float px=.05+fwidth(p.x)*1.5, n=(nB.r-.5)*.16; float hem=vnoise(vec2(uv.x*17.+seed*31.,seed*9.))*.13; if(uv.y>1.-hem||abs(uv.x-.5)>.5-.05*vnoise(vec2(uv.y*21.,seed*5.))) discard;
      vec3 hide=mix(vec3(.17,.115,.072),vec3(.30,.215,.140),nA.r)*mix(.75,1.1,nB.r); float d=fcSkull(p*1.02)+n*.5; d=min(d,abs(fcSeg(vec2(abs(p.x),p.y),vec2(.26,-.36),vec2(.44,.02)))-.055+n*.3); float pt=smoothstep(px,-px*.5,d)*smoothstep(.22,.42,nB.b+nA.r*.4); c=mix(hide,vec3(.030,.024,.020),pt); float b=abs(abs(uv.y-.5)-.40)-.028+n*.12; c=mix(c,vec3(.36,.17,.045),smoothstep(.02,-.01,b)*.85); c*=clamp(shade*1.1,.4,1.4); s.roughness=.9; }
    else if(pat==19.){ vec2 p=(uv*2.-1.)*vec2(1.,-1.45)+vec2(0.,-.12); float hem=vnoise(vec2(uv.x*11.+seed*31.,seed*9.))*.30+vnoise(vec2(uv.x*37.,3.))*.08, hole=vnoise(uv*vec2(7.,10.)+seed*17.); if(uv.y>1.-hem||hole>.86+.1*(1.-uv.y)) discard;
      c=vec3(.028,.031,.034)*clamp(shade*2.,.5,1.8); float d=min(fcSkull(p*1.15),abs(length(p)-.72)-.022); float ink=smoothstep(.05,-.03,d); e+=vec3(.16,1.05,.62)*ink*(.55+.25*sin(uTime*1.3+uv.y*6.)); c=mix(c,vec3(.05,.16,.11),ink); }
    else if(pat==23.){ float n=vnoise(uv*vec2(6.,8.)+vec2(seed*9.,-uTime*.12))*.65+vnoise(uv*vec2(17.,21.)+vec2(0.,-uTime*.3))*.35, l=n-(uv.y*1.05-.32); if(l<0.) discard; c=vec3(.045,.018,.014)*clamp(shade*1.8,.5,1.6); vec2 p=(uv*2.-1.)*vec2(1.,-1.4)+vec2(0.,-.05); float h=min(abs(fcSeg(vec2(abs(p.x),p.y),vec2(.0,-.5),vec2(.42,.1)))-.06,abs(fcSeg(vec2(abs(p.x),p.y),vec2(.42,.1),vec2(.2,.62)))-.05); e+=vec3(2.6,.62,.08)*smoothstep(.04,-.02,h)*.55; e+=vec3(4.2,1.15,.14)*smoothstep(.10,.0,l); c*=smoothstep(.0,.25,l); }
    else if(pat==20.){ vec4 ce=fcCell(O*vec3(1.,1.,1.),w,.62); float id=ce.b; vec3 a=mix(vec3(.30,.33,.25),vec3(.36,.28,.29),step(.5,id)), b2=mix(vec3(.21,.26,.23),vec3(.42,.38,.30),fract(id*7.)); c=mix(a,b2,step(.35,fract(id*3.7)))*mix(.62,1.15,nA.r)*mix(.8,1.1,nB.r); c=mix(c,vec3(.17,.10,.14),smoothstep(.55,.85,nA.b)*.55); float seam=smoothstep(.050,.018,ce.g); float st=smoothstep(.12,.03,ce.g)*smoothstep(.55,.85,sin((O.x+O.y*1.3+O.z)*95.)); c=mix(c,vec3(.050,.022,.022),seam*.9); c=mix(c,vec3(.035,.030,.026),st*.9); c*=1.-.6*occ; s.roughness=mix(.38,.62,nB.b); }
    else if(pat==25.){ vec4 ce=fcCell(O+nA.rgb*.04,w,1.15); float cr=smoothstep(.055,.012,ce.g)*smoothstep(.42,.70,nA.r*.6+nA.b*.5); c=mix(c,c*.35,cr); e+=vec3(.12,1.35,.80)*cr*(.8+.35*sin(uTime*1.9+O.y*3.+seed*20.)); }
    else if(pat==26.){ float f=triTex(uNoiseTex,O*vec3(3.2,3.2,3.2)+vec3(0.,-uTime*1.1,-uTime*1.6),w).r*.62+triTex(uNoiseTex,O*8.+vec3(uTime*.7,-uTime*2.1,0.),w).b*.5, g=smoothstep(.20,1.02,f+edge*.22); c=vec3(.03,.012,.008); e+=mix(vec3(1.5,.20,.015),vec3(5.2,1.95,.36),g*g)*(g*.9+.32); s.metalness=.2; s.roughness=.8; }
    else if(pat==27.){ float st=smoothstep(.42,.62,.5+.5*sin(O.z*21.+nA.r*7.+abs(O.x)*4.))*smoothstep(.2,.7,s.ON.y*.5+.5); vec3 g=vCol*mix(.62,1.25,nA.r)*mix(.75,1.15,nB.r); c=mix(g,g*.22,st*.8); c*=1.-.5*occ; s.roughness=.9; }
    s.albedo=mix(s.albedo,c,pat==16.?1.:keep); s.emissive+=e*(1.-.85*max(vFx.y,vFx.w));
  }
`;
export const factionLayer = () => ({ uniforms: {}, fragmentPars: PARS, vertexPosition: VPOS, fragment: FRAG });
// A commander has to be read from the battlements at night: his own colours carry a little light, and worn edges and the outline shine in the colour of his army.
// Fades with daylight, frost and dissolving; one program for all four, the colour is a uniform.
const LEAD = /* glsl */`
  { float nv=max(dot(s.normal,s.V),0.), k=uNight*(1.-max(vFx.w,vFx.y*.7)), up=.6+.4*smoothstep(-.4,.8,s.normal.y), open=1.-.75*vOcc.x;
    s.emissive+=s.albedo*vec3(.36,.37,.42)*k*up*open+uLead*k*open*(pow(1.-nv,2.6)*.34+smoothstep(.35,.9,vOcc.y)*.10); }
`;
export const leaderLayer = (color) => ({ uniforms: { uLead: { value: new THREE.Color(color) } }, fragmentPars: 'uniform vec3 uLead;', fragment: LEAD });
