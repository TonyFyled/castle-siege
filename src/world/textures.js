import * as THREE from 'three';
import { GLSL_NOISE } from '@core/shared.js';
import { bakeTexture } from '@core/bake.js';
import { TILE_W, TILE_H, COURSES, COURSE_Y, MAX_BLOCKS, rowsData } from './masonry.js';
// ============================================================================
// WORLD TEXTURES — everything is baked once from GLSL at boot.
//   uStoneA  rgb = sqrt(albedo), a = height        uStoneN  rg = slope, b = roughness, a = cavity (1 = open, 0 = joint)
//   uMatA / uMatN  texture arrays with the same packing, one layer per LAYER entry
//   uGround  R = terrain height in metres over the 640 m square (set by terrain.js), used for contact dirt and vegetation
// All consumers hold these uniform objects by reference, so materials may be created before the bake.
// ============================================================================
export const TEX = {
  uStoneA: { value: null }, uStoneN: { value: null }, uMatA: { value: null }, uMatN: { value: null }, uGround: { value: null }, uLeafA: { value: null },
};
export const LAYER = { WOOD: 0, SLATE: 1, PLASTER: 2, THATCH: 3, IRON: 4, CLOTH: 5, GRASS: 6, DIRT: 7, MUD: 8, ROCK: 9, COBBLE: 10, FOREST: 11, BARK: 12 };
const N_LAYERS = 13;

// ---------------------------------------------------------------- masonry
const STONE_COMMON = /* glsl */`
  uniform sampler2D uRows; uniform float uCy[9];
  const vec2 TILE=vec2(${TILE_W.toFixed(1)},${TILE_H.toFixed(1)});
  // block lookup: local position inside the block, half size, random ids, signed distance (negative inside)
  void block(vec2 m, out vec2 lp, out vec2 hs, out vec2 id, out float d){
    m.y=mod(m.y,TILE.y); int c=0; for(int i=0;i<${COURSES};i++) if(m.y>=uCy[i]) c=i;
    float y0=uCy[c],y1=uCy[c+1]; lp=vec2(0.); hs=vec2(.3); id=vec2(0.); d=1.;
    for(int i=0;i<${MAX_BLOCKS};i++){ vec4 b=texelFetch(uRows,ivec2(i,c),0); if(b.x<-50.) break; float cx=.5*(b.x+b.y),h=.5*(b.y-b.x); float dx=m.x-cx; dx-=TILE.x*floor(dx/TILE.x+.5);
      if(abs(dx)<=h){ float r=b.w; if(b.z>0.){ float ym=mix(y0,y1,b.z); if(m.y<ym) y1=ym; else { y0=ym; r=fract(r*7.31); } }
        lp=vec2(dx,m.y-.5*(y0+y1)); hs=vec2(h,.5*(y1-y0)); id=vec2(hash11(r*913.7+float(c)*3.1),hash11(r*517.3+float(c)*7.7+4.)); float rr=.03+.07*id.x; vec2 q=abs(lp)-hs+rr; d=length(max(q,0.))+min(max(q.x,q.y),0.)-rr; } }
  }`;
const STONE_HEIGHT = STONE_COMMON + /* glsl */`
  vec4 bake(vec2 uv){
    vec2 m=uv*TILE; vec2 w=vec2(pfbm(uv*vec2(36.,18.),36.,4),pfbm(uv*vec2(36.,18.)+.37,36.,4))-.5; vec2 mw=m+w*vec2(.045,.04);
    vec2 lp,hs,id; float d; block(mw,lp,hs,id,d);
    // chipped, irregular outlines
    float chip=pfbm(uv*vec2(128.,64.),128.,3); d+=(chip-.5)*.035; vec3 vc=voronoi(uv*vec2(72.,36.),72.,1.); d+=smoothstep(.72,1.,vc.z)*.03*smoothstep(.10,.0,-d);
    float e=smoothstep(-.004,-.040,d), pillow=sqrt(sat(-d/.24));
    // hammered facets: every small voronoi cell is a tilted plane
    vec3 f1=voronoi(uv*vec2(60.,30.)+w*1.2,60.,.95); vec3 f2=voronoi(uv*vec2(134.,67.)+w*2.,134.,.95);
    vec2 td=vec2(cos(id.x*6.28),sin(id.x*6.28));
    float face=.62+.16*(id.y-.5)+dot(lp/hs,td)*.07+pillow*.13+(f1.x-.45)*.16+(f1.z-.5)*.09+(f2.x-.4)*.07;
    float grain=pfbm(uv*vec2(512.,256.),512.,2); face+=(grain-.5)*.07+(chip-.5)*.10;
    vec3 po=voronoi(uv*vec2(300.,150.),300.,1.); face-=smoothstep(.26,.08,po.x)*step(.91,po.z)*.18;           // pores
    float ero=smoothstep(.56,.8,pfbm(uv*vec2(20.,10.)+.7,20.,5))*smoothstep(.35,.7,grain*.5+chip*.5); face-=ero*.12;     // erosion pockets
    float mortar=.16+.13*pfbm(uv*vec2(160.,80.)+.2,160.,3)+.05*grain;
    return vec4(mix(mortar,face,e),e,id.x,id.y);
  }`;
