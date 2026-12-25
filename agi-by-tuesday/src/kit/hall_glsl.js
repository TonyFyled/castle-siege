// Shared light + air model for the server hall. Everything is analytic: sun through a periodic row of clerestory
// windows on the wall x = XW, with closed-form shaft in-scatter along each view ray (no shadow map, no ray march noise).
export const H = { XW: -9.7, Y0: 8.4, Y1: 15.2, BAY: 8, ZEND: -152, ZBACK: 16, RH: 2.3, AISLE: 2.2, COLX: 9.7 };
export const AIR = /* glsl */`
precision highp float;
uniform float uT;uniform vec3 uSun,uCool,uWarm;uniform float uShaft,uExt;
const vec3 D=vec3(.7077,-.6369,.3057);            // direction the light travels
const float XW=${H.XW.toFixed(2)},WY0=${H.Y0.toFixed(2)},WY1=${H.Y1.toFixed(2)},BAY=${H.BAY.toFixed(2)},PA=1.55,PB=4.25,PW=2.2; // two panes per bay
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 win(vec3 p){float k=(p.x-XW)/D.x;return vec2(p.z-D.z*k,p.y-D.y*k);}
float cumF(float u){float c=floor(u/BAY),f=u-c*BAY;return c*2.*PW+clamp(f-PA,0.,PW)+clamp(f-PB,0.,PW);}
float cumS(float u){float f0=u+5.;float c=floor(f0/(3.*BAY)),f=f0-c*3.*BAY;return .16*cumF(u)+.95*(c*2.*PW+clamp(f-PA-5.,0.,PW)+clamp(f-PB-5.,0.,PW));}   // every third bay throws a strong shaft
float shaft(vec3 a,vec3 b,float soft){             // mean window visibility between two points
  vec2 A=win(a),B=win(b);float dv=B.y-A.y;dv=abs(dv)<.02?(dv<0.?-.02:.02):dv;
  float t0=(WY0-A.y)/dv,t1=(WY1-A.y)/dv;float lo=clamp(min(t0,t1),0.,1.),hi=clamp(max(t0,t1),0.,1.);float fr=hi-lo;if(fr<=0.)return 0.;
  float ua=mix(A.x,B.x,lo),ub=mix(A.x,B.x,hi);if(ub<ua){float x=ua;ua=ub;ub=x;}ua-=soft;ub+=soft;return fr*(cumS(ub)-cumS(ua))/(ub-ua);}
float sunVis(vec3 p){                              // direct sun on a surface
  vec2 w=win(p);float d=(p.x-XW)*.012+.03;float f=mod(w.x,BAY);
  float v=smoothstep(WY0-d,WY0+d,w.y)*(1.-smoothstep(WY1-d,WY1+d,w.y));
  float a=smoothstep(PA-d,PA+d,f)*(1.-smoothstep(PA+PW-d,PA+PW+d,f)),b=smoothstep(PB-d,PB+d,f)*(1.-smoothstep(PB+PW-d,PB+PW+d,f));
  float bars=1.;for(int i=1;i<4;i++){float y=mix(WY0,WY1,float(i)/4.);bars*=mix(1.,smoothstep(.02,.06+d,abs(w.y-y)),.75);}
  float s=v*(a+b)*bars;
  float xr=p.x<2.25?-${H.AISLE.toFixed(2)}-4.2*max(0.,ceil((-${(H.AISLE + .01).toFixed(2)}-p.x)/4.2)):4.6+4.2*floor(max(0.,p.x-4.61)/4.2);   // racks to the left cast a line of shadow
  float cl=p.y+(p.x-xr)*.9;float gap=mod(-p.z+(p.x-xr)*.43+4.,16.8);float g=smoothstep(.0,.2,gap)*(1.-smoothstep(2.2,2.4,gap));
  s*=max(g,smoothstep(${H.RH.toFixed(2)}-.05,${H.RH.toFixed(2)}+.05,cl));
  return s*step(XW+.05,p.x);}
vec4 air(vec3 p){                                  // rgb = light added by the haze, a = transmittance
  vec3 ro=cameraPosition,rv=p-ro;float L=length(rv);vec3 rd=rv/L;float s0=ro.y<0.?-ro.y/max(rd.y,1e-4):0.;   // mirrored camera: start at the floor
  float s1=L;if(rd.x<0.)s1=min(s1,(XW-ro.x)/rd.x);s0=min(s0,s1);
  float tr=exp(-uExt*L);vec3 fr=normalize(vec3(D.x,-D.y*(ro.y<0.?-1.:1.),D.z));
  float cs=dot(vec3(rd.x,abs(rd.y),rd.z),-D);float ph=.30+1.35*pow(max(cs,0.),2.5);
  float acc=0.;float q0=0.;
  for(int i=1;i<=5;i++){float q=float(i)/5.;q=q*q;float a=mix(s0,s1,q0),b=mix(s0,s1,q);q0=q;vec3 pa=ro+rd*a,pb=ro+rd*b,m=(pa+pb)*.5;
    float n=.78+.22*sin(m.z*.31+uT*.11+sin(m.x*.5+m.y*.37-uT*.07)*1.6);
    float up=smoothstep(-1.,5.5,m.y)*.75+.25;
    acc+=shaft(pa,pb,.10)*(b-a)*exp(-uExt*(a+b)*.5)*n*up*(1.-.85*exp(-(a+b)*.055));}
  vec3 e=normalize(vec3(0.,9.,${H.ZEND.toFixed(1)})-vec3(ro.x,abs(ro.y),ro.z));float g=max(dot(vec3(rd.x,abs(rd.y),rd.z),e),0.);
  vec3 hz=mix(uCool*(.55+.75*smoothstep(-.1,.45,abs(rd.y))),uWarm,.02+.62*pow(g,22.));
  return vec4(hz*(1.-tr)+uSun*acc*uShaft*ph,tr);}
vec3 amb(vec3 p,vec3 n){
  float h=smoothstep(-1.,13.,p.y);vec3 c=mix(vec3(.10,.15,.26),vec3(.30,.38,.55),h)*(.55+.45*n.y);
  c+=vec3(.50,.29,.14)*(.35+.65*max(0.,n.x*.8+.2))*exp(-abs(p.x-1.5)*.16)*exp(-p.y*.09)*.30;          // bounce from the sunlit floor and racks
  c*=mix(1.,.20,smoothstep(8.6,11.5,abs(p.x))*(1.-smoothstep(6.4,7.,p.y)));
  c*=mix(.42,1.,smoothstep(0.,2.6,p.y));return c;}
vec3 finish(vec3 c,vec3 p){vec4 a=air(p);return c*a.a+a.rgb;}
`;
export const VS = /* glsl */`
varying vec3 vP,vN;varying vec2 vU;varying vec2 vI;
void main(){vU=uv;vI=vec2(0.);mat4 m=modelMatrix;
#ifdef USE_INSTANCING
m=m*instanceMatrix;vI=vec2(instanceMatrix[3].x,instanceMatrix[3].z);
#endif
vec4 w=m*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(m)*normal);gl_Position=projectionMatrix*viewMatrix*w;}
`;
export const FHEAD = `varying vec3 vP,vN;varying vec2 vU;varying vec2 vI;\n`;
