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
uniform vec3 uSunPos,uMoonPos,uZen,uHor,uGlow,uGroundCol; uniform float uCloud,uDark,uFlash,uStars;
float cld(vec2 p){ vec4 a=texture2D(uNoiseTex,p); vec4 b=texture2D(uNoiseTex,p*2.7+.31); vec4 c=texture2D(uNoiseTex,p*7.3+.11); return a.r*.56+b.r*.29+c.r*.15; }
vec3 skyColor(vec3 rd){
  float up=rd.y,u=max(up,0.); float ss=dot(rd,uSunPos),sm=dot(rd,uMoonPos); vec3 hz=mix(uHor,uGlow,pow(sat(ss*.5+.5),4.)*.85);
  vec3 c=mix(uZen,hz,exp(-u*4.2)); c=mix(c,hz*1.08,exp(-u*16.)*.7);
  float dn=1.-uNight; c+=uGlow*(pow(sat(ss),10.)*.30+pow(sat(ss),90.)*.75)*smoothstep(1.,.35,uNight); c+=vec3(.16,.22,.36)*(pow(sat(sm),24.)*.22+pow(sat(sm),400.)*.7)*uNight;
  // stars
  if(uStars>.01&&up>0.){ vec3 q=rd*150.; vec3 id=floor(q); float r=hash31(id); vec3 f=fract(q)-.5-(hash33(id)-.5)*.6; float st=smoothstep(.992,1.,r)*smoothstep(.22,.02,length(f)); float tw=.7+.3*sin(uTime*(2.+r*5.)+r*600.); c+=st*tw*uStars*mix(vec3(.75,.85,1.),vec3(1.,.86,.7),hash11(r*77.))*1.2*smoothstep(.02,.22,up); float mw=texture2D(uNoiseTex,rd.xz*.9+rd.y*.3).r; c+=vec3(.020,.026,.045)*uStars*smoothstep(.35,0.,abs(dot(rd,normalize(vec3(.6,.35,-.7)))))*mw; }
  // sun and moon discs
  c+=vec3(1.,.80,.52)*28.*smoothstep(.99985,.99994,ss)*smoothstep(-.02,.02,up)*(1.-uNight);
  { vec3 mx=normalize(cross(vec3(0.,1.,0.),uMoonPos)),my=cross(uMoonPos,mx); vec2 q=vec2(dot(rd,mx),dot(rd,my))/.027; float d=length(q); if(d<1.&&sm>0.){ vec3 nn=vec3(q,sqrt(1.-d*d)); float lit=smoothstep(-.12,.35,dot(nn,normalize(vec3(.55,.25,.75)))); float cr=texture2D(uNoiseTex,q*.17+.4).r*.6+texture2D(uCellTex,q*.10+.2).r*.5; c=mix(c,vec3(.80,.88,1.)*(1.75*lit*(.55+.6*cr)+.03),smoothstep(1.,.95,d)*uNight); } }
  // two cloud decks: high streaks and lit cumulus banks
  if(up>.012){ vec2 w=uWind.xy*uTime; vec2 cp=rd.xz/(up+.16); vec3 key=mix(uSunPos,uMoonPos,step(.5,uNight)); vec2 ld=normalize(key.xz+1e-3)*.012; float fade=smoothstep(.012,.13,up);
    float hi=texture2D(uNoiseTex,cp*vec2(.050,.020)+w*.00035).g*texture2D(uNoiseTex,cp*vec2(.11,.06)+w*.0005+.5).r; c=mix(c,mix(uHor*1.05,uGlow*1.25,pow(sat(ss*.5+.5),3.)),smoothstep(.20,.62,hi)*.38*fade);
    vec2 q=cp*.052+w*.00065+.17; float d0=cld(q); float cov=mix(.54,.40,uCloud); float den=smoothstep(cov,cov+.20,d0); if(den>.003){ float d1=cld(q+ld),d2=cld(q+ld*2.4); float sh=exp(-max(0.,(d1+d2)*.5-cov)*8.5); float edge=1.-smoothstep(cov,cov+.13,d0); float sc=dot(rd,key);
        vec3 lit=mix(uGlow*1.35+vec3(.16),vec3(.13,.18,.30),uNight), shd=mix(uZen*.75+uHor*.28,vec3(.014,.022,.042),uNight); vec3 cc=mix(shd,lit,sh*.85+.15*edge); cc+=lit*edge*pow(sat(sc),6.)*1.1; c=mix(c,cc,den*.90*fade); c+=uFlash*den*vec3(.6,.7,1.)*2.2; } }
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
const TORCHES = [[-4.5, 5.0, 41.2], [4.5, 5.0, 41.2], [-22.9, 3.9, 36.6], [22.9, 3.9, 36.6], [0, 6.9, -1.7], [0, 3.0, 14]];

export function buildSky(game, env) {
  const { scene, renderer, camera } = game; const u = { uSunPos: { value: new THREE.Vector3() }, uMoonPos: { value: new THREE.Vector3(0.50, 0.60, 0.62).normalize() }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uGroundCol: { value: new THREE.Color(0.1, 0.09, 0.06) }, uCloud: { value: 0.35 }, uDark: { value: 0 }, uFlash: { value: 0 }, uStars: { value: 0 } };
  const mk = () => new THREE.ShaderMaterial({ uniforms: withShared(u), side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; gl_Position.z*=.999995; }', fragmentShader: `${GLSL_NOISE}\n${GLSL_SHARED}\n${SKY_GLSL}\nvarying vec3 vD; void main(){ gl_FragColor=vec4(skyColor(normalize(vD)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const geo = new THREE.SphereGeometry(10, 48, 24), dome = new THREE.Mesh(geo, mk()); dome.name = 'sky'; dome.frustumCulled = false; dome.renderOrder = 900; dome.matrixAutoUpdate = false; scene.add(dome); scene.background = null;
  const sun = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); sun.castShadow = true; const sh = sun.shadow; sh.mapSize.set(game.quality.shadow, game.quality.shadow); sh.camera.near = 5; sh.camera.far = 520; sh.radius = 1.6; scene.add(sun, sun.target, hemi); const smap = game.renderer.shadowMap, seen = new THREE.Vector4(1e9, 0, 0, 0); let odd = 0; smap.autoUpdate = false;
  const torches = TORCHES.map(([x, y, z]) => { const l = new THREE.PointLight(new THREE.Color().setRGB(1, 0.55, 0.22), 0, 38, 1.55); l.position.set(x, PLATEAU_Y + y, z); scene.add(l); return l; });
  // ---- reflections: five prefiltered skies baked at start, swapped as the night falls
  const envs = [], steps = [0, 0.3, 0.5, 0.75, 1]; let envI = -1;
  const day = new THREE.Vector3(-0.70, 0.46, 0.40).normalize(), set3 = new THREE.Vector3(-0.84, -0.03, 0.34).normalize();
  function apply(n) {
    const e = smoothstep(0, 0.52, n); u.uSunPos.value.copy(day).lerp(set3, e).normalize(); k3(K.zen, n, u.uZen.value); k3(K.hor, n, u.uHor.value); k3(K.glow, n, u.uGlow.value); k3(K.hemG, n, u.uGroundCol.value); u.uGroundCol.value.multiplyScalar(0.55); u.uStars.value = smoothstep(0.55, 0.95, n); SHARED.uNight.value = n;
  }
  { const pm = new THREE.PMREMGenerator(renderer), sc = new THREE.Scene(), d2 = new THREE.Mesh(geo, mk()); d2.frustumCulled = false; sc.add(d2); d2.material.toneMapped = false; d2.scale.setScalar(5); for (const n of steps) { apply(n); envs.push(pm.fromScene(sc, 0.015, 0.1, 100).texture); } pm.dispose(); d2.material.dispose(); }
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
    const n = env.night, dk = env.darken || 0, fl = env.lightning || 0; apply(n); u.uDark.value = dk; u.uFlash.value = fl; u.uCloud.value = 0.35 + 0.25 * n;
    if (n < 0.5) dirNow.copy(u.uSunPos.value); else dirNow.copy(u.uMoonPos.value); if (dirNow.y < 0.09) { dirNow.y = 0.09; dirNow.normalize(); }
    k3(K.sunCol, n, sun.color); sun.intensity = k1(K.sunI, n) * (1 - 0.72 * dk) + fl * 3.2; if (fl > 0.02) sun.color.lerp(col.setRGB(0.7, 0.8, 1), Math.min(1, fl)); if (dk > 0) sun.color.lerp(col.setRGB(1, 0.32, 0.14), dk * 0.6);
    k3(K.hemS, n, hemi.color); k3(K.hemG, n, hemi.groundColor); hemi.intensity = k1(K.hemI, n) * (1 - 0.45 * dk) + fl * 0.9; scene.environmentIntensity = k1(K.env, n) * (1 - 0.5 * dk);
    let i = 0, bd = 9; for (let q = 0; q < steps.length; q++) { const d = Math.abs(steps[q] - n); if (d < bd) { bd = d; i = q; } } if (i !== envI) { envI = i; scene.environment = envs[i]; }
    SHARED.uSunDir.value.copy(dirNow); SHARED.uSunColor.value.copy(sun.color).multiplyScalar(sun.intensity); SHARED.uAmbSky.value.copy(hemi.color).multiplyScalar(hemi.intensity); SHARED.uAmbGround.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);
    k3(K.fog, n, SHARED.uFogColor.value); k3(K.fogS, n, SHARED.uFogSun.value); if (dk > 0) { SHARED.uFogColor.value.multiplyScalar(1 - 0.55 * dk); SHARED.uFogSun.value.lerp(col.setRGB(0.55, 0.16, 0.06), dk * 0.7); } if (fl > 0) SHARED.uFogColor.value.addScalar(fl * 0.10); SHARED.uFogDensity.value = k1(K.dens, n); SHARED.uFogHeight.value = 0.030; SHARED.uWet.value = k1(K.wet, n);
    const on = smoothstep(0.18, 0.6, n); PROP_GLOW.value = on; flick = t; for (let q = 0; q < torches.length; q++) { const f = 0.84 + 0.10 * Math.sin(flick * (9.1 + q) + q * 7) + 0.06 * Math.sin(flick * (17.3 + q * 1.7) + q * 3); torches[q].intensity = on * f * (q === 5 ? 62 : 52); }
    shadowFrustum(dirNow);
    // shadows refresh every second frame; at once when the frustum moves, resizes or the sun jumps
    if (Math.hypot(focus.x - seen.x, focus.y - seen.y, focus.z - seen.z) > 5 || seen.w !== half || (odd ^= 1)) { seen.set(focus.x, focus.y, focus.z, half); smap.needsUpdate = true; }
  }
  return { dome, sun, hemi, torches, update, focus, onQuality(q) { if (sh.mapSize.x !== q.shadow) { sh.mapSize.set(q.shadow, q.shadow); if (sh.map) { sh.map.dispose(); sh.map = null; } half = 0; } } };
}
export function animateEnv(env, dt) {   // ~7 s from day to night, eased at both ends
  if (env.night === env.target) return; const d = env.target - env.night, sp = dt / 7; env.night = Math.abs(d) <= sp ? env.target : env.night + Math.sign(d) * sp;
}
export { damp };