const STONE_ALBEDO = STONE_COMMON + /* glsl */`
  uniform sampler2D uH;
  vec4 bake(vec2 uv){
    vec4 H=texture2D(uH,uv); float e=H.y; vec2 id=H.zw;
    float big=pfbm(uv*vec2(12.,6.),12.,5), mid=pfbm(uv*vec2(48.,24.)+.3,48.,4), fine=pfbm(uv*vec2(300.,150.)+.1,300.,3);
    vec3 grey=vec3(.310,.298,.272), warm=vec3(.372,.326,.252), brown=vec3(.262,.226,.182), pale=vec3(.450,.420,.355), cool=vec3(.236,.242,.242);
    vec3 c=grey; float k=id.x; c=mix(c,warm,smoothstep(.40,.52,k)); c=mix(c,pale,smoothstep(.68,.74,k)); c=mix(c,brown,smoothstep(.84,.87,k)); c=mix(c,cool,smoothstep(.93,.95,k));
    c*=.80+.42*id.y; c*=.80+.40*mid; c*=.86+.28*fine;
    c=mix(c,c*vec3(1.12,1.0,.82),smoothstep(.5,.75,big)*.5);                                                        // iron bleeding
    c*=mix(1.,.66,smoothstep(.55,.78,pfbm(uv*vec2(30.,15.)+.9,30.,5)));                                              // dark weathering
    float li=smoothstep(.66,.74,pfbm(uv*vec2(56.,28.)+.55,56.,4))*step(.45,fine); c=mix(c,vec3(.50,.49,.40),li*.45); // lichen
    float wear=smoothstep(.70,.95,H.x); c=mix(c,c*1.22+.015,wear*.55); c*=mix(.72,1.,smoothstep(.38,.66,H.x));
    vec3 mo=vec3(.225,.196,.152)*(.72+.56*mid)*(.85+.3*fine);
    c=mix(mo,c,smoothstep(.15,.75,e));
    return vec4(sqrt(sat(c)),H.x);
  }`;
const NORMAL_FROM = (relief, metresW, metresH, w, h) => /* glsl */`
  uniform sampler2D uH;
  float hh(vec2 uv){ return texture2D(uH,uv).HCH; }
  vec4 bake(vec2 uv){ vec2 px=vec2(1./${w}.,1./${h}.); vec2 mpp=vec2(${metresW.toFixed(3)}/${w}.,${metresH.toFixed(3)}/${h}.);
    float c=hh(uv); vec2 g=vec2(hh(uv+vec2(px.x,0.))-hh(uv-vec2(px.x,0.)),hh(uv+vec2(0.,px.y))-hh(uv-vec2(0.,px.y)))*${relief.toFixed(4)}/(2.*mpp);
    float bl=0.,n=0.; for(int j=-3;j<=3;j++) for(int i=-3;i<=3;i++){ vec2 o=vec2(float(i),float(j)); if(dot(o,o)>10.) continue; bl+=hh(uv+o*px*3.2); n+=1.; } bl/=n;
    float cav=sat(1.-(bl-c)*2.6);
    float ro=ROUGH;
    return vec4(-g*.25+.5,ro,cav); }`;

