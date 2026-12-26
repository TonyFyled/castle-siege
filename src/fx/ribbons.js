import * as THREE from 'three';
import { SHARED, withShared } from '@core/shared.js';
import { FXU, GLSL_FX, HEAD, TAIL, PREMULT, rnd, srnd } from './common.js';
// Camera-facing mitred ribbons in one draw: projectile streaks, lightning (jagged, branching, re-jittered) and magic beams.
const F = 24, MAXSEG = 1500, NP = 12;
export class Ribbons {
  constructor() {
    this.arr = new Float32Array(MAXSEG * F); this.buf = new THREE.InstancedInterleavedBuffer(this.arr, F, 1); this.buf.setUsage(THREE.DynamicDrawUsage); this.n = 0; this.first = true;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ['iP', 'iA', 'iB', 'iN', 'iC', 'iD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))); g.instanceCount = 0;
    this.uniforms = withShared({ ...FXU, uPix: { value: 0.001 } });
    const m = new THREE.ShaderMaterial({ uniforms: this.uniforms, depthTest: false, side: THREE.DoubleSide, ...PREMULT, vertexShader: /* glsl */`${HEAD}
      attribute vec4 iP,iA,iB,iN,iC,iD; uniform float uPix; varying vec2 vS; varying vec4 vCol; varying vec4 vI; varying float vZ;
      void main(){ float e=position.x; vec3 a=iA.xyz,b=iB.xyz,p=mix(a,b,e); vec3 t1=b-a,t0=e<.5?a-iP.xyz:iN.xyz-b; float l0=length(t0),l1=length(t1); vec3 T=normalize(t1/max(l1,1e-4)+(l0>1e-4?t0/l0:vec3(0.))+vec3(1e-5));
        vec3 V=normalize(cameraPosition-p); vec3 S=cross(T,V); float sl=length(S); S=sl>1e-3?S/sl:vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        float z=-(viewMatrix*vec4(p,1.)).z; float w=mix(iA.w,iB.w,e),mn=z*uPix*.8,th=1.; if(w<mn){ th=w/mn; w=mn; } p+=S*w*position.y;
        vec4 vp=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*vp; vZ=-vp.z; vS=vec2(position.y,mix(iD.z,iD.w,e)); vCol=vec4(iC.rgb,mix(iC.a,iD.x,e)*th*(1.-atmosphereAmount(p))); vI=vec4(iD.y,iD.z,0.,0.); }`,
      fragmentShader: /* glsl */`precision highp float; ${HEAD}${GLSL_FX} varying vec2 vS; varying vec4 vCol; varying vec4 vI; varying float vZ;
      void main(){ if(sceneZ()<vZ-.06) discard; float s=min(abs(vS.x),1.),k=vI.x; vec3 c=vCol.rgb; float I=0.,al=0.;
        if(k<.5){ I=1.-s; I*=I*(1.5-.5*I); al=I*.55; c*=.35*uSunColor+uAmbSky*.6+.08; }
        else if(k<1.5){ float core=1.-smoothstep(.015,.10,s); float g=pow(1.-s,3.8); I=1.; c=c*g*.55+mix(c,vec3(dot(c,vec3(.34))),.75)*core*2.2; }
        else if(k<2.5){ float n=texture2D(uNoiseTex,vec2(vS.y*.7-uTime*1.6,vS.x*.12+uTime*.13)).r; float g=pow(1.-s,2.)*(.35+1.1*n); I=1.; c=c*g+c*(1.-smoothstep(.0,.22+.1*n,s))*1.4; }
        else { float n=texture2D(uNoiseTex,vec2(vS.y*.9-uTime*.9,vS.x*.2+vI.y)).r*.7+texture2D(uNoiseTex,vec2(vS.y*2.1-uTime*1.7,vS.x*.4)).b*.3; float e=smoothstep(.0,.6,(1.-s)*1.3+(n-.6)); I=e; al=e*.25; c=fireRamp(e*(.25+vCol.a*.9))*c; }
        gl_FragColor=vec4(c*I*vCol.a,al*vCol.a); ${TAIL} }` });
    m.name = 'fx-ribbons'; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    this.trails = []; this.freeTrails = []; for (let i = 0; i < 150; i++) this.freeTrails.push({ pts: new Float32Array(NP * 4), n: 0, ref: null, on: false, dead: false, w: 0.05, life: 0.2, col: new THREE.Color(), a: 0.5, kind: 0, t: 0 });
    this.bolts = []; this.freeBolts = []; for (let i = 0; i < 28; i++) this.freeBolts.push({ anc: new Float32Array(3 * 24), na: 0, pts: new Float32Array(3 * 260), seg: new Int16Array(64), ns: 0, sw: new Float32Array(64), st: new Int16Array(24), sn: new Int16Array(24), t: 0, dur: 0.3, w: 0.2, br: 3, jit: 0, col: new THREE.Color(), kind: 1 });
  }
  trail(ref, { width = 0.05, life = 0.2, color = 0xffffff, alpha = 0.5, kind = 0, gain = 1 } = {}) { const t = this.freeTrails.pop(); if (!t) return null; t.ref = ref; t.on = true; t.dead = false; t.w = width; t.life = life; t.col.set(color).multiplyScalar(gain); t.a = alpha; t.kind = kind; t.n = 0; this.trails.push(t); return t; }
  endTrail(t) { if (t && t.on) { t.on = false; t.ref = null; } }
  bolt(points, { width = 0.22, duration = 0.32, branches = 3, color = 0x9fc4ff, gain = 5, kind = 1 } = {}) {
    if (!points || points.length < 2) return null; const b = this.freeBolts.pop() || this.bolts.shift(); b.na = Math.min(24, points.length); for (let i = 0; i < b.na; i++) { b.anc[i * 3] = points[i].x; b.anc[i * 3 + 1] = points[i].y; b.anc[i * 3 + 2] = points[i].z; }
    b.t = 0; b.dur = duration; b.w = width; b.br = branches; b.col.set(color).multiplyScalar(gain); b.kind = kind; b.jit = 0; this._jag(b); this.bolts.push(b); return b;
  }
  _path(b, ax, ay, az, bx, by, bz, n, amp, w, cont = false) {
    const s0 = b.ns ? b.seg[b.ns - 1] - (cont ? 1 : 0) : 0; if (s0 + n + 1 > 259 || b.ns >= 63) return -1; const P = b.pts; let ox = 0, oy = 0, oz = 0;
    for (let i = 0; i <= n; i++) { const f = i / n, e = Math.sin(f * Math.PI); ox = ox * 0.55 + srnd(amp); oy = oy * 0.55 + srnd(amp * 0.8); oz = oz * 0.55 + srnd(amp); const k = (s0 + i) * 3, q = Math.min(1, e * 2.2); P[k] = ax + (bx - ax) * f + ox * q; P[k + 1] = ay + (by - ay) * f + oy * q; P[k + 2] = az + (bz - az) * f + oz * q; }
    if (cont && b.ns) b.seg[b.ns - 1] = s0 + n + 1; else { b.sw[b.ns] = w; b.seg[b.ns++] = s0 + n + 1; } return s0;
  }
  _jag(b) {
    b.ns = 0; const A = b.anc; if (b.kind !== 1) { for (let i = 0; i < b.na - 1; i++) this._path(b, A[i * 3], A[i * 3 + 1], A[i * 3 + 2], A[i * 3 + 3], A[i * 3 + 4], A[i * 3 + 5], b.na > 2 ? 3 : 6, 0, b.w, i > 0); return; }
    const spare = 232 / (b.na - 1) - 1; for (let i = 0; i < b.na - 1; i++) { const x = A[i * 3 + 3] - A[i * 3], y = A[i * 3 + 4] - A[i * 3 + 1], z = A[i * 3 + 5] - A[i * 3 + 2], L = Math.hypot(x, y, z), n = Math.round(Math.max(6, Math.min(30, spare * 0.6, L * 1.15))); b.st[i] = this._path(b, A[i * 3], A[i * 3 + 1], A[i * 3 + 2], A[i * 3 + 3], A[i * 3 + 4], A[i * 3 + 5], n, 0.24 + L * 0.021, b.w, i > 0); b.sn[i] = n; if (b.st[i] < 0) return; }
    for (let i = 0; i < b.na - 1; i++) {
      const ax = A[i * 3], ay = A[i * 3 + 1], az = A[i * 3 + 2], bx = A[i * 3 + 3], by = A[i * 3 + 4], bz = A[i * 3 + 5], L = Math.hypot(bx - ax, by - ay, bz - az), n = b.sn[i], s0 = b.st[i];
      const nb = Math.max(0, Math.round(b.br * (i ? 0.5 : 1))); for (let j = 0; j < nb; j++) { const k = (s0 + 1 + ((Math.random() * (n - 2)) | 0)) * 3, P = b.pts, l = L * rnd(0.12, 0.32) + 0.8; this._path(b, P[k], P[k + 1], P[k + 2], P[k] + (bx - ax) / L * l + srnd(l * 0.8), P[k + 1] + (by - ay) / L * l - rnd(0, l * 0.5), P[k + 2] + (bz - az) / L * l + srnd(l * 0.8), Math.max(3, Math.round(l * 1.1)), 0.2 + l * 0.035, b.w * rnd(0.3, 0.5)); }
    }
  }
  _seg(P, i0, i1, i2, i3, st, wa, wb, c, aa, ab, kind, ua, ub) {
    if (this.n >= MAXSEG) return; const o = this.n++ * F, A = this.arr; A[o] = P[i0 * st]; A[o + 1] = P[i0 * st + 1]; A[o + 2] = P[i0 * st + 2]; A[o + 4] = P[i1 * st]; A[o + 5] = P[i1 * st + 1]; A[o + 6] = P[i1 * st + 2]; A[o + 7] = wa; A[o + 8] = P[i2 * st]; A[o + 9] = P[i2 * st + 1]; A[o + 10] = P[i2 * st + 2]; A[o + 11] = wb; A[o + 12] = P[i3 * st]; A[o + 13] = P[i3 * st + 1]; A[o + 14] = P[i3 * st + 2]; A[o + 16] = c.r; A[o + 17] = c.g; A[o + 18] = c.b; A[o + 19] = aa; A[o + 20] = ab; A[o + 21] = kind; A[o + 22] = ua; A[o + 23] = ub;
  }
  update(dt) {
    this.n = 0; const now = SHARED.uTime.value;
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i], P = t.pts, step = t.life / (NP - 2);
      if (t.on && dt > 0) { const r = t.ref; if (!t.n || now - P[4 + 3] >= step || t.n < 2) { for (let k = Math.min(t.n, NP - 1) * 4 - 1; k >= 0; k--) P[k + 4] = P[k]; t.n = Math.min(NP, t.n + 1); } P[0] = r.x; P[1] = r.y; P[2] = r.z; P[3] = now; if (t.n === 1) { P[4] = P[0]; P[5] = P[1]; P[6] = P[2]; P[7] = now; t.n = 2; } }
      while (t.n > 1 && now - P[(t.n - 1) * 4 + 3] > t.life) t.n--;
      if (!t.on && t.n < 2) { this.trails[i] = this.trails[this.trails.length - 1]; this.trails.pop(); this.freeTrails.push(t); continue; }
      for (let k = 0; k < t.n - 1; k++) { const fa = 1 - (now - P[k * 4 + 3]) / t.life, fb = Math.max(0, 1 - (now - P[k * 4 + 7]) / t.life), wide = t.kind === 3 ? 1 : fa; this._seg(P, Math.max(0, k - 1), k, k + 1, Math.min(t.n - 1, k + 2), 4, t.w * (0.25 + 0.75 * wide), t.w * (0.25 + 0.75 * (t.kind === 3 ? 1 : fb)), t.col, t.a * fa, t.a * fb, t.kind, k / NP, (k + 1) / NP); }
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]; b.t += dt; if (b.t >= b.dur) { this.bolts.splice(i, 1); this.freeBolts.push(b); continue; } b.jit += dt; if (b.jit > 0.055 && b.kind === 1) { b.jit = 0; this._jag(b); }
      const u = b.t / b.dur, al = (1 - u * u) * (b.kind === 1 ? 0.55 + 0.45 * Math.abs(Math.sin(b.t * 71)) : 1); let s = 0; for (let j = 0; j < b.ns; j++) { const e = b.seg[j], m = e - 1 - s, w = b.sw[j] * (b.kind === 1 ? 2.5 : 3.2), tip = b.kind === 1 && j > 0; for (let k = s; k < e - 1; k++) { const g0 = (k - s) / m, g1 = (k + 1 - s) / m, f0 = tip ? 1 - g0 : Math.pow(Math.min(1, g0 * 7, (1 - g0) * 7), 0.7), f1 = tip ? 1 - g1 : Math.pow(Math.min(1, g1 * 7, (1 - g1) * 7), 0.7); this._seg(b.pts, Math.max(s, k - 1), k, k + 1, Math.min(e - 1, k + 2), 3, w * f0, w * f1, b.col, al * f0, al * f1, b.kind, (k - s) * 0.2, (k + 1 - s) * 0.2); } s = e; }
    }
    this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0 || this.first; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * F); this.buf.needsUpdate = true; }
  }
  clear() { for (const t of this.trails) { t.on = false; t.n = 0; this.freeTrails.push(t); } this.trails.length = 0; for (const b of this.bolts) this.freeBolts.push(b); this.bolts.length = 0; this.n = 0; }
}
