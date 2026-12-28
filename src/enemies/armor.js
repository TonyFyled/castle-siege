import * as THREE from 'three';
import { createSurfaceMaterial } from '@core/surface.js';
// ============================================================================
// ARMOR — one material for every character, weapon and siege engine.
//
//   new Crowd({ ..., makeMaterial: (layer) => createArmorMaterial(layer, { name:'garrison', mud:.3 }), depthAlpha: ARMOR_DEPTH_ALPHA })
//
// aMat (GeoBuilder `mat`):   0 cloth  1 steel  2 leather  3 skin  4 wood  5 bone  6 emissive  7 hair/fur  8 brass
// aChunk (GeoBuilder `chunk`) selects a pattern on top of the material (0 = plain):
//    1 chain mail          (steel)                 2 heraldry, drawn in uv 0..1, tinted field (cloth, wood, steel: shields, tabards, banners)
//    3 blackened plate     (steel)                 4 undyed / quilted cloth: vertex colour only, NOT multiplied by vTint
//    5 heavy rust          (steel)                 6 sleeve / robe cloth with a glowing rune band at uv.y .80-.94
//    7 scarred hide        (skin: ogre)            9 free hanging cloth: flutters with uv.y, ragged hem near uv.y = 1 (cloth)
//   10 / 11 / 12  wood grain along object x / y / z (11 is the default)
// Colour = vertex colour; cloth (except pattern 4) is multiplied by vTint.rgb. vTint.a = per-instance seed.
// bakeWear(geometry) adds the optional aOcc attribute (x crevice occlusion, y edge exposure); without it both read 0.
// ============================================================================
const PARS = /* glsl */`
uniform float uArDetail; uniform vec2 uArMud; uniform vec3 uArAccent;
float arBox(vec2 p, vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float arSeg(vec2 p, vec2 a, vec2 b, float ra, float rb){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-mix(ra,rb,h); }
// three raking claw marks, the attackers' device
float arClaw(vec2 p){ float d=1e3; for(int i=0;i<3;i++){ float x=float(i)-1.; vec2 q=p-vec2(x*.23,abs(x)*.05-.02); q.x+=.55*q.y*q.y*(.6)-.10*q.y; d=min(d,arSeg(q,vec2(0.,.36-abs(x)*.05),vec2(0.,-.40+abs(x)*.06),.012,.012)-.062*smoothstep(-.46,-.05,-abs(q.y+.02))); } return d; }
vec3 arHeraldry(vec2 uv, vec3 field, float seed, float px){
  vec2 p=uv*2.-1.; float k=floor(fract(seed*7.77)*5.); vec3 dark=vec3(.022,.020,.022), pale=uArAccent; vec3 c=field;
  if(k<.5) c=mix(field,dark,smoothstep(-px,px,p.x));
  else if(k<1.5) c=mix(field,dark,smoothstep(px,-px,abs(p.y+.15-abs(p.x)*.75)-.17));
  else if(k<2.5) c=mix(field,dark,smoothstep(px,-px,min(abs(p.x),abs(p.y-.12))-.15));
  else if(k<3.5) c=mix(field,dark,smoothstep(-px,px,.78-max(abs(p.x),abs(p.y))) );
  else c=mix(field,dark,smoothstep(-px,px,p.y-.38));
  float d=arClaw(p/ .92); c=mix(c,pale,smoothstep(px,-px,d)*step(.5,k+1.)); return c; }
`;
const VERT = /* glsl */`attribute float aChunk; attribute vec2 aOcc;`;
const VMAIN = /* glsl */`vArm=vec3(aChunk,uv); vOcc=aOcc; vFadeP=position;`;
const VPOS = /* glsl */`
  if(aChunk>8.5&&aChunk<9.5){ float k=uv.y*uv.y, t=uTime*2.4+vTint.w*17.;
    float a=sin(t+uv.y*5.+uv.x*4.)*.6+sin(t*1.7+uv.x*9.+uv.y*3.)*.4;
    transformed+=(vec3(uWind.x,0.,uWind.y)*(.45+.55*a)+vec3(0.,.22*a,0.))*(k*.085*uWind.z/uArDetail); }`;
