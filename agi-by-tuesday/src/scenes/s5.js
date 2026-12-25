// S5 Chad's proof. One continuous move: whiteboard -> wall -> window -> street -> cloud -> orbit -> past the Moon.
// Stage S (metres, room coordinates) runs until the camera is inside the cloud at T_SW; stage E (Earth radii) takes over there.
// Both stages share one framing rule: the house H sits at the same place on screen and the camera backs away from it by exp(L(t)),
// so the red line stays put while the world falls away underneath it.
import * as THREE from 'three';
import {std,glow,box,at,blob,maps,withRepeat,mergeGeometries,RoundedBoxGeometry} from '../core/materials.js';
import {track,ease,smooth,inv,clamp,lerp,rng,hash,noise1,breathe,canvas,tex,fbmField} from '../core/util.js';
import {createRoom} from '../kit/room.js';
const RE=6371000,T_SW=112.0,DEG=Math.PI/180;
// monotone cubic through [t,v] keys
function pchip(keys){const n=keys.length,x=keys.map(k=>k[0]),y=keys.map(k=>k[1]),d=[],m=[];for(let i=0;i<n-1;i++)d[i]=(y[i+1]-y[i])/(x[i+1]-x[i]);m[0]=0;m[n-1]=0;
  for(let i=1;i<n-1;i++){if(d[i-1]*d[i]<=0)m[i]=0;else{const a=x[i]-x[i-1],b=x[i+1]-x[i],w1=2*b+a,w2=b+2*a;m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i])}}
  return t=>{if(t<=x[0])return y[0];if(t>=x[n-1])return y[n-1];let i=0;while(t>x[i+1])i++;const h=x[i+1]-x[i],k=(t-x[i])/h,k2=k*k,k3=k2*k;return(2*k3-3*k2+1)*y[i]+(k3-2*k2+k)*h*m[i]+(-2*k3+3*k2)*y[i+1]+(k3-k2)*h*m[i+1]}}