// ---------------------------------------------------------------- layered detail materials: void surf(vec2 uv, out vec3 c, out float h, out float r)
const SURF = [];
SURF[LAYER.WOOD] = [0.010, 2.4, 0.8, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    // u runs along the grain
    float wob=pfbm(uv*vec2(3.,6.),0.+6.,3)-.5; float v=uv.y+wob*.05; float knot=0.; vec3 k=voronoi(uv*vec2(3.,3.)+.2,3.,.9); float kd=k.x*(1.+.0*k.y); float isK=step(.62,k.z); knot=isK*smoothstep(.17,.03,kd); v+=isK*smoothstep(.45,.0,kd)*.05*sign(.5-fract(k.z*7.));
    float fib=pfbm(vec2(uv.x*4.,v*128.),128.,3)*.6+pfbm(vec2(uv.x*16.,v*256.),256.,2)*.4;
    float ring=.5+.5*sin((v*14.+pfbm(uv*vec2(2.,8.)+.4,8.,3)*2.5)*6.2831853); ring=pow(ring,1.6);
    float crack=smoothstep(.80,.90,pfbm(vec2(uv.x*5.,v*40.)+.6,40.,3)+.10*fib)*smoothstep(.42,.62,pfbm(uv*vec2(6.,6.)+.1,6.,3));
    float adze=pfbm(uv*vec2(9.,5.)+.8,45.,2);
    h=.58+.20*fib+.10*ring+.14*(adze-.5)-.55*crack-.25*knot*(.5+.5*sin(kd*160.));
    c=mix(vec3(.105,.064,.034),vec3(.235,.155,.088),sat(fib*.75+ring*.30-.05)); c=mix(c,vec3(.200,.178,.150),smoothstep(.42,.8,pfbm(uv*vec2(4.,8.)+.33,8.,4))*.55);
    c*=.80+.4*pfbm(uv*vec2(2.,6.)+.7,6.,4); c=mix(c,vec3(.045,.026,.014),knot*.75); c*=1.-.72*crack; r=.80+.14*fib-.05*ring;
  }`];
SURF[LAYER.SLATE] = [0.030, 2.4, 2.4, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    const float ROWS=10.,COLS=11.; float y=uv.y*ROWS; float row=floor(y); float fy=y-row; vec2 rj=vec2(hash11(row+3.),hash11(row+17.)); float x=uv.x*COLS+rj.x*COLS; float col=floor(x); float fx=x-col; col=mod(col,COLS);
    float j0=(hash21(vec2(col,row)+2.)-.5)*.34,j1=(hash21(vec2(mod(col+1.,COLS),row)+2.)-.5)*.34; if(fx<j0){ col=mod(col-1.,COLS); fx+=1.; j1=j0; j0=(hash21(vec2(col,row)+2.)-.5)*.34; } else if(fx>1.+j1){ fx-=1.; col=mod(col+1.,COLS); j0=j1; j1=(hash21(vec2(mod(col+1.,COLS),row)+2.)-.5)*.34; }
    vec2 id=hash22(vec2(col,row)+5.5); float n=pfbm(uv*64.,64.,4); float lift=(id.x-.5)*.16+(n-.5)*.10; float cut=.07+.10*id.y*id.y; float inside=smoothstep(cut-.03+lift*.4,cut+.03+lift*.4,fy);
    float gx=min(fx-j0,1.+j1-fx); float gap=smoothstep(.015,.06,gx+(n-.5)*.04);
    float ramp=1.-fy; h=inside*gap*(.42+.42*ramp+.12*(id.x-.5)+(fx-.5)*(id.y-.5)*.22)+.10*(n-.5)+.10; h=mix(.20,h,inside*gap);
    vec3 a=mix(vec3(.108,.116,.128),vec3(.180,.176,.172),id.x); a=mix(a,vec3(.170,.128,.100),step(.80,id.y)*.65); c=a*(.70+.6*n)*(.85+.3*pfbm(uv*vec2(160.,24.),160.,2)); c*=mix(.42,1.,inside*gap); c=mix(c,c*1.3,smoothstep(.16,.02,fy-cut)*inside*.5);
    float m=smoothstep(.56,.74,pfbm(uv*12.+.3,12.,5)); c=mix(c,vec3(.085,.098,.036)*(.7+.6*n),m*.62*(1.-.4*inside*ramp)); r=.62+.26*n+.12*m;
  }`];