// shared by the colour and the depth pass
const CUT = /* glsl */`
  if(vArm.x>8.5&&vArm.x<9.5){ float e=vnoise(vec2(vArm.y*13.+vTint.w*31.,vTint.w*9.))*.10+vnoise(vec2(vArm.y*41.,vArm.z*5.+vTint.w*3.))*.045; if(vArm.z>1.-e) discard; }
  if(vFx.w>.001){ float dn=vnoise(vFadeP*uArDetail*7.+3.)*.62+vnoise(vFadeP*uArDetail*23.)*.38; if(dn<vFx.w*1.04-.02||vFx.w>.985) discard; }`;
export const ARMOR_DEPTH_ALPHA = CUT.replace(/uArDetail/g, '1.');
const FRAG = /* glsl */`
  ${CUT}
  float seed=vTint.w, pat=floor(vArm.x+.5), occ=vOcc.x, edge=vOcc.y; int m=int(vMat+.5);
  vec3 O=s.O*uArDetail, w=triWeights(s.ON,5.), so=vec3(seed*7.31,seed*3.17,seed*5.53);
  vec3 st = m==0 ? vec3(2.3,.38,2.3) : m==1 ? vec3(1.3,9.,1.3) : m==4 ? (pat==10.?vec3(.34,4.6,4.6):pat==12.?vec3(4.6,4.6,.34):vec3(4.6,.34,4.6)) : m==7 ? vec3(11.,1.3,11.) : vec3(2.6);
  vec4 nA=triTex(uNoiseTex,O*.93+so,w), nB=triTex(uNoiseTex,O*4.7+so.zxy,w), nS=triTex(uNoiseTex,O*st+so.yzx,w);
  float nv=max(dot(s.Ng,s.V),0.), near=1.-smoothstep(12.,48.,s.dist*uArDetail), h=0.;
  float px=max(length(dFdx(O)),length(dFdy(O))), kB=1.-smoothstep(.0022,.0075,px), kS=1.-smoothstep(.005,.016,px), kA=1.-smoothstep(.010,.030,px);   // relief finer than a pixel fades out instead of aliasing into blocks
  vec3 c=vCol; float rough=.85, metal=0.; vec3 emi=vec3(0.);
  float cloth=0.;
  if(m==0){                                                   // --- cloth
    cloth=1.; if(pat!=4.) c*=vTint.rgb;
    if(pat==2.) c=arHeraldry(vArm.yz,c,seed,.02+fwidth(vArm.y)*1.5);
    float fold=nS.r*.75+nS.b*.25; h+=(fold-.5)*.030*mix(.12,1.,kS)/uArDetail; 
    float worn=smoothstep(.45,.95,nB.r+edge*.5-.1); c*=mix(.70,1.16,fold)*mix(.86,1.10,nA.b); c=mix(c,mix(c,vec3(dot(c,vec3(.33))),.45)*1.35,worn*.45);
    if(pat==4.){ vec2 q=(w.z>w.x?O.xy:O.zy)*vec2(1.,1.)*11.; vec2 f=abs(fract(vec2(q.x+q.y,q.x-q.y)*.5)-.5); float st2=smoothstep(.0,.16,min(f.x,f.y)); h+=(st2-1.)*.006*near; c*=mix(1.,.70+.30*st2,near); }
    if(pat==6.){ float v=vArm.z; float b=smoothstep(.80,.815,v)*smoothstep(.945,.93,v); vec2 q=vec2(vArm.y*22.,(v-.80)/.14); vec2 id=floor(q); vec2 f=vec2(fract(q.x)-.5,q.y*2.-1.); float r=hash21(id+3.); f.x*=.9;
      float g=min(abs(arBox(f,vec2(.22,.52)))-.03, min(arSeg(f,vec2(-.22,mix(-.5,.5,r)),vec2(.22,mix(.5,-.5,fract(r*7.))),.05,.05), arSeg(f,vec2(0.,-.5),vec2(0.,mix(-.1,.6,fract(r*13.))),.05,.05)));
      float ink=smoothstep(.07,-.02,g)*b*step(.18,fract(r*31.)); c=mix(c,c*.35,b*.8); emi+=uArAccent*ink*(1.5+.9*sin(uTime*2.1+id.x*1.7+seed*20.)); }
    rough=.93; metal=0.;
    emi+=c*uAmbSky*pow(1.-nv,3.)*.22;                          // soft fuzz at grazing angles
  } else if(m==1||m==8){                                      // --- steel / brass
    float rust=smoothstep(.62,.90,nA.r*.55+nB.b*.35+occ*.42-edge*.28+(pat==5.?.34:0.)), gr=smoothstep(.35,.9,nB.r*.6+occ*.7);
    metal=.88; rough=mix(.30,.50,nB.b)+(nS.a-.5)*.10*near;
    if(m==1){
      if(pat==1.){                                            // riveted rings
        vec2 q=(w.z>w.x?O.xy:O.zy)*vec2(58.,64.); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-.5; float fw=fwidth(q.x)+fwidth(q.y); float d=length(f*vec2(1.,1.18)); float ring=smoothstep(.17,.05,abs(d-.36)); float vis=1.-smoothstep(.35,1.3,fw);
        h+=(ring*.0022)*vis/uArDetail; c*=mix(.62+.32*nB.r,.16+1.05*ring,vis); rough=mix(.56,.40,ring*vis); metal=.80; h+=(nS.r-.5)*.012/uArDetail;
      } else {
        if(pat==3.){ c*=.42; rough+=.10; }
        float dent=nA.b*.6+nA.r*.4; h+=(dent-.5)*.0085/uArDetail; float hammer=nB.b; h+=(hammer-.5)*.0011/uArDetail;
        float scr=smoothstep(.74,.90,nS.g)*near; c=mix(c,vec3(.62,.63,.65)*max(max(vCol.r,vCol.g),.35)*1.3,scr*.35+edge*edge*.65*(pat==3.?.9:.6)); rough-=edge*.10; rough+=scr*.08;
        c*=mix(1.,.55,gr*.8);
      }
      vec3 rc=mix(vec3(.060,.024,.012),vec3(.26,.105,.038),nB.r*nB.r+.15*nS.a); c=mix(c,rc,rust); rough=mix(rough,.94,rust); metal=mix(metal,.08,rust); h-=rust*.0008*nB.r;
    } else { c=mix(c,vec3(.10,.09,.045),gr*.65+rust*.25); rough+=gr*.2; h+=(nA.b-.5)*.004/uArDetail; }
  } else if(m==2){                                            // --- leather / raw hide
    float cr=nB.g; h+=(((nB.r-.5)*.0026-smoothstep(.72,.95,cr)*.0016)*kB+(nA.b-.5)*.008*kA)/uArDetail; c*=mix(.62,1.22,nA.r*.5+nB.r*.5); c=mix(c,c*1.9+.012,edge*edge*.75*nB.b); c*=1.-.55*occ; rough=mix(.54,.80,nB.b)+.1*occ;
  } else if(m==3){                                            // --- skin
    c*=mix(.80,1.14,nB.r); c=mix(c,c*vec3(1.22,.78,.70),smoothstep(.45,.85,nA.b)*.55); rough=mix(.46,.66,nB.b); h+=(nB.r-.5)*.0012*kB/uArDetail;
    if(pat==7.){ float wart=smoothstep(.74,.92,nB.b), crk=smoothstep(.70,.93,nA.g); float scar=smoothstep(.86,.94,nS.g)*smoothstep(.45,.7,nA.r);
      c=mix(c,c*vec3(.55,.60,.55),crk*.65); c=mix(c,vec3(.33,.15,.12),scar*.75); c*=mix(.80,1.2,nA.r); h+=(wart*.004*kB-crk*.005*kA+(nA.b-.5)*.014*kA-scar*.003*kB)*(.25+.75*near)/uArDetail; rough=mix(.50,.74,nA.b); }
    emi+=c*uSunColor*pow(1.-nv,2.5)*max(dot(s.Ng,uSunDir)*.5+.5,0.)*vec3(.09,.03,.02);
  } else if(m==4){                                            // --- wood
    float g=nS.r*.55+nS.g*.45; if(pat==2.){ c*=vTint.rgb; c=arHeraldry(vArm.yz,c,seed,.02+fwidth(vArm.y)*1.5); float chip=smoothstep(.60,.72,nB.r*.55+nA.r*.45+edge*.35-.04); c=mix(c*mix(.78,1.1,g),vec3(.17,.11,.062)*mix(.6,1.2,g),chip); rough=mix(.60,.86,chip); h+=-chip*.0014; }
    else { c*=mix(.45,1.35,g); c=mix(c,vec3(dot(c,vec3(.34,.4,.26)))*1.08,smoothstep(.35,.8,nA.r)*.40); c*=1.-.35*smoothstep(.72,.94,nS.b); rough=.86; }
    h+=(g-.5)*.0065/uArDetail; c=mix(c,c*1.7,edge*edge*.5*nB.r); c*=1.-.5*occ;
  } else if(m==5){                                            // --- bone
    float pit=smoothstep(.62,.9,nB.g); c*=mix(.68,1.12,nA.r); c=mix(c,vec3(.115,.070,.034),sat(occ*1.05+pit*.35-.05)); h+=(nB.r-.5)*.0022-pit*.0014; rough=.64;
  } else if(m==6){                                            // --- emissive
    float p=.82+.18*sin(uTime*3.1+seed*40.+O.y*6.); emi=vCol*(3.4*p); c=vCol*.25; rough=.5;
  } else {                                                    // --- hair / fur
    c*=mix(.42,1.45,nS.r); h+=(nS.r-.5)*.022/uArDetail; rough=.96; emi+=c*uAmbSky*pow(1.-nv,2.)*.35;
  }
  // grime: crevices, then mud climbing from the ground
  if(m!=6){ c*=1.-.50*occ; float my=s.O.y/uArMud.x; float mud=uArMud.y*sat(1.18-my)*smoothstep(.18,.62,nA.r*.45+nB.r*.35+sat(.95-my*1.25)*.55); vec3 mc=vec3(.066,.046,.028)*mix(.7,1.35,nB.b); c=mix(c,mc,mud); rough=mix(rough,mix(.95,.55,uWet),mud); metal*=1.-mud; h+=mud*(nB.r-.4)*.004/uArDetail; }
  rough=mix(rough,rough*.72,uWet*.5);
  // --- burning: charred skin with glowing rims
  if(vFx.z>.003){ float b=nA.r*.55+nB.r*.45, e=vFx.z; float ch=smoothstep(1.-e*1.05,1.-e*1.05+.22,b+.12); c=mix(c,vec3(.014,.011,.010),ch*.92); metal*=1.-.8*ch; rough=mix(rough,.95,ch); float rim=ch*(1.-ch)*4.; emi+=vec3(3.6,.85,.12)*rim*e*(.55+.45*sin(uTime*9.+b*40.)); emi+=vec3(1.1,.25,.04)*ch*smoothstep(.55,.8,nB.g)*e*1.4; }
  s.normal=perturbNormal(s.Ng,s.P,h*mix(1.,.35,smoothstep(20.,90.,s.dist)));
  { float gl=dot(s.Ng,uSunDir); float band=smoothstep(-.8,-.4,gl)*(1.-smoothstep(.04,.42,gl)); s.normal=normalize(mix(s.normal,s.Ng,band)); }   // no sun specks past the terminator
  // --- frost: crystals creep in from the edges and from above
  if(vFx.y>.003){ float fr=vFx.y; vec2 fu=(w.y>max(w.x,w.z)?O.xz:w.z>w.x?O.xy:O.zy); vec4 ce=textureLod(uCellTex,fu*.85+so.xy,clamp(log2(s.dist*.35),0.,6.)); vec4 c2=textureLod(uCellTex,fu*2.6+so.yz,clamp(log2(s.dist*1.1),0.,6.));
    float g=nA.r*.45+(1.-ce.g)*.25+edge*.25+sat(s.normal.y)*.22; float k=smoothstep(1.-fr*1.08,1.-fr*1.08+.20,g+.16); float cry=ce.b*.5+c2.b*.5;
    vec3 ice=mix(vec3(.30,.48,.68),vec3(.82,.92,1.),smoothstep(.2,.95,cry*.6+c2.g*.3+nB.r*.25)); c=mix(c,ice,k*.90); metal*=1.-k; rough=mix(rough,mix(.12,.42,c2.g),k);
    s.normal=normalize(mix(s.normal,normalize(s.normal+(vec3(ce.b,c2.b,fract(ce.b*7.+c2.b))-.5)*.75),k)); emi=mix(emi,vec3(.05,.13,.24)*pow(1.-nv,2.)*(1.+2.*(1.-c2.g)),k); }
  // --- struck: a brief warm sheen on the lit rim, never a white-out
  emi+=(c*1.6+vec3(.10,.035,.02))*vFx.x*(.35+1.1*pow(1.-nv,2.));
  // --- dissolve: ash-dark band before the edge
  if(vFx.w>.001){ float dn=vnoise(vFadeP*uArDetail*7.+3.)*.62+vnoise(vFadeP*uArDetail*23.)*.38; float e=smoothstep(.10,.0,dn-vFx.w*1.04+.02); c=mix(c,vec3(.02,.018,.016),e*.9); metal*=1.-e; rough=mix(rough,1.,e); }
  #ifndef USE_ENVMAP
    { vec3 R=reflect(-s.V,s.normal); vec3 ev=mix(uAmbGround,uAmbSky,smoothstep(-.35,.45,R.y))*(1.+.8*exp(-14.*(R.y-.06)*(R.y-.06))); emi+=ev*mix(vec3(.03),c,metal)*(1.-rough*.75)*1.1*(1.-.7*occ); }
  #endif
  // cool sky rim so silhouettes separate from the ground at dusk and night
  emi+=uAmbSky*pow(1.-nv,4.)*(.05+.10*uNight)*(1.-occ);
  s.albedo=c; s.roughness=rough; s.metalness=metal; s.emissive=emi; s.ao=1.-.75*occ;
`;
export function createArmorMaterial(crowdLayer, { name = 'armor', layers = [], detail = 1, mud = 1, mudHeight = 0.72, accent = 0xcfc4a4, base = {} } = {}) {
  const armor = {
    uniforms: { uArDetail: { value: detail }, uArMud: { value: new THREE.Vector2(mudHeight, mud) }, uArAccent: { value: new THREE.Color(accent) } },
    varyings: 'varying vec3 vArm; varying vec2 vOcc; varying vec3 vFadeP;', vertexPars: 'uniform float uArDetail;\n' + VERT, vertexMain: VMAIN, vertexPosition: VPOS, fragmentPars: PARS, fragment: FRAG,
  };
  return createSurfaceMaterial({ name, base, layers: [crowdLayer, armor, ...layers] });
}