export default async function create(ctx){
  const {M,L,W,H,aspect}=ctx,px=H/1080;
  const S=new THREE.Scene(),E=new THREE.Scene();S.background=new THREE.Color(0x05080f);E.background=new THREE.Color(0x000001);
  const cam=new THREE.PerspectiveCamera(40,aspect,.05,9000);
  // ================= ink =================
  const inkU={uW:{value:.024},uHead:{value:0},uB:{value:.6},uFresh:{value:.35},uG:{value:-1},uGw:{value:1},uFog:{value:0},uFC:{value:new THREE.Color(0x5a6a86)},uC:{value:new THREE.Color(0xff1f14)},uSp:{value:.5},uHand:{value:1},uFlat:{value:1}};
  function ribbon(pts,ss,scene){const n=pts.length,P=new Float32Array(n*6),T=new Float32Array(n*6),A=new Float32Array(n*4),I=[];for(let i=0;i<n;i++){const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],t=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...t)||1;for(let k=0;k<2;k++){P.set(pts[i],i*6+k*3);T.set(t.map(v=>v/l),i*6+k*3);A[i*4+k*2]=k*2-1;A[i*4+k*2+1]=ss[i]}if(i<n-1){const q=i*2;I.push(q,q+1,q+2,q+2,q+1,q+3)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('aT',new THREE.BufferAttribute(T,3));g.setAttribute('aA',new THREE.BufferAttribute(A,2));g.setIndex(I);
    const m=new THREE.ShaderMaterial({side:THREE.DoubleSide,transparent:true,uniforms:inkU,vertexShader:`attribute vec3 aT;attribute vec2 aA;uniform float uW,uHand;varying float vC,vS;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vec3 t=normalize((modelViewMatrix*vec4(aT,0.)).xyz);vec3 s=normalize(cross(t,normalize(p.xyz)));float w=uW*(1.+uHand*(.10*sin(aA.y*31.)+.07*sin(aA.y*83.+1.)));p.xyz+=s*aA.x*w*.5;vC=aA.x;vS=aA.y;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`uniform vec3 uC,uFC;uniform float uHead,uB,uFresh,uG,uGw,uFog,uSp,uW,uFlat;varying float vC,vS;void main(){float r=uHead-vS;if(r<-uW*.5*sqrt(max(0.,1.-vC*vC)))discard;float nz=sqrt(max(0.,1.-vC*vC));float fr=exp(-max(r,0.)/uFresh);float st=.5+.5*sin(vC*9.+sin(vS*23.)*1.3);vec3 c=uC*mix(.42+.62*nz,.80+.14*st+.10*smoothstep(.6,1.,abs(vC)),uFlat)*uB*(1.+1.3*fr);c+=vec3(1.,.86,.8)*smoothstep(.55,1.,1.-abs(vC+.36)*2.2)*(uSp*mix(.35,.05,uFlat)+uSp*.8*fr)*uB;float g=exp(-pow((vS-uG)/uGw,2.));c+=(uC*1.2+vec3(.5,.28,.2))*g*uB;c=mix(c,uFC,uFog);gl_FragColor=vec4(c,1.);}`});
    const o=new THREE.Mesh(g,m);o.frustumCulled=false;o.renderOrder=20;scene.add(o);return o}
  const curve=(P,n)=>{const c=new THREE.CatmullRomCurve3(P.map(p=>new THREE.Vector3(...p)),false,'centripetal');const o=c.getSpacedPoints(n).map(v=>[v.x,v.y,v.z]);return o};
  const Hs=[4.02,1.93,-1.72];                                                      // where the line leaves the house
  const board=[[1.70,1.135],[1.82,1.165],[1.92,1.235],[2.01,1.205],[2.11,1.29],[2.20,1.40],[2.275,1.365],[2.38,1.455],[2.53,1.525],[2.68,1.575],[2.80,1.612]].map(p=>[...p,-1.5725]);
  const wallP=[[2.842,1.626,-1.562],[2.885,1.640,-1.5935],[3.02,1.690,-1.5945],[3.18,1.725,-1.5945],[3.34,1.780,-1.5945],[3.46,1.815,-1.592],[3.50,1.827,-1.580],[3.555,1.842,-1.580],[3.62,1.857,-1.598],[3.80,1.892,-1.645],Hs,[4.10,2.05,-2.6],[4.05,2.5,-4.6],[3.3,3.5,-7.6],[1.4,5.2,-10.0],[-1.6,7.9,-10.8],[-5.0,12.2,-9.6]];
  const V=new THREE.Vector3(-.50,.86,-.12).normalize();                            // direction of travel once outside: up, and to the right
  const inner=curve([...board,...wallP],2400);const Lp=[...inner];{const b=inner[inner.length-1];const t0=new THREE.Vector3(...b).sub(new THREE.Vector3(...inner[inner.length-2])).normalize();let q=new THREE.Vector3(...b),d=.30;const dir=t0.clone();for(let i=0;i<190;i++){dir.lerp(V,.05).normalize();q=q.clone().addScaledVector(dir,d);Lp.push([q.x,q.y,q.z]);d*=1.055}}
  const Ls=[0];for(let i=1;i<Lp.length;i++)Ls.push(Ls[i-1]+Math.hypot(Lp[i][0]-Lp[i-1][0],Lp[i][1]-Lp[i-1][1],Lp[i][2]-Lp[i-1][2]));
  const sAtX=x=>{for(let i=1;i<Lp.length;i++)if(Lp[i][0]>=x)return Ls[i];return 0};
  const s102=sAtX(2.38),sOff=sAtX(2.845),sWin=sAtX(4.02),ptAt=s=>{let a=0,b=Ls.length-1;while(b-a>1){const m=(a+b)>>1;Ls[m]<=s?a=m:b=m}const k=clamp((s-Ls[a])/(Ls[b]-Ls[a]||1));return Lp[a].map((v,j)=>lerp(v,Lp[b][j],k))};
  ribbon(Lp,Ls,S);
  const headF=pchip([[M.markerStart,s102],[M.offBoard,sOff],[105.1,sOff+.62],[M.outWindow,sWin],[107.0,sWin+2.4],[107.5,sWin+7.2],[108.0,sWin+13],[108.5,sWin+21],[109.0,sWin+70],[109.6,sWin+600],[110.4,Ls[Ls.length-1]]]);
  const head=t=>t<M.markerStart?s102:headF(t)+(t<M.outWindow?.006*Math.sin(t*9)*smooth(M.markerStart,M.markerStart+.3,t)*(1-smooth(106,M.outWindow,t)):0);
  // glowing wet tip
  const tip=new THREE.Group();S.add(tip);const tipU={uK:{value:1}};{const o=new THREE.Mesh(new THREE.PlaneGeometry(.5,.5),new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:tipU,vertexShader:`varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform float uK;varying vec2 vU;void main(){float d=length(vU);float e=max(0.,1.-d);vec3 c=vec3(1.,.20,.09)*.34*exp(-d*6.)*e+vec3(1.,.72,.55)*1.7*exp(-d*d*900.);gl_FragColor=vec4(c*uK,1.);}`}));o.renderOrder=21;tip.add(o)}
  // ================= the room =================
  const room=createRoom(ctx,{time:'night'});S.add(room.group);if(room.window?.backdrop)room.window.backdrop.visible=false;
  {const m=new THREE.Mesh(new THREE.PlaneGeometry(1.27,.82),std(0xffffff,{transparent:true,roughness:.35,depthWrite:false,map:tex(1905,1230,(g,w,h)=>{const X=x=>(x-1.565)/1.27*w,Y=y=>(1.835-y)/.82*h,r=rng(9);g.lineCap=g.lineJoin='round';
      const pen=(pts,wd=9,col='#23262d')=>{g.strokeStyle=col;let q=null;for(let k=0;k<2;k++){g.globalAlpha=k?.55:.95;g.lineWidth=wd*(k?.7:1);g.beginPath();pts.forEach((p,i)=>{const x=X(p[0])+r.range(-1.4,1.4),y=Y(p[1])+r.range(-1.4,1.4);if(!i){g.moveTo(x,y);q=[x,y]}else{const m=[(q[0]+x)/2,(q[1]+y)/2];g.quadraticCurveTo(q[0],q[1],m[0],m[1]);q=[x,y];if(i===pts.length-1)g.lineTo(x,y)}});g.stroke()}g.globalAlpha=1};
      const ln=(a,b,wd,n=14,j=.0016)=>{const o=[];for(let i=0;i<=n;i++){const k=i/n;o.push([lerp(a[0],b[0],k)+r.range(-j,j),lerp(a[1],b[1],k)+r.range(-j,j)])}pen(o,wd)};
      ln([1.655,1.115],[1.662,1.755],10);ln([1.640,1.108],[2.74,1.100],10);                                    // axes
      ln([1.662,1.760],[1.640,1.722],9,4);ln([1.662,1.760],[1.686,1.724],9,4);ln([2.745,1.100],[2.708,1.121],9,4);ln([2.745,1.100],[2.710,1.079],9,4);
      for(let i=1;i<=6;i++)ln([1.655+i*.165,1.090],[1.656+i*.165,1.118],7,3);for(let i=1;i<=5;i++)ln([1.648,1.108+i*.112],[1.672,1.108+i*.112],7,3);
      // a faint, wiped earlier attempt
      g.globalAlpha=.10;g.strokeStyle='#5a6b8a';g.lineWidth=16;g.beginPath();g.moveTo(X(1.8),Y(1.25));g.quadraticCurveTo(X(2.1),Y(1.5),X(2.45),Y(1.72));g.stroke();g.globalAlpha=1;
      // hand lettering under the axis, plain strokes: TUES
      const T=(x,y,s,st)=>st.forEach(p=>pen(p.flatMap((q,i)=>i?[[x+lerp(p[i-1][0],q[0],.5)*s,y+lerp(p[i-1][1],q[1],.5)*s],[x+q[0]*s,y+q[1]*s]]:[[x+q[0]*s,y+q[1]*s]]),6.5));
      const G={T:[[[0,1],[.72,1.02]],[[.36,1.01],[.35,0]]],U:[[[0,1],[.02,.35],[.12,.05],[.38,.02],[.52,.3],[.54,1]]],E:[[[.5,1],[0,.98],[.02,.5],[0,.01],[.52,.02]],[[0,.52],[.42,.53]]],S:[[[.5,.88],[.26,1.02],[.03,.82],[.14,.57],[.42,.44],[.48,.18],[.24,-.02],[0,.13]]]};
      let x=2.258;for(const c of'TUES'){T(x,1.038,.040,G[c]);x+=.040*(c==='T'?.86:.74)}})}));m.position.set(2.2,1.425,-1.5752);S.add(m)}
  S.add(at(new THREE.Mesh(new THREE.PlaneGeometry(8.1,2.7),new THREE.MeshBasicMaterial({color:0x0b090c,side:THREE.DoubleSide})),1.15,1.35,3.42));
  // ================= the street =================
  const GY=-3.05,ZS=-16,ROW=74,LOT=18,sub=new THREE.Group();S.add(sub);S.fog=new THREE.FogExp2(new THREE.Color(.064,.060,.108),.0016);
  const bg=(g,c,fn)=>{g=g.index?g.toNonIndexed():g;for(const k of Object.keys(g.attributes))if(!['position','normal'].includes(k))g.deleteAttribute(k);const p=g.attributes.position,n=g.attributes.normal,a=new Float32Array(p.count*3),C=new THREE.Color(c);for(let i=0;i<p.count;i++){const k=fn(n.getX(i),n.getY(i),n.getZ(i),p.getX(i),p.getY(i),p.getZ(i));a[i*3]=C.r*k[0];a[i*3+1]=C.g*k[1];a[i*3+2]=C.b*k[2]}g.setAttribute('color',new THREE.BufferAttribute(a,3));return g};
  // baked night light: cool moon from above left, warm street light from the front and low down
  const lit=(nx,ny,nz,x,y,z)=>{const mo=Math.max(0,nx*.35+ny*.80+nz*-.25)*.80+.13,wa=Math.max(0,-nz)*.55*Math.exp(-Math.max(0,y)/3.2)+Math.max(0,ny)*.02;return[mo*.62+wa*1.5,mo*.80+wa*.95,mo*1.28+wa*.42]};
  const gable=(w,d,y0,h,ov)=>{const s=new THREE.Shape([[-d/2-ov,0],[0,h],[d/2+ov,0],[d/2+ov,-.22],[0,h-.26],[-d/2-ov,-.22]].map(p=>new THREE.Vector2(...p)));const g=new THREE.ExtrudeGeometry(s,{depth:w+ov*2,bevelEnabled:false});g.translate(0,0,-w/2-ov);g.rotateY(Math.PI/2);g.translate(0,y0,0);return g};
  const tri=(w,d,y0,h)=>{const s=new THREE.Shape([[-d/2,0],[0,h],[d/2,0]].map(p=>new THREE.Vector2(...p)));const o=[];for(const k of[-1,1]){const g=new THREE.ShapeGeometry(s);g.rotateY(k*Math.PI/2);g.translate(k*w/2,y0,0);o.push(g.toNonIndexed())}return mergeGeometries(o)};
  const BX=(w,h,d,x,y,z)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z);
  // generic house, front = -Z, origin on the ground at its centre
  function houseG(v){const w=v?11.5:10,d=9,e=v?5.4:3.1,r=v?2.5:2.3,wall=v?0x6e7686:0x7c7468,rf=v?0x39404e:0x413a40,tr=0xa9adb2,dk=0x10141d;const l=[bg(BX(w,e,d,0,e/2,0),wall,lit),bg(tri(w,d,e,r*(d/2)/(d/2+.5)),wall,lit),bg(gable(w,d,e-.06,r,.5),rf,lit),bg(BX(1.0,2.1,.08,v?-1.2:.4,1.05,-d/2-.03),0x2c2a33,lit),bg(BX(.8,1.6,.8,w*.3,e+r*.8,1.3),0x574e4c,lit),
      bg(BX(3.6,2.9,5.2,-w/2-1.6,1.45,-1.6),wall,lit),bg(BX(4.0,.16,5.6,-w/2-1.6,2.98,-1.6),rf,lit),bg(BX(2.7,2.1,.06,-w/2-1.6,1.1,-4.23),tr,(...a)=>lit(...a).map(q=>q*.6)),bg(BX(1.6,.12,1.0,v?-1.2:.4,2.45,-d/2-.45),rf,lit)];
    const wn=(x,y,ww,hh)=>{l.push(bg(BX(ww+.18,hh+.18,.05,x,y,-d/2-.02),tr,(...a)=>lit(...a).map(q=>q*.7)),bg(BX(ww,hh,.05,x,y,-d/2-.04),dk,()=>[1,1,1]))};if(v){wn(-3.6,4.1,1.3,1.25);wn(0,4.1,1.3,1.25);wn(3.6,4.1,1.3,1.25);wn(3.0,1.5,2.2,1.35)}else{wn(-2.7,1.55,1.5,1.2);wn(3.0,1.55,2.1,1.3)}return mergeGeometries(l)}
  const lay=[[],[]],lw=[],mm=new THREE.Matrix4(),q4=new THREE.Quaternion(),yA=new THREE.Vector3(0,1,0),one=new THREE.Vector3(1,1,1);
  for(let r=-5;r<=8;r++)for(let i=-20;i<=20;i++)for(const side of[1,-1]){const k=(r+9)*1000+(i+40)*4+side,x=i*LOT+1+(hash(k+5)-.5)*2.5;if(Math.abs(((x+300-1)%162)-0)<11&&true)continue;if(r===0&&side===1&&i===0)continue;const z=ZS-r*ROW+side*(18.6+hash(k)*1.4),v=hash(k+1)<.55?1:0;const yaw=side>0?0:Math.PI;lay[v].push([x,z,yaw,hash(k+2)]);
    if(hash(k+3)<.20){const wx=v?[-3.6,0,3.6,3.0][Math.floor(hash(k+7)*4)]:(hash(k+7)<.5?-2.7:3.0),wy=v?(wx===3.0?1.5:4.1):1.55,s=side>0?1:-1;lw.push([x+wx*s,wy,z-4.58*s,wx===3.0?2.0:1.25,hash(k+8)])}}
  const hM=new THREE.MeshBasicMaterial({vertexColors:true}),cc=new THREE.Color();
  lay.forEach((l,v)=>{const o=new THREE.InstancedMesh(houseG(v),hM,l.length);l.forEach(([x,z,y,h],i)=>{o.setMatrixAt(i,mm.compose(new THREE.Vector3(x,GY,z),q4.setFromAxisAngle(yA,y),one));o.setColorAt(i,cc.setHSL(.55+h*.12,.18,.50+h*.28))});o.frustumCulled=false;sub.add(o)});
  {const o=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1.15,.03),new THREE.MeshBasicMaterial(),lw.length);lw.forEach(([x,y,z,w,h],i)=>{o.setMatrixAt(i,mm.compose(new THREE.Vector3(x,GY+y,z),q4.identity(),new THREE.Vector3(w,1,1)));o.setColorAt(i,cc.setHSL(h<.2?.55:.095+h*.03,.75,.55).multiplyScalar(1.1+h))});o.frustumCulled=false;sub.add(o)}
  // trees
  {const l=[];const r=rng(17);for(let ro=-3;ro<=5;ro++)for(let i=-22;i<=22;i++)for(const sd of[1,-1]){if(r()<.42)continue;const x=i*LOT+9+r.range(-3,3),z=ZS-ro*ROW+sd*(r()<.5?r.range(7.2,8.4):r.range(28,34));if(ro===0&&sd===1&&x>-14&&x<30&&z>ZS+4&&z<ZS+20)continue;l.push([x,z,r.range(.75,1.35),r()])}
    const lobe=(x,y,z,q,sd)=>{const b=new THREE.SphereGeometry(1,11,8),p=b.attributes.position;for(let i=0;i<p.count;i++){const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i),k=q*(1+.17*Math.sin(X*4.1+sd)*Math.cos(Z*3.7+Y*2.6+sd)+.07*Math.sin(Y*9+X*7+sd));p.setXYZ(i,X*k+x,Y*k*.92+y,Z*k+z)}b.computeVertexNormals();return b};
    const leaf=(nx,ny,nz,x,y,z)=>{const k=.55+.5*Math.sin(x*6.3+y*4.1)*Math.sin(z*5.7-y*5.3)*.6+.25*ny;return lit(nx,ny,nz,x,y-1.5,z).map(q=>q*k)};
    const g=mergeGeometries([bg(lobe(0,4.3,0,1.75,1),0x35604a,leaf),bg(lobe(1.0,3.6,.5,1.15,2),0x35604a,leaf),bg(lobe(-1.0,3.8,-.3,1.25,3),0x35604a,leaf),bg(lobe(.1,5.5,-.2,1.05,4),0x35604a,leaf),bg(new THREE.CylinderGeometry(.11,.2,2.9,6).translate(0,1.45,0),0x4a3c34,lit)]);
    const o=new THREE.InstancedMesh(g,hM,l.length);l.forEach(([x,z,s,h],i)=>{o.setMatrixAt(i,mm.compose(new THREE.Vector3(x,GY,z),q4.setFromAxisAngle(yA,h*6.28),new THREE.Vector3(s,s*(.85+h*.4),s)));o.setColorAt(i,cc.setHSL(.38+h*.1,.25,.45+h*.3))});o.frustumCulled=false;sub.add(o)}
  // street lamps: posts near the house, glows everywhere
  {const g=mergeGeometries([bg(new THREE.CylinderGeometry(.06,.09,6,6).translate(0,3,0),0x4c5566,lit),bg(BX(.08,.08,1.5,0,6,.7),0x4c5566,lit)]),pts=[],cs=[],post=[];
    for(let r=-5;r<=8;r++)for(let i=-10;i<=10;i++){const sd=(i&1)?1:-1,x=i*36+10,z=ZS-r*ROW+sd*4.6;pts.push(x,GY+5.9,z-sd*1.4);const h=.85+.3*hash(r*77+i);cs.push(h);if(Math.abs(r)<2&&Math.abs(i)<7)post.push([x,z,sd])}
    const o=new THREE.InstancedMesh(g,hM,post.length);post.forEach(([x,z,sd],i)=>{o.setMatrixAt(i,mm.compose(new THREE.Vector3(x,GY,z),q4.setFromAxisAngle(yA,sd>0?Math.PI:0),one));o.setColorAt(i,cc.set(0xffffff))});o.frustumCulled=false;sub.add(o);
    const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));pg.setAttribute('k',new THREE.Float32BufferAttribute(cs,1));
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uH:{value:H}},vertexShader:`attribute float k;uniform float uH;varying float vK;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;float s=uH*2.6/max(.1,-p.z);gl_PointSize=clamp(s,uH*.004,uH*.20);vK=k*min(1.,s/(uH*.004)+.25);}`,fragmentShader:`varying float vK;void main(){float d=length(gl_PointCoord-.5)*2.;float a=.55*pow(max(0.,1.-d),2.4)+2.6*smoothstep(.20,.05,d);gl_FragColor=vec4(vec3(1.,.66,.32)*a*vK,1.);}`});const p=new THREE.Points(pg,m);p.frustumCulled=false;p.renderOrder=6;sub.add(p)}
  // self-similar city map: R lights, G cloud, B land/noise. Used at every scale from 4 km to 4000 km.
  const N=1024,cityTex=(()=>{const c=canvas(N,N,(g,w)=>{g.fillStyle='#000';g.fillRect(0,0,w,w);g.globalCompositeOperation='lighter';const r=rng(2024),P=[];for(let i=0;i<64;i++)P.push([r()*w,r()*w,Math.pow(r(),3.2)]);P.push([w/2,w/2,1.0]);const wrap=(f)=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){g.save();g.translate(a*w,b*w);f();g.restore()}};
      const near=(p,k)=>P.map(q=>{let dx=q[0]-p[0],dy=q[1]-p[1];dx-=Math.round(dx/w)*w;dy-=Math.round(dy/w)*w;return[dx,dy,Math.hypot(dx,dy)]}).filter(q=>q[2]>1).sort((a,b)=>a[2]-b[2]).slice(0,k);
      for(const p of P)for(const q of near(p,3)){const s=r.int(0,1e6);wrap(()=>{g.strokeStyle='rgba(255,255,255,.17)';g.lineWidth=1.3;g.beginPath();for(let i=0;i<=16;i++){const k=i/16,e=Math.sin(k*Math.PI)*q[2]*.10;g.lineTo(p[0]+q[0]*k+e*noise1(k*5,s),p[1]+q[1]*k+e*noise1(k*5,s+1))}g.stroke()})}
      for(const p of P){const R=7+p[2]*64;const sp=[];const n=Math.round(20+p[2]*900);for(let i=0;i<n;i++){const a=r()*6.283,d=R*Math.pow(r(),1.5)*(.75+.5*Math.abs(noise1(a*2.2,p[0]|0)));sp.push([p[0]+Math.cos(a)*d,p[1]+Math.sin(a)*d,r.range(.5,1.5),r.range(.25,.9)*(1-d/R*.5)])}
        wrap(()=>{const q=g.createRadialGradient(p[0],p[1],0,p[0],p[1],R);q.addColorStop(0,`rgba(255,255,255,${.30+.35*p[2]})`);q.addColorStop(.4,'rgba(255,255,255,.12)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(p[0]-R,p[1]-R,2*R,2*R);if(p[0]>-1)for(const s of sp){g.fillStyle=`rgba(255,255,255,${s[3]})`;g.fillRect(s[0],s[1],s[2],s[2])}})}
      for(let i=0;i<2600;i++){g.fillStyle=`rgba(255,255,255,${r.range(.08,.35)})`;g.fillRect(r()*w,r()*w,1.2,1.2)}});
    const im=c.getContext('2d').getImageData(0,0,N,N),F=fbmField(N,61,3,8),F2=fbmField(N,62,5,8),F3=fbmField(N,63,4,7),d=im.data;for(let i=0;i<N*N;i++){const x=i%N,y=i/N|0,wq=((y+(F2[i]*90|0))%N)*N+((x+(F3[i]*120|0))%N);d[i*4+1]=255*clamp((F[wq]-.42)*3.4);d[i*4+2]=255*clamp((F2[i]-.2)*1.6);d[i*4+3]=255}
    const c2=canvas(N,N,g=>g.putImageData(im,0,0));const t=new THREE.CanvasTexture(c2);t.colorSpace=THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t})();
  // ground
  const gU={uTx:{value:cityTex},uD:{value:20},uHz:{value:new THREE.Color(0x1f3156)},uFd:{value:.0016}};
  {const m=new THREE.ShaderMaterial({uniforms:gU,vertexShader:`varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
     fragmentShader:`uniform sampler2D uTx;uniform float uD,uFd;uniform vec3 uHz;varying vec3 vW;float bx(float a,float w,float f){return smoothstep(w+f,w-f,abs(a));}
      void main(){float d=length(vW-cameraPosition);vec2 p=vW.xz;float f=max(.02,d*.0012);float z=mod(p.y-(${ZS.toFixed(1)})+37.,74.)-37.;float cx=mod(p.x+300.-1.+81.,162.)-81.;
       float n=texture2D(uTx,p*.013).b,n2=texture2D(uTx,p*.11).b;vec3 grass=vec3(.018,.036,.034)*(.55+.9*n)*(.7+.6*n2);
       float rd=max(bx(z,3.5,f),bx(cx,3.4,f)),sw=max(bx(abs(z)-5.2,.75,f),bx(abs(cx)-5.0,.7,f)*step(3.5,abs(z)));
       float hc=mod(p.x-1.+9.,18.)-9.;float dv=bx(hc+6.6,1.5,f)*step(3.5,abs(z))*step(abs(z),15.);
       vec3 c=mix(grass,vec3(.075,.085,.105)*(.8+.4*n2),max(sw,dv*.85));c=mix(c,vec3(.026,.030,.040)*(.75+.5*n2),rd);
       float ds=bx(z,.07,f)*step(.45,fract(p.x/6.))*step(4.,abs(cx));c=mix(c,vec3(.30,.27,.18)*.5,ds*.7);
       float iL=floor((p.x-10.)/36.+.5);vec2 lp=vec2(p.x-(iL*36.+10.),z-(mod(iL,2.)>.5?3.2:-3.2));float pl=exp(-dot(lp,lp)/46.)+.25*exp(-dot(lp,lp)/260.);c*=1.+vec3(15.,9.,3.8)*pl;c+=vec3(.05,.028,.010)*pl;
       float far=smoothstep(260.,900.,d);vec2 q=p/5200.+.5;float ct=texture2D(uTx,q).r+.6*texture2D(uTx,q*3.7).r;float gr=max(bx(z,5.,max(5.,f*2.)),bx(cx,5.,max(5.,f*2.)));vec3 fc=vec3(.012,.018,.030)+vec3(1.,.60,.27)*(ct*ct*.75+gr*.05*(.3+ct));c=mix(c,fc,far);
       float fg=1.-exp(-d*uFd*.9);gl_FragColor=vec4(mix(c,uHz*.95+vec3(.052,.031,.020),fg*fg),1.);}`});
   const g=new THREE.PlaneGeometry(60000,60000,1,1);g.rotateX(-Math.PI/2);const o=new THREE.Mesh(g,m);o.position.set(0,GY,0);o.frustumCulled=false;sub.add(o)}
  // Chad's house around the room (seen from outside only)
  const chad=new THREE.Group();S.add(chad);{const X0=-5.2,X1=6.7,ZF=-1.79,ZB=8,EY=3.0,wt=tex(512,512,(g,w,h)=>{const r=rng(3);g.fillStyle='#fff';g.fillRect(0,0,w,h);for(let i=0;i<16;i++){const y=i*32,k=g.createLinearGradient(0,y,0,y+32);k.addColorStop(0,'rgba(0,0,0,.55)');k.addColorStop(.12,'rgba(0,0,0,.10)');k.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=k;g.fillRect(0,y,w,32)}for(let i=0;i<300;i++){g.fillStyle=`rgba(0,0,0,${r()*.05})`;g.fillRect(r()*w,(r()*16|0)*32,r()*160,32)}},{repeat:[1,1]});
    const sh=new THREE.Shape([[X0,GY],[X1,GY],[X1,EY],[X0,EY]].map(p=>new THREE.Vector2(-p[0],p[1])));sh.holes.push(new THREE.Path([[3.55,.95],[4.65,.95],[4.65,2.15],[3.55,2.15]].map(p=>new THREE.Vector2(-p[0],p[1]))));
    const fg=new THREE.ShapeGeometry(sh);fg.rotateY(Math.PI);const p=fg.attributes.position,uv=fg.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/2.4,p.getY(i)/2.4);
    const fm=new THREE.ShaderMaterial({uniforms:{uM:{value:wt}},side:THREE.DoubleSide,vertexShader:`varying vec2 vU;varying vec3 vP;void main(){vU=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform sampler2D uM;varying vec2 vU;varying vec3 vP;void main(){float s=texture2D(uM,vU).r;float w=.55*exp(-(vP.y+3.05)/3.2);vec3 c=vec3(.42,.45,.50)*(vec3(.13,.17,.27)+w*vec3(1.25,.78,.36))*s;vec2 q=(vP.xy-vec2(4.1,1.55))/vec2(1.05,1.15);float g=exp(-dot(q,q)*1.1);c+=s*g*vec3(.045,.10,.075);c*=mix(.55,1.,smoothstep(3.,2.3,vP.y));gl_FragColor=vec4(c,1.);}`});
    const f=new THREE.Mesh(fg,fm);f.position.z=ZF;chad.add(f);
    const w=X1-X0,d=ZB-ZF,cx=(X0+X1)/2,cz=(ZF+ZB)/2,sd=[],wl=0x7c8494;for(const k of[-1,1])sd.push(bg(new THREE.PlaneGeometry(d,EY-GY).rotateY(k*Math.PI/2).translate(k*w/2,(EY-GY)/2,0),wl,lit));sd.push(bg(tri(w,d,EY-GY,2.6),wl,lit),bg(gable(w,d,EY-GY-.05,2.95,.55),0x3a4250,lit),bg(BX(.9,2.0,.9,-3.2,EY-GY+2.4,1.5),0x5a504e,lit),bg(BX(w,.22,.06,0,3.0,-d/2-.04),0xaab0b8,lit));
    const wn=(x,y,ww,hh)=>{sd.push(bg(BX(ww+.2,hh+.2,.06,x-cx,y-GY,-d/2-.02),0xb0b5bb,(...a)=>lit(...a).map(q=>q*.7)),bg(BX(ww,hh,.05,x-cx,y-GY,-d/2-.05),0x10151f,()=>[1,1,1]),bg(BX(.05,hh,.03,x-cx,y-GY,-d/2-.08),0xb0b5bb,(...a)=>lit(...a).map(q=>q*.7)))};wn(-3.2,1.55,1.3,1.2);wn(.4,1.55,1.3,1.2);wn(-3.0,-1.55,2.3,1.35);wn(4.6,-1.55,1.9,1.35);
    sd.push(bg(BX(1.05,2.15,.1,1.1-cx,1.08,-d/2-.03),0x5a2a28,lit),bg(BX(2.0,.14,1.3,1.1-cx,2.5,-d/2-.62),0x3a4250,lit),bg(BX(1.5,.18,1.1,1.1-cx,.09,-d/2-.55),0x8d9299,lit));for(const k of[-1,1])sd.push(bg(BX(.1,2.4,.1,1.1-cx+k*.9,1.25,-d/2-1.15),0xaab0b8,lit));
    for(const[w2,h2,x,y]of[[.09,1.38,3.50,1.55],[.09,1.38,4.70,1.55],[1.3,.09,4.1,2.195],[1.4,.10,4.1,.90]])sd.push(bg(BX(w2,h2,.05,x-cx,y-GY,-d/2-.025),0xb8bdc4,(nx,ny,nz)=>[.42+.25*ny,.62+.2*ny,.70+.3*ny]));
    const b=new THREE.Mesh(mergeGeometries(sd),hM);b.position.set(cx,GY,cz);chad.add(b)}
  const cw=new THREE.Mesh(new THREE.PlaneGeometry(1.1,1.2),new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,map:tex(256,280,(g,w,h)=>{const k=g.createLinearGradient(0,0,w,0);k.addColorStop(0,'#ffd9ae');k.addColorStop(.55,'#c8a47e');k.addColorStop(1,'#4fbf8c');g.fillStyle=k;g.fillRect(0,0,w,h);const q=g.createLinearGradient(0,0,0,h);q.addColorStop(0,'rgba(0,0,0,.05)');q.addColorStop(1,'rgba(0,0,0,.55)');g.fillStyle=q;g.fillRect(0,0,w,h)})}));cw.rotation.y=Math.PI;cw.material.color.setScalar(1.5);cw.position.set(4.1,1.55,-1.62);chad.add(cw);
  // stars, fixed to the camera position; the same field in both stages
  const starG=(()=>{const g=new THREE.BufferGeometry(),p=[],k=[],c=[],r=rng(404);for(let i=0;i<4600;i++){const z=r()*2-1,a=r()*6.2832,q=Math.sqrt(1-z*z);p.push(q*Math.cos(a),z,q*Math.sin(a));const m=Math.pow(r(),4);k.push(.24+m);const w=r();c.push(w<.2?1:.82,.88,w<.2?.78:1)}g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('k',new THREE.Float32BufferAttribute(k,1));g.setAttribute('c',new THREE.Float32BufferAttribute(c,3));return g})();
  const starU={uH:{value:H},uK:{value:1},uLo:{value:0}};const starM=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,uniforms:starU,vertexShader:`attribute float k;attribute vec3 c;uniform float uH,uK,uLo;varying vec3 vC;void main(){vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*10.,1.);gl_Position=p.xyww*vec4(1.,1.,.99999,1.);gl_PointSize=uH/1080.*(1.6+2.6*k);vC=c*uK*(.25+1.6*k)*mix(1.,smoothstep(.02,.30,position.y),uLo);}`,fragmentShader:`varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*smoothstep(1.,.2,d),1.);}`});
  for(const sc of[S,E]){const o=new THREE.Points(starG,starM);o.frustumCulled=false;o.renderOrder=sc===S?-5:-10;sc.add(o)}
  // night sky dome
  const dome=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,uniforms:gU,vertexShader:`varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*10.,1.);gl_Position=p;}`,fragmentShader:`uniform vec3 uHz;varying vec3 vD;void main(){vec3 d=normalize(vD);float h=max(0.,d.y);vec3 c=mix(vec3(.0032,.0075,.0230),uHz*.95,exp(-h*7.));c+=vec3(.075,.045,.028)*exp(-h*20.)*(.7-.3*d.x);gl_FragColor=vec4(c,1.);}`}));dome.frustumCulled=false;dome.renderOrder=-20;S.add(dome);
  // ================= cloud: full-frame, zooming towards the house point =================
  const foU={uTx:{value:cityTex},uZ:{value:0},uA:{value:0},uP:{value:new THREE.Vector2()},uAs:{value:aspect},uC1:{value:new THREE.Color(0x24314c)},uC2:{value:new THREE.Color(0xa9bbd8)}};
  const foM=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:foU,vertexShader:`varying vec2 vU;void main(){vU=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`uniform sampler2D uTx;uniform float uZ,uA,uAs;uniform vec2 uP;uniform vec3 uC1,uC2;varying vec2 vU;void main(){vec2 p=(vU-uP)*vec2(uAs,1.);float s=0.,ws=0.;for(int i=0;i<4;i++){float ph=fract(uZ*.5+float(i)*.25);float sc=exp(ph*2.6)*.055;float an=float(i)*1.9+.5;float w=sin(ph*3.14159);w*=w;vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*p*sc+vec2(.31+float(i)*.37,.77+float(i)*.61);float n=texture2D(uTx,q).g*.65+texture2D(uTx,q*2.7+.3).g*.35+(texture2D(uTx,q*6.3+.6).b-.5)*.16;s+=n*w;ws+=w;}s/=ws;
      float a=smoothstep(1.-uA*1.25,1.35-uA*1.25,s);a=mix(a,1.,smoothstep(.75,1.,uA));vec3 c=mix(uC1,uC2,smoothstep(.15,.85,s))*(.75+.35*vU.y);gl_FragColor=vec4(c,a);}`});
  for(const sc of[S,E]){const o=new THREE.Mesh(new THREE.PlaneGeometry(2,2),foM);o.frustumCulled=false;o.renderOrder=15;sc.add(o)}
  // ================= Earth (ray traced in the shader, local frame: H at the origin, up = +Y, centre at (0,-1,0)) =================
  const n3=(()=>{const r=rng(99),G=new Float32Array(32*32*32);for(let i=0;i<G.length;i++)G[i]=r();const s=x=>x*x*(3-2*x);return(x,y,z)=>{const xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z),u=s(x-xi),v=s(y-yi),w=s(z-zi),X=xi&31,Y=yi&31,Z=zi&31,X1=(X+1)&31,Y1=(Y+1)&31,Z1=(Z+1)&31,g=(a,b,c)=>G[(c*32+b)*32+a];return lerp(lerp(lerp(g(X,Y,Z),g(X1,Y,Z),u),lerp(g(X,Y1,Z),g(X1,Y1,Z),u),v),lerp(lerp(g(X,Y,Z1),g(X1,Y,Z1),u),lerp(g(X,Y1,Z1),g(X1,Y1,Z1),u),v),w)}})();
  const fb=(x,y,z,o)=>{let a=.5,s=0,t=0;for(let i=0;i<o;i++){s+=a*n3(x,y,z);t+=a;a*=.5;x=x*2.03+7.1;y=y*2.03+3.7;z=z*2.03+1.9}return s/t};
  const GW=2048,GH=1024;const globe=(()=>{const c=canvas(GW,GH,g=>{const im=g.createImageData(GW,GH),d=im.data;for(let y=0;y<GH;y++){const la=(.5-(y+.5)/GH)*Math.PI,cl=Math.cos(la),sl=Math.sin(la);for(let x=0;x<GW;x++){const lo=(x+.5)/GW*2*Math.PI,X=cl*Math.cos(lo),Y=sl,Z=cl*Math.sin(lo);
        const cont=fb(X*1.55+11,Y*1.55+5,Z*1.55+8,6),land=smooth(.505,.545,cont+.10*Math.exp(-((X)**2+(Y-1)**2+(Z)**2)*5));const wx=fb(X*2+3,Y*2,Z*2,3)*1.6;const w2=fb(X*7+40,Y*9+3,Z*7+12,4)*.55;let cl2=fb(X*3.4+wx*1.5+w2+20,Y*6.2+wx*1.2-w2,Z*3.4+w2+9,8);const fi=1-Math.abs(2*fb(X*15+w2*6+3,Y*27+wx*2,Z*15+wx*3,5)-1)*1.6;cl2=Math.pow(smooth(.44,.71,cl2),1.25)*(.35+.80*smooth(.45,1,fi));const ld=land>0?clamp(.5+(fb(X*6.5+31,Y*6.5+17,Z*6.5+4,7)-.5)*2.6):0;const ct=Math.pow(clamp((fb(X*9+2,Y*9+4,Z*9+6,4)-.42)*2.8),1.6)*(.35+.65*Math.pow(n3(X*60+3,Y*60+5,Z*60+1),2)*2.);
        const i=(y*GW+x)*4;d[i]=255*clamp(ct)*land;d[i+1]=255*cl2;d[i+2]=255*land*(.35+.65*ld);d[i+3]=255}}g.putImageData(im,0,0)});const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.NoColorSpace;t.wrapS=THREE.RepeatWrapping;t.anisotropy=4;return t})();
  const SUN=new THREE.Vector3(-.87,-.19,.36).normalize();
  const eU={uTx:{value:cityTex},uGl:{value:globe},uO:{value:new THREE.Vector3()},uC0:{value:0},uB:{value:new THREE.Matrix3()},uTn:{value:new THREE.Vector2()},uS:{value:SUN},uHs:{value:.004},uPx:{value:.001},uK:{value:1}};
  {const m=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:eU,vertexShader:`varying vec2 vU;void main(){vU=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`precision highp float;uniform sampler2D uTx,uGl;uniform vec3 uO,uS;uniform float uC0,uHs,uPx,uK;uniform mat3 uB;uniform vec2 uTn;varying vec2 vU;const float R=6371.;
     vec3 lay(vec2 km,float ds,float cs){float l=max(0.,log(ds/9.)/1.7918);float k=floor(l),f=smoothstep(0.,1.,l-k);float s0=9.*exp(1.7918*k)*1.5,s1=s0*6.;vec2 o0=vec2(.5)+vec2(.0),o1=o0;float fp=uPx*ds/max(.3,cs);
       vec3 a=texture2DLodEXT(uTx,km/s0+o0,max(0.,log2(fp/(s0/1024.)))).rgb,b=texture2DLodEXT(uTx,km/s1+o1,max(0.,log2(fp/(s1/1024.)))).rgb;return mix(a,b,f);}
     void main(){vec3 d=normalize(uB*vec3(vU*uTn,-1.));vec3 oc=uO+vec3(0.,1.,0.);float b=dot(oc,d),disc=b*b-uC0;vec3 col=vec3(0.);float al=0.;
      if(disc>0.&&b<0.){float t=uC0/(-b+sqrt(disc));vec3 q=uO+d*t;vec3 n=normalize(q+vec3(0.,1.,0.));float cs=max(0.,-dot(n,d));float ds=t*R;
        vec2 km=vec2(q.x,q.z)*R*(1.+.17*dot(q.xz,q.xz));vec2 guv=vec2(atan(n.z,n.x)/6.2831853,.5+asin(clamp(n.y,-1.,1.))/3.14159265);vec3 g=texture2DLodEXT(uGl,guv,max(0.,log2(uPx*t/max(.25,cs)/(6.2832/2048.)))).rgb;vec3 a=lay(km,ds,cs);
        float wg=smoothstep(900.,7000.,ds);float r0=length(km);float gl=smoothstep(.04,.30,g.b),gd=clamp((g.b-.35)/.65,0.,1.);float land=mix(mix(1.,smoothstep(.25,.45,a.b+.25*exp(-r0/700.)),smoothstep(60.,1500.,ds)),gl,wg);
        float cl=mix(smoothstep(.35,.95,a.g)*.75,smoothstep(.03,.92,g.g+((a.g-.42)*.34+(a.b-.5)*.22)*4.*g.g*(1.-g.g)),wg);cl*=mix(.45,1.,smoothstep(60.,900.,ds));float city=mix(a.r,(.10+g.r)*(.10+2.8*a.r+1.2*a.r*a.r)*.95,wg)*land;city+=(.9*exp(-r0/(9.+ds*.012))+.5*exp(-r0*r0/(60.*60.)))*smoothstep(80.,400.,ds)*(.4+a.r);
        float mu=dot(n,uS);float day=smoothstep(-.10,.32,mu),nt=1.-smoothstep(-.20,.03,mu);
        vec3 oce=vec3(.010,.045,.13),lnd=mix(mix(vec3(.045,.085,.035),vec3(.20,.15,.085),smoothstep(.35,.75,a.b)),mix(mix(vec3(.022,.060,.028),vec3(.085,.115,.040),smoothstep(.12,.50,gd)),vec3(.30,.215,.120),smoothstep(.48,.86,gd))*(.82+.36*a.b),wg);oce=mix(oce,vec3(.020,.105,.165),wg*smoothstep(.0,.05,g.b)*(1.-gl));vec3 sf=mix(oce,lnd,land);vec3 h=normalize(uS-d);sf+=(1.-land)*vec3(1.,.85,.6)*pow(max(0.,dot(n,h)),60.)*.9;sf=mix(sf,vec3(.80,.84,.90),cl);
        vec3 tw=mix(vec3(1.5,.62,.28),vec3(1.,.97,.93),smoothstep(-.02,.30,mu));col=sf*day*tw*1.7;
        col+=mix(vec3(.0035,.0055,.012),vec3(.0045,.0085,.017),land)+cl*vec3(.012,.017,.030);
        col+=vec3(1.,.58,.24)*(city*city*2.2+city*.18)*mix(1.,.30,smoothstep(20000.,120000.,ds))*nt*(1.-.72*cl);
        float lim=pow(1.-cs,3.2);float ss=smoothstep(-.30,.25,mu);vec3 ac=mix(vec3(.95,.38,.16),vec3(.22,.50,1.),smoothstep(-.10,.22,mu));col=mix(col,ac*ss*1.05+vec3(.010,.024,.050),clamp(lim*(.18+.75*ss)+.10*ss,0.,1.));al=1.;}
      { // atmosphere outside the limb
        float ht=max(0.,-disc*.5/(1.+0.));vec3 pc=oc-d*b;float in_=step(disc,0.);float mu=dot(normalize(pc),uS);float ss=smoothstep(-.42,.25,mu);float f=(b<0.||uC0<.02)?1.:0.;vec3 ac=mix(vec3(1.,.40,.16),vec3(.20,.48,1.),smoothstep(-.16,.20,mu));
        float g1=exp(-ht/uHs),g2=exp(-ht/(uHs*4.5));vec3 at=ss*(ac*1.5*g1+mix(vec3(.10,.20,.52),ac,ss)*.40*g2)+vec3(.022,.060,.105)*(g1*.9+g2*.25)*(1.-ss*.6);col+=at*in_*f;}
      gl_FragColor=vec4(col*uK,al);}`});
   const o=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m);o.frustumCulled=false;o.renderOrder=-5;E.add(o)}
  // the line in space: straight up (and to the right) from H
  const VE=new THREE.Vector3(.50,.86,.12).normalize();{const p=[[0,0,0]],s=[0];let d=2e-6;for(let i=0;i<260;i++){d*=1.082;s.push(s[i]+d);p.push([VE.x*s[i+1],VE.y*s[i+1],VE.z*s[i+1]])}ribbon(p,s,E)}
  const hGlow=blob(1,1,{color:0xffb890,opacity:.0,additive:true});hGlow.renderOrder=19;hGlow.material.depthTest=false;E.add(hGlow);
  // ================= camera path =================
  const Lk=pchip([[108.6,Math.log(15)],[109.4,Math.log(25)],[110.9,Math.log(46)],[111.45,Math.log(190)],[T_SW,Math.log(3200)],[112.45,Math.log(9e4)],[113.2,Math.log(1.05e6)],[114.0,Math.log(2.7e6)],[114.7,Math.log(7.4e6)],[115.35,Math.log(4.2*RE)],[115.9,Math.log(13*RE)],[116.2,Math.log(23.4*RE)],[116.45,Math.log(27.45*RE)],[117.3,Math.log(28.45*RE)],[118.6,Math.log(29.35*RE)],[120.2,Math.log(29.75*RE)],[122.6,Math.log(30.05*RE)]]);
  const incF=pchip([[108.6,17],[109.4,19],[111,24],[112,30],[113.2,46],[114.5,52],[116,50],[122.6,50]]),azF=pchip([[108.6,20],[111,14],[112.4,8],[114,0],[122.6,0]]);
  const upF=pchip([[108.6,7],[109.4,8],[111,10],[112.2,9.5],[113.2,3.5],[114.5,1],[115.4,4],[116.4,8.4],[122.6,8.4]]),siF=pchip([[108.6,-3],[111,5],[112.4,7],[114.5,8],[116.4,12.5],[122.6,12.5]]),fvF=pchip([[108.6,46],[110,42],[111.5,42],[112.4,44],[114,40],[116.5,36],[122.6,36]]);
  // local frame of H: X = screen right, Y = up, Z = towards the camera
  const poseLocal=t=>{const D=Math.exp(Lk(t)),i=incF(t)*DEG,a=azF(t)*DEG;return{D,o:new THREE.Vector3(-Math.sin(a)*Math.cos(i)*D,Math.sin(i)*D,Math.cos(a)*Math.cos(i)*D),yaw:-a,pitch:-i}};   // yaw 0 = looking along -Z
  // Moon position from the final camera: 9 deg right, 1.6 deg up, 3.5 Earth radii away
  const moonP=(()=>{const t=122.6,P=poseLocal(t),o=P.o.clone().divideScalar(RE);const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(P.pitch+upF(t)*DEG,P.yaw-siF(t)*DEG,0,'YXZ'));const d=3.5;return new THREE.Vector3(Math.tan(9*DEG)*d,Math.tan(1.6*DEG)*d,-d).applyQuaternion(q).add(o)})();
  // ================= Moon =================
  const MR=.273,moon=(()=>{const w=2048,h=1024,hf=new Float32Array(w*h),al=new Float32Array(w*h),r=rng(1969);
    for(let y=0;y<h;y++){const la=(.5-(y+.5)/h)*Math.PI,cl=Math.cos(la),sl=Math.sin(la);for(let x=0;x<w;x++){const lo=(x+.5)/w*2*Math.PI,X=cl*Math.cos(lo),Y=sl,Z=cl*Math.sin(lo);const a=n3(X*2.1+5,Y*2.1+9,Z*2.1+2)*.62+n3(X*4.7+1,Y*4.7+3,Z*4.7+8)*.38;const ma=smooth(.50,.60,a);const f=n3(X*26,Y*26,Z*26)*.5+n3(X*70+4,Y*70,Z*70)*.3+n3(X*170,Y*170+9,Z*170)*.2;al[y*w+x]=lerp(.80,.44,ma)+(f-.5)*.16;hf[y*w+x]=(f-.5)*.010*(1-.6*ma)-ma*.004}}
    const stamp=(la,lo,ro,fresh,peak)=>{const cx=Math.cos(la)*Math.cos(lo),cy=Math.sin(la),cz=Math.cos(la)*Math.sin(lo),E=fresh?7:2.1,ext=ro*E,y0=Math.max(0,Math.floor((.5-(la+ext)/Math.PI)*h)),y1=Math.min(h-1,Math.ceil((.5-(la-ext)/Math.PI)*h)),wx=Math.min(w/2,Math.ceil(ext/Math.max(.12,Math.cos(la))/(2*Math.PI)*w)),x0=Math.round(lo/(2*Math.PI)*w),dep=ro*(ro>.07?.13:.24),seed=r.int(0,1e6);
      for(let y=y0;y<=y1;y++){const l=(.5-(y+.5)/h)*Math.PI,c=Math.cos(l),s=Math.sin(l);for(let k=-wx;k<=wx;k++){const x=((x0+k)%w+w)%w,o=(x+.5)/w*2*Math.PI,dt=c*Math.cos(o)*cx+s*cy+c*Math.sin(o)*cz,d=Math.acos(Math.min(1,dt))/ro;if(d>E)continue;const i=y*w+x;let H=0;if(d<1){const fl=ro>.03?.55:.2;const u=clamp((d-fl)/(1-fl));H=-dep*(1-u*u);if(peak&&d<.22)H+=dep*.55*(1-d/.22);H+=dep*.32*smooth(.7,1,d)}else if(d<2.1)H=dep*.32*Math.pow((2.1-d)/1.1,2.6);hf[i]+=H;
        if(fresh){const an=Math.atan2(l-la,(o-lo)*c);const ray=Math.pow(Math.abs(noise1(an*5+seed%97,seed)),1.6)*1.3+.25*Math.max(0,1-(d-1)/1.2);al[i]+=(d<1?.10:.30*ray*Math.pow(1-(d-1)/(E-1),2))}else if(d<1)al[i]-=.025*(1-d)}}};
    for(let i=0;i<2300;i++){const ro=Math.min(.15,.0052*Math.pow(1-r()*.9988,-.52)),la=Math.asin(r.range(-.985,.985)),lo=r()*2*Math.PI;stamp(la,lo,ro,false,ro>.035)}
    for(const[la,lo,ro]of[[-.42,1.30,.040],[.18,2.05,.026],[.55,1.15,.020],[-.05,.95,.016]])stamp(la,lo,ro,true,true);
    return{w,h,hf,al}})();
  const moonG=new THREE.Group();E.add(moonG);{const{w,h,hf,al}=moon;const Pf=poseLocal(122.6),cd=Pf.o.clone().divideScalar(RE).sub(moonP).normalize();const la0=.06,lo0=1.42,zM=new THREE.Vector3(Math.cos(la0)*Math.cos(lo0),Math.sin(la0),Math.cos(la0)*Math.sin(lo0));moonG.quaternion.copy(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(cd,new THREE.Vector3(),new THREE.Vector3(.25,1,0).normalize()))).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(zM,new THREE.Vector3(),new THREE.Vector3(0,1,0))).invert());const Sm=SUN.clone().addScaledVector(cd,-.42).normalize().applyQuaternion(moonG.quaternion.clone().invert());                     // light baked in moon space (the group's rotation is fixed)
    const c=canvas(w,h,g=>{const im=g.createImageData(w,h),d=im.data,dl=Math.PI/h;for(let y=0;y<h;y++){const la=(.5-(y+.5)/h)*Math.PI,cl=Math.max(.05,Math.cos(la)),sl=Math.sin(la);for(let x=0;x<w;x++){const lo=(x+.5)/w*2*Math.PI,i=y*w+x,hx=(hf[y*w+(x+1)%w]-hf[y*w+(x+w-1)%w])/(2*dl*cl),hy=(hf[Math.max(0,y-1)*w+x]-hf[Math.min(h-1,y+1)*w+x])/(2*dl),co=Math.cos(lo),so=Math.sin(lo),k=1.35;
        // n = r - k*(hx*east + hy*north)
        let nx=cl*co-k*(hx*-so+hy*-sl*co),ny=sl-k*(hy*cl),nz=cl*so-k*(hx*co+hy*-sl*so);const l=Math.hypot(nx,ny,nz);const mu0=cl*co*Sm.x+sl*Sm.y+cl*so*Sm.z,mu=(nx*Sm.x+ny*Sm.y+nz*Sm.z)/l;const v=clamp(al[i])*Math.pow(Math.max(0,mu),.88)*smooth(-.10,.05,mu0)*1.12+.004;const q=Math.pow(clamp(v),1/2.2)*255;d[i*4]=q;d[i*4+1]=q*.985;d[i*4+2]=q*.955;d[i*4+3]=255}}g.putImageData(im,0,0)});
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.wrapS=THREE.RepeatWrapping;const sg=new THREE.SphereGeometry(MR,128,64);{const p=sg.attributes.position,u=sg.attributes.uv;const idx=sg.index;for(let i=0;i<p.count;i++){/* three: x=-cos(phi)sin(th), z=sin(phi)sin(th), u=phi/2pi -> lon=pi-phi */u.setX(i,.5-u.getX(i))}}
    const m=new THREE.Mesh(sg,new THREE.MeshBasicMaterial({map:t}));m.material.color.setScalar(1.05);moonG.add(m)}
  const K=[ // t, x,y,z, yaw,pitch (deg, yaw>0 = left), fov
    [97.6,1.02,1.45,3.26,2.4,-4.0,46],[99.0,1.06,1.44,3.08,1.2,-3.7,45],[100.6,1.62,1.43,1.55,-5,-2.2,41],[101.9,2.10,1.42,.30,-5,-.8,40],[103.4,2.42,1.49,-.12,-13,.5,40],[105.0,2.88,1.56,-.42,-24,3.5,41],[106.2,3.46,1.57,-.52,-25,7.5,44],[107.0,3.88,1.52,-1.45,-4,10,48],[107.5,4.6,1.9,-4.2,22,15,50],[108.0,6.6,3.4,-9.5,74,13,50],[108.5,9.0,5.9,-16,114,8,49],[109.0,10.6,7.9,-20,146,-3,47],[109.5,11.3,9.0,-22,160,-9,46]];
  const KC=[1,2,3,4,5,6].map(j=>pchip(K.map(k=>[k[0],k[j]])));
  const eul=new THREE.Euler(0,0,0,'YXZ'),v3=new THREE.Vector3(),m3=new THREE.Matrix3();
  const shake=(t,a)=>{cam.rotation.x+=noise1(t*3.1,21)*a;cam.rotation.y+=noise1(t*2.7,22)*a;cam.rotation.z+=noise1(t*2.2,23)*a*.7};
  const setFov=f=>{if(Math.abs(cam.fov-f)>1e-6)cam.fov=f};
  function update(t){
    cam.up.set(0,1,0);cam.rotation.order='YXZ';const w=smooth(108.5,109.5,t),P=poseLocal(Math.max(t,108.6)),fov=lerp(KC[5](t),fvF(t),w);
    const post={exposure:1,bloom:.7,vignette:.34,grain:.024};let scene;
    inkU.uFog.value=0;
    // everything the framing rule needs: H stays at screen position (-siF, -upF) in degrees
    const upA=upF(t)*DEG,siA=siF(t)*DEG;
    if(t<T_SW){scene=S;const D=P.D;
      // stage S: local X = -x, local Z = -z
      const fx=Hs[0]-P.o.x,fy=Hs[1]+P.o.y,fz=Hs[2]-P.o.z,fyaw=180/1*DEG+P.yaw-siA,fp=P.pitch+upA;
      const kx=KC[0](t),ky=KC[1](t),kz=KC[2](t),ya=KC[3](t)*DEG,pi=KC[4](t)*DEG;
      cam.position.set(lerp(kx,fx,w),lerp(ky,fy,w),lerp(kz,fz,w));cam.rotation.set(lerp(pi,fp,w),lerp(ya,fyaw,w),0);
      const boom=smooth(111.0,111.8,t);shake(t,.0010+.003*boom);if(t<109)breathe(cam,t,.003,.35,31);
      const near=t<107.6?.04:t<111.2?.25:2;setFov(fov);cam.near=near;cam.far=Math.max(3000,D*30);cam.updateProjectionMatrix();
      // room
      const inRoom=t<111.3;room.group.visible=inRoom;const secs=6*86400+23*3600+59*60+Math.max(0,41-Math.floor(t-97.6));const pd=n=>String(Math.floor(n)).padStart(2,'0');
      if(inRoom){const mv=smooth(100.4,103,t);room.update(t,{clock:[pd(secs/86400),pd(secs/3600%24),pd(secs/60%60),pd(secs%60)].join(':'),mugCount:3,windowLight:1+.4*mv,ringLight:lerp(1,.75,mv)});if(room.dust)room.dust.visible=t<106.5}
      sub.visible=t>100.5;chad.visible=t>106.9;cw.material.opacity=smooth(107.6,108.6,t);
      const hd=head(t);inkU.uHead.value=hd;const out=smooth(106.2,108.2,t);inkU.uB.value=lerp(.50,1.25,out);inkU.uSp.value=.55;inkU.uHand.value=1-out;inkU.uFlat.value=1-out;inkU.uW.value=Math.max(.0205,lerp(.0205,Math.max(.024,D*.0052),smooth(107.0,109.2,t)));inkU.uFresh.value=lerp(.10,4,out);
      const gp=(t*.55)%1;inkU.uG.value=t<108.6?-10:sWin+gp*gp*D*2.2;inkU.uGw.value=D*.10;
      const tp=ptAt(hd);tip.visible=t>=M.markerStart-.25&&t<109;tip.position.set(tp[0],tp[1],tp[2]+(t<106?.012:0));tip.quaternion.copy(cam.quaternion);const tk=smooth(M.markerStart-.25,M.markerStart+.1,t)*(1+.12*Math.sin(t*23));tip.scale.setScalar(1+out*3.2+Math.max(0,hd-sWin)*.05);tipU.uK.value=tk;
      const fd=Math.min(.0022,.05/D);gU.uFd.value=Math.max(fd,.00003);S.fog.density=gU.uFd.value;starU.uLo.value=1;starU.uK.value=1.1;
      const fg=smooth(111.42,T_SW-.05,t);foU.uA.value=fg;foU.uZ.value=-Math.log(D)*.55;inkU.uFog.value=.45*smooth(.5,1,fg);
      if(t<107.2){const fp=t<100.6?3.6:cam.position.distanceTo(v3.set(...tp));post.aperture=lerp(.35,.9,smooth(100.4,102,t))*(1-smooth(106.4,107.2,t));post.focus=lerp(4.6,fp,smooth(100,101.8,t));post.maxBlur=11}
      post.exposure=lerp(1.02,1.1,out);post.vignette=.36;
    }else{scene=E;const D=P.D/RE;const o=P.o.clone().divideScalar(RE);
      cam.position.copy(o);cam.rotation.set(P.pitch+upA,P.yaw-siA,0);shake(t,.004*(1-smooth(112,113.2,t))+.0022*smooth(114.6,115.3,t)*(1-smooth(115.8,116.8,t)));cam.rotation.x+=noise1(t*.25,41)*.0012;cam.rotation.y+=noise1(t*.22,42)*.0012;
      setFov(fov);cam.near=Math.max(1e-6,D*.02);cam.far=D*30+20;cam.updateProjectionMatrix();cam.updateMatrixWorld();
      const i=incF(t)*DEG;eU.uO.value.copy(o);eU.uC0.value=D*D+2*D*Math.sin(i);eU.uB.value.setFromMatrix4(cam.matrixWorld);const tn=Math.tan(fov*DEG/2);eU.uTn.value.set(tn*aspect,tn);eU.uPx.value=2*tn/H;eU.uHs.value=lerp(.0030,.0145,smooth(Math.log(.02),Math.log(6),Math.log(D)));
      const fg=1-smooth(T_SW+.02,112.5,t);foU.uA.value=fg;foU.uZ.value=-Math.log(P.D)*.55;inkU.uFog.value=.45*smooth(.5,1,fg);starU.uLo.value=0;starU.uK.value=lerp(.3,1.7,smooth(112.3,113.6,t));
      inkU.uHead.value=1e9;inkU.uB.value=1.25;inkU.uHand.value=0;inkU.uFlat.value=0;inkU.uSp.value=.5;inkU.uW.value=D*.0052;inkU.uFresh.value=1e-9;const gp=(t*.55)%1;inkU.uG.value=gp*gp*D*2.2;inkU.uGw.value=D*.10;
      hGlow.quaternion.copy(cam.quaternion);hGlow.scale.setScalar(D*.05);hGlow.material.opacity=.35*(1-fg)*(1-.6*smooth(114.6,116,t));
      // the Moon: fixed in space, placed so that the camera slides past it and ends with it on the right
      moonG.position.copy(moonP);moonG.visible=t>114.5;
      post.vignette=.30;post.bloom=.75;
    }
    // screen position of H for the cloud zoom
    const tn=Math.tan(cam.fov*DEG/2);foU.uP.value.set(Math.tan(-siA)/(tn*aspect),Math.tan(-upA)/tn);foM.visible=foU.uA.value>.002;
    cam.updateMatrixWorld();return{scene,camera:cam,post}}
  return{update}}
