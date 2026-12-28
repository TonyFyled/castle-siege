import * as THREE from 'three';
import { createArmorMaterial } from '@enemies/armor.js';
// ============================================================================
// LIVERY — what makes a soldier one of ours: the castle's cloth and gold laid over the common armour material.
// Every instance carries one number in vTint.w:   livery * 8 + tier + seed(0..1)      + 64 for a spirit
//   livery 0 plain field with the castle   1 parted down the middle   2 quartered (knights)   3 gold field   4 undyed working clothes   5 plain clothes of any colour, no gold (townspeople)
//   (working clothes: stage.js also dyes sleeves and breeches brown, the hood keeps a little of the castle's red)
//   tier   0 levy  1 seasoned  2 veteran (gilded edges)  3 champion (gilding everywhere, clean steel)
// aChunk ids added here (13 and up, the common material ignores them):
//   13 body of a surcoat    14 painted shield (uv 0..1)    15 skirt or trapper with a gold hem at uv.y = 1    16 gold cloth    17 studded cloth (brass nails)    9 cloaks get a gold border
// ============================================================================
export const TRIM = { value: new THREE.Color(0xd9a02b) };
export const code = (livery, tier, seed) => livery * 8 + tier + Math.min(0.98, Math.max(0.01, seed));
export const SPIRIT = 64;
const PARS = /* glsl */`
uniform vec3 uTrim;
// a three-towered castle, one unit high
float caCastle(vec2 p){ p.y+=.04; float ax=abs(p.x); float d=arBox(p-vec2(0.,-.24),vec2(.44,.20)); d=min(d,arBox(p-vec2(0.,.06),vec2(.15,.42))); d=min(d,arBox(vec2(ax-.35,p.y+.06),vec2(.125,.34)));
  d=min(d,arBox(vec2(ax,p.y+.46),vec2(.52,.035))); d=max(d,-arBox(p-vec2(0.,.46),vec2(.045,.07))); d=max(d,-arBox(vec2(ax-.35,p.y-.26),vec2(.038,.06)));
  d=max(d,-min(arBox(p-vec2(0.,-.36),vec2(.085,.10)),length(p-vec2(0.,-.25))-.085)); d=max(d,-arBox(vec2(ax-.35,p.y+.02),vec2(.022,.06))); return d; }
// 0 = field, 1 = gold, for a point p of the coat (x -1..1 across, y -1..1 up)
float caField(float lv, vec2 p, float px){ if(lv<.5||lv>3.5) return 0.; if(lv<1.5) return smoothstep(-px,px,p.x); if(lv<2.5) return abs(smoothstep(-px,px,p.x)-smoothstep(-px,px,p.y)); return 1.; }
`;
const FRAG = /* glsl */`
  { float W=vTint.w, sp=step(63.5,W), lv=mod(floor(W/8.),8.), tier=mod(floor(W),8.), pt=floor(vArm.x+.5), keep=1.-sat(max(vFx.y,vFx.z)*1.6); vec2 uv=vArm.yz; int mt=int(vMat+.5);
    vec3 K=vec3(.45,.40,.15), A=vTint.rgb, B=uTrim; float px=max(fwidth(uv.x),fwidth(uv.y))*1.2+.004;
    if(mt==0&&(pt>12.5&&pt<17.5||pt>8.5&&pt<9.5)&&keep>.01){ float sh=min(1.7,dot(s.albedo,K)/max(dot(A*vCol,K),1e-3)), g=0.; vec2 p=uv*2.-1.;
      if(pt==13.||pt==17.){ g=caField(lv,vec2(p.x,p.y+.1),px*2.); vec2 q=(uv-vec2(.5,.60))*vec2(1.55,1.75); float d=caCastle(q*1.35); if(lv<3.5&&pt==13.) g=mix(g,1.-g*step(.5,lv),smoothstep(px*1.6,-px*1.6,d)*(lv>.5&&lv<1.5?.0:1.)); g=mix(g,1.-g,smoothstep(.915,.93,uv.y)*step(lv,3.5)); }
      else if(pt==15.){ g=caField(lv,vec2(p.x,1.),px*2.); float hem=smoothstep(.80-px,.80+px,uv.y); g=mix(g,1.-g,hem*step(lv,3.5)); g=mix(g,1.-g,(smoothstep(.70-px,.70+px,uv.y)-smoothstep(.74-px,.74+px,uv.y))*step(lv,3.5)*(1.-smoothstep(.02,.05,px))); }
      else if(pt==16.) g=1.; else g=max(smoothstep(.06+px,.06-px,uv.x),smoothstep(.94-px,.94+px,uv.x));
      if(lv>3.5&&pt!=16.&&pt!=9.) g=0.;
      vec3 T=mix(A,B,g); if(lv>3.5&&lv<4.5&&pt!=16.&&pt!=9.) T=vec3(.30,.215,.125); s.albedo=mix(s.albedo,T*vCol*sh,keep);
      if(pt==17.){ vec2 n=fract(uv*vec2(11.,8.)+vec2(.5*mod(floor(uv.y*8.),2.),0.))-.5; float st=smoothstep(.20,.13,length(n))*(1.-smoothstep(.03,.09,px))*step(lv,4.5); s.albedo=mix(s.albedo,vec3(.62,.44,.16),st*keep); s.metalness=mix(s.metalness,.85,st*keep); s.roughness=mix(s.roughness,.38,st); }
    }
    if(mt==4&&pt==14.&&keep>.01){ float gr=dot(s.albedo,K)/max(dot(vCol,K),1e-3); vec2 p=uv*2.-1.; float g=caField(lv,p,px*2.); float d=caCastle((uv-vec2(.5,.56))*1.75); g=mix(g,lv>.5?1.-g:1.,smoothstep(px*2.,-px*2.,d)*(lv>.5&&lv<1.5?0.:1.));
      float br=max(abs(p.x),abs(p.y)); g=mix(g,1.-g,smoothstep(.86,.875,br)*step(lv,2.5)); float wear=vnoise(uv*vec2(9.,13.)+fract(W)*37.)*.6+vnoise(uv*41.+fract(W)*11.)*.4; float chip=smoothstep(.74+tier*.05,.80+tier*.05,wear+vOcc.y*.18); vec3 T=mix(A*1.15,B,g)*(.80+.28*min(gr,1.5));
      s.albedo=mix(s.albedo,mix(T,s.albedo,chip),keep); s.roughness=mix(s.roughness,mix(.52,.86,chip),keep); }
    if(mt==1&&pt!=1.&&keep>.01){ float cl=min(tier,3.)/3.; float gl=dot(s.albedo,vec3(.33)); s.albedo=mix(s.albedo,vec3(.60,.61,.63)*mix(.75,1.,sat(gl*1.6)),cl*.55); s.metalness=mix(s.metalness,.92,cl*.6); s.roughness=mix(s.roughness,.30,cl*.5);
      float gd=tier>2.5?smoothstep(.10,.34,vOcc.y):tier>1.5?smoothstep(.26,.50,vOcc.y):0.; s.albedo=mix(s.albedo,vec3(.80,.56,.20),gd*keep*.9); s.roughness=mix(s.roughness,.30,gd*.7); }
    if(sp>.5){ float nv=max(dot(s.normal,s.V),0.), f=vnoise(s.O.xy*5.+vec2(fract(W)*20.,-uTime*.7))*.6+vnoise(s.O.zy*11.+vec2(0.,-uTime*1.3))*.4; float foot=smoothstep(.0,.55,s.O.y); float dn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if(dn>mix(.12,.80,foot)*(.55+.75*f)+pow(1.-nv,2.)*.55) discard; s.metalness=0.; s.roughness=.9; s.emissive=vec3(.16,.50,.62)*(pow(1.-nv,2.2)*1.5+.10+.42*f*f+dot(s.albedo,vec3(.5)))*(.55+.75*uNight); s.albedo=vec3(.10,.20,.24); }
  }
`;
export const liveryLayer = () => ({ uniforms: { uTrim: TRIM }, fragmentPars: PARS, fragment: FRAG });
export const makeMaterial = (name, o = {}) => (layer) => createArmorMaterial(layer, { name, mud: 0.55, mudHeight: 0.6, layers: [liveryLayer()], ...o });