SURF[LAYER.PLASTER] = [0.012, 3.0, 3.0, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    float a=pfbm(uv*6.,6.,6),b=pfbm(uv*24.+.4,24.,5),f=pfbm(uv*160.,160.,3); vec3 v=voronoi(uv*9.+vec2(b,a)*.7,9.,1.); float cr=smoothstep(.030,.006,v.y)*smoothstep(.48,.66,pfbm(uv*5.+.8,5.,3)); float loss=smoothstep(.665,.69,a*.75+b*.25+.04*f);
    h=.6+.22*(b-.5)+.12*(f-.5)-.4*cr-.34*loss; c=vec3(.56,.49,.37)*(.76+.42*b)*(.92+.16*f); c=mix(c,vec3(.40,.31,.20),smoothstep(.45,.75,a)*.45); c*=1.-.55*cr; c=mix(c,vec3(.24,.17,.105)*(.7+.6*f),loss*.9); r=.95;
  }`];
SURF[LAYER.THATCH] = [0.045, 2.0, 2.0, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    h=0.; float t=0.; float id=0.; for(int i=0;i<4;i++){ float fi=float(i); float n=26.+fi*14.; vec2 q=vec2(uv.x*n+pfbm(uv*vec2(4.,3.)+fi*.23,4.,2)*3.*1.,uv.y*(3.+fi)+hash11(fi)*7.); vec2 cell=vec2(mod(floor(q.x),n),0.); float off=hash21(cell+fi*13.7); float yy=fract(q.y+off*5.); float w=1.-abs(fract(q.x)-.5)*2.; float hh=w*(.35+.65*(1.-yy))*(.6+.4*off); if(hh>h){ h=hh; id=off; t=yy; } }
    float b=pfbm(uv*5.,5.,5); float row=fract(uv.y*3.+pfbm(uv*vec2(8.,3.)+.6,24.,2)*.25); h=h*.7+.3*(1.-row); c=mix(vec3(.180,.135,.075),vec3(.420,.330,.185),id*.65+.35*h); c*=.45+.75*h; c=mix(c,vec3(.150,.140,.110),smoothstep(.45,.7,b)*.5); c*=mix(.62,1.,smoothstep(.0,.16,row)); r=.95;
  }`];
SURF[LAYER.IRON] = [0.006, 1.0, 1.0, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    float ham=voronoi(uv*14.+pfbm(uv*9.,9.,2),14.,.9).x; float br=pfbm(vec2(uv.x*5.,uv.y*200.),200.,2),b=pfbm(uv*8.,8.,6),f=pfbm(uv*96.,96.,3); float sc=smoothstep(.86,.95,pfbm(vec2(uv.x*6.+uv.y*3.,uv.y*150.)+.3,150.,1)); float rust=smoothstep(.56,.80,b*.8+f*.25);
    h=.55+.35*(ham-.4)+.10*f+.10*rust*f*2.-.12*sc; c=mix(vec3(.23,.235,.245),vec3(.36,.36,.365),br*.5+ham*.4)*(.8+.4*f); c+=sc*.10; c=mix(c,mix(vec3(.10,.050,.026),vec3(.20,.105,.050),f),rust*.92); r=mix(.36+.22*br+.12*f-.08*sc,.92,rust);
  }`];
SURF[LAYER.CLOTH] = [0.004, 0.8, 0.8, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    vec2 q=uv*64.; vec2 i=floor(q),f=fract(q)-.5; float o=mod(i.x+i.y,2.); float a=o>.5? cos(f.x*3.14)*(1.-abs(f.y)*1.2):cos(f.y*3.14)*(1.-abs(f.x)*1.2); float n=pfbm(uv*24.,24.,5),b=pfbm(uv*4.,4.,5); h=.3+.5*a+.2*n; c=vec3(.72)*(.62+.38*a)*(.70+.5*b)*(.86+.28*n); r=.95;
  }`];
SURF[LAYER.GRASS] = [0.055, 2.6, 2.6, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    h=0.; float id=0.,al=0.; for(int l=0;l<6;l++){ float fl=float(l),per=13.+fl*5.; vec2 q=uv*per+fl*.37; vec2 ip=floor(q),fp=fract(q); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 cid=mod(ip+g,per)+fl*31.; vec2 o=hash22(cid); float an=hash21(cid+7.7)*6.2831853; vec2 d=vec2(cos(an),sin(an)); vec2 p=fp-g-o; float x=dot(p,d); float y=dot(p,vec2(-d.y,d.x))+x*x*.45*(o.x-.5); float t=sat(x/.95+.5); float w=.085*(1.-t*.85); float s=smoothstep(w,w*.35,abs(y))*step(abs(x),.475); float hh=s*(.30+.62*t*(.55+.45*o.y)+fl*.02); if(hh>h){ h=hh; id=hash21(cid+3.3); al=t; } } }
    float b=pfbm(uv*7.,7.,5),n=pfbm(uv*90.,90.,2); vec3 soil=vec3(.052,.040,.024)*(.7+.6*n); vec3 g1=mix(vec3(.034,.052,.012),vec3(.092,.112,.026),id); g1=mix(g1,vec3(.190,.158,.066),step(.76,id)*.75); g1*=.55+.75*al; c=mix(soil,g1,smoothstep(.02,.16,h)); c*=.78+.44*b; h=max(h,.10*n); r=.93;
  }`];
SURF[LAYER.DIRT] = [0.050, 3.2, 3.2, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    float a=pfbm(uv*6.,6.,6),b=pfbm(uv*28.+.3,28.,5),f=pfbm(uv*150.,150.,3); vec3 p=voronoi(uv*34.+b*.6,34.,1.); float sz=fract(p.z*5.3); float peb=step(.60,p.z)*smoothstep(.40*sz+.10,.05,p.x); vec3 p2=voronoi(uv*78.,78.,1.); float gr=step(.55,p2.z)*smoothstep(.36,.10,p2.x);
    h=.34+.34*(a-.5)+.24*(b-.5)+.10*f+.26*peb+.09*gr; c=mix(vec3(.128,.090,.054),vec3(.232,.172,.108),sat(a*.7+b*.5-.1)); c*=.78+.44*f; c=mix(c,mix(vec3(.17,.155,.130),vec3(.33,.295,.24),fract(p.z*9.1)),peb*.82); c=mix(c,c*1.35,gr*.4); c*=.62+.55*smoothstep(.12,.55,h); r=.96;
  }`];