// ---------------------------------------------------------------------------
// bakeWear: per-vertex crevice occlusion (voxel hemisphere probe) + edge exposure (discrete convexity) -> attribute aOcc
// ---------------------------------------------------------------------------
export function bakeWear(g, o) { const it = bakeWearSteps(g, o); let r = it.next(); while (!r.done) r = it.next(); return r.value; }
// the same as a generator for game.jobs: a few milliseconds of work between yields
export function* bakeWearSteps(g, { cell = 0.03, reach = 5, floor = true } = {}) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index, n = P.count; g.computeBoundingBox(); const bb = g.boundingBox;
  const ox = bb.min.x - cell * 2, oy = bb.min.y - cell * 2, oz = bb.min.z - cell * 2, nx = Math.ceil((bb.max.x - ox) / cell) + 3, ny = Math.ceil((bb.max.y - oy) / cell) + 3, nz = Math.ceil((bb.max.z - oz) / cell) + 3;
  const vox = new Uint8Array(nx * ny * nz), at = (x, y, z) => { const i = Math.floor((x - ox) / cell), j = Math.floor((y - oy) / cell), k = Math.floor((z - oz) / cell); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k); };
  for (let t = 0; t < I.count; t += 3) {
    if (t % 18000 === 17997) yield; const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2), ax = P.getX(a), ay = P.getY(a), az = P.getZ(a), ux = P.getX(b) - ax, uy = P.getY(b) - ay, uz = P.getZ(b) - az, vx = P.getX(c) - ax, vy = P.getY(c) - ay, vz = P.getZ(c) - az;
    const m = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)), s = Math.min(24, Math.max(1, Math.ceil(m / (cell * 0.8))));
    for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) { const u = i / s, v = j / s, q = at(ax + ux * u + vx * v, ay + uy * u + vy * v, az + uz * u + vz * v); if (q >= 0) vox[q] = 1; }
  }
  yield;
  // convexity: neighbours below the tangent plane = exposed edge (vertices welded by position)
  const key = new Map(), id = new Int32Array(n), px = [], acc = []; for (let i = 0; i < n; i++) { const k = `${Math.round(P.getX(i) * 2000)},${Math.round(P.getY(i) * 2000)},${Math.round(P.getZ(i) * 2000)}`; let q = key.get(k); if (q === undefined) { q = px.length; key.set(k, q); px.push([P.getX(i), P.getY(i), P.getZ(i), 0, 0, 0]); acc.push([0, 0]); } id[i] = q; const e = px[q]; e[3] += N.getX(i); e[4] += N.getY(i); e[5] += N.getZ(i); }
  for (const e of px) { const l = Math.hypot(e[3], e[4], e[5]) || 1; e[3] /= l; e[4] /= l; e[5] /= l; }
  for (let t = 0; t < I.count; t += 3) for (let e = 0; e < 3; e++) { const a = id[I.getX(t + e)], b = id[I.getX(t + ((e + 1) % 3))]; if (a === b) continue; const A = px[a], B = px[b], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], l = Math.hypot(dx, dy, dz) || 1; acc[a][0] -= (A[3] * dx + A[4] * dy + A[5] * dz) / l; acc[a][1]++; acc[b][0] += (B[3] * dx + B[4] * dy + B[5] * dz) / l; acc[b][1]++; }
  yield;
  const dirs = []; for (let i = 0; i < 26; i++) { const y = 1 - (2 * (i + 0.5)) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    if (i % 2500 === 2499) yield; const nX = N.getX(i), nY = N.getY(i), nZ = N.getZ(i), x = P.getX(i) + nX * cell * 1.6, y = P.getY(i) + nY * cell * 1.6, z = P.getZ(i) + nZ * cell * 1.6; let o = 0, tot = 0;
    for (const d of dirs) { const w = d[0] * nX + d[1] * nY + d[2] * nZ; if (w < 0.15) continue; tot += w; for (let s = 1; s <= reach; s++) { const r = cell * (0.6 + s * 1.15), yy = y + d[1] * r; if (floor && yy < bb.min.y) { o += w * 0.5; break; } const q = at(x + d[0] * r, yy, z + d[2] * r); if (q >= 0 && vox[q]) { o += w * (1 - (s - 1) / (reach + 1)); break; } } }
    const e = acc[id[i]]; out[i * 2] = Math.min(1, Math.pow(o / (tot || 1), 1.15)); out[i * 2 + 1] = Math.min(1, Math.max(0, (e[1] ? e[0] / e[1] : 0) * 2.1 - 0.12));
  }
  g.setAttribute('aOcc', new THREE.BufferAttribute(out, 2)); return g;
}
