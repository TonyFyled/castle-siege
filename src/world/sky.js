import * as THREE from 'three';
import { SHARED, GLSL_NOISE, GLSL_SHARED, withShared } from '@core/shared.js';
import { clamp, lerp, smoothstep, damp } from '@core/utils.js';
import { PLATEAU_Y } from '@core/config.js';
import { PROP_GLOW } from './materials.js';
import { heightAt } from './terrainfn.js';
// ============================================================================
// SKY, SUN, MOON, AMBIENT, TORCH LIGHTS. env.night (0..1) drives everything; keyframes below, golden afternoon -> ember dusk -> blue night.
// ============================================================================
const SKY_GLSL = /* glsl */`
uniform vec3 uSunPos,uMoonPos,uZen,uHor,uGlow,uGroundCol,uMoonCol,uMoonHalo,uCloudLit,uCloudShd,uOverLit,uOverShd; uniform float uSkyN,uCloud,uDark,uFlash,uStars,uMoonR,uOver,uEcl; uniform vec4 uBolt;
float cld(vec2 p){ vec4 a=texture2D(uNoiseTex,p); vec4 b=texture2D(uNoiseTex,p*2.7+.31); vec4 c=texture2D(uNoiseTex,p*7.3+.11); return a.r*.56+b.r*.29+c.r*.15; }
// curtains of light: a few steps through a warped ridge pattern, green at the hem and violet above
vec3 aurora(vec3 rd){ vec3 a=vec3(0.),m=vec3(0.); float j=hash21(gl_FragCoord.xy)*.75; for(int i=0;i<24;i++){ float f=float(i)*.72+j*.72; float h=(.62+pow(f,1.3)*.0105)/(rd.y*1.6+.34); vec2 p=rd.zx*h; vec2 q=p*.17+vec2(uTime*.0021,-uTime*.0013); vec2 w=textureLod(uNoiseTex,q*.42,1.).rb-.5; float r=textureLod(uNoiseTex,q*.8+w*.42,1.5).r,n=textureLod(uNoiseTex,q*1.7+w*.7-uTime*.0011,1.).b; float v=smoothstep(.060,.0,abs(r-.5+.05*sin(n*8.)))*(.25+.75*n*n); vec3 k=(sin(vec3(2.3,.25,3.9)+f*.16)*.5+.5)*vec3(.75,1.,1.15); m=mix(m,k*v,.42); a+=m*exp2(-f*.19-1.3); } return a*smoothstep(.03,.34,rd.y)*(.35+.65*smoothstep(.35,.62,textureLod(uNoiseTex,rd.xz*.21+uTime*.0009,2.).r)); }
// a second, lower deck that closes the sky: billows with dark bellies, brighter where they are thin, melting into the haze at the horizon
vec3 overcast(vec3 rd,vec3 c){ float up=rd.y; vec2 w=uWind.xy*uTime; vec2 p=rd.xz/(up+.20); vec2 q=p*.060+w*.0016; vec4 e=texture2D(uNoiseTex,p*.017+w*.0006+.4); vec2 wp=(e.rb-.5)*.22; float a=cld(q+wp),b=cld(q*2.3+wp*1.7+3.1+w*.0009); float n=a*.62+b*.38; float belly=smoothstep(.34,.70,n); float ridge=texture2D(uNoiseTex,q*3.7+wp*2.).g;
  vec3 o=mix(uOverShd,uOverLit,belly*.72+.28*smoothstep(.3,.7,e.r)); o*=.86+.30*ridge*belly; float cell=pow(sat(dot(rd,uBolt.xyz)),14.)*uBolt.w; o+=vec3(.55,.66,1.)*(uFlash*1.1*(.35+belly)+cell*3.6*(.15+belly*belly));
  // curtains of falling water under the far clouds
  if(uRain>0.){ float az=atan(rd.x,rd.z); float cu=texture2D(uNoiseTex,vec2(az*.62+uTime*.0011,.13+up*.10)).r; float st=texture2D(uNoiseTex,vec2(az*5.1+up*.8,.6+up*.35+uTime*.02)).b; o=mix(o,uHor*.72,smoothstep(.42,.72,cu)*(.55+.5*st)*exp(-up*7.)*uRain*.85); }
  o=mix(o,uHor*1.04,exp(-up*10.)*.92); return mix(c,o,smoothstep(0.,.55,uOver)*mix(smoothstep(.62-uOver*.75,.80-uOver*.75,n+.10),1.,smoothstep(.55,1.,uOver))); }
// the moon slides over the sun: a bitten disc, a last bead of light, then the black sun in its corona
vec3 eclipse(vec3 rd,vec3 c,float ss){ if(ss<.86) return c; vec3 ex=normalize(cross(vec3(0.,1.,0.),uSunPos)),ey=cross(uSunPos,ex); vec2 q=vec2(dot(rd,ex),dot(rd,ey)); float d=length(q),R=mix(.011,.037,smoothstep(0.,.10,uEcl)),pr=smoothstep(.06,.94,uEcl); vec2 o=normalize(vec2(.83,.55))*(1.-pr)*R*2.25; float md=length(q-o),mo=smoothstep(R*1.035,R*1.005,md); float tot=smoothstep(.955,1.,pr);
  c+=vec3(1.,.80,.52)*mix(28.,5.,smoothstep(0.,.10,uEcl))*smoothstep(R,R*.965,d); float an=atan(q.y,q.x); vec2 av=vec2(cos(an),sin(an)); float r=max(d/R-1.,0.); float ray=texture2D(uNoiseTex,av*.115+r*.012+.37).r*.75+texture2D(uNoiseTex,av*.31+r*.03).b*.5; float poles=.72+.45*abs(dot(av,vec2(.86,.5)));
  float cor=(exp(-r*4.6)*1.5+exp(-r*1.35)*.62*smoothstep(.22,.86,ray*poles)+exp(-r*.42)*.10)*poles; c+=vec3(.82,.90,1.08)*cor*tot*2.6; c+=vec3(1.,.20,.16)*exp(-abs(d/R-1.02)*42.)*tot*1.7*(.45+ray); c+=vec3(1.,.95,.85)*exp(-length(q-normalize(o+1e-6)*-R*1.0)*150.)*smoothstep(.90,.975,pr)*(1.-smoothstep(.985,1.,pr))*26.; return mix(c,vec3(.0035,.004,.008),mo); }
vec3 skyColor(vec3 rd){
  float up=rd.y,u=max(up,0.); float ss=dot(rd,uSunPos),sm=dot(rd,uMoonPos); vec3 hz=mix(uHor,uGlow,pow(sat(ss*.5+.5),4.)*.85);
  vec3 c=mix(uZen,hz,exp(-u*4.2)); c=mix(c,hz*1.08,exp(-u*16.)*.7);
  float dn=1.-uSkyN; c+=uGlow*(pow(sat(ss),10.)*.30+pow(sat(ss),90.)*.75)*smoothstep(1.,.35,uSkyN); c+=uMoonHalo*(pow(sat(sm),24.)*.22+pow(sat(sm),400.)*.7)*uSkyN;
  // stars
  if(uStars>.01&&up>0.){ vec3 q=rd*150.; vec3 id=floor(q); float r=hash31(id); vec3 f=fract(q)-.5-(hash33(id)-.5)*.6; float st=smoothstep(.992,1.,r)*smoothstep(.22,.02,length(f)); float tw=.7+.3*sin(uTime*(2.+r*5.)+r*600.); c+=st*tw*uStars*mix(vec3(.75,.85,1.),vec3(1.,.86,.7),hash11(r*77.))*1.2*smoothstep(.02,.22,up); float mw=texture2D(uNoiseTex,rd.xz*.9+rd.y*.3).r; c+=vec3(.020,.026,.045)*uStars*smoothstep(.35,0.,abs(dot(rd,normalize(vec3(.6,.35,-.7)))))*mw; }
  // sun and moon discs
  if(uEcl<=0.) c+=vec3(1.,.80,.52)*28.*smoothstep(.99985,.99994,ss)*smoothstep(-.02,.02,up)*(1.-uSkyN); else c=eclipse(rd,c,ss);
  if(uArcane>0.&&up>.02) c+=aurora(rd)*uArcane*1.15;
  { vec3 mx=normalize(cross(vec3(0.,1.,0.),uMoonPos)),my=cross(uMoonPos,mx); vec2 q=vec2(dot(rd,mx),dot(rd,my))/uMoonR; float d=length(q); if(d<1.&&sm>0.){ vec3 nn=vec3(q,sqrt(1.-d*d)); float lit=smoothstep(-.12,.35,dot(nn,normalize(vec3(.55,.25,.75)))); float cr=texture2D(uNoiseTex,q*.17+.4).r*.6+texture2D(uCellTex,q*.10+.2).r*.5; if(uBlood>0.){ float ma=smoothstep(.34,.62,texture2D(uNoiseTex,q*.115+.62).r*.75+texture2D(uNoiseTex,q*.41+.1).b*.25); lit=mix(lit,(1.-.62*d*d)*(.34+.80*ma),uBlood); } c=mix(c,uMoonCol*(1.75*lit*(.55+.6*cr)+.03),smoothstep(1.,.95,d)*uSkyN); } }
  // two cloud decks: high streaks and lit cumulus banks
  if(up>.012){ vec2 w=uWind.xy*uTime; vec2 cp=rd.xz/(up+.16); vec3 key=mix(uSunPos,uMoonPos,step(.5,uSkyN)); vec2 ld=normalize(key.xz+1e-3)*.012; float fade=smoothstep(.012,.13,up);
    float hi=texture2D(uNoiseTex,cp*vec2(.050,.020)+w*.00035).g*texture2D(uNoiseTex,cp*vec2(.11,.06)+w*.0005+.5).r; c=mix(c,mix(uHor*1.05,uGlow*1.25,pow(sat(ss*.5+.5),3.)),smoothstep(.20,.62,hi)*.38*fade);
    vec2 q=cp*.052+w*.00065+.17; float d0=cld(q); float cov=mix(.54,.40,uCloud); float den=smoothstep(cov,cov+.20,d0); if(den>.003){ float d1=cld(q+ld),d2=cld(q+ld*2.4); float sh=exp(-max(0.,(d1+d2)*.5-cov)*8.5); float edge=1.-smoothstep(cov,cov+.13,d0); float sc=dot(rd,key);
        float ec=uEcl>0.?smoothstep(.45,.97,uEcl):0.; den*=1.-ec*(.35+.6*smoothstep(.80,.985,ss)); vec3 lit=mix(uGlow*1.35+vec3(.16)*(1.-.94*ec),uCloudLit,uSkyN), shd=mix(uZen*.75+uHor*.28,uCloudShd,uSkyN); vec3 cc=mix(shd,lit,sh*.85+.15*edge); cc+=lit*edge*pow(sat(sc),6.)*1.1; c=mix(c,cc,den*.90*fade); c+=uFlash*den*vec3(.6,.7,1.)*2.2; } }
  if(uOver>0.&&up>0.) c=overcast(rd,c);
  c=mix(c,c*vec3(.34,.16,.12),uDark); c+=uFlash*vec3(.28,.34,.50);
  if(up<0.) c=mix(hz,uGroundCol,smoothstep(0.,-.10,up));
  return max(c,0.); }`;