SURF[LAYER.MUD] = [0.10, 4.0, 4.0, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    vec2 w=vec2(pfbm(uv*5.,5.,4),pfbm(uv*5.+.5,5.,4)); float a=pfbm(uv*7.+w*1.4,7.,5),b=pfbm(uv*30.+w,30.,4),f=pfbm(uv*140.,140.,2); vec3 v=voronoi(uv*13.+w*1.6,13.,1.); float print=smoothstep(.34,.12,v.x)*step(.42,v.z);
    h=.50+.55*(a-.5)+.22*(b-.5)-.24*print+.10*smoothstep(.30,.42,v.x)*step(.42,v.z)*smoothstep(.55,.42,v.x)+.05*f; c=mix(vec3(.056,.040,.026),vec3(.128,.094,.060),sat(h*1.3-.15))*(.8+.4*f); r=mix(.42,.92,smoothstep(.30,.60,h));
  }`];
SURF[LAYER.ROCK] = [0.42, 7.0, 7.0, `
  float fac(vec2 q,float per,float amp){ vec2 n=floor(q),f=fract(q); float md=9.; vec2 br=vec2(0.),id=vec2(0.); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 cc=mod(n+g,per); vec2 o=hash22(cc+3.7); vec2 r=g+o-f; float d=dot(r,r); if(d<md){ md=d; br=r; id=hash22(cc+11.3); } } return (id.x-.5)*amp+dot(br,(id-.5)*2.)*amp*.9; }
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    vec2 w=vec2(pfbm(uv*6.,6.,5),pfbm(uv*6.+.5,6.,5))-.5; vec2 st=vec2(1.,2.); float a=fac(uv*vec2(4.,8.)+w*1.0,8.,1.)*.55+fac(uv*vec2(10.,20.)+w*1.6,20.,1.)*.30+fac(uv*vec2(26.,40.)+w*2.4,80.,1.)*.14; float f=pfbm(uv*120.,120.,4),m=pfbm(uv*12.+.2,12.,5);
    vec3 ck=voronoi(uv*vec2(5.,5.)+w*2.4,5.,1.); float crack=smoothstep(.055,.0,ck.y)*smoothstep(.35,.6,m); h=.52+a*.62+.10*(f-.5)+.16*(m-.5)-.30*crack;
    c=mix(vec3(.150,.138,.120),vec3(.330,.300,.252),sat(h*1.25-.22)); c=mix(c,vec3(.262,.205,.140),smoothstep(.48,.72,pfbm(uv*5.+.7,5.,5))*.55); c*=.76+.48*f; c*=1.-.6*crack; float li=smoothstep(.62,.72,pfbm(uv*26.+.1,26.,4)); c=mix(c,vec3(.36,.36,.27),li*.35); r=.93-.08*f;
  }`];
SURF[LAYER.COBBLE] = [0.070, 3.0, 3.0, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    float w=pfbm(uv*12.,12.,4); vec3 v=voronoi(uv*vec2(9.,9.)+w*.35,9.,.72); float f=pfbm(uv*140.,140.,3),b=pfbm(uv*5.+.6,5.,5); float e=smoothstep(.03,.17,v.y+(f-.5)*.05); float dome=sqrt(sat(v.y/.42)); float dirt=smoothstep(.50,.72,b);
    h=mix(.16+.08*f,.40+.38*dome+.16*(v.z-.5),e); h=mix(h,.52+.10*f,dirt*.75); vec3 st=mix(vec3(.165,.155,.138),vec3(.340,.305,.245),fract(v.z*7.7)); st=mix(st,vec3(.245,.190,.140),step(.8,fract(v.z*3.3))); st*=.72+.5*f; vec3 so=vec3(.128,.096,.062)*(.7+.6*f); c=mix(so,st,e); c=mix(c,so*1.25,dirt*.8); r=mix(.96,.80,e*(1.-dirt));
  }`];
