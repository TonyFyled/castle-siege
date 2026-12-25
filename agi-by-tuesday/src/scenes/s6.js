// S6 Tuesday. An enormous, expensive, completely empty launch event for one small robot vacuum.
// Stage deck y=0, low parapet all round, corner C at (7,5). Platform/pit at the origin. Auditorium floor y=-0.8 with rows of empty seats.
import * as THREE from 'three';
import {std,glow,box,cyl,at,blob,beam,haze,RoundedBoxGeometry,mergeGeometries} from '../core/materials.js';
import {track,ease,smooth,inv,clamp,lerp,rng,hash,noise1,breathe,look,tex,fbmField} from '../core/util.js';
import {createVacuum} from '../kit/vacuum.js';
const CX=7,CZ=5,X0=-7,Z0=-9.5,PR=1.5,WALL=.10,DEEP=2.2,REST=CX-.1725;           // REST: centre coordinate of the vacuum when it touches both walls
const DIAG=Math.SQRT1_2;
export default async function create(ctx){
  const {M,L,renderer,W,H}=ctx,s=new THREE.Scene();s.background=new THREE.Color(0x010204);
  const cam=new THREE.PerspectiveCamera(36,ctx.aspect,.05,70);
  // ---------- planar reflection for the glossy deck ----------
  const rt=new THREE.WebGLRenderTarget(Math.round(W/2),Math.round(H/2),{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
  const vc=new THREE.PerspectiveCamera(),TM=new THREE.Matrix4(),noRefl=[];
  const v1=new THREE.Vector3(),v2=new THREE.Vector3(),q4=new THREE.Vector4(),pl=new THREE.Plane();
  function reflect(){cam.updateMatrixWorld();v1.setFromMatrixPosition(cam.matrixWorld);vc.position.set(v1.x,-v1.y,v1.z);
    v2.set(0,0,-1).applyQuaternion(cam.quaternion).add(v1);v2.y*=-1;vc.up.set(0,1,0).applyQuaternion(cam.quaternion);vc.up.y*=-1;vc.up.negate();vc.up.negate();vc.lookAt(v2);
    vc.near=cam.near;vc.far=cam.far;vc.updateMatrixWorld();vc.projectionMatrix.copy(cam.projectionMatrix);
    TM.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);TM.multiply(vc.projectionMatrix);TM.multiply(vc.matrixWorldInverse);
    pl.setFromNormalAndCoplanarPoint(v2.set(0,1,0),v1.set(0,.002,0)).applyMatrix4(vc.matrixWorldInverse);q4.set(pl.normal.x,pl.normal.y,pl.normal.z,pl.constant);
    const p=vc.projectionMatrix.elements,qx=(Math.sign(q4.x)+p[8])/p[0],qy=(Math.sign(q4.y)+p[9])/p[5],qw=(1+p[10])/p[14];q4.multiplyScalar(2/(q4.x*qx+q4.y*qy-q4.z+q4.w*qw));
    p[2]=q4.x;p[6]=q4.y;p[10]=q4.z+1;p[14]=q4.w;
    const vis=noRefl.map(o=>o.visible);noRefl.forEach(o=>o.visible=false);const au=renderer.shadowMap.autoUpdate;
    renderer.setRenderTarget(rt);renderer.clear();renderer.render(s,vc);renderer.shadowMap.autoUpdate=au;noRefl.forEach((o,i)=>o.visible=vis[i])}
  function deckMat(o,kind){const u={tR:{value:rt.texture},uTM:{value:TM},uRK:{value:1},uOpen:{value:0},px:{value:new THREE.Vector2(2/W,2/H)}};const m=new THREE.MeshStandardMaterial(o);m.userData.u=u;
    m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,u);sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>','#include <project_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;uniform sampler2D tR;uniform mat4 uTM;uniform float uRK,uOpen;uniform vec2 px;')
      .replace('#include <clipping_planes_fragment>',`float seam=0.,ringv=0.;float rr=length(vWp.xz);`+(kind==='iris'?`{float a=atan(vWp.z,vWp.x)+uOpen*.55;float sg=.62831853;float m=cos(mod(a,sg)-sg*.5)*rr;if(m<uOpen)discard;float b=mod(a+rr*.55,sg);seam=smoothstep(.02,.0,min(b,sg-b)*rr);ringv=smoothstep(.05,.0,m-uOpen)*step(.01,uOpen);}`:'')
        +(kind==='deck'?`{vec2 g=abs(fract(vWp.xz/1.25+.5)-.5)*1.25;vec2 w=fwidth(vWp.xz)*.8;vec2 l=smoothstep(w+.006,vec2(.0),g);float fade=clamp(.012/max(w.x,w.y),0.,1.);seam=max(l.x,l.y)*fade;}`:'')
        +(kind==='disc'?`{float g=abs(fract(rr/.24+.5)-.5)*.24;float w=fwidth(rr);seam=smoothstep(w+.004,.0,g)*clamp(.01/w,0.,1.)*step(.3,rr);}`:''))
      .replace('#include <emissivemap_fragment>',`{vec4 tc=uTM*vec4(vWp,1.);vec2 uv0=tc.xy/tc.w;vec3 acc=vec3(0.);float ww=0.;float d=length(cameraPosition-vWp);vec3 V=(cameraPosition-vWp)/d;
        for(int i=-4;i<=4;i++){float f=float(i)*.25;float w=exp(-f*f*2.2);acc+=min(texture2D(tR,uv0+vec2(0.,f*7.)*px*2.,2.3).rgb,vec3(6.))*w;ww+=w;}
        float fr=.09+.42*pow(1.-clamp(V.y,0.,1.),3.);totalEmissiveRadiance+=acc/ww*fr*uRK*(1.-.75*seam);totalEmissiveRadiance+=vec3(1.,.9,.75)*ringv*1.4;diffuseColor.rgb*=1.-.6*seam;}`)};
    m.customProgramCacheKey=()=>'deck'+kind;return m}
  // ---------- deck, parapet ----------
  const fs=new THREE.Shape([[X0,-CZ],[CX,-CZ],[CX,-Z0],[X0,-Z0]].map(p=>new THREE.Vector2(...p)));fs.holes.push(new THREE.Path().absarc(0,0,PR,0,Math.PI*2,true));
  const fg=new THREE.ShapeGeometry(fs,72);fg.rotateX(-Math.PI/2);
  const deckM=deckMat({color:0x15171b,roughness:.38},'deck');const deck=new THREE.Mesh(fg,deckM);deck.receiveShadow=true;s.add(deck);noRefl.push(deck);
  const irisM=deckMat({color:0x15171b,roughness:.38},'iris');const ig=new THREE.CircleGeometry(PR+.02,72);ig.rotateX(-Math.PI/2);const iris=new THREE.Mesh(ig,irisM);iris.position.y=-.012;s.add(iris);noRefl.push(iris);
  const wallM=std(0x1a1c21,{roughness:.42}),T=.09,wl=(x0,x1,z0,z1)=>{const g=new RoundedBoxGeometry(x1-x0,WALL+.9,z1-z0,3,.012);g.translate((x0+x1)/2,(WALL-.9)/2,(z0+z1)/2);return g};
  const walls=new THREE.Mesh(mergeGeometries([wl(X0-T,CX+T,CZ,CZ+T),wl(CX,CX+T,Z0-T,CZ+T*.5),wl(X0-T,X0,Z0-T,CZ+T*.5),wl(X0-T,CX+T,Z0-T,Z0)]),wallM);walls.castShadow=walls.receiveShadow=true;s.add(walls);
  const trimM=glow(0x8fc4ff,1),tr=(x0,x1,z0,z1)=>{const g=new THREE.BoxGeometry(x1-x0,.004,z1-z0);g.translate((x0+x1)/2,WALL+.001,(z0+z1)/2);return g},tw=.008,to=T*.5;
  s.add(new THREE.Mesh(mergeGeometries([tr(X0-to,CX+to,CZ+to-tw/2,CZ+to+tw/2),tr(CX+to-tw/2,CX+to+tw/2,Z0-to,CZ+to),tr(X0-to-tw/2,X0-to+tw/2,Z0-to,CZ+to),tr(X0-to,CX+to,Z0-to-tw/2,Z0-to+tw/2)]),trimM));
  // ---------- pit + platform ----------
  const pitTex=tex(1024,256,(g,w,h)=>{const r=rng(8);const k=g.createLinearGradient(0,0,0,h);k.addColorStop(0,'#20242c');k.addColorStop(.35,'#8a7a66');k.addColorStop(1,'#fff3dd');g.fillStyle=k;g.fillRect(0,0,w,h);for(let i=0;i<32;i++){g.fillStyle='rgba(4,5,8,.82)';g.fillRect(i*32,0,18,h)}});
  const pitM=new THREE.MeshBasicMaterial({map:pitTex,side:THREE.BackSide});const pit=new THREE.Mesh(new THREE.CylinderGeometry(PR,PR,DEEP,72,1,true),pitM);pit.position.y=-DEEP/2-.001;s.add(pit);noRefl.push(pit);
  const pitF=new THREE.Mesh(new THREE.CircleGeometry(PR,48),new THREE.MeshBasicMaterial({color:0xffe6c4}));pitF.rotation.x=-Math.PI/2;pitF.position.y=-DEEP;s.add(pitF);noRefl.push(pitF);
  const plat=new THREE.Group();s.add(plat);noRefl.push(plat);
  const discM=deckMat({color:0x0d0e11,roughness:.42},'disc');{const g=new THREE.CircleGeometry(PR-.06,96);g.rotateX(-Math.PI/2);const d=new THREE.Mesh(g,discM);d.receiveShadow=true;plat.add(d);const c=cyl(PR-.06,PR-.06,.5,std(0x15171b,{roughness:.4}),72,true);c.position.y=-.25;plat.add(c)}
  const ringM=glow(0xfff0d8,1);{const g=new THREE.RingGeometry(PR-.058,PR-.018,96);g.rotateX(-Math.PI/2);const r=new THREE.Mesh(g,ringM);r.position.y=-.002;plat.add(r);const lip=new THREE.Mesh((()=>{const k=new THREE.RingGeometry(PR-.02,PR+.004,96);k.rotateX(-Math.PI/2);return k})(),std(0x0b0c0e));lip.position.y=-.004;plat.add(lip)}
  const ringGlow=blob(PR*2.9,PR*2.9,{color:0xffe2b8,opacity:.2,additive:true});ringGlow.position.y=.004;s.add(ringGlow);noRefl.push(ringGlow);
  const shaft=beam(6.5,PR*.98,PR*1.5,0xffe0b4,1);shaft.rotation.x=Math.PI;shaft.position.y=-.3;s.add(shaft);
  const shaft2=beam(4.2,PR*.8,PR*.95,0xfff0d8,1);shaft2.rotation.x=Math.PI;shaft2.position.y=-.3;s.add(shaft2);
  // ---------- back of the hall ----------
  const NF=46,NS=22,finM=new THREE.MeshBasicMaterial({color:0xffffff}),fins=new THREE.InstancedMesh(new THREE.BoxGeometry(.05,9,.05),finM,NF+NS),mm=new THREE.Matrix4();for(let i=0;i<NF;i++){fins.setMatrixAt(i,mm.makeTranslation((i-(NF-1)/2)*.62,3.7,-12.2-Math.abs(i-(NF-1)/2)*-.03));fins.setColorAt(i,new THREE.Color(0))}for(let i=0;i<NS;i++){fins.setMatrixAt(NF+i,mm.makeTranslation(14.2,3.7,-11.5+i*1.0));fins.setColorAt(NF+i,new THREE.Color(0))}fins.frustumCulled=false;s.add(fins);
  const sunTex=tex(512,512,(g,w)=>{const r=g.createLinearGradient(0,0,0,w);r.addColorStop(.02,'#b4561c');r.addColorStop(.30,'#e88a3c');r.addColorStop(.62,'#ffd29a');r.addColorStop(.85,'#fff0d6');g.fillStyle=r;g.beginPath();g.arc(w/2,w/2,w/2-2,0,7);g.fill();
    const q=g.createRadialGradient(w/2,w/2,w*.36,w/2,w/2,w/2);q.addColorStop(0,'rgba(255,236,205,0)');q.addColorStop(.9,'rgba(255,236,205,.55)');q.addColorStop(1,'rgba(255,246,230,.9)');g.fillStyle=q;g.beginPath();g.arc(w/2,w/2,w/2-2,0,7);g.fill()});
  const sunM=new THREE.MeshBasicMaterial({map:sunTex,transparent:true,depthWrite:false}),sun=new THREE.Mesh(new THREE.PlaneGeometry(7.6,7.6),sunM);sun.renderOrder=1;s.add(sun);
  const sunHalo=blob(26,20,{color:0xffb878,opacity:.3,additive:true});sunHalo.rotation.set(0,0,0);s.add(sunHalo);
  // ---------- truss, fixtures, beams ----------
  const NB=12,TY=6.4,TR=4.8,TZ=-1.4;{const p=[];for(const[r,y]of[[TR+.22,TY+.35],[TR-.22,TY+.35],[TR,TY]]){const g=new THREE.TorusGeometry(r,.035,6,72);g.rotateX(Math.PI/2);g.translate(0,y,0);p.push(g)}
    for(let i=0;i<72;i++){const a=i/72*Math.PI*2,b=(i+1)/72*Math.PI*2,A=new THREE.Vector3(Math.cos(a)*TR,TY,Math.sin(a)*TR),r=TR+(i%2?.22:-.22),B=new THREE.Vector3(Math.cos(b)*r,TY+.35,Math.sin(b)*r);p.push(new THREE.TubeGeometry(new THREE.LineCurve3(A,B),1,.014,4))}
    for(let i=0;i<6;i++){const a=i/6*Math.PI*2;const g=new THREE.CylinderGeometry(.012,.012,6,5);g.translate(Math.cos(a)*TR,TY+3.3,Math.sin(a)*TR);p.push(g)}
    const o=new THREE.Mesh(mergeGeometries(p.map(g=>{const k=g.index?g.toNonIndexed():g;return k})),std(0x4a5262,{roughness:.5,metalness:.2}));o.position.z=TZ;s.add(o)}
  const coneG=new THREE.CylinderGeometry(1,1,1,40,1,true).translate(0,-.5,0);
  const cone=()=>{const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{uC:{value:new THREE.Color()},uK:{value:1},uT:{value:0},uL:{value:8},uR:{value:new THREE.Vector2(.13,.5)}},
    vertexShader:`uniform float uL;uniform vec2 uR;varying vec3 vN,vV,vW;varying float vL;void main(){vL=-position.y;float r=mix(uR.x,uR.y,vL);vec3 p=vec3(position.x*r,position.y*uL,position.z*r);vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*vec3(position.x,(uR.y-uR.x)/uL,position.z));vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform vec3 uC;uniform float uK,uT;varying vec3 vN,vV,vW;varying float vL;void main(){float e=abs(dot(normalize(vN),normalize(vV)));e=smoothstep(0.,.9,e);e*=e;float f=pow(1.-vL*.86,1.5)*(.35+.65*smoothstep(1.,.78,vL));float h=.78+.22*sin(vW.x*1.7+uT*.5+sin(vW.y*2.1-uT*.3)*1.4);gl_FragColor=vec4(uC*uK*e*f*h*smoothstep(-.02,.10,vW.y),1.);}`});const o=new THREE.Mesh(coneG,m);o.renderOrder=5;o.frustumCulled=false;o.userData.u=m.uniforms;return o};
  const pool=()=>{const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uC:{value:new THREE.Color()},uK:{value:0}},vertexShader:`varying vec2 vU;varying vec3 vW;void main(){vU=uv*2.-1.;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform vec3 uC;uniform float uK;varying vec2 vU;varying vec3 vW;void main(){if(vW.x>${CX.toFixed(2)}||vW.z>${CZ.toFixed(2)})discard;float d=length(vU);gl_FragColor=vec4(uC*uK*(.75*smoothstep(.62,.38,d)+.45*pow(max(0.,1.-d),1.5)),1.);}`});return new THREE.Mesh(new THREE.PlaneGeometry(1,1),m)};
  const spots=[];const headG=mergeGeometries([new RoundedBoxGeometry(.30,.42,.30,3,.05),new THREE.CylinderGeometry(.15,.17,.12,24).translate(0,-.25,0).toNonIndexed()]),headM=std(0x14161a,{roughness:.4,metalness:.3});
  const heads=new THREE.InstancedMesh(headG,headM,NB),lensM=new THREE.MeshBasicMaterial(),lens=new THREE.InstancedMesh(new THREE.CircleGeometry(.135,24).rotateX(Math.PI/2).translate(0,-.315,0),lensM,NB);s.add(heads,lens);lens.frustumCulled=heads.frustumCulled=false;for(let i=0;i<NB;i++)lens.setColorAt(i,new THREE.Color(0));
  const cCool=new THREE.Color(0x86b4ff),cWarm=new THREE.Color(0xffdcae);
  for(let i=0;i<NB;i++){const a=(i+.5)/NB*Math.PI*2,p=new THREE.Vector3(Math.cos(a)*TR,TY-.35,Math.sin(a)*TR+TZ);const b=cone();s.add(b);const f=pool();f.renderOrder=3;s.add(f);noRefl.push(f);spots.push({p,b,f,a,order:[0,11,5,6,3,8,2,9,1,10,4,7].indexOf(i)})}
  // ---------- auditorium: rows of empty seats ----------
  const seatM=new THREE.MeshBasicMaterial({vertexColors:true});
  s.add(at(box(40,.1,14,std(0x0b0c10,{roughness:.9})),0,-.85,12));
  {const g=mergeGeometries([new RoundedBoxGeometry(.50,.56,.07,3,.03).rotateX(.14).translate(0,.62,.24),new RoundedBoxGeometry(.50,.09,.46,3,.03).translate(0,.40,0),new RoundedBoxGeometry(.05,.05,.44,2,.02).translate(-.28,.60,.02),new RoundedBoxGeometry(.05,.05,.44,2,.02).translate(.28,.60,.02),new RoundedBoxGeometry(.05,.40,.05,1,.01).translate(-.28,.20,.1),new RoundedBoxGeometry(.05,.40,.05,1,.01).translate(.28,.20,.1)]);
    const l=[];for(let r=0;r<6;r++)for(let i=-13;i<=13;i++){if(Math.abs(i)<1)continue;l.push([(i+(r%2?.0:.0))*.64+Math.sign(i)*.25,-.8,7.3+r*1.02])}
    const nn=g.attributes.normal,col=new Float32Array(nn.count*3),Ld=new THREE.Vector3(0,.72,-.69);for(let i=0;i<nn.count;i++){const k=.012+.42*Math.pow(Math.max(0,nn.getX(i)*Ld.x+nn.getY(i)*Ld.y+nn.getZ(i)*Ld.z),2.2);col[i*3]=k*.42;col[i*3+1]=k*.62;col[i*3+2]=k}g.setAttribute('color',new THREE.BufferAttribute(col,3));
    const o=new THREE.InstancedMesh(g,seatM,l.length),q=new THREE.Quaternion(),e=new THREE.Euler();l.forEach((p,i)=>o.setMatrixAt(i,mm.compose(new THREE.Vector3(...p),q.setFromEuler(e.set(0,(hash(i)-.5)*.05,0)),new THREE.Vector3(1,1,1))));o.frustumCulled=false;s.add(o)}
  // ---------- fog ----------
  const puffTex=(()=>{const n=128,f=fbmField(n,41,4,5);return tex(n,n,g=>{const im=g.createImageData(n,n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const d=Math.hypot(x-n/2,y-n/2)/(n/2),v=clamp((1-d)*1.5)*clamp(f[y*n+x]*2.1-.55);const i=(y*n+x)*4;im.data[i]=im.data[i+1]=im.data[i+2]=255*clamp(v*clamp((1-d)*2));im.data[i+3]=255}g.putImageData(im,0,0)},{srgb:false})})();
  function puffs(n,seed,vs,color){const g=new THREE.InstancedBufferGeometry();g.index=new THREE.PlaneGeometry(1,1).index;const b=new THREE.PlaneGeometry(1,1);g.setAttribute('position',b.attributes.position);g.setAttribute('uv',b.attributes.uv);const a=new Float32Array(n*4),r=rng(seed);for(let i=0;i<a.length;i++)a[i]=r();g.setAttribute('aS',new THREE.InstancedBufferAttribute(a,4));g.instanceCount=n;
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uM:{value:puffTex},uT:{value:0},uC:{value:new THREE.Color(color)},uK:{value:1},uA:{value:0},uB:{value:1},uN:{value:.4}},
      vertexShader:`attribute vec4 aS;varying vec2 vU;varying float vA,vY;uniform float uT,uA,uB,uN;void main(){vec3 c;float sz,al,ro;${vs}
        vec4 mv=viewMatrix*vec4(c,1.);float cs=cos(ro),sn=sin(ro);vec2 q=position.xy;mv.xy+=vec2(q.x*sz*1.5,q.y*sz*.62);vU=mat2(cs,sn,-sn,cs)*(q)+.5;vec4 wp=inverse(viewMatrix)*mv;vY=wp.y;vA=al*smoothstep(uN,uN*2.+.6,-mv.z);gl_Position=vA<.02?vec4(0.,0.,9.,1.):projectionMatrix*mv;}`,
      fragmentShader:`uniform sampler2D uM;uniform vec3 uC;uniform float uK;varying vec2 vU;varying float vA,vY;void main(){float v=texture2D(uM,clamp(vU,0.,1.)).r;gl_FragColor=vec4(uC*uK*v*vA*smoothstep(0.,.22,vY),1.);}`});
    const o=new THREE.Mesh(g,m);o.frustumCulled=false;o.renderOrder=7;s.add(o);noRefl.push(o);return m.uniforms}
  // fog spilling out of the pit between uA and uB
  const fogPit=puffs(110,71,`float Lf=5.5;float age=mod(uT-aS.x*Lf,Lf);float bt=uT-age;float k=age/Lf;float a=aS.y*6.2832;float r=1.25+2.9*(1.-exp(-age*.55))*(.5+aS.z);c=vec3(cos(a)*r,.06+.30*k*(aS.w+.3)+.30*exp(-age*1.6),sin(a)*r);sz=1.1+2.2*k+aS.w*.6;ro=aS.z*6.28+age*.12*(aS.w-.5);al=smoothstep(0.,.16,k)*(1.-smoothstep(.35,1.,k))*step(uA,bt)*step(bt,uB);`,0xdfe0ea);
  const fogAmb=puffs(56,72,`float x=fract(aS.x+uT*.006*(aS.w-.3))*17.-8.5;float z=aS.y*13.-8.6;c=vec3(x,.16+aS.z*.25,z);sz=2.2+aS.w*2.2;ro=aS.z*6.28+uT*.02*(aS.w-.5);al=smoothstep(8.5,6.,abs(x));`,0x7ea2d8);
  const hz=[[-9.8,24,9,4.2,.9,1],[-5,22,8,3.6,1.2,2],[1.5,20,6,2.8,1.4,3],[6.2,22,4.5,1.7,1.6,4]].map(([z,w,h,y,sc,sd])=>{const o=haze(w,h,0x5f86c8,.2,sc,sd);o.position.set(0,y,z);s.add(o);noRefl.push(o);return o});
  // ---------- the product ----------
  const vac=createVacuum(ctx);s.add(vac.group);
  // ---------- real lights ----------
  s.add(new THREE.HemisphereLight(0x5f7fb8,0x0a0a0c,.28));
  const key=new THREE.SpotLight(0xfff4e6,60,0,.2,.55);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.near=1;key.shadow.camera.far=14;key.shadow.bias=-.0006;key.shadow.normalBias=.004;s.add(key,key.target);
  const back=new THREE.SpotLight(0xffcf9a,120,0,.9,.8);back.position.set(0,2.6,-9);back.target.position.set(0,0,2);s.add(back,back.target);
  const rim=new THREE.PointLight(0x8fb8ff,4,9,2);s.add(rim);
  const key2=new THREE.Color();
  // ---------- choreography of the vacuum: distance s from contact along the corner diagonal ----------
  const B=[{b:M.bump1,bk:M.back1,far:.52},{b:M.bump2,bk:M.back2,far:.33},{b:M.bump3,bk:M.back3,far:.42},{b:M.bump4,bk:null}];
  const D=[M.drive1,M.drive2,M.drive3,M.drive4];const CUT=139.0;
  const roll=(t,a,b,d)=>{const T=b-a,r=Math.min(.35,T*.25),v=d/(T-r/2),x=clamp(t-a,0,T);return x<r?v*x*x/(2*r):v*(x-r/2)};      // short spin-up, then constant speed: robots do not brake
  const platY=t=>t<132.9-1e-4?track(t,[[M.rise[0],-1.95],[133.2,-.74,'io2']]):track(t,[[132.9,-.40],[M.rise[1],0,'out2']]);       // the cut at 132.9 hides a small jump
  function vacAt(t){const y0=platY(t);
    if(t<CUT){const z=roll(t,D[0][0],D[0][1],1.25);return{x:0,y:y0,z,yaw:0,bump:0,tilt:t>D[0][0]?.02*Math.exp(-(t-D[0][0])*4)*Math.sin((t-D[0][0])*16):0,spin:z/.032}}
    let d=0,bump=0,tilt=0,yaw=0,wob=0;
    if(t<B[0].b)d=.50*(B[0].b-t)/1.0;                                             // first approach, steady .5 m/s
    else for(let i=0;i<4;i++){const e=B[i],next=B[i+1];if(t<e.b||(next&&t>=next.b))continue;const x=t-e.b;
      bump=x<.045?x/.045:Math.exp(-(x-.045)*11);const rec=x<.045?0:.020*(1-Math.exp(-(x-.045)*13));d=-.0105*Math.min(1,x/.045)*Math.exp(-Math.max(0,x-.045)*20)+rec;
      tilt=-.035*Math.exp(-x*7)*Math.sin(x*30);wob=.02*Math.exp(-x*6)*Math.sin(x*24)*(i%2?-1:1);
      // a second, half-hearted nudge: it leans on the wall once more, to be sure
      const nudge=(a)=>{const y=x-a;return y<0||y>.5?0:Math.sin(y/.5*Math.PI)};const n=e.bk==null?0:nudge(i===1?9:.62);d-=.022*n;bump=Math.max(bump,clamp((n-.86)*5));
      if(e.bk!=null&&t>e.bk[0]){const back=ease.io2(inv(e.bk[0],e.bk[1],t))*(e.far-.02);d+=back;if(t>=D[i+1][0])d=Math.max(0,e.far-roll(t,D[i+1][0],D[i+1][1],e.far))}
      if(i===0)yaw=track(t,[[144.55,0],[144.95,.20,'io2'],[145.2,.20],[145.6,0,'io2']]);
      if(i===1)yaw=track(t,[[148.75,0],[149.1,.30,'io2'],[149.22,.30],[149.68,-.28,'io2'],[149.74,-.28],[150.0,0,'io2']]);
      if(i===2)yaw=track(t,[[156.3,0],[156.55,.12,'io2'],[156.8,0,'io2']])}
    return{x:REST-d*DIAG,y:0,z:CZ-CX+REST-d*DIAG,yaw:Math.PI/4+yaw+wob,bump,tilt,spin:-d/.032}}
  // ---------- light cues ----------
  const Vt=new THREE.Vector3(),Vq=new THREE.Quaternion(),dn=new THREE.Vector3(0,-1,0),dir=new THREE.Vector3(),cc=new THREE.Color(),one=new THREE.Vector3(1,1,1);
  const speech=L.s6v1;
  function led(t){if(t<M.reveal+.35)return 0;const blinkOn=smooth(M.reveal+.35,M.reveal+.45,t)*(.35+.25*Math.sin(t*2.1));
    if(t>speech.start-.05&&t<speech.end+.1){const k=smooth(speech.start-.05,speech.start,t)*(1-smooth(speech.end,speech.end+.1,t));const syl=.5+.5*Math.sin((t-speech.start)*2*Math.PI*4.4-1.2);return lerp(blinkOn,.35+1.15*syl*(.7+.3*noise1(t*9,4)),k)}
    if(t>148.7&&t<150.4)return .25+.95*(Math.sin((t-148.7)*2*Math.PI*3.1)>0?1:0);return blinkOn}
  const SHOT=[122.6,129.4,132.9,M.reveal,CUT,141.05,145.25,148.35,151.95];
  function update(t){
    let sh=0;for(let i=0;i<SHOT.length;i++)if(t>=SHOT[i]-1e-4)sh=i;
    const v=vacAt(t),g=vac.group;g.position.set(v.x,v.y,v.z);g.rotation.y=v.yaw;const moving=t>D[0][0];
    vac.update(t,{spin:v.spin,led:led(t),brush:t>M.reveal+.9?(t-M.reveal-.9)*11:0,tilt:v.tilt,bump:v.bump});
    // platform + pit
    const op=smooth(M.rise[0]-.1,130.9,t),y0=t<CUT?platY(t):0,flush=smooth(-.03,0,y0);plat.position.y=y0;plat.visible=t>M.rise[0]-.2;
    iris.visible=op<.999;irisM.userData.u.uOpen.value=op*(PR+.06);const seamGlow=smooth(127.6,129.3,t);
    discM.userData.u.uRK.value=flush*(sh===3?.45:1);deckM.userData.u.uRK.value=sh===3?.7:1;const pg=smooth(M.rise[0],131,t)*(1-.96*smooth(135.2,136.2,t));pitM.color.setScalar(pg*1.5);pitF.material.color.set(0xffe6c4).multiplyScalar(pg*2.4);
    ringM.color.set(0xfff0d8).multiplyScalar(t<CUT?2.6:1.5);ringGlow.position.y=Math.min(0,y0)+.004;ringGlow.material.opacity=(iris.visible?.05*seamGlow:.10+.1*flush);
    shaft.userData.u.uT.value=shaft2.userData.u.uT.value=t;{const f=1-.75*smooth(131.2,132.8,t);shaft.userData.u.uK.value=pg*f*(sh===2?.05:.15);shaft2.userData.u.uK.value=pg*f*(sh===2?.03:.10)}shaft.visible=shaft2.visible=pg>.01&&op>.01;
    // the artificial sunrise
    const up=ease.io2(inv(M.rise[0]+.4,M.rise[1]-.4,t)),sy=sh===2?lerp(-1.6,.55,smooth(132.4,136.4,t)):sh===6?.25:lerp(-4.6,2.7,up),late=sh>=4?.55:1;sun.position.set(0,sy,-11);sunHalo.position.set(0,sy,-10.9);const dim=sh<=1?.5:sh===2?1.15:sh===6?1.0:lerp(.5,.24,smooth(M.reveal,M.reveal+.6,t));sun.scale.setScalar(sh===2?.66:sh===6?.62:1);sunM.color.set(0xffd0a0).multiplyScalar((.10+.75*up)*dim);sunHalo.material.opacity=(sh===2?.11:.20)*up*dim;
    for(let i=0;i<NF;i++){const x=(i-(NF-1)/2);const on=1.25*smooth(M.spotsOn+.5+Math.abs(x)*.05,M.spotsOn+1.6+Math.abs(x)*.05,t);const wv=.55+.45*Math.sin(Math.abs(x)*.42-t*.8);fins.setColorAt(i,cc.set(0x3b6bd8).multiplyScalar(on*(.10+.42*wv*wv)*(1-.5*up)*(sh===2?.45:1)))}for(let i=0;i<NS;i++){const wv=.55+.45*Math.sin(i*.5+t*.8);fins.setColorAt(NF+i,cc.set(0x3b6bd8).multiplyScalar(smooth(M.spotsOn+1.6,M.spotsOn+2.6,t)*(.10+.5*wv*wv)))}fins.instanceColor.needsUpdate=true;
    // beams
    spots.forEach((o,i)=>{const t0=M.spotsOn+o.order*.17,x=t-t0;let on=x<0?0:x<.06?1.5:1+.5*Math.exp(-(x-.06)*7);const sg=o.p.x>0?1:-1;
      const sw=t*.55+o.a*2;const a0=[o.p.x*1.05+Math.sin(sw)*2.6,0,o.p.z*.5+Math.cos(sw*.8)*2.2];
      const cv=smooth(128.6+o.order*.12,130.6+o.order*.12,t);let tx=lerp(a0[0],Math.cos(o.a)*.7*(1-smooth(134.5,136.4,t)),cv),tz=lerp(a0[2],Math.sin(o.a)*.7*(1-smooth(134.5,136.4,t)),cv),ty=0;
      // after the reveal two lights keep up with the product; the other ten need a while to notice
      const fast=o.order<2,go=fast?1:ease.io2(inv(152.3+(o.order-2)*.13,153.9+(o.order-2)*.13,t));if(sh>=4){tx=lerp(Math.cos(o.a)*.5,v.x-.02,go);tz=lerp(Math.sin(o.a)*.5,v.z-.02,go)}
      Vt.set(tx,ty,tz);dir.copy(Vt).sub(o.p).normalize();Vq.setFromUnitVectors(dn,dir);o.b.position.copy(o.p).addScaledVector(dir,.3);o.b.quaternion.copy(Vq);mm.compose(o.p,Vq,one);heads.setMatrixAt(i,mm);lens.setMatrixAt(i,mm);
      cc.copy(cCool).lerp(cWarm,Math.max(cv*.45,sh>=4?go*.7:0));const k=[.34,.09,.014,.045,.10,.08,.13,.0,.15][sh]*on*(fast&&sh>=4&&sh<8?0:1);o.b.userData.u.uC.value.copy(cc);{const l=Vt.distanceTo(o.p)+.25;o.b.userData.u.uL.value=l;o.b.userData.u.uR.value.set(.13,sh===8?lerp(.13+l*.052,.42,go):.13+l*.058)}o.b.userData.u.uK.value=k;o.b.userData.u.uT.value=t;o.b.visible=on>0&&k>.0005&&!(sh===2&&o.order%2);if(sh===2)o.b.userData.u.uK.value=k*2;
      lens.setColorAt(i,cc.clone().multiplyScalar(on*5));const dd=Vt.distanceTo(o.p),cosA=Math.max(.35,-dir.y);o.f.visible=on>0;o.f.material.uniforms.uC.value.copy(cc);o.f.material.uniforms.uK.value=on*(iris.visible&&op>.05&&Math.hypot(tx,tz)<PR?0:[.16,.12,.05,.018,.05,.05,.05,.02,.055][sh]);const w=.26+dd*.115;o.f.scale.set(w*1.25/1,w*1.25/cosA,1);o.f.position.set(tx,.006+i*.0002,tz);o.f.rotation.set(-Math.PI/2,0,Math.atan2(dir.x,dir.z))});
    heads.instanceMatrix.needsUpdate=lens.instanceMatrix.needsUpdate=lens.instanceColor.needsUpdate=true;
    const allOn=smooth(M.spotsOn,M.spotsOn+2.2,t);deckM.roughness=sh===7?.62:.38;seatM.color.setScalar(.45+.55*allOn);
    trimM.color.set(0x8fc4ff).multiplyScalar((.62+.38*allOn)*(sh===4||sh===5||sh===7?.9:1.3));
    hz.forEach((o,i)=>{o.userData.u.uT.value=t*2.2;o.visible=!(sh===2&&i>0);o.userData.u.uK.value=[.20,.18,.12,.10][i]*allOn*(sh===2?.05:sh===3?(i>1?0:.22):sh===6?.4:1)*(sh>=4&&sh<8&&i===3?0:1);if(sh===2)o.userData.u.uC.value.set(0xe08840);else o.userData.u.uC.value.set(0x5f86c8).lerp(cWarm,i===0?up*.6:up*.15)});
    fogPit.uT.value=fogAmb.uT.value=t;fogPit.uN.value=sh===2?.9:.4;fogAmb.uN.value=sh===2?2.2:.4;fogPit.uA.value=M.rise[0]-.1;fogPit.uB.value=136;fogPit.uK.value=sh===2?.09:sh===3?.03:.13;fogAmb.uC.value.set(sh===2?0xe89048:0x7ea2d8);fogAmb.uK.value=.13*(.34+.66*allOn)*(sh>=4&&sh<8?.35:sh===3?.5:sh===2?.4:1);
    // real light on the product
    const rev=t>=M.reveal?1:0;if(sh===7)key.position.set(5.75,5.4,3.75);else key.position.set(v.x+(sh>=4?-1.5:-1.2),5.4,v.z+(sh>=4?.2:1.6));key.target.position.set(v.x,0,v.z);key.intensity=rev*(sh===8?120:sh>=4?84:125)*(1+.6*Math.exp(-(t-M.reveal)*9)*rev);key.angle=sh===8?.13:.17;
    back.intensity=46*up*(sh===2?.55:sh===3?.35:.5);rim.position.set(v.x-1.1,.9,v.z-1.4);rim.intensity=sh>=4&&sh<7?.8:0;
    // ---------- shots ----------
    let post={exposure:1,bloom:.8,vignette:.36};const k=(a,b,e='io2')=>ease[e](inv(a,b,t));
    if(sh===0){const q=k(122.6,129.4);look(cam,[0,lerp(2.1,2.5,q),lerp(16.4,13.6,q)],[0,lerp(2.35,1.75,q),0],40);breathe(cam,t,.006,.3,3);post.aperture=.0;post.fade=1}
    if(sh===1){const q=k(129.4,132.9,'io2');look(cam,[lerp(-1.9,-1.1,q),lerp(2.7,1.5,q),lerp(6.2,5.4,q)],[0,lerp(-.1,.55,q),-.4],38);breathe(cam,t,.005,.3,5)}
    if(sh===2){const q=k(132.9,136.6,'out2');look(cam,[0,lerp(.075,.095,q),lerp(3.0,2.62,q)],[0,lerp(.23,.20,q),0],22);breathe(cam,t,.002,.3,6);post={...post,aperture:.8,focus:2.65,maxBlur:10,bloom:.7,exposure:.9}}
    if(sh===3){const q=k(136.4,139.2);look(cam,[0,.82,lerp(4.9,4.75,q)],[0,.17,0],32);breathe(cam,t,.002,.25,7);post.bloom=.7}
    if(sh===4){look(cam,[5.72,.62,5.95],[6.72,.055,4.72],30);breathe(cam,t,.002,.3,8);post={...post,aperture:1.1,focus:1.6,maxBlur:14}}
    if(sh===5){const q=k(141.05,145.25);look(cam,[7.70-.05*q,.74-.02*q,5.70-.05*q],[6.77,.015,4.77],27);breathe(cam,t,.0016,.3,9);post={...post,aperture:1.3,focus:1.55,maxBlur:16}}
    if(sh===6){const q=k(145.25,148.4);look(cam,[lerp(7.44,7.39,q),lerp(.47,.45,q),lerp(6.24,6.14,q)],[6.79,.205,4.75],32);breathe(cam,t,.0016,.3,10);post={...post,aperture:1,focus:1.5,maxBlur:12,exposure:.95}}
    if(sh===7){const q=k(148.35,152,'lin'),c0=6.735-.03*q,y=2.05-.12*q;cam.position.set(c0,y,c0-2);cam.up.set(DIAG,0,DIAG);cam.lookAt(c0,0,c0-2);if(cam.fov!==30){cam.fov=30;cam.updateProjectionMatrix()}cam.updateMatrixWorld();breathe(cam,t,.002,.3,11);post={...post,aperture:0,exposure:1}}
    if(sh===8){const q=k(151.95,160.5,'io2');look(cam,[lerp(3.4,1.6,q),lerp(3.7,5.5,q),lerp(10.8,13.2,q)],[lerp(5.1,4.1,q),0,lerp(3.0,1.8,q)],lerp(29,33,q));breathe(cam,t,.004,.25,12);post.bloom=.7}
    reflect();return{scene:s,camera:cam,post}}
  return{update}}