const K = {   // keyframes over env.night
  t:      [0, 0.30, 0.5, 0.72, 1],
  sunCol: [[1.0, 0.70, 0.40], [1.0, 0.50, 0.22], [0.9, 0.34, 0.14], [0.40, 0.56, 1.0], [0.44, 0.60, 1.0]], sunI: [7.4, 3.3, 0, 1.6, 3.1],
  hemS: [[0.40, 0.53, 0.82], [0.46, 0.42, 0.50], [0.24, 0.27, 0.42], [0.15, 0.22, 0.42], [0.155, 0.235, 0.46]], hemG: [[0.42, 0.32, 0.20], [0.28, 0.18, 0.12], [0.10, 0.09, 0.10], [0.055, 0.065, 0.095], [0.05, 0.062, 0.095]], hemI: [1.06, 1.25, 2.05, 2.1, 2.05],
  zen: [[0.115, 0.235, 0.46], [0.10, 0.13, 0.27], [0.035, 0.055, 0.14], [0.010, 0.020, 0.052], [0.0065, 0.0145, 0.040]], hor: [[0.60, 0.555, 0.49], [0.62, 0.36, 0.25], [0.21, 0.155, 0.19], [0.050, 0.072, 0.128], [0.036, 0.060, 0.115]], glow: [[1.20, 0.76, 0.40], [1.45, 0.52, 0.17], [0.50, 0.20, 0.12], [0.045, 0.070, 0.13], [0.040, 0.066, 0.125]],
  fog: [[0.40, 0.50, 0.66], [0.42, 0.275, 0.22], [0.13, 0.115, 0.155], [0.036, 0.054, 0.098], [0.030, 0.050, 0.096]], fogS: [[1.15, 0.84, 0.52], [0.98, 0.42, 0.17], [0.32, 0.15, 0.11], [0.052, 0.078, 0.135], [0.050, 0.080, 0.145]], dens: [0.00036, 0.0008, 0.0011, 0.0010, 0.0009],
  env: [0.42, 0.40, 0.5, 0.7, 0.75], wet: [0, 0.1, 0.35, 0.7, 0.85],
};
const seg = (n) => { let i = 0; while (i < K.t.length - 2 && n > K.t[i + 1]) i++; return i; };
const k1 = (a, n) => { const i = seg(n); return lerp(a[i], a[i + 1], clamp((n - K.t[i]) / (K.t[i + 1] - K.t[i]))); };
const k3 = (a, n, o) => { const i = seg(n), f = clamp((n - K.t[i]) / (K.t[i + 1] - K.t[i])), p = a[i], q = a[i + 1]; return o.setRGB ? o.setRGB(lerp(p[0], q[0], f), lerp(p[1], q[1], f), lerp(p[2], q[2], f)) : o.set(lerp(p[0], q[0], f), lerp(p[1], q[1], f), lerp(p[2], q[2], f)); };
// ---- what the weather does to those keyframes: [fair night colour, blood moon, arcane storm] for the things only the moon lights, and flat greys under a closed sky
const MOON_R = 0.027, NIGHT = { moon: [[0.80, 0.88, 1.0], [1.70, 0.30, 0.085], [0.80, 0.74, 1.15]], halo: [[0.16, 0.22, 0.36], [0.62, 0.095, 0.035], [0.26, 0.20, 0.52]], lit: [[0.13, 0.18, 0.30], [0.31, 0.058, 0.032], [0.20, 0.17, 0.46]], shd: [[0.014, 0.022, 0.042], [0.0165, 0.0045, 0.0055], [0.018, 0.014, 0.048]] };
const BLOOD = { zen: [0.0185, 0.0042, 0.0052], hor: [0.118, 0.026, 0.017], glow: [0.23, 0.050, 0.024], sun: [1.0, 0.47, 0.33], hemS: [0.225, 0.165, 0.215], hemG: [0.085, 0.050, 0.046], fog: [0.066, 0.0275, 0.0285], fogS: [0.25, 0.074, 0.046] };
const ARCANE = { zen: [0.017, 0.012, 0.058], hor: [0.050, 0.052, 0.170], glow: [0.075, 0.062, 0.230], sun: [0.70, 0.68, 1.0], hemS: [0.215, 0.235, 0.455], hemG: [0.066, 0.060, 0.105], fog: [0.044, 0.050, 0.108], fogS: [0.095, 0.092, 0.200] };
const ECLIPSE = { zen: [0.0085, 0.0125, 0.036], hor: [0.300, 0.128, 0.066], glow: [0.150, 0.070, 0.052], sun: [0.66, 0.76, 1.0], hemS: [0.150, 0.180, 0.330], hemG: [0.150, 0.085, 0.060], fog: [0.110, 0.066, 0.062], fogS: [0.200, 0.130, 0.105] };
const GREY_DAY = { zen: [0.215, 0.250, 0.300], hor: [0.440, 0.480, 0.520], glow: [0.520, 0.530, 0.520], sun: [0.86, 0.93, 1.0], hemS: [0.52, 0.60, 0.72], hemG: [0.30, 0.285, 0.25], fog: [0.40, 0.44, 0.485], fogS: [0.50, 0.52, 0.53], lit: [0.560, 0.600, 0.640], shd: [0.150, 0.172, 0.205] };
const GREY_NIGHT = { zen: [0.012, 0.018, 0.032], hor: [0.034, 0.048, 0.075], glow: [0.040, 0.054, 0.082], sun: [0.50, 0.64, 1.0], hemS: [0.180, 0.250, 0.420], hemG: [0.064, 0.076, 0.105], fog: [0.036, 0.052, 0.084], fogS: [0.046, 0.064, 0.102], lit: [0.092, 0.118, 0.170], shd: [0.0130, 0.0180, 0.0300] };
const tone = (o, a, k, m = 1) => { if (k <= 0) return; if (o.isColor) { o.r += (a[0] * m - o.r) * k; o.g += (a[1] * m - o.g) * k; o.b += (a[2] * m - o.b) * k; } else { o.x += (a[0] * m - o.x) * k; o.y += (a[1] * m - o.y) * k; o.z += (a[2] * m - o.z) * k; } };
const TORCHES = [[-4.5, 5.0, 41.2], [4.5, 5.0, 41.2], [-22.9, 3.9, 36.6], [22.9, 3.9, 36.6], [0, 6.9, -1.7], [0, 3.0, 14]];