SURF[LAYER.FOREST] = [0.045, 2.8, 2.8, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    h=.08; float id=0.; vec3 lc=vec3(0.); for(int l=0;l<4;l++){ float per=16.+float(l)*6.; vec2 q=uv*per+float(l)*.41; vec2 ip=floor(q),fp=fract(q); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 cid=mod(ip+g,per)+float(l)*17.; vec2 o=hash22(cid); float an=hash21(cid+4.)*6.283; vec2 p=fp-g-o; p=vec2(dot(p,vec2(cos(an),sin(an))),dot(p,vec2(-sin(an),cos(an)))); float d=length(p*vec2(1.7,3.2)); float s=smoothstep(.62,.50,d); float hh=s*(.35+.12*float(l)+.18*o.x-.1*abs(p.y)*4.); if(hh>h){ h=hh; id=hash21(cid+9.); lc=mix(vec3(.110,.062,.024),vec3(.205,.128,.046),id); lc=mix(lc,vec3(.064,.078,.022),step(.72,id)); lc*=.75+.35*smoothstep(.02,.05,abs(p.y)); } } }
    float n=pfbm(uv*60.,60.,4),b=pfbm(uv*5.,5.,5); c=mix(vec3(.050,.036,.022)*(.6+.8*n),lc,smoothstep(.12,.25,h)); c=mix(c,vec3(.045,.064,.018)*(.6+.8*n),smoothstep(.55,.70,b)*.8); r=.95;
  }`];
SURF[LAYER.BARK] = [0.030, 1.0, 1.0, `
  void surf(vec2 uv,out vec3 c,out float h,out float r){
    vec2 q=vec2(uv.x*14.+(pfbm(uv*vec2(4.,4.),4.,4)-.5)*3.,uv.y*4.); vec3 v=voronoi(vec2(mod(q.x,14.),q.y+3.),0.,.9); vec3 v2=voronoi(uv*vec2(14.,5.)*1.+vec2((pfbm(uv*4.,4.,4)-.5)*2.,0.),0.,.0); float n=pfbm(uv*vec2(60.,24.),120.,4); float ridge=.5+.5*sin((uv.x*13.+(pfbm(uv*vec2(5.,5.)+.2,5.,4)-.5)*2.6)*6.2831853); h=.15+.55*pow(ridge,.7)+.30*n-.15*smoothstep(.4,.6,pfbm(uv*vec2(12.,20.),60.,3)); c=mix(vec3(.040,.029,.020),vec3(.165,.128,.092),sat(h)); c=mix(c,vec3(.13,.14,.075),smoothstep(.55,.75,pfbm(uv*5.+.6,5.,4))*.4); r=.95;
  }`];

function arrayTarget(size, layers, aniso, name) {
  const rt = new THREE.WebGLArrayRenderTarget(size, size, layers, { depthBuffer: false, stencilBuffer: false }); const t = rt.texture;
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; t.generateMipmaps = false; t.name = name; return rt;
}
let done = false;
export function initTextures(renderer, quality) {
  if (done) return; done = true;
  const level = quality.level, aniso = Math.min(quality.aniso || 8, renderer.capabilities.getMaxAnisotropy());
  const rows = new THREE.DataTexture(rowsData(), MAX_BLOCKS, COURSES, THREE.RGBAFormat, THREE.FloatType); rows.needsUpdate = true;
  const w = level === 'low' ? 1024 : 2048, h = w / 2, uni = { uRows: { value: rows }, uCy: { value: COURSE_Y } };
  const H = bakeTexture(renderer, { width: w, height: h, glsl: STONE_HEIGHT, uniforms: uni, half: true, mipmaps: false, aniso: 1, name: 'stoneH' });
  TEX.uStoneA.value = bakeTexture(renderer, { width: w, height: h, glsl: STONE_ALBEDO, uniforms: { ...uni, uH: { value: H } }, aniso, name: 'stoneA' });
  TEX.uStoneN.value = bakeTexture(renderer, { width: w, height: h, glsl: NORMAL_FROM(0.066, TILE_W, TILE_H, w, h).replaceAll('HCH', 'x').replace('ROUGH', 'mix(.98,.80+.14*(1.-c),texture2D(uH,uv).y)'), uniforms: { uH: { value: H } }, aniso, name: 'stoneN' });
  H.dispose(); rows.dispose();

  // texture arrays
  const size = level === 'low' ? 256 : 512; const A = arrayTarget(size, N_LAYERS, aniso, 'matA'), N = arrayTarget(size, N_LAYERS, aniso, 'matN');
  const tmp = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const mk = (glsl, uniforms) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `precision highp float; varying vec2 vUv;\n${GLSL_NOISE}\n${glsl}\nvoid main(){ gl_FragColor=bake(vUv); }` });
  const prev = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = true;
  const draw = (mat, rt, layer = 0) => { quad.material = mat; renderer.setRenderTarget(rt, layer); renderer.render(scene, cam); };
  const copy = mk('uniform sampler2D uH; vec4 bake(vec2 uv){ return texture2D(uH,uv); }', { uH: { value: tmp.texture } });
  for (let i = 0; i < N_LAYERS; i++) {
    const [relief, mw, mh, src] = SURF[i], last = i === N_LAYERS - 1;
    const m1 = mk(src + 'vec4 bake(vec2 uv){ vec3 c; float h,r; surf(uv,c,h,r); return vec4(sqrt(sat(c)),sat(h)); }', {});
    const m2 = mk(src + NORMAL_FROM(relief, mw, mh, size, size).replaceAll('HCH', 'a').replace('ROUGH', '0.; { vec3 cc; float h2; surf(uv,cc,h2,ro); }'), { uH: { value: tmp.texture } });
    draw(m1, tmp); A.texture.generateMipmaps = last; draw(copy, A, i); N.texture.generateMipmaps = last; draw(m2, N, i); m1.dispose(); m2.dispose();
  }
  TEX.uMatA.value = A.texture; TEX.uMatN.value = N.texture;
  bakeFoliage(renderer, level, draw, mk);
  renderer.setRenderTarget(prev); renderer.autoClear = ac; tmp.dispose(); copy.dispose(); quad.geometry.dispose();
}

// ---------------------------------------------------------------- foliage atlas 2x2, rgb = sqrt(albedo), a = signed coverage (0.5 = outline)
// (0,0) broadleaf cluster  (1,0) conifer branch  (0,1) grass tuft  (1,1) bush / dry stalks & flowers
function bakeFoliage(renderer, level, draw, mk) {
  const S = level === 'low' ? 512 : 1024;
  const rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
  rt.texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const m = mk(/* glsl */`
    float leaf(vec2 p,float len,float wid){ float t=p.y/len; if(t<-.05||t>1.05) return -1.; float w=wid*pow(sat(sin(sat(t)*3.14159)),.75)*(1.-.35*t); return (w-abs(p.x))/len; }
    float seg(vec2 p,vec2 a,vec2 b,float ra,float rb){ vec2 pa=p-a,ba=b-a; float h=sat(dot(pa,ba)/dot(ba,ba)); return mix(ra,rb,h)-length(pa-ba*h); }
    void put(inout vec3 c,inout float a,float d,vec3 col,float px){ float k=sat(d/px+.5); if(k>.0){ c=mix(c,col,k); a=max(a,sat(.5+d/(px*3.))); } }
    vec4 broad(vec2 p){ vec3 c=vec3(.040,.055,.014); float a=0.; const float px=.006;
      for(int i=0;i<5;i++){ float an=-2.6+float(i)*1.3+hash11(float(i))*.4; vec2 e=vec2(sin(an),cos(an))*(.55+.25*hash11(float(i)+5.)); put(c,a,seg(p,vec2(0.),e,.018,.006),vec3(.060,.045,.028),px); }
      for(int i=0;i<380;i++){ float fi=float(i); float r=sqrt((fi+.5)/380.)*.86; float an=fi*2.39996+hash11(fi)*.6; vec2 o=vec2(cos(an),sin(an))*r*(.82+.25*hash11(fi+3.)); float d=length(p-o); if(d>.16) continue; float ro=an+1.57+(hash11(fi+7.)-.5)*2.2; vec2 q=rot2(ro)*(p-o); float s=.088+.055*hash11(fi+9.); float l=leaf(q,s,s*.36); if(l>-.4){ float sh=hash11(fi+11.); vec3 col=mix(vec3(.046,.070,.014),vec3(.105,.136,.032),sh); col=mix(col,vec3(.150,.130,.036),step(.93,sh)); col*=.78+.45*sat(q.y/s); col*=1.-.30*smoothstep(.012,.0,abs(q.x)); col*=.50+.50*fi/380.; put(c,a,l*s,col,px); } }
      return vec4(c,a); }
    vec4 conifer(vec2 p){ vec3 c=vec3(.020,.034,.014); float a=0.; const float px=.006; p.y+=.95; // branch grows up the tile
      put(c,a,seg(p,vec2(0.),vec2(0.,1.75),.022,.006),vec3(.070,.046,.028),px);
      for(int i=0;i<26;i++){ float fi=float(i); float t=(fi+.5)/26.; float sd=mod(fi,2.)*2.-1.; vec2 b=vec2(0.,.05+t*1.60); float L=(1.-t*.80)*.72*(.8+.35*hash11(fi)); vec2 dir=normalize(vec2(sd,.62+.25*hash11(fi+2.))); put(c,a,seg(p,b,b+dir*L,.011,.004),vec3(.060,.042,.025),px);
        vec2 q=p-b; float x=dot(q,dir),y=dot(q,vec2(-dir.y,dir.x)); if(x>-.03&&x<L+.05){ float jag=.5+.5*sin(x*95.+fi*3.+abs(y)*40.); float bd=.066*(1.-.50*x/L)*(.45+.55*jag)-abs(y); if(x>L-.04) bd=min(bd,L+.02-x); put(c,a,bd,mix(vec3(.016,.032,.013),vec3(.040,.064,.022),sat(abs(y)*11.+.25*hash11(fi+31.)))*(.65+.5*t),px); float n=fract(x*34.+hash11(fi)*3.); float nl=.092*(1.-.45*x/L)*(.75+.4*hash21(vec2(floor(x*34.),fi))); float yy=abs(y); float slant=x-yy*.55; float nn=abs(fract(slant*34.)-.5)/34.; float d=min(.0085*(1.-yy/nl)-nn,nl-yy); if(x>L) d=min(d,.03-(x-L)); float sh=hash21(vec2(floor(slant*34.),fi+9.)); put(c,a,d,mix(vec3(.022,.042,.017),vec3(.058,.088,.030),sh*.6+.4*yy/nl)*(.70+.5*t),px); } }
      return vec4(c,a); }
    vec4 tuft(vec2 p){ vec3 c=vec3(.070,.085,.022); float a=0.; const float px=.008; p.y+=1.;
      for(int i=0;i<44;i++){ float fi=float(i); float x0=(hash11(fi+1.)-.5)*1.15; float len=(.75+1.05*hash11(fi+2.))*(1.-.55*abs(x0)); float lean=(hash11(fi+3.)-.5)*1.0+x0*.55; float t=p.y/len; if(t<0.||t>1.) continue; float cx=x0+lean*t*t; float w=.030*(1.-t*.92)*(.8+.5*hash11(fi+4.)); float d=w-abs(p.x-cx); float sh=hash11(fi+5.); vec3 col=mix(vec3(.050,.074,.016),vec3(.115,.135,.034),sh); col=mix(col,vec3(.255,.212,.100),step(.74,sh)); col*=.42+.78*t; if(d>-.03) put(c,a,d,col,px); }
      return vec4(c,a); }
    vec4 bush(vec2 p){ vec3 c=vec3(.052,.060,.020); float a=0.; const float px=.007; p.y+=.96;
      for(int i=0;i<16;i++){ float fi=float(i); float an=(hash11(fi+21.)-.5)*1.9; float L=.9+.8*hash11(fi+22.); vec2 e=vec2(sin(an),cos(an))*L; put(c,a,seg(p,vec2((hash11(fi+23.)-.5)*.3,0.),e,.012,.004),vec3(.075,.054,.034),px); for(int k=0;k<9;k++){ float t=.30+.70*float(k)/8.; float sd=mod(float(k),2.)*2.-1.; vec2 b=e*t; float r2=an+sd*(.6+.5*hash11(fi*9.+float(k))); vec2 q=p-b; q=vec2(q.x*cos(r2)-q.y*sin(r2),q.x*sin(r2)+q.y*cos(r2)); float s=.15+.07*hash11(fi*5.+float(k)); float l=leaf(q,s,s*.30); if(l>-.4){ float sh=hash11(fi*3.1+float(k)*1.7); vec3 col=mix(vec3(.048,.064,.018),vec3(.135,.140,.040),sh); col=mix(col,vec3(.22,.13,.045),step(.82,sh)); put(c,a,l*s,col*(.6+.5*t),px); } } }
      return vec4(c,a); }
    vec4 bake(vec2 uv){ vec2 g=floor(uv*2.),p=fract(uv*2.)*2.-1.; vec4 r; if(g.y<.5) r=g.x<.5?broad(p):conifer(p); else r=g.x<.5?tuft(p):bush(p); vec2 e=1.-abs(p); r.a*=smoothstep(0.,.02,min(e.x,g.y>.5||g.x>.5? (p.y>0.?e.y:1.):e.y)); return vec4(sqrt(r.rgb),r.a); }`, {});
  draw(m, rt); m.dispose(); TEX.uLeafA.value = rt.texture;
}
