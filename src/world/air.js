import * as THREE from 'three';
import { SHARED, withShared } from '@core/shared.js';
import { clamp, lerp, makeRng, smoothstep, damp } from '@core/utils.js';
import { FXU, GLSL_FX, GLSL_FX_VERT, HEAD, TAIL, PREMULT } from '@fx/common.js';
// ============================================================================
// THE AIR — what hangs in it and what falls through it. Two draw calls at most, none in fair weather.
//   · fog banks: one full-screen pass at half resolution walks through a ground-hugging noise volume (fog, blood mist, wild magic, driven snow), lit by the
//     hour, by lightning and by the nearest fires, stopped by whatever stands in front (scene depth). It follows the terrain: thick in the valley, thin on the hill.
//   · rain or snow: one instanced mesh in three nested boxes around the camera (near streaks, middle distance, far curtains) plus drops bursting on the ground.
// ============================================================================
const HALO = 10, BOX = [22, 66, 184], G = 9.8;

export function buildAir(game, weather) {
  const N = weather.now, layers = game.fx.layers, rng = makeRng(4711), cam = game.camera;
  // ---- fog volume ------------------------------------------------------------
  const F = { ...FXU, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uTop: { value: 6 }, uThr: { value: 0.4 }, uDrive: { value: 0 }, uDrift: { value: new THREE.Vector2() }, uGust: { value: new THREE.Vector2() }, uTone: { value: new THREE.Color(1, 1, 1) }, uFire: { value: 0 }, uSteps: { value: 12 }, uBoltK: { value: 0 }, uHalo: { value: Array.from({ length: HALO }, () => new THREE.Vector4(0, -999, 0, 0)) } };
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const fog = new THREE.Mesh(tri, new THREE.ShaderMaterial({ name: 'fogBanks', uniforms: withShared(F), ...PREMULT, depthTest: false,
    vertexShader: 'uniform vec3 uRight,uUp,uFwd; varying vec3 vRay; void main(){ vRay=uFwd+uRight*position.x+uUp*position.y; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */`precision highp float; ${HEAD}${GLSL_FX}
      varying vec3 vRay; uniform float uAmt,uTop,uThr,uDrive,uFire,uBoltK; uniform int uSteps; uniform vec2 uDrift,uGust; uniform vec3 uTone; uniform vec4 uHalo[${HALO}];
      // white noise minus its neighbours: grain without clumps or hatching, so the few steps of the march leave no pattern
      float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float grain(vec2 p){ return clamp(.5+(h1(p)-.25*(h1(p+vec2(1.,0.))+h1(p-vec2(1.,0.))+h1(p+vec2(0.,1.))+h1(p-vec2(0.,1.))))*.62,0.,1.); }
      // x: density, y: height above the ground
      vec2 bank(vec3 p,float lod){ float g=terrainH(p.xz),h=max(p.y-max(g,-3.4),0.); vec2 q=p.xz*.0068+uDrift; vec4 a=textureLod(uNoiseTex,q+p.y*.0022,lod),b=textureLod(uNoiseTex,p.xz*.0245+uDrift*2.4-p.y*.012+a.gb*.06,lod); float n=a.r*.62+b.b*.38; float top=uTop*(.35+1.5*a.r); float d=smoothstep(uThr,uThr+.24,n+.06*exp(-h*.35))*exp(-h/top);
        d+=smoothstep(9.,-3.,p.y)*exp(-h/(top*1.3))*.55;      // the valley floor keeps it
        if(uDrive>0.){ vec2 wd=normalize(uWind.xy); vec2 r=vec2(dot(p.xz,wd),dot(p.xz,vec2(-wd.y,wd.x))); float s=textureLod(uNoiseTex,vec2(r.x*.0065-uGust.x,r.y*.021+h*.02),lod).r*.6+textureLod(uNoiseTex,vec2(r.x*.021-uGust.y,r.y*.074-h*.05),lod).b*.4; d=mix(d,smoothstep(.36,.68,s)*(exp(-h*.34)*1.15+exp(-h*.045)*.30)*smoothstep(46.,30.,p.y),uDrive); }
        return vec2(d,h); }
      void main(){
        float len=length(vRay); vec3 rd=vRay/len; float far=min(sceneZ()*len,460.); float t0=0.; float roof=uTop*4.6+13.; if(uDrive>0.) roof=mix(roof,46.,uDrive);
        if(cameraPosition.y>roof){ if(rd.y>-1e-3) discard; t0=(roof-cameraPosition.y)/rd.y; } else if(rd.y>1e-3) far=min(far,(roof-cameraPosition.y)/rd.y);
        if(far<=t0) discard;
        float j=grain(floor(gl_FragCoord.xy)),T=1.; float low=smoothstep(14.,42.,cameraPosition.y);   // from high up the fog lies at the far end of the ray: most steps go there
         vec3 L=vec3(0.); int n=uSteps; float fn=float(n),span=far-t0,pt=t0; float s=max(dot(rd,uSunDir),0.); vec3 sun=uFogSun*(.35+1.7*pow(s,6.)); vec3 base=(uFogColor*1.06+uAmbSky*.10)*uTone;
        for(int i=0;i<20;i++){ if(i>=n||T<.03) break; float f=(float(i)+1.)/fn; float e=t0+span*f*mix(.28+.72*f,1.74-.74*f,low); float t=mix(pt,e,j); float dt=e-pt; pt=e; vec3 p=cameraPosition+rd*t; vec2 b=bank(p,clamp(t*.012,0.,4.)); if(b.x<.004) continue; float a=1.-exp(-b.x*uAmt*dt); float hi=sat(b.y/uTop); vec3 c=mix(base*.80,base*1.10+sun*.22*uTone,hi*.8+.2*(1.-b.x)); L+=T*a*c; T*=1.-a; }
        // fires glow in the mist: the light a ray gathers while it passes one, in closed form
        if(uFire>0.){ vec3 g=vec3(0.); for(int i=0;i<${HALO};i++){ vec4 q=uHalo[i]; if(q.w<=0.) continue; vec3 o=q.xyz-cameraPosition; float b=dot(o,rd),c=max(sqrt(max(dot(o,o)-b*b,0.)),.55); float I=atan(far*c,c*c-b*(far-b))/c; g+=vec3(1.,.46,.15)*q.w*max(I-.09,0.); } L+=g*uFire; }
        L+=vec3(.55,.66,1.)*uBoltK*(1.-T);
        gl_FragColor=vec4(L,1.-T); }` }));
  // ---- rain and snow ---------------------------------------------------------
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const PART = [2600, 5200, 7600, 1500], total = PART.reduce((a, b) => a + b, 0), R = new Float32Array(total * 4), T = new Float32Array(total);
  // the kinds are shuffled, so drawing fewer instances thins all of them alike
  { const kinds = []; PART.forEach((n, k) => { for (let i = 0; i < n; i++) kinds.push(k); }); for (let i = total - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0, t = kinds[i]; kinds[i] = kinds[j]; kinds[j] = t; } for (let i = 0; i < total; i++) { T[i] = kinds[i]; for (let k = 0; k < 4; k++) R[i * 4 + k] = rng(); } }
  quad.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 4)); quad.setAttribute('aT', new THREE.InstancedBufferAttribute(T, 1)); quad.instanceCount = total;
  const P = { ...FXU, uVel: { value: new THREE.Vector3(0, -18, 0) }, uOff: { value: BOX.map(() => new THREE.Vector3()) }, uMid: { value: BOX.map(() => new THREE.Vector3()) }, uSpot: { value: new THREE.Vector3() }, uPx: { value: 0.001 }, uK: { value: 0 }, uFire: F.uFire, uHalo: F.uHalo, uTintP: { value: new THREE.Color(1, 1, 1) } };
  const fall = (snow) => new THREE.ShaderMaterial({ name: snow ? 'snowfall' : 'rainfall', uniforms: withShared(P), ...PREMULT, depthTest: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`${HEAD}${GLSL_FX_VERT}
      attribute vec4 aR; attribute float aT; uniform vec3 uVel,uOff[3],uMid[3],uSpot,uTintP; uniform float uPx,uK,uFire; uniform vec4 uHalo[${HALO}]; varying vec2 vQ; varying vec4 vC; varying vec2 vZ;
      vec3 fires(vec3 p){ if(uFire<=0.) return vec3(0.); vec3 s=vec3(0.); for(int i=0;i<${HALO};i++){ vec4 q=uHalo[i]; if(q.w<=0.) continue; vec3 d=q.xyz-p; s+=vec3(1.,.48,.17)*q.w*4.2/(1.5+dot(d,d)); } return s; }
      void main(){ vQ=position.xy; vC=vec4(0.); vZ=vec2(0.); gl_Position=vec4(0.,0.,2.,0.); if(fract(aR.w*61.7)>uK) return;
        int k=int(aT+.5); vec3 p; vec3 X,Y; float a=1.; vec3 lit=uAmbSky*.62+uAmbGround*.12+uSunColor*.055;
        if(k==3){ ${snow ? 'return;' : /* glsl */`float t=uTime*(2.6+aR.x)+aR.w*31.; float id=floor(t),f=t-id; vec2 h=hash22(vec2(id*1.7+aR.y*97.,aR.z*131.)); p=vec3(uSpot.x+(h.x-.5)*52.,0.,uSpot.z+(h.y-.5)*52.); p.y=terrainH(p.xz)+.01; float d=distance(p,cameraPosition); if(d>38.||p.y<-3.) return; float sz=mix(.028,.062,aR.x)*(.6+f*.7); X=normalize(cross(cameraPosition-p,vec3(0.,1.,0.)))*sz; Y=vec3(0.,sz*1.15,0.); p+=Y; a=(1.-f)*(1.-f)*.55*smoothstep(38.,14.,d); vZ.x=1.+f;`} }
        else { float S=k==0?${BOX[0]}.:k==1?${BOX[1]}.:${BOX[2]}.; vec3 C=uMid[k]; vec3 r=fract((aR.xyz*S+uOff[k]-C)/S)-.5; p=C+r*S; ${snow ? 'p+=vec3(sin(uTime*1.3+aR.w*40.),sin(uTime*.9+aR.x*50.)*.5,cos(uTime*1.1+aR.y*60.))*(.22+.05*S*.1);' : ''}
          vec3 e=abs(r)*2.; a=(1.-smoothstep(.72,1.,max(e.x,max(e.y,e.z)))); vec3 toC=cameraPosition-p; float d=length(toC); if(d<.45||a<=0.) return; if(abs(p.x)<200.&&abs(p.z)<200.&&p.y<terrainH(p.xz)) return;
          vec3 ax=normalize(uVel); vec2 near=k==0?vec2(3.,7.):k==1?vec2(6.,11.):vec2(12.,22.); float px=uPx*d; vec3 sd=normalize(cross(ax,toC));
          ${snow ? /* glsl */`float r0=mix(.013,.030,aR.w*aR.w)*(k==0?1.:k==1?1.5:2.6); float w=clamp(r0,px*.75,px*4.5); float ln=w+length(uVel)*.0052*(k==2?1.7:1.); a*=min(1.,r0/w*1.5)*(k==2?.70:.92)*smoothstep(near.x*.6,near.y*.7,d); X=sd*w; Y=ax*ln; vZ.x=0.; lit=uAmbSky*.80+uAmbGround*.25+uSunColor*.20;`
      : /* glsl */`float w0=(k==0?.0032:k==1?.0075:.018); float w=clamp(w0,px*.62,px*1.15); float ln=min(length(uVel)*(k==0?.0085:k==1?.0145:.026)*(.7+.6*aR.w),px*52.); a*=max(min(1.,w0/w*1.25),.30)*(k==0?.30:k==1?.34:.30)*smoothstep(near.x,near.y,d); X=sd*w; Y=ax*ln; vZ.x=0.;`} }
        vec3 q=p+X*position.x+Y*position.y; vec4 mv=viewMatrix*vec4(q,1.); vZ.y=-mv.z; lit+=fires(p)+flashLight(p)*.5; lit*=uTintP; float at=atmosphereAmount(p); vC=vec4(mix(lit,uFogColor,at*.6),a*(1.-at*.72)); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: /* glsl */`precision highp float; ${HEAD}${GLSL_FX} varying vec2 vQ; varying vec4 vC; varying vec2 vZ;
      void main(){ float z=sceneZ(); if(vZ.y>z+.02) discard; float a;
        ${snow ? 'a=smoothstep(1.,.25,length(vQ));' : /* glsl */`if(vZ.x>0.){ float f=vZ.x-1.; a=0.; vec2 q=vec2(vQ.x,vQ.y*.5+.5); for(int i=0;i<3;i++){ float s=float(i)-1.; float x=s*(.2+.5*f),y=(1.-s*s*.4)*(1.5*f-1.3*f*f); float r=length((q-vec2(x,y))*vec2(1.,.75)); a+=.55*exp(-r*r*14.); } float rg=length(q*vec2(1.,3.4))-.2-.6*f; a+=.6*exp(-rg*rg*42.); a=min(a,1.)*smoothstep(1.,.6,max(abs(vQ.x),abs(vQ.y))); } else a=(1.-vQ.x*vQ.x)*smoothstep(1.,.35,abs(vQ.y));`}
        a*=vC.a; if(a<.004) discard; gl_FragColor=vec4(vC.rgb*a,a);${TAIL}}` });
  const mats = { rain: fall(false), snow: fall(true) }, drops = new THREE.Mesh(quad, mats.rain);
  for (const m of [fog, drops]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.name = m === fog ? 'fogBanks' : 'precipitation'; } fog.renderOrder = -50; drops.renderOrder = 60;
  layers.smoke.add(fog); layers.glow.add(drops);
  // the camera moves after the world has been updated, so whatever hangs on it is written right before drawing
  fog.onBeforeRender = (r, s, c) => { const t = Math.tan((c.fov * Math.PI) / 360), e = c.matrixWorld.elements; F.uRight.value.set(e[0], e[1], e[2]).multiplyScalar(t * c.aspect); F.uUp.value.set(e[4], e[5], e[6]).multiplyScalar(t); F.uFwd.value.set(-e[8], -e[9], -e[10]); fog.material.uniformsNeedUpdate = true; };
  drops.onBeforeRender = (r, s, c) => {
    const e = c.matrixWorld.elements, p = c.position; fw.set(-e[8], -e[9], -e[10]); for (let k = 0; k < 3; k++) P.uMid.value[k].copy(p).addScaledVector(fw, BOX[k] * 0.36);
    const t = fw.y < -0.05 ? Math.min(40, Math.max(6, (p.y - 11) / -fw.y)) : 20; P.uSpot.value.set(p.x + fw.x * t, 0, p.z + fw.z * t); P.uPx.value = (2 * Math.tan((c.fov * Math.PI) / 360)) / Math.max(200, r.domElement.height); drops.material.uniformsNeedUpdate = true;
  };
  // ---- the fires nearest to where the player looks light the mist -----------------
  const fires = game.world.fires, best = new Float32Array(HALO); let haloT = 0;
  function halos() {
    const p = cam.position, H = F.uHalo.value; let n = 0; best.fill(1e9);
    for (const f of fires) { if (f.kind === 'window' || !f.position) continue; const q = f.position, d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2; if (n === HALO && d >= best[HALO - 1]) continue; let i = Math.min(n, HALO - 1); while (i > 0 && best[i - 1] > d) { best[i] = best[i - 1]; H[i].copy(H[i - 1]); i--; } best[i] = d; H[i].set(q.x, q.y + 0.4 * (f.scale || 1), q.z, f.kind === 'torch' ? 0.55 : 1); if (n < HALO) n++; }
    for (; n < HALO; n++) H[n].w = 0;
  }
  let part = game.quality.particles ?? 1, high = 0; const fw = new THREE.Vector3();
  const steps = () => { F.uSteps.value = game.quality.ao ? 14 : part > 0.5 ? 11 : 8; };
  const air = {
    fog, drops, materials: mats, uniforms: { F, P },
    get drawCalls() { return (fog.visible ? 1 : 0) + (drops.visible ? 1 : 0); },
    update(dt) {
      const mist = N.fog + N.blood * 0.42 + N.arcane * 0.40 + N.eclipse * 0.34 + N.rain * 0.24 + N.dust * 0.35, drive = N.snow, amt = Math.max(N.fog * lerp(0.031, 0.047, SHARED.uNight.value), N.blood * 0.017, N.arcane * 0.016, N.eclipse * 0.014, N.rain * 0.0090, N.dust * 0.020, drive * 0.019); fog.visible = amt > 0.0004; const falling = Math.max(N.rain, N.snow); drops.visible = falling > 0.01;
      const W = SHARED.uWind.value, wx = W.x * W.z, wz = W.y * W.z;
      if (fog.visible) {
        F.uAmt.value = amt; F.uDrive.value = drive > 0.01 && drive >= N.fog ? smoothstep(0, 0.4, drive) : 0; F.uTop.value = 2.6 + 3.6 * N.fog + 1.2 * N.arcane + 2.4 * N.dust; F.uThr.value = 0.50 - 0.13 * clamp(mist); F.uDrift.value.x -= dt * wx * 0.0068 * 1.15; F.uDrift.value.y -= dt * wz * 0.0068 * 1.15; F.uGust.value.x += dt * W.z * 0.0065 * 7.5; F.uGust.value.y += dt * W.z * 0.021 * 6.5;
        const c = F.uTone.value.setRGB(1, 1, 1); if (N.blood > 0) c.setRGB(1 + 0.9 * N.blood, 1 - 0.25 * N.blood, 1 - 0.2 * N.blood); if (N.arcane > 0) c.setRGB(1 + 0.15 * N.arcane, 1, 1 + 0.7 * N.arcane); if (drive > 0) c.multiplyScalar(1 + 0.12 * drive);
        F.uBoltK.value = game.world.env.lightning * 0.5; steps();
      }
      if (fog.visible || drops.visible) { F.uFire.value = 0.11 * smoothstep(0.15, 0.6, SHARED.uNight.value) * clamp(mist * 1.2 + drive * 0.5) + (drops.visible ? 0.02 : 0); if ((haloT -= dt) <= 0) { haloT = 0.4; halos(); } }
      if (drops.visible) {
        const snow = N.snow > N.rain; drops.material = snow ? mats.snow : mats.rain; const v = P.uVel.value; if (snow) v.set(wx * 3.1, -2.1 - 0.5 * W.z, wz * 3.1); else v.set(wx * 2.6, -19, wz * 2.6);
        for (let k = 0; k < 3; k++) { const S = BOX[k], o = P.uOff.value[k]; o.x = (o.x + v.x * dt) % S; o.y = (o.y + v.y * dt) % S; o.z = (o.z + v.z * dt) % S; }
        P.uK.value = Math.min(1, falling * 1.05); quad.instanceCount = Math.round(total * clamp(0.30 + 0.70 * part)); const night = SHARED.uNight.value; P.uTintP.value.setRGB(1, 1, 1).multiplyScalar(snow ? 1 : 1.15 + 0.5 * night);
      }
    },
    onQuality(q) { part = q.particles ?? 1; },
    reset() { fog.visible = drops.visible = false; F.uDrift.value.set(0, 0); F.uGust.value.set(0, 0); haloT = 0; },
  };
  steps(); return air;
}