export function buildSky(game, env) {
  const { scene, renderer, camera } = game; const u = { uSunPos: { value: new THREE.Vector3() }, uMoonPos: { value: new THREE.Vector3(0.50, 0.60, 0.62).normalize() }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uGroundCol: { value: new THREE.Color(0.1, 0.09, 0.06) }, uCloud: { value: 0.35 }, uDark: { value: 0 }, uFlash: { value: 0 }, uStars: { value: 0 },
    uSkyN: { value: 0 }, uMoonR: { value: MOON_R }, uMoonCol: { value: new THREE.Color() }, uMoonHalo: { value: new THREE.Color() }, uCloudLit: { value: new THREE.Color() }, uCloudShd: { value: new THREE.Color() }, uOverLit: { value: new THREE.Color() }, uOverShd: { value: new THREE.Color() }, uOver: { value: 0 }, uEcl: { value: 0 }, uBolt: { value: new THREE.Vector4(0, 1, 0, 0) } };
  const mk = () => new THREE.ShaderMaterial({ uniforms: withShared(u), side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; gl_Position.z*=.999995; }', fragmentShader: `${GLSL_NOISE}\n${GLSL_SHARED}\n${SKY_GLSL}\nvarying vec3 vD; void main(){ gl_FragColor=vec4(skyColor(normalize(vD)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const geo = new THREE.SphereGeometry(10, 48, 24), dome = new THREE.Mesh(geo, mk()); dome.name = 'sky'; dome.frustumCulled = false; dome.renderOrder = 900; dome.matrixAutoUpdate = false; scene.add(dome); scene.background = null;
  const sun = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); sun.castShadow = true; const sh = sun.shadow; sh.mapSize.set(game.quality.shadow, game.quality.shadow); sh.camera.near = 5; sh.camera.far = 520; sh.radius = 1.6; scene.add(sun, sun.target, hemi); const smap = game.renderer.shadowMap, seen = new THREE.Vector4(1e9, 0, 0, 0); let odd = 0; smap.autoUpdate = false;
  const torches = TORCHES.map(([x, y, z]) => { const l = new THREE.PointLight(new THREE.Color().setRGB(1, 0.55, 0.22), 0, 38, 1.55); l.position.set(x, PLATEAU_Y + y, z); scene.add(l); return l; });
  // ---- reflections: five prefiltered skies baked at start, swapped as the night falls
  const envs = [], steps = [0, 0.3, 0.5, 0.75, 1]; let envI = -1;
  const day = new THREE.Vector3(-0.70, 0.46, 0.40).normalize(), set3 = new THREE.Vector3(-0.84, -0.03, 0.34).normalize();
  const MOONLIT = [[u.uMoonCol.value, 'moon'], [u.uMoonHalo.value, 'halo'], [u.uCloudLit.value, 'lit'], [u.uCloudShd.value, 'shd']], mixed = [0, 0, 0];
  const grey = (key, o, k, gn, m) => { const a = GREY_DAY[key], z = GREY_NIGHT[key]; for (let i = 0; i < 3; i++) mixed[i] = lerp(a[i], z[i], gn); tone(o, mixed, k, m); };
  function apply(n) {
    const e = smoothstep(0, 0.52, n); u.uSunPos.value.copy(day).lerp(set3, e).normalize(); k3(K.zen, n, u.uZen.value); k3(K.hor, n, u.uHor.value); k3(K.glow, n, u.uGlow.value); k3(K.hemG, n, u.uGroundCol.value); u.uGroundCol.value.multiplyScalar(0.55); u.uStars.value = smoothstep(0.55, 0.95, n); u.uSkyN.value = n; SHARED.uNight.value = n;
    // the same keyframes under clouds, a red moon, wild magic or a hidden sun
    const N = env.weather.now, ov = N.over, bl = N.blood * n, ar = N.arcane * n, ec = N.eclipse, tot = smoothstep(0.42, 0.97, ec), dim = 1 - 0.58 * N.gloom, gn = smoothstep(0.12, 0.8, n), Z = u.uZen.value, H = u.uHor.value, G = u.uGlow.value;
    u.uOver.value = ov; u.uEcl.value = ec; u.uMoonR.value = MOON_R * (1 + 1.5 * bl + 0.35 * ar); const b = env.weather.bolt; u.uBolt.value.set(b.x, b.y, b.z, b.k);
    for (const [q, key] of MOONLIT) { const c0 = NIGHT[key]; q.setRGB(c0[0][0], c0[0][1], c0[0][2]); tone(q, c0[1], bl); tone(q, c0[2], ar); }
    tone(Z, BLOOD.zen, bl); tone(H, BLOOD.hor, bl); tone(G, BLOOD.glow, bl); tone(Z, ARCANE.zen, ar); tone(H, ARCANE.hor, ar); tone(G, ARCANE.glow, ar); if (bl > 0) u.uStars.value *= 1 - 0.75 * bl;
    if (ec > 0) { const pd = 1 - 0.45 * smoothstep(0, 0.5, ec); Z.multiplyScalar(pd); H.multiplyScalar(pd); G.multiplyScalar(pd * pd); tone(Z, ECLIPSE.zen, tot); tone(H, ECLIPSE.hor, tot); tone(G, ECLIPSE.glow, tot); u.uStars.value = Math.max(u.uStars.value, 0.7 * tot); SHARED.uNight.value = n + (1 - n) * 0.8 * tot; }
    if (ov > 0) { const L = u.uOverLit.value, S = u.uOverShd.value; grey('zen', Z, ov * 0.96, gn, dim); grey('hor', H, ov * 0.94, gn, dim); grey('glow', G, ov * 0.92, gn, dim); L.setRGB(0, 0, 0); S.setRGB(0, 0, 0); grey('lit', L, 1, gn, dim); grey('shd', S, 1, gn, dim * dim);
      if (bl > 0) { tone(L, [0.13, 0.020, 0.016], bl); tone(S, [0.020, 0.004, 0.006], bl); } if (tot > 0) { tone(L, [0.075, 0.066, 0.085], tot); tone(S, [0.012, 0.012, 0.020], tot); } u.uStars.value *= 1 - ov; }
  }
  const pm = new THREE.PMREMGenerator(renderer), sc = new THREE.Scene(), d2 = new THREE.Mesh(geo, mk()); d2.frustumCulled = false; sc.add(d2); d2.material.toneMapped = false; d2.scale.setScalar(5);
  for (const n of steps) { apply(n); envs.push(pm.fromScene(sc, 0.015, 0.1, 100).texture); }
  // skies the weather brings get their own reflections, baked the first time they are needed: name -> [hour, channels]
  const RARE = { greyDay: [0, { over: 1, gloom: 0.35 }], greyNight: [1, { over: 1, gloom: 0.35 }], blood: [1, { blood: 1 }], arcane: [1, { arcane: 1 }], eclipse: [0, { eclipse: 1 }] }, rare = {};
  function bakeRare(name) { if (rare[name]) return rare[name]; const N = env.weather.now, keep = { ...N }, [n, v] = RARE[name]; for (const k in N) N[k] = v[k] || 0; apply(n); rare[name] = pm.fromScene(sc, 0.015, 0.1, 100).texture; Object.assign(N, keep); apply(env.night); return rare[name]; }
  const pickEnv = (n) => { const N = env.weather.now; return N.eclipse > 0.72 ? 'eclipse' : N.over > 0.5 ? (n < 0.5 ? 'greyDay' : 'greyNight') : N.blood * n > 0.5 ? 'blood' : N.arcane * n > 0.5 ? 'arcane' : null; };
  const focus = new THREE.Vector3(0, 10, 18), fw = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(), c = new THREE.Vector3(), col = new THREE.Color(); let half = 0, flick = 0;
  const sizes = [46, 78, 122];
  function shadowFrustum(dir) {
    camera.getWorldDirection(fw); const p = camera.position; let t = fw.y < -0.03 ? (p.y - (heightAt(p.x, p.z) > 6 ? 11 : 5)) / -fw.y : 90; t = clamp(t, 18, 230); const want = t < 38 ? 0 : t < 85 ? 1 : 2; const s = sizes[want]; if (s !== half) { half = s; const k = sh.camera; k.left = k.bottom = -s; k.right = k.top = s; k.updateProjectionMatrix(); sh.normalBias = 0.05 + s * 0.0011; sh.bias = -0.00034 - s * 0.0000022; }
    const reach = Math.min(t, s * 1.15); focus.copy(p).addScaledVector(fw, reach); focus.y = clamp(focus.y, 0, 16);
    rt.set(-dir.z, 0, dir.x).normalize(); up.crossVectors(dir, rt).normalize(); const tx = (2 * half) / sh.mapSize.x, a = Math.round(focus.dot(rt) / tx) * tx, b = Math.round(focus.dot(up) / tx) * tx, d = focus.dot(dir); c.set(0, 0, 0).addScaledVector(rt, a).addScaledVector(up, b).addScaledVector(dir, d);
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(dir, 240); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  }
  const dirNow = new THREE.Vector3();
  function update(dt, t) {
    const n = env.night, dk = env.darken || 0, fl = env.lightning || 0, N = env.weather.now, ov = N.over, bl = N.blood * n, ar = N.arcane * n, tot = smoothstep(0.42, 0.97, N.eclipse), gn = smoothstep(0.12, 0.8, n), dim = 1 - 0.5 * N.gloom; apply(n); u.uDark.value = dk; u.uFlash.value = fl; u.uCloud.value = 0.35 + 0.25 * n;
    if (n < 0.5) dirNow.copy(u.uSunPos.value); else dirNow.copy(u.uMoonPos.value); if (dirNow.y < 0.09) { dirNow.y = 0.09; dirNow.normalize(); }
    k3(K.sunCol, n, sun.color); let si = k1(K.sunI, n); if (N.eclipse > 0) si = lerp(si * (1 - 0.6 * smoothstep(0, 0.7, N.eclipse)), 1.55, tot); if (bl > 0) si *= 1 + 0.25 * bl; if (ov > 0) si *= 1 - lerp(0.84 * (1 + 0.12 * N.gloom), 0.32 + 0.30 * N.cover, gn) * ov;   // by night the clouds only soften the moon: the field has to stay readable
    tone(sun.color, BLOOD.sun, bl); tone(sun.color, ARCANE.sun, ar); tone(sun.color, ECLIPSE.sun, tot); if (ov > 0) grey('sun', sun.color, ov * 0.9 * (1 - bl) * (1 - tot), gn, 1); sun.intensity = si * (1 - 0.72 * dk) + fl * 3.2; if (fl > 0.02) sun.color.lerp(col.setRGB(0.7, 0.8, 1), Math.min(1, fl)); if (dk > 0) sun.color.lerp(col.setRGB(1, 0.32, 0.14), dk * 0.6);
    k3(K.hemS, n, hemi.color); k3(K.hemG, n, hemi.groundColor); let hi = k1(K.hemI, n), ei = k1(K.env, n); tone(hemi.color, BLOOD.hemS, bl); tone(hemi.groundColor, BLOOD.hemG, bl); tone(hemi.color, ARCANE.hemS, ar); tone(hemi.groundColor, ARCANE.hemG, ar); if (N.eclipse > 0) { hi = lerp(hi * (1 - 0.35 * smoothstep(0, 0.7, N.eclipse)), 1.75, tot); tone(hemi.color, ECLIPSE.hemS, tot); tone(hemi.groundColor, ECLIPSE.hemG, tot); ei = lerp(ei, 0.7, tot); }
    // by night a closed sky spreads the moonlight, so the field stays readable; lying snow gives back enough light by itself
    if (ov > 0) { const k = ov * (1 - 0.85 * bl) * (1 - 0.7 * tot); grey('hemS', hemi.color, k * 0.92, gn, 1); grey('hemG', hemi.groundColor, k * 0.92, gn, 1); hi *= 1 + ov * lerp(1.15 * dim, 0.24 - 0.60 * N.cover, gn); ei *= 1 + ov * lerp(0.35, 0, gn); }
    hemi.intensity = hi * (1 - 0.45 * dk) + fl * 0.9; scene.environmentIntensity = ei * (1 - 0.5 * dk);
    let i = 0, bd = 9; for (let q = 0; q < steps.length; q++) { const d = Math.abs(steps[q] - n); if (d < bd) { bd = d; i = q; } } const rareName = env.weather.any ? pickEnv(n) : null; if (rareName) i = rareName; if (i !== envI) { envI = i; scene.environment = rareName ? bakeRare(rareName) : envs[i]; }
    SHARED.uSunDir.value.copy(dirNow); SHARED.uSunColor.value.copy(sun.color).multiplyScalar(sun.intensity); SHARED.uAmbSky.value.copy(hemi.color).multiplyScalar(hemi.intensity); SHARED.uAmbGround.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);
    const FC = SHARED.uFogColor.value, FS = SHARED.uFogSun.value; k3(K.fog, n, FC); k3(K.fogS, n, FS);
    if (env.weather.any) { tone(FC, BLOOD.fog, bl); tone(FS, BLOOD.fogS, bl); tone(FC, ARCANE.fog, ar); tone(FS, ARCANE.fogS, ar); if (N.eclipse > 0) { const pd = 1 - 0.4 * smoothstep(0, 0.6, N.eclipse); FC.multiplyScalar(pd); FS.multiplyScalar(pd); tone(FC, ECLIPSE.fog, tot); tone(FS, ECLIPSE.fogS, tot); } const k = Math.max(ov, N.fog * 0.9, N.snow) * (1 - 0.8 * bl) * (1 - 0.6 * tot); const fd = lerp(dim, 1, gn * 0.8); grey('fog', FC, k * 0.95, gn, fd); grey('fogS', FS, k * 0.95, gn, fd); if (N.snow > 0) { const m = 1 + N.snow * lerp(0.10, 0.75, gn); FC.multiplyScalar(m); FS.multiplyScalar(m); } if (N.dust > 0) tone(FC, [0.30, 0.235, 0.16], N.dust * 0.7, lerp(1, 0.16, n)); } if (dk > 0) { SHARED.uFogColor.value.multiplyScalar(1 - 0.55 * dk); SHARED.uFogSun.value.lerp(col.setRGB(0.55, 0.16, 0.06), dk * 0.7); } if (fl > 0) SHARED.uFogColor.value.addScalar(fl * 0.10); SHARED.uFogDensity.value = k1(K.dens, n) + (ov * 0.00035 + N.rain * 0.0013 + N.fog * 0.0021 + N.snow * 0.0028 + bl * 0.0007 + ar * 0.0004 + tot * 0.0007 + N.dust * 0.0022); SHARED.uFogHeight.value = 0.030 - 0.014 * N.snow - 0.006 * N.rain; SHARED.uWet.value = Math.max(k1(K.wet, n), N.wet);
    const on = Math.max(smoothstep(0.18, 0.6, n), smoothstep(0.3, 0.8, ov * N.gloom + N.fog * 0.5 + N.snow * 0.5) * 0.7, smoothstep(0.25, 0.75, tot)); PROP_GLOW.value = on; flick = t; for (let q = 0; q < torches.length; q++) { const f = 0.84 + 0.10 * Math.sin(flick * (9.1 + q) + q * 7) + 0.06 * Math.sin(flick * (17.3 + q * 1.7) + q * 3); torches[q].intensity = on * f * (q === 5 ? 62 : 52); }
    shadowFrustum(dirNow);
    // shadows refresh every second frame; at once when the frustum moves, resizes or the sun jumps
    if (Math.hypot(focus.x - seen.x, focus.y - seen.y, focus.z - seen.z) > 5 || seen.w !== half || (odd ^= 1)) { seen.set(focus.x, focus.y, focus.z, half); smap.needsUpdate = true; }
  }
  return { prepare: bakeRare, dome, sun, hemi, torches, update, focus, onQuality(q) { if (sh.mapSize.x !== q.shadow) { sh.mapSize.set(q.shadow, q.shadow); if (sh.map) { sh.map.dispose(); sh.map = null; } half = 0; } } };
}
export function animateEnv(env, dt) {   // ~7 s from day to night, eased at both ends
  if (env.night === env.target) return; const d = env.target - env.night, sp = dt / 7; env.night = Math.abs(d) <= sp ? env.target : env.night + Math.sign(d) * sp;
}
export { damp };
