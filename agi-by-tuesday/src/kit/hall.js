import * as THREE from 'three';
import { rng, tex, fbmField } from '../core/util.js';
import { maps, mergeGeometries } from '../core/materials.js';
import { H, AIR, VS, FHEAD } from './hall_glsl.js';
// The server hall: a basilica of racks. Nave x -9.7..9.7 with clerestory windows, low side aisles beyond the columns.
const PITCH = .7, CAB = 24, GAP = 3.43;         // cabinet pitch, cabinets per block, blocks repeat every 16.8 m with a cross aisle
const BLOCK = 16.8, PERBLOCK = Math.floor((BLOCK - 2.4) / PITCH);

function rackSpec(seed) {                        // one cabinet front: list of units, each with LED spots. metres, origin bottom-left of the front
  const r = rng(seed), U = .0445, units = []; let y = .14;
  while (y < 2.1) { const n = r.pick([1, 1, 2, 2, 2, 4]); const h = Math.min(n * U, 2.14 - y); if (h < U * .8) break;
    const kind = r() < .1 ? 'blank' : n === 1 ? r.pick(['net', 'thin', 'thin']) : n === 2 ? r.pick(['drives', 'server', 'server']) : r.pick(['blade', 'drives4']);
    units.push({ y, h, kind }); y += h; }
  const leds = [];
  for (const u of units) { const cy = u.y + u.h / 2;
    if (u.kind === 'thin') { leds.push([.075, cy, 0]); if (r() < .6) leds.push([.10, cy, 1]); if (r() < .3) leds.push([.6, cy, 0]) }
    if (u.kind === 'server') { leds.push([.62, cy + .012, 0], [.62, cy - .012, 1]); if (r() < .5) leds.push([.59, cy + .012, 1]) }
    if (u.kind === 'net') for (let i = 0; i < 9; i++) if (r() < .72) leds.push([.13 + i * .052, cy + .008, 2]);
    if (u.kind === 'drives') for (let i = 0; i < 8; i++) if (r() < .8) leds.push([.115 + i * .065, u.y + .018, 1]);
    if (u.kind === 'drives4') for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) if (r() < .7) leds.push([.115 + i * .088, u.y + .02 + j * .088, 1]);
    if (u.kind === 'blade') for (let i = 0; i < 8; i++) { leds.push([.105 + i * .07, u.y + u.h - .022, 0]); if (r() < .6) leds.push([.105 + i * .07, u.y + u.h - .038, 1]) } }
  return { units, leds };
}
function rackTex(spec, seed) {                   // rgb = albedo, a = how much LED spill the surface receives
  const W = 512, Hh = 1664, sx = W / PITCH, sy = Hh / H.RH, r = rng(seed + 7);
  const spill = document.createElement('canvas'); spill.width = W / 4; spill.height = Hh / 4; const s = spill.getContext('2d'); s.fillStyle = '#000'; s.fillRect(0, 0, W, Hh); s.globalCompositeOperation = 'lighter';
  for (const [x, y] of spec.leds) { const cx = x * sx / 4, cy = (Hh - y * sy) / 4, g = s.createRadialGradient(cx, cy, 0, cx, cy, 12); g.addColorStop(0, 'rgba(255,255,255,.42)'); g.addColorStop(.3, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(255,255,255,0)'); s.fillStyle = g; s.fillRect(cx - 12, cy - 12, 24, 24) }
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d');
  g.fillStyle = '#17191d'; g.fillRect(0, 0, W, Hh);
  g.fillStyle = '#3a3e46'; g.fillRect(6, 6, W - 12, Hh - 12); g.fillStyle = '#23262b'; g.fillRect(14, 14, W - 28, Hh - 28);
  g.fillStyle = '#08090b'; g.fillRect(38, Hh - 2.14 * sy, W - 76, 2.0 * sy);
  for (const side of [38, W - 58]) { g.fillStyle = '#30343b'; g.fillRect(side, Hh - 2.14 * sy, 20, 2 * sy); g.fillStyle = '#0a0b0d'; for (let y = .15; y < 2.13; y += .0148) g.fillRect(side + 7, Hh - y * sy, 6, 5) }
  for (const u of spec.units) { const x0 = 60, w = W - 120, y0 = Hh - (u.y + u.h) * sy + 1.5, h = u.h * sy - 3, b = 30 + r() * 26 | 0;
    if (u.kind === 'blank') { g.fillStyle = `rgb(${b * .5 | 0},${b * .52 | 0},${b * .56 | 0})`; g.fillRect(x0, y0, w, h); continue }
    const gr = g.createLinearGradient(0, y0, 0, y0 + h); gr.addColorStop(0, `rgb(${b + 34},${b + 37},${b + 42})`); gr.addColorStop(.12, `rgb(${b},${b + 2},${b + 6})`); gr.addColorStop(1, `rgb(${b * .55 | 0},${b * .57 | 0},${b * .62 | 0})`); g.fillStyle = gr; g.fillRect(x0, y0, w, h);
    g.fillStyle = '#07080a';
    if (u.kind === 'thin' || u.kind === 'server') { for (let x = x0 + 60; x < x0 + w - 70; x += 8) for (let y = y0 + 7; y < y0 + h - 6; y += 8) g.fillRect(x + ((y / 8 | 0) % 2) * 4, y, 5, 5) }
    if (u.kind === 'net') for (let i = 0; i < 9; i++) { g.fillStyle = '#050607'; g.fillRect(.13 * sx + i * .052 * sx - 14, y0 + h * .45, 28, h * .42) }
    if (u.kind === 'drives' || u.kind === 'drives4') { const n = u.kind === 'drives' ? 8 : 6, p = u.kind === 'drives' ? .065 : .088, rows = u.kind === 'drives' ? 1 : 2; for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const X = (.115 + i * p) * sx - 20, Y = y0 + 4 + j * h / rows, HH = h / rows - 8; g.fillStyle = '#0b0c0f'; g.fillRect(X, Y, p * sx - 5, HH); g.fillStyle = `rgb(${b + 16},${b + 18},${b + 22})`; g.fillRect(X + 2, Y + 2, p * sx - 9, HH * .55); g.fillStyle = `rgb(${b + 50},${b + 52},${b + 56})`; g.fillRect(X + 2, Y + 2, p * sx - 9, 3) } }
    if (u.kind === 'blade') for (let i = 0; i < 8; i++) { const X = (.075 + i * .07) * sx + 5; g.fillStyle = `rgb(${b + 8},${b + 10},${b + 13})`; g.fillRect(X, y0 + 4, .07 * sx - 6, h - 8); g.fillStyle = '#060709'; for (let y = y0 + 44; y < y0 + h - 40; y += 9) g.fillRect(X + 9, y, .07 * sx - 24, 4); g.fillStyle = `rgb(${b + 62},${b + 64},${b + 70})`; g.fillRect(X + 12, y0 + h - 30, .07 * sx - 30, 12) } }
  // a loose bundle of patch cables down one side
  g.lineWidth = 5; for (let i = 0; i < 9; i++) { g.strokeStyle = r.pick(['#1b2e4a', '#20343f', '#15181d', '#41454d']); g.beginPath(); const x = W - 50 + r() * 26; g.moveTo(x, Hh - 2.1 * sy); g.bezierCurveTo(x + 14 * r(), Hh * .4, x - 14 * r(), Hh * .7, x, Hh - .2 * sy); g.stroke() }
  g.fillStyle = '#0c0d10'; g.fillRect(14, Hh - .1 * sy, W - 28, .08 * sy); g.fillStyle = '#4a4f58'; g.fillRect(14, Hh - .105 * sy, W - 28, 3);
  const im = g.getImageData(0, 0, W, Hh); const big = document.createElement('canvas'); big.width = W; big.height = Hh; const bg = big.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(spill, 0, 0, W, Hh); const sp = bg.getImageData(0, 0, W, Hh).data;
  const D = new Uint8Array(W * Hh * 4); for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, o = ((Hh - 1 - y) * W + x) * 4; D[o] = im.data[i]; D[o + 1] = im.data[i + 1]; D[o + 2] = im.data[i + 2]; D[o + 3] = sp[i] }
  const t = new THREE.DataTexture(D, W, Hh); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export function createHall(ctx) {
  const { renderer } = ctx, scene = new THREE.Scene(), W = ctx.W, Hp = ctx.H;
  const U = { uT: { value: 0 }, uSun: { value: new THREE.Color(1.0, .60, .30) }, uCool: { value: new THREE.Color(.060, .098, .180) }, uWarm: { value: new THREE.Color(.62, .36, .24) }, uShaft: { value: .125 }, uExt: { value: .0125 } };
  const conc = maps.concrete().clone(); conc.wrapS = conc.wrapT = THREE.RepeatWrapping; conc.anisotropy = 8; conc.needsUpdate = true;
  const mat = (frag, u = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FHEAD + AIR + frag, uniforms: { ...U, ...u }, ...o });
  const V = v => ({ value: v });
  // ---- racks -------------------------------------------------------------------------------------------------------
  const rackF = `uniform sampler2D uM;uniform float uSpill;
  void main(){vec3 n=vN;vec3 alb;float sp=0.;vec3 em=vec3(0.);
    if(abs(n.x)>.5){vec2 u=vec2(n.x>0.?1.-vU.x:vU.x,vU.y);vec4 t=texture2D(uM,u);alb=t.rgb*1.15;sp=t.a;}
    else if(n.y>.5){float g=step(.12,fract(vU.y*2.))*step(.08,vU.x);alb=vec3(.055,.06,.07)*(.6+.4*g);}
    else {vec2 e=vec2(vP.x-floor(vP.x),vP.y);float px=abs(abs(vP.x)-3.4);float seam=smoothstep(.012,.004,abs(px-.0))+smoothstep(.012,.004,abs(px-1.17))+smoothstep(.010,.003,abs(vP.y-.16))+smoothstep(.010,.003,abs(vP.y-2.2));
      float vent=step(.25,px)*step(px,.95)*step(.35,vP.y)*step(vP.y,.95)*smoothstep(.3,.5,abs(fract(vP.y/.05)-.5));vent*=1.-smoothstep(.01,.04,fwidth(vP.y));float edge=smoothstep(1.17,1.195,px);
      alb=vec3(.16,.172,.20)*(1.-.75*min(seam,1.))*(1.-.7*vent)*(1.+.9*edge)*(.8+.2*smoothstep(0.,2.3,vP.y));float ln=1.-smoothstep(.007,.007+.006+fwidth(vP.x),abs(px-1.10));em+=vec3(.16,.62,1.)*ln*step(.24,vP.y)*step(vP.y,2.08)*step(abs(vP.x),2.5)*1.7*step(.5,n.z);}
    if(n.z>.5||n.z<-.5){em+=alb*vec3(.26,.50,.80)*.30;}
    vec3 L=amb(vP,n)*1.1;float sv=sunVis(vP+n*.02);float nl=max(dot(n,-D),0.);
    vec3 v=normalize(cameraPosition-vP),h=normalize(v-D);float spec=pow(max(dot(n,h),0.),38.)*1.6;
    vec3 c=alb*(L+uSun*sv*nl*11.)+uSun*sv*spec*(.25+alb*3.);
    float act=.6+.4*sin(vI.y*.23+uT*.9+vI.x);em+=vec3(.10,.42,.75)*sp*uSpill*(.55+.45*act);
    em+=alb*vec3(.26,.50,.80)*.85*step(.5,abs(n.x))*(.7+.3*act);
    gl_FragColor=vec4(finish(c+em,vP),1.);}`;
  const NV = 5, specs = [], rg = new THREE.BoxGeometry(2.4, H.RH, PITCH - .014); rg.translate(0, H.RH / 2, 0);
  const slots = Array.from({ length: NV }, () => []), r = rng(42), rows = []; for (let k = 0; k < 4; k++) { rows.push(3.4 + 4.2 * k, -3.4 - 4.2 * k) }
  const ledList = [];
  for (let v = 0; v < NV; v++) specs.push(rackSpec(100 + v * 17));
  for (const x of rows) for (let b = -1; b < 9; b++) for (let i = 0; i < PERBLOCK; i++) {
    const z = -(b * BLOCK + 1.2 + (i + .5) * PITCH) - 0; if (z < H.ZEND + 4 || z > 14) continue; const v = r.int(0, NV - 1); slots[v].push([x, z]);
    for (const sgn of [-1, 1]) { const face = x + sgn * 1.2; const central = Math.abs(Math.abs(face) - 2.2) < .01, inward = Math.sign(face) !== sgn;
      const dens = central ? (z < -80 ? .55 : 1) : inward ? (Math.abs(x) < 8 ? .5 : .34) : .05; const hue = r();
      for (const [lx, ly, k] of specs[v].leds) { if (r() > dens) continue; const zz = sgn > 0 ? z + PITCH / 2 - lx : z - PITCH / 2 + lx; ledList.push([face + sgn * .012, ly, zz, k, hue]) } } }
  const M4 = new THREE.Matrix4(); const order = [];
  slots.forEach((a, v) => { const m = new THREE.InstancedMesh(rg, mat(rackF, { uM: V(rackTex(specs[v], v * 31)), uSpill: V(.55) }), a.length); a.sort((p, q) => q[1] - p[1]).forEach((p, i) => m.setMatrixAt(i, M4.makeTranslation(p[0], 0, p[1]))); m.frustumCulled = false; m.renderOrder = -5; scene.add(m); order.push(m) });
  // ---- LEDs: billboards never smaller than ~1 px; energy is conserved instead of flickering in and out ----------------
  const n = ledList.length, ig = new THREE.InstancedBufferGeometry(); ig.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); ig.setIndex([0, 1, 2, 0, 2, 3]);
  const P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n * 3); const col = new THREE.Color();
  ledList.forEach(([x, y, z, k, hue], i) => { P.set([x, y, z], i * 3); const q = r();
    if (k === 0) col.setRGB(...(q < .86 ? [.08, .50, 1] : [1, .45, .08])); else if (k === 1) col.setRGB(...(q < .62 ? [.10, .66, 1] : q < .90 ? [.16, 1, .50] : [1, .48, .10])); else col.setRGB(...(q < .75 ? [.16, 1, .42] : [.12, .66, 1]));
    if (hue < .16 && k !== 0) col.lerp(new THREE.Color(.75, .88, 1), .7); C.set([col.r, col.g, col.b], i * 3); S.set([r(), k, .0042 + r() * .0016], i * 3) });
  ig.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 3)); ig.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 3)); ig.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 3)); ig.instanceCount = n;
  const uPx = V(Hp / 2);
  const ledM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uPx },
    vertexShader: `attribute vec3 iP,iC,iS;uniform float uT,uPx,uExt;varying vec2 vQ;varying vec3 vC;
    float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    void main(){vec4 mv=viewMatrix*vec4(iP,1.);float s=iS.z*1.9,px=s*projectionMatrix[1][1]*uPx/max(-mv.z,.05);float k=max(1.,1.25/px);
      float wave=.5+.5*sin(iP.z*.21+uT*1.15+floor(iP.x*.5)*1.9)*sin(iP.z*.053-uT*.31+iP.x);
      float rate=2.2+iS.x*5.5,x=uT*rate+iS.x*91.,i=floor(x),f=x-i;float th=mix(.75,.22,wave);
      float a=step(th,h(vec2(i,iS.x*977.))),b=step(th,h(vec2(i+1.,iS.x*977.)));float act=mix(a,b,smoothstep(.55,.95,f));
      float on=iS.y<.5?mix(1.,.55+.45*sin(uT*(1.+iS.x*2.)+iS.x*40.),step(.8,iS.x)):mix(.10,1.,act);
      float d=length(mv.xyz);vQ=position.xy;vC=iC*on*7./(k*k)*exp(-uExt*.75*d)*(k>1.?1.3:1.);
      mv.xy+=position.xy*s*k;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec2 vQ;varying vec3 vC;void main(){float r=dot(vQ,vQ);float a=max(0.,1.-r);gl_FragColor=vec4(vC*a*a+vC*.35*smoothstep(.25,.0,r),1.);}` });
  const leds = new THREE.Mesh(ig, ledM); leds.frustumCulled = false; leds.renderOrder = 3; scene.add(leds);
  // ---- architecture --------------------------------------------------------------------------------------------------
  const concF = `uniform sampler2D uC;uniform vec3 uA;uniform float uTile;
  void main(){vec3 n=normalize(vN);vec3 q=abs(n);vec2 u=q.x>.6?vP.zy:q.y>.6?vP.xz:vP.xy;vec3 a=texture2D(uC,u*uTile).rgb*texture2D(uC,u*uTile*.23+.3).rgb*1.5*uA;
    float bd=q.y>.6?1.:.86+.14*smoothstep(.0,.03,abs(fract(vP.y/1.2)-.5)*1.2-.02);a*=bd;
    float sv=sunVis(vP);vec3 c=a*(amb(vP,n)*1.6+uSun*sv*max(dot(n,-D),0.)*9.);gl_FragColor=vec4(finish(c,vP),1.);}`;
  const concM = (c, tile = .18, o = {}) => mat(concF, { uC: V(conc), uA: V(new THREE.Color(...c)), uTile: V(tile) }, o);
  const bays = []; for (let z = H.ZBACK; z >= H.ZEND; z -= H.BAY) bays.push(z);
  const inst = (geo, m, list) => { const o = new THREE.InstancedMesh(geo, m, list.length); list.forEach((p, i) => { M4.makeTranslation(p[0], p[1], p[2]); if (p[3]) M4.multiply(new THREE.Matrix4().makeRotationY(p[3])); o.setMatrixAt(i, M4) }); o.frustumCulled = false; scene.add(o); return o };
  const bx = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g };
  const both = f => bays.flatMap(z => [f(-1, z), f(1, z)]);
  // columns with a shaped plinth and a flat pilaster that runs up into the ribs
  const colG = mergeGeometries([bx(.8, 6.6, 1.0, 0, 3.3), bx(1.02, .5, 1.22, 0, .25), bx(1.05, .34, 1.3, 0, 6.35), bx(.62, 10.2, .7, 0, 11.6)]);
  inst(colG, concM([.36, .35, .34]), both((s, z) => [s * H.COLX, 0, z]));
  // elliptical ribs
  const ribShape = new THREE.Shape(); const RX = 10.02, RY = 4.3, SPR = 16.4, N = 40; for (let i = 0; i <= N; i++) { const a = Math.PI * i / N; const f = i ? 'lineTo' : 'moveTo'; ribShape[f](Math.cos(a) * RX, SPR + Math.sin(a) * RY) } for (let i = N; i >= 0; i--) { const a = Math.PI * i / N; ribShape.lineTo(Math.cos(a) * (RX - .75), SPR - .02 + Math.sin(a) * (RY - .5)) }
  const ribG = new THREE.ExtrudeGeometry(ribShape, { depth: .7, bevelEnabled: false }); ribG.translate(0, 0, -.35); inst(ribG, concM([.36, .35, .34]), bays.map(z => [0, 0, z]));
  // vault skin, with a strip of glass along the ridge
  { const pos = [], nor = [], uv = [], idx = []; const len = H.ZBACK - H.ZEND, n2 = 32; for (let i = 0; i <= n2; i++) { const a = Math.PI * i / n2, c = Math.cos(a), s = Math.sin(a); for (const z of [H.ZBACK, H.ZEND]) { pos.push(c * 10.05, SPR + s * 4.35, z); const nn = new THREE.Vector3(-c / 10.05, -s / 4.35, 0).normalize(); nor.push(nn.x, nn.y, nn.z); uv.push(i / n2, z) } if (i < n2) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = mat(`uniform sampler2D uC;void main(){vec3 n=normalize(vN);float a=vU.x*3.14159;vec2 u=vec2(vP.z,a*7.)*.13;vec3 alb=texture2D(uC,u).rgb*vec3(.30,.295,.29);
      float w=fwidth(vU.x)+.0008;float pn=smoothstep(.004-w,.004+w,abs(fract(vU.x*10.)-.5)*.1)*1.;alb*=.75+.25*pn;
      float zc=abs(fract(vP.z/8.)-.5)*8.;float strip=smoothstep(.048+w,.048-w,abs(vU.x-.5))*(1.-smoothstep(3.5,3.5+.06+fwidth(vP.z),zc))*mix(smoothstep(.02,.05+fwidth(vP.z),abs(fract(vP.z/1.75+.5)-.5)*1.75),.95,smoothstep(.1,.5,fwidth(vP.z)));
      vec3 c=alb*amb(vP,n)*1.7+vec3(.40,.55,.85)*.85*strip;gl_FragColor=vec4(finish(c,vP),1.);}`, { uC: V(conc) }, { side: THREE.DoubleSide }); const o = new THREE.Mesh(g, m); o.frustumCulled = false; scene.add(o) }
  // clerestory walls: wall strip, spandrels, window glass
  const L = H.ZBACK - H.ZEND, zc = (H.ZBACK + H.ZEND) / 2, wallM = concM([.31, .305, .30]);
  for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(L, 10.6); const o = new THREE.Mesh(g, wallM); o.position.set(s * 9.98, 6.4 + 5.3, zc); o.rotation.y = -s * Math.PI / 2; scene.add(o);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(14, L), concM([.12, .12, .125])); c.rotation.x = Math.PI / 2; c.position.set(s * 16.9, 6.45, zc); scene.add(c);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(L, 6.6), concM([.10, .10, .11])); f.position.set(s * 21, 3.3, zc); f.rotation.y = -s * Math.PI / 2; scene.add(f) }
  const yC = (H.Y0 + H.Y1) / 2, hW = H.Y1 - H.Y0, wz0 = 1.55 + 2.2 / 2, wz1 = 4.25 + 2.2 / 2;
  const glassF = `uniform vec3 uA,uB;uniform float uK;void main(){float y=vU.y;vec3 c=mix(uA,uB,smoothstep(0.,1.,y));c*=.93+.07*sin(vP.z*2.3+vP.y*1.7);gl_FragColor=vec4(finish(c*uK,vP),1.);}`;
  const pane = new THREE.PlaneGeometry(2.2, hW), paneL = pane.clone().rotateY(Math.PI / 2), paneR = pane.clone().rotateY(-Math.PI / 2);
  // windows sit where the light model says they are: bay k covers z = 8k .. 8k+8
  const zs = []; for (let k = Math.ceil(H.ZEND / 8); k < 2; k++) zs.push(8 * k + wz0, 8 * k + wz1);
  inst(paneL, mat(glassF, { uA: V(new THREE.Color(1, .66, .36)), uB: V(new THREE.Color(1, .83, .60)), uK: V(3.4) }), zs.map(z => [-9.93, yC, z]));
  inst(paneR, mat(glassF, { uA: V(new THREE.Color(.95, .62, .52)), uB: V(new THREE.Color(.34, .50, .88)), uK: V(.62) }), zs.map(z => [9.93, yC, z]));
  const barG = [bx(.16, hW + .3, .10, 0, 0, 1.15), bx(.16, hW + .3, .10, 0, 0, -1.15), bx(.3, .22, 2.5, 0, -hW / 2 - .06), bx(.24, .16, 2.4, 0, hW / 2 + .06)]; for (let i = 1; i < 4; i++) barG.push(bx(.1, .06, 2.2, 0, -hW / 2 + i * hW / 4)); barG.push(bx(.08, hW, .045));
  inst(mergeGeometries(barG), concM([.10, .10, .11]), zs.flatMap(z => [[-9.86, yC, z], [9.86, yC, z]]));
  // galleries: slab edge, handrail, pipes, cable trays over the racks
  const runs = []; for (const s of [-1, 1]) { runs.push(bx(1.5, .22, L, s * 8.75, 6.62, zc), bx(.05, .05, L, s * 8.05, 7.75, zc), bx(.03, .03, L, s * 8.05, 7.4, zc), bx(.03, .03, L, s * 8.05, 7.05, zc)) }
  scene.add(new THREE.Mesh(mergeGeometries(runs), concM([.20, .20, .205])));
  inst(bx(.04, 1.05, .04, 0, 7.22), concM([.18, .18, .19]), bays.flatMap(z => [0, 2, 4, 6].flatMap(d => [[-8.05, 0, z - d], [8.05, 0, z - d]])));
  const trays = [], ducts = []; for (const x of rows) if (Math.abs(x) < 9) { trays.push(bx(.7, .02, L, x, 2.95, zc), bx(.02, .11, L, x - .35, 3.0, zc), bx(.02, .11, L, x + .35, 3.0, zc)); for (let i = 0; i < 4; i++) { const g = new THREE.CylinderGeometry(.045, .045, L, 7); g.rotateX(Math.PI / 2); g.translate(x - .22 + i * .14, 3.0, zc); ducts.push(g) } }
  scene.add(new THREE.Mesh(mergeGeometries(trays), concM([.16, .165, .175]))); scene.add(new THREE.Mesh(mergeGeometries(ducts), concM([.06, .075, .11], .8)));
  const hang = []; for (const x of rows) if (Math.abs(x) < 9) for (let z = 13; z > H.ZEND; z -= 2.8) hang.push([x, 2.62, z]); inst(mergeGeometries([bx(.03, .66, .03, -.36), bx(.03, .66, .03, .36)]), concM([.14, .145, .15]), hang);
  // end wall: one tall window, dawn behind it
  { const g = new THREE.PlaneGeometry(44, 22); const o = new THREE.Mesh(g, mat(`void main(){vec2 p=vP.xy;vec3 c=vec3(.05,.055,.07)*1.;float R=5.6;vec2 q=vec2(p.x,max(0.,p.y-11.));float d=length(q)-R;float in_=smoothstep(.06,-.06,d)*step(3.6,p.y);
      vec3 sky=mix(vec3(1.25,.72,.42),vec3(.42,.52,.80),smoothstep(3.6,17.,p.y));float bars=smoothstep(.10,.16,abs(fract(p.x/1.866+.5)-.5)*1.866)*smoothstep(.10,.16,abs(fract(p.y/2.6)-.5)*2.6);
      c=mix(c,sky*2.0,in_*bars);gl_FragColor=vec4(finish(c,vP),1.);}`)); o.position.set(0, 11, H.ZEND); scene.add(o); const b = new THREE.Mesh(g, concM([.1, .1, .1])); b.rotation.y = Math.PI; b.position.set(0, 11, H.ZBACK); scene.add(b) }
  // ---- dust ----------------------------------------------------------------------------------------------------------
  { const n = 700, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', ig.getAttribute('position')); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([r.range(-4.5, 4.5), r.range(.1, 6), r.range(-34, 2), r()], i * 4); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uPx }, vertexShader: `${AIR.replace('precision highp float;', '')}attribute vec4 iA;uniform float uPx;varying vec2 vQ;varying vec3 vC;void main(){float s=iA.w;vec3 p=iA.xyz+vec3(sin(uT*.21*(.5+s)+s*50.)*.25+uT*.02,sin(uT*.17+s*80.)*.18-uT*.012*s,sin(uT*.13+s*30.)*.3);
      vec4 mv=viewMatrix*vec4(p,1.);float z=max(-mv.z,.05);float sz=.0016+.0028*s*s,px=sz*projectionMatrix[1][1]*uPx/z;float k=max(1.,1.3/px);vC=uSun*(sunVis(p)*7.+.05)/(k*k)*smoothstep(.6,1.6,z)*(.6+.4*sin(uT*(1.+s*3.)+s*20.));vQ=position.xy;mv.xy+=position.xy*sz*k;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `varying vec2 vQ;varying vec3 vC;void main(){float a=max(0.,1.-dot(vQ,vQ));gl_FragColor=vec4(vC*a*a,1.);}` }); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; scene.add(o) }
  // ---- floor: planar reflection, smeared vertically like polished resin --------------------------------------------------
  const rt = new THREE.WebGLRenderTarget(W >> 1, Hp >> 1, { type: THREE.HalfFloatType, samples: 0, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const uR = V(new THREE.Matrix4()), rcam = new THREE.PerspectiveCamera();
  const smudge = (() => { const f = fbmField(256, 91, 4, 6); return tex(256, 256, (g) => { const im = g.createImageData(256, 256); for (let i = 0; i < f.length; i++) { const v = Math.min(255, Math.max(0, (f[i] - .28) * 520)); im.data.set([v, v, v, 255], i * 4) } g.putImageData(im, 0, 0) }, { srgb: false, repeat: [1, 1], aniso: 8 }) })();
  const floorM = mat(`uniform sampler2D uRt,uSm,uC;uniform mat4 uR;
    void main(){vec3 v=cameraPosition-vP;float d=length(v);v/=d;float sm=texture2D(uSm,vP.xz*.11).r*.65+texture2D(uSm,vP.zx*.37+.4).r*.35;
      vec2 tl=abs(fract(vP.xz/vec2(1.1,1.4)+vec2(0.,.0))-.5)*vec2(1.1,1.4);vec2 fw=fwidth(vP.xz)*.75;vec2 j=smoothstep(vec2(.55,.7)-.004-fw,vec2(.55,.7)-.004,tl);float jt=max(j.x*min(1.,.006/fw.x),j.y*min(1.,.006/fw.y))*.8;
      float dx=(h21(floor(vP.xz/vec2(1.1,1.4)+.5))-.5);
      vec4 c=uR*vec4(vP,1.);vec2 u=c.xy/c.w;float bl=mix(.002,.013,sm);vec3 rf=vec3(0.);float w=0.;
      for(int i=-4;i<=4;i++){float x=float(i)/4.;float g=exp(-x*x*2.2);rf+=min(textureLod(uRt,u+vec2(x*bl*.10,x*bl+dx*.0012),sm*1.7).rgb,vec3(9.))*g;w+=g;}rf/=w;
      float f=pow(1.-max(v.y,0.),5.);float F=(.15+.80*f)*(1.-.55*jt)*mix(1.,.72,sm);
      vec3 alb=vec3(.105,.108,.115)*(texture2D(uC,vP.xz*.3).rgb*1.2)*(1.+dx*.16)*(1.-.6*jt);
      float ao=1.-.65*exp(-min(abs(abs(vP.x)-2.2),4.)*3.2)*step(abs(vP.x),2.2);
      vec3 col=alb*(amb(vP,vec3(0.,1.,0.))*1.2*ao+uSun*sunVis(vP+vec3(0.,.01,0.))*(-D.y)*15.);
      vec4 a=air(vP);gl_FragColor=vec4((col+rf*F)*mix(a.a,1.,.0)+a.rgb*(1.-F*.6),1.);}`, { uRt: V(rt.texture), uSm: V(smudge), uC: V(conc), uR });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(44, L), floorM); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, zc); floor.renderOrder = -4; scene.add(floor);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), up = new THREE.Vector3(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  return { scene, U, count: { leds: n, racks: slots.reduce((a, b) => a + b.length, 0) },
    update(t, cam) { U.uT.value = t; cam.updateMatrixWorld(); p.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(q); up.set(0, 1, 0).applyQuaternion(cam.quaternion);
      rcam.position.set(p.x, -p.y, p.z); rcam.up.set(up.x, -up.y, up.z); rcam.lookAt(p.x + q.x, -p.y - q.y, p.z + q.z); rcam.near = cam.near; rcam.far = cam.far; rcam.updateMatrixWorld(); rcam.projectionMatrix.copy(cam.projectionMatrix); rcam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
      uR.value.copy(bias).multiply(rcam.projectionMatrix).multiply(rcam.matrixWorldInverse);
      floor.visible = false; uPx.value = Hp / 4; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, rcam); renderer.setRenderTarget(null); floor.visible = true; uPx.value = Hp / 2 } };
}
