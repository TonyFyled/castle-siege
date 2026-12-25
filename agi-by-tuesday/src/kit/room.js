// Chad's bedroom-office at night: shared set for scenes 2, 3, 5 and 7. See CONTRACT.md for the fixed layout.
import * as THREE from 'three';
import {std,glow,box,cyl,lathe,tube,at,blob,maps,withRepeat,mergeGeometries} from '../core/materials.js';
import {tex,rng,clamp,lerp,smooth,noise1} from '../core/util.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
// DD:HH:MM:SS for a number of seconds left (rounded up, so "10" shows during the whole first second).
export function clockText(sec){const s=Math.max(0,Math.ceil(sec-1e-4));const p=n=>String(Math.floor(n)).padStart(2,'0');return[p(Math.min(99,s/86400)),p(s/3600%24),p(s/60%60),p(s%60)].join(':')}

// Merge every static mesh of a group by material: keeps draw calls low. Meshes with userData.keep (or inside a kept object) stay separate.
export function bake(group){group.updateMatrixWorld(true);const inv=group.matrixWorld.clone().invert(),B=new Map(),kill=[];
  const walk=o=>{if(o.userData.keep)return;if(o.isMesh&&!o.isInstancedMesh){const k=[o.material.uuid,o.castShadow,o.receiveShadow,o.renderOrder].join('|');if(!B.has(k))B.set(k,{o,g:[]});
      const g=o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld));for(const n of Object.keys(g.attributes))if(!['position','normal','uv'].includes(n))g.deleteAttribute(n);
      if(!g.index){const n=g.attributes.position.count,a=new Uint32Array(n);for(let i=0;i<n;i++)a[i]=i;g.setIndex(new THREE.BufferAttribute(a,1))}B.get(k).g.push(g);kill.push(o)}
    [...o.children].forEach(walk)};
  [...group.children].forEach(walk);
  for(const o of kill){const kept=o.children.filter(c=>!kill.includes(c));for(const c of kept)group.attach(c);o.removeFromParent()}
  for(const{o,g}of B.values()){const m=new THREE.Mesh(mergeGeometries(g),o.material);m.castShadow=o.castShadow;m.receiveShadow=o.receiveShadow;m.renderOrder=o.renderOrder;group.add(m)}
  return group}

// Parametric surface f(u,v)->[x,y,z], u,v in 0..1
function surf(f,nu,nv,mat,flip=false){const p=[],uv=[],ix=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){p.push(...f(i/nu,j/nv));uv.push(i/nu,j/nv)}
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1;if(flip)ix.push(a,d,b,a,c,d);else ix.push(a,b,d,a,d,c)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
  const m=new THREE.Mesh(g,mat);m.castShadow=m.receiveShadow=true;return m}
const curve=(pts,k)=>{ // Catmull-Rom through rows of numbers
  const n=pts.length-1,x=clamp(k)*n,i=Math.min(n-1,Math.floor(x)),t=x-i,P=j=>pts[clamp(j,0,n)];const a=P(i-1),b=P(i),c=P(i+1),d=P(i+2);
  return b.map((_,q)=>.5*((2*b[q])+(-a[q]+c[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(-a[q]+3*b[q]-3*c[q]+d[q])*t*t*t))};

// ------------------------------------------------------------------ shared materials
let MATS=null;
function mats(){if(MATS)return MATS;const M={};
  M.black=std(0x15171a,{roughness:.55});M.blackGloss=std(0x0c0d0f,{roughness:.22});M.metal=std(0x8d9299,{metalness:.9,roughness:.38});M.darkMetal=std(0x2a2d31,{metalness:.7,roughness:.45});
  M.white=std(0xd9d6cf,{roughness:.6});M.rubber=std(0x0d0e10,{roughness:.9});M.alu=std(0xc9ced4,{metalness:.95,roughness:.28});
  M.desk=std(0x6b4a33,{map:withRepeat(maps.wood(),1,2.2),roughnessMap:maps.rough(),roughness:.75});
  M.card=std(0x9a7550,{map:maps.grain(),roughness:.95});M.tape=std(0xb99768,{roughness:.5});
  M.contact=blob(1,1,{opacity:.62}).material;
  return MATS=M}
const contact=(w,d,x,y,z)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mats().contact);m.rotation.x=-Math.PI/2;m.position.set(x,y,z);m.renderOrder=2;return m};

// ------------------------------------------------------------------ props
const MUGS=[{t:['AGI','SOON'],c:0xf1ede4,ink:'#17181a',r:.16},{t:['AGI','SOONER'],c:0x1f4f58,ink:'#f4efe2',r:.2},{t:['AGI','2.0'],c:0xd8901f,ink:'#17120a',r:.18}];
export function makeMug(i){const d=MUGS[i],g=new THREE.Group(),mat=std(d.c,{roughness:d.r+.1,metalness:0});
  const R=.041,H=.096;g.add(lathe([[0,.003],[.029,.003],[.031,0],[.034,0],[.0375,.002],[.0398,.006],[R,.012],[R,.05],[R,.0895],[.0408,.0935],[.0397,.0957],[.0385,.0955],[.0377,.0935],[.0374,.088],[.0372,.05],[.0365,.012],[.030,.007],[0,.007]],mat,72));
  const pts=[[.0385,.0775],[.050,.0815],[.0625,.078],[.0695,.066],[.0698,.050],[.064,.035],[.052,.0245],[.0385,.021]].map(p=>[p[0],p[1],0]);const h=tube(pts,.0056,mat,56,12);h.scale.z=1.35;g.add(h);
  const cof=new THREE.Mesh(new THREE.CircleGeometry(.0373,40),std(0x1c0e07,{roughness:.12}));cof.rotation.x=-Math.PI/2;cof.position.y=i===0?.062:.079;cof.receiveShadow=true;g.add(cof);
  // lettering: a printed decal that wraps the wall
  const A=2.5,cw=1280,hgt=.072,ch=Math.round(cw*hgt/(A*R));
  const map=tex(cw,ch,(x,W,Hh)=>{x.clearRect(0,0,W,Hh);x.fillStyle=d.ink;x.textAlign='center';x.textBaseline='alphabetic';const w=W*.565;const sizes=d.t.map(s=>{x.font='700 200px Inter';const m=x.measureText(s);return{s,f:200*w/(m.actualBoundingBoxLeft+m.actualBoundingBoxRight)}});
    const hs=sizes.map(o=>{x.font=`700 ${o.f}px Inter`;return x.measureText(o.s).actualBoundingBoxAscent});const gap=Hh*.055,tot=hs.reduce((a,b)=>a+b,0)+gap;const k=Math.min(1,Hh*.93/tot);let y=(Hh-tot*k)/2;
    sizes.forEach((o,j)=>{x.save();y+=hs[j]*k;x.translate(W/2,y);x.scale(1,k);x.font=`700 ${o.f}px Inter`;const m=x.measureText(o.s);x.fillText(o.s,(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,0);x.restore();y+=gap*k})},{aniso:8});
  const dg=new THREE.CylinderGeometry(R+.00025,R+.00025,hgt,64,1,true,-A/2,A);const dm=std(0xffffff,{map,transparent:true,roughness:.32,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const dec=new THREE.Mesh(dg,dm);dec.position.y=.0515;dec.receiveShadow=true;dec.renderOrder=1;g.add(dec);
  return g}

const CANS=[['#0d0f10','#b6f22c'],['#e9edf0','#19a7d8'],['#141018','#ff6a2b']];const canMat=[];
function canLabel(k){return canMat[k]||(canMat[k]=std(0xffffff,{metalness:.35,roughness:.34,map:tex(512,512,(g,W,H)=>{const[a,b]=CANS[k];g.fillStyle=a;g.fillRect(0,0,W,H);g.fillStyle=b;
  for(let r=0;r<2;r++){const ox=r*W/2;g.save();g.translate(ox,0);g.beginPath();g.rect(0,0,W/2,H);g.clip();
    if(k===0){g.lineWidth=30;g.strokeStyle=b;g.lineJoin='miter';for(let q=0;q<3;q++){g.globalAlpha=1-q*.32;g.beginPath();for(let i=-1;i<7;i++)g.lineTo(i*51.2,190+q*58+(i&1?34:-34));g.stroke()}g.globalAlpha=1;g.fillRect(0,40,W/2,9);g.fillRect(0,H-52,W/2,14)}
    else if(k===1){for(let i=0;i<7;i++){g.globalAlpha=1-i*.12;g.beginPath();g.arc(128,300-i*2,112-i*16,0,7);g.fillStyle=i&1?a:b;g.fill()}g.globalAlpha=1;g.fillStyle=b;g.fillRect(0,40,W/2,60);g.fillRect(0,H-70,W/2,24)}
    else{g.save();g.beginPath();g.rect(0,96,W/2,330);g.clip();for(let i=-4;i<7;i++){const y=96+i*105;g.globalAlpha=i&1?.38:1;g.beginPath();g.moveTo(0,y+210);g.lineTo(256,y);g.lineTo(256,y+(i&1?34:64));g.lineTo(0,y+210+(i&1?34:64));g.fill()}g.restore();g.fillStyle=b;g.fillRect(0,40,W/2,10);g.fillRect(0,H-60,W/2,10)}
    g.restore()}
  const s=g.createLinearGradient(0,0,0,H);s.addColorStop(0,'rgba(0,0,0,.25)');s.addColorStop(.1,'rgba(0,0,0,0)');s.addColorStop(.92,'rgba(0,0,0,0)');s.addColorStop(1,'rgba(0,0,0,.3)');g.fillStyle=s;g.fillRect(0,0,W,H)})}))}
export function makeCan(k=0,{crush=0}={}){const g=new THREE.Group(),M=mats(),R=.0285,H=.150;const b=new THREE.Mesh(new THREE.CylinderGeometry(R,R,H-.024,36,crush?14:1,true),canLabel(k));b.position.y=H/2;
  const parts=[b,lathe([[0,.006],[.018,.005],[.0225,0],[.0245,.001],[R,.012]],M.alu,36),lathe([[R,H-.012],[.0262,H-.004],[.0255,H],[.0247,H+.0012],[.0238,H],[.0235,H-.004],[0,H-.0042]],M.alu,36)];
  const tab=box(.012,.0012,.02,M.alu,.0005);tab.position.set(0,H-.0028,.004);const hole=new THREE.Mesh(new THREE.CircleGeometry(.0075,16),M.rubber);hole.rotation.x=-Math.PI/2;hole.position.set(0,H-.0038,.0145);parts.push(tab,hole);
  if(crush){for(const m of parts){m.updateMatrix();const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++){const q=V(p.getX(i),p.getY(i),p.getZ(i)).applyMatrix4(m.matrix);const v=q.y/H,a=Math.atan2(q.z,q.x),s=Math.sin(v*Math.PI);const kf=1-crush*s*(.32+.26*Math.sin(a*3+v*9));q.x*=kf;q.z*=kf*(1-crush*.25*s);q.y*=1-crush*.42;q.x+=crush*s*.012;p.setXYZ(i,q.x,q.y,q.z)}
      m.position.set(0,0,0);m.rotation.set(0,0,0);m.geometry.computeVertexNormals()}}
  for(const m of parts){m.castShadow=m.receiveShadow=true;g.add(m)}return g}

// Desk calendar pages: a 7x5 atlas of days 1..31. Day 2, 9, 16, 23, 30 are Tuesdays.
let CAL=null;const WD=['SUN','MON','TUE','WED','THU','FRI','SAT'];
function calAtlas(){return CAL||(CAL=tex(1792,1280,(g,W,H)=>{const w=256,h=256;for(let d=1;d<=35;d++){const n=(d-1)%31+1,x=((d-1)%7)*w,y=Math.floor((d-1)/7)*h,tue=n%7===2;g.fillStyle='#f3efe4';g.fillRect(x,y,w,h);g.fillStyle=tue?'#c3281e':'#3a3d42';g.fillRect(x,y,w,66);
  g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='700 46px Inter';g.fillText(WD[n%7],x+w/2,y+36);g.fillStyle=tue?'#c3281e':'#26282b';g.font='700 158px Inter';g.fillText(String(n),x+w/2,y+166)}},{aniso:8}))}
let PAGEM=null;const pageMat=()=>PAGEM||(PAGEM=std(0xffffff,{map:calAtlas(),roughness:.85}));let PAGEB=null;
export const PAGE_W=.105,PAGE_H=.105;
export function setPageDay(mesh,day){day=((Math.round(day)-1)%31+31)%31;if(mesh.userData.day===day)return;mesh.userData.day=day;const c=day%7,r=Math.floor(day/7),uv=mesh.geometry.attributes.uv,b=mesh.userData.uv0;for(let i=0;i<uv.count;i++)uv.setXY(i,(c+b[i*2]*.992+.004)/7,1-(r+1-b[i*2+1]*.992-.004)/5);uv.needsUpdate=true}
export function makePage(day,seg=1){const g=new THREE.PlaneGeometry(PAGE_W,PAGE_H,seg,seg*2);g.translate(0,-PAGE_H/2,0);const m=new THREE.Mesh(g,pageMat());m.userData.uv0=Float32Array.from(g.attributes.uv.array);m.castShadow=m.receiveShadow=true;const bk=new THREE.Mesh(g,PAGEB||(PAGEB=std(0xe9e4d8,{roughness:.9,side:THREE.BackSide})));bk.receiveShadow=true;m.add(bk);setPageDay(m,day);return m}

export function makePlant({seed=1,n=16,height=.75,len=.30,width=.13,pot=true,spread=.55,color=0x2f6b3a}={}){const g=new THREE.Group(),r=rng(seed);const y0=pot?.24:0;
  const lm=std(color,{roughness:.42,side:THREE.DoubleSide,map:tex(256,512,(x,W,H)=>{x.fillStyle='#dfe8dc';x.fillRect(0,0,W,H);x.strokeStyle='rgba(255,255,235,.9)';x.lineWidth=7;x.beginPath();x.moveTo(W/2,0);x.lineTo(W/2,H);x.stroke();x.lineWidth=2.5;x.strokeStyle='rgba(120,150,110,.8)';for(let i=0;i<13;i++){const y=H-i*H/13;x.beginPath();x.moveTo(W/2,y);x.quadraticCurveTo(W*.25,y-20,0,y-70);x.moveTo(W/2,y);x.quadraticCurveTo(W*.75,y-20,W,y-70);x.stroke()}})});const sm=std(0x55743a,{roughness:.6});
  for(let i=0;i<n;i++){const k=(i+.5)/n,az=i*2.399+r.range(-.3,.3),h=height*(.35+.65*k)*r.range(.85,1.1),out=spread*(1-.55*k)*r.range(.35,.62),L=len*r.range(.75,1.1),W=width*r.range(.85,1.1),droop=r.range(.7,1.5),tw=r.range(-.35,.35);
    const dir=[Math.sin(az),Math.cos(az)],base=[dir[0]*out,y0+h,dir[1]*out];g.add(tube([[dir[0]*.02,y0-.02,dir[1]*.02],[dir[0]*out*.35,y0+h*.55,dir[1]*out*.35],base],.0042,sm,14,5));
    const leaf=surf((u,v)=>{const s=(u-.5)*2,wd=W*.5*Math.pow(Math.sin(Math.PI*Math.pow(clamp(v,.0,1),.72)),.8),fw=L*v*(1-.12*droop*v),y=L*(Math.sin(.55)*v-droop*.5*v*v);const lx=s*wd,cup=Math.abs(s)*wd*.35+Math.sin(v*22+s*2)*wd*.03*Math.abs(s);const ex=lx*Math.cos(tw),ey=cup+lx*Math.sin(tw);
      return[base[0]+dir[0]*fw+dir[1]*ex,base[1]+y+ey,base[2]+dir[1]*fw-dir[0]*ex]},8,16,lm);g.add(leaf)}
  if(pot){g.add(lathe([[0,0],[.10,0],[.108,.01],[.135,.235],[.143,.24],[.143,.265],[.13,.268],[.125,.24],[0,.235]],std(0x8f8a80,{map:maps.concrete(),roughness:.85}),40));g.add(contact(.5,.5,0,.004,0))}
  return bake(g)}

// Flat cloth tube swept along a path: pts [x,y,z], hw half widths, th half thicknesses, wd direction of the wide axis per point.
// disp(c,v) pushes the whole slab outward (away from t x w), c in -1..1 across.
function flatSweep(pts,hw,th,wd,disp,nu,nv,mat,edge){return surf((u,v)=>{const p=curve(pts,v),q=curve(pts,Math.min(1,v+.012)),q0=curve(pts,Math.max(0,v-.012));const t=V(q[0]-q0[0],q[1]-q0[1],q[2]-q0[2]).normalize(),w=V(...curve(wd,v));w.addScaledVector(t,-w.dot(t)).normalize();const n=t.clone().cross(w);const a=u*Math.PI*2,c=Math.cos(a),s=Math.sin(a),cc=Math.sign(c)*Math.pow(Math.abs(c),.8);
  const W=curve(hw.map(x=>[x]),v)[0]+(edge?edge(cc,v):0),T=curve(th.map(x=>[x]),v)[0],d=disp?disp(cc,v):0;return[p[0]+w.x*cc*W+n.x*(s*T-d),p[1]+w.y*cc*W+n.y*(s*T-d),p[2]+w.z*cc*W+n.z*(s*T-d)]},nu,nv,mat)}
const ridge=(d,w)=>Math.exp(-(d*d)/(w*w));
const TILT=.17,BY=.47,BZ=.215;                                             // backrest frame inside the chair
const b2c=p=>[p[0],BY+p[1]*Math.cos(TILT)-p[2]*Math.sin(TILT),BZ+p[1]*Math.sin(TILT)+p[2]*Math.cos(TILT)];

// An empty hoodie slung over the backrest: flat, slack, crooked. Hood fallen flat down the back, one sleeve hanging, one caught on the armrest.
function makeHoodie(chairG,backG){const fab=std(0x8b8f99,{map:withRepeat(maps.fabric(),5,8),bumpMap:withRepeat(maps.fabricBump(),10,16),bumpScale:.12,roughness:1,side:THREE.DoubleSide});
  const ribT=tex(64,16,(x,W,H)=>{const s=x.createLinearGradient(0,0,W,0);s.addColorStop(0,'#6a6a6a');s.addColorStop(.5,'#fff');s.addColorStop(1,'#6a6a6a');x.fillStyle=s;x.fillRect(0,0,W,H)},{repeat:[110,1]});const rib=std(0x7a7e88,{roughness:1,map:ribT,side:THREE.DoubleSide}),ribS=std(0x7a7e88,{roughness:1,map:withRepeat(ribT,30,1),side:THREE.DoubleSide});
  const X=[[1,0,0]],xs=n=>Array.from({length:n},()=>[1,0,0]);
  // body: back hem -> up the back -> over the top edge -> down the front
  const BP=[[.012,.175,.150],[.006,.30,.134],[-.004,.44,.114],[-.012,.58,.094],[-.016,.690,.078],[-.018,.758,.050],[-.018,.783,.0],[-.018,.758,-.050],[-.014,.690,-.066],[-.004,.56,-.070],[.006,.40,-.072],[.012,.30,-.074]];
  const HW=[.214,.212,.206,.200,.196,.190,.186,.190,.198,.206,.210,.212],TH=[.011,.011,.011,.012,.013,.012,.011,.011,.011,.011,.011,.011];
  const bd=(c,v)=>{const low=1-smooth(.02,.42,v),x=c;let f=.013*low*(1+Math.sin(x*7.4+1.1+v*2.2))+.006*low*(1+Math.sin(x*15.5-.6-v*5))+.004*(1+noise1(v*11+x*2,3));
    // crooked pull lines from the top corners toward the middle of the back, and slack swags under the hood
    for(const sd of[-1,1]){const d=v-.40+(1-sd*x)*(sd>0?.11:.17);f+=(sd>0?.010:.008)*ridge(d,.018)*smooth(-.3,.5,sd*x)+.007*ridge(d+.055,.016)*smooth(-.1,.6,sd*x)}
    f+=.009*ridge(v-.13-.035*Math.sin(x*2.2+.8),.018)+.007*ridge(v-.215+.05*Math.sin(x*1.8-.4),.018);return f};
  const be=(c,v)=>{const low=1-smooth(0,.3,v);return c>0?-.014*low+.008*Math.sin(v*21):.010*low+.008*Math.sin(v*17+2)};
  backG.add(flatSweep(BP,HW,TH,xs(12),bd,144,150,fab,be));
  // ribbed hems, back (hangs lower on one side) and front
  const hemP=[[.015,.118,.158],[.013,.150,.155],[.010,.186,.152]];backG.add(flatSweep(hemP,[.199,.205,.202],[.010,.014,.012],xs(3),(c,v)=>.0115*(1+Math.sin(c*7.4+1.1))+.005*(1+Math.sin(c*15.5-.6)),144,8,rib));
  backG.add(flatSweep([[.012,.31,-.074],[.013,.275,-.076],[.014,.245,-.078]],[.200,.203,.198],[.011,.013,.010],xs(3),null,96,6,rib));
  // kangaroo pocket on the front flap
  backG.add(flatSweep([[-.002,.565,-.0855],[.002,.48,-.094],[.006,.385,-.097]],[.085,.120,.140],[.006,.009,.008],xs(3),(c,v)=>.003*Math.sin(c*5+v*3),48,20,fab));
  // hood, fallen flat down the back, a little off centre
  const HP=[[-.030,.790,.022],[-.030,.785,.066],[-.026,.745,.098],[-.018,.680,.112],[-.008,.610,.126],[.002,.548,.138],[.008,.515,.143]];
  backG.add(flatSweep(HP.slice().reverse(),[.052,.098,.124,.134,.130,.112,.096],[.008,.012,.014,.015,.015,.012,.010],xs(7),(c,v)=>{const w=v+.10*c*c;let f=0;for(const[vc,a]of[[.30,.007],[.43,-.004],[.55,.009],[.67,-.004],[.79,.008]])f+=a*ridge(w-vc-.02*Math.sin(c*4+1),.035);return f+.004*noise1(v*7+c*3,5)-.0035*ridge(c+.03,.035)*smooth(1,.7,v)+.012},96,72,fab));
  // the neck opening, slumped open around the headrest posts, with the hood's bulk rolled up behind it
  const ring=(rx,rz,y,h,back,bul,m)=>surf((u,v)=>{const a=u*Math.PI*2,c=Math.cos(a),s=Math.sin(a),o=Math.sin(v*Math.PI),k=smooth(-.35,.85,s),fr=smooth(.2,-.9,s),f=.007*Math.sin(a*3+1)+.004*Math.sin(a*7)+.007*noise1(a*2.2+v*4,6);return[-.020+(rx+f+bul*o+.022*k*v)*c,y+(h+back*k)*(v-.30)-.026*fr*(1-Math.abs(c)*.8)+.010*k*v*Math.sin(a*2+.5)-.012*k*v*Math.sin(a*5)+.006*Math.sin(a*4+v*3),.004+(rz+f*.7+bul*1.25*o)*s+.052*k*v*v]},112,20,m,true);
  backG.add(ring(.118,.058,.790,.058,.062,.024,fab),ring(.098,.046,.806,.050,.056,.020,fab));
  // sleeve hanging straight down off one corner
  const P1=[[.150,.768,.010],[.214,.752,.034],[.250,.690,.078],[.257,.580,.104],[.254,.440,.126],[.258,.300,.146],[.262,.170,.166],[.268,.055,.184]];
  const sf=(seed,k=1)=>(c,v)=>{let f=.004*(1+noise1(v*8+c,seed));for(const[vc,w,a,tl]of[[.22,.020,.007,.05],[.34,.018,.005,-.05],[.47,.018,.009,.05],[.54,.015,.006,-.04],[.69,.018,.006,.05],[.82,.015,.009,-.03],[.89,.014,.007,.03],[.95,.012,.008,-.01]])f+=k*a*ridge(v-vc-tl*c,w);return f};
  backG.add(flatSweep(P1,[.050,.058,.060,.055,.052,.050,.049,.040],[.012,.014,.013,.011,.010,.010,.011,.010],P1.map(()=>[-1,0,0]),sf(4),40,120,fab,(c,v)=>.005*Math.sin(v*19+c)));
  backG.add(flatSweep([[.2675,.066,.182],[.269,.030,.188],[.271,.002,.192]],[.036,.038,.035],[.010,.012,.009],[[-1,0,0],[-1,0,0],[-1,0,0]],()=>.004,40,5,ribS));
  // sleeve dragged forward and left lying over the armrest, cuff dangling outside
  const c0=[[-.150,.768,-.006],[-.212,.748,-.034],[-.246,.640,-.078],[-.240,.470,-.098]].map(b2c);const P2=[...c0,[-.236,.770,.128],[-.248,.694,.075],[-.285,.670,.042],[-.330,.666,.030],[-.355,.625,.024],[-.360,.545,.020],[-.361,.470,.018]];
  const wd2=[[1,0,0],[1,0,0],[.95,0,-.2],[.9,0,-.4],[.75,0,-.65],[.45,0,-.9],[.1,0,-1],[0,0,-1],[0,0,-1],[0,0,-1],[0,0,-1]];
  chairG.add(flatSweep(P2,[.050,.056,.056,.052,.050,.050,.050,.050,.049,.047,.040],[.012,.013,.012,.011,.011,.010,.010,.010,.010,.010,.010],wd2,sf(9,.75),40,140,fab,(c,v)=>.004*Math.sin(v*23+c)));
  chairG.add(flatSweep([[-.361,.480,.018],[-.362,.445,.017],[-.362,.416,.017]],[.035,.037,.034],[.010,.012,.009],[[0,0,-1],[0,0,-1],[0,0,-1]],()=>.003,40,5,ribS));
  // drawstrings: one over the back, one inside
  const st=std(0xe0dcd2,{roughness:.9});backG.add(tube([[-.075,.806,.030],[-.082,.800,.075],[-.086,.740,.128],[-.080,.64,.150],[-.084,.55,.168]],.0034,st,30,6),tube([[.026,.800,-.070],[.030,.772,-.098],[.034,.69,-.098],[.030,.585,-.102]],.0034,st,24,6),tube([[-.062,.800,-.068],[-.068,.770,-.098],[-.066,.71,-.098],[-.071,.645,-.100]],.0034,st,24,6))}

// Swivel chair with a separate headrest cushion on posts. It faces -z in its own frame. Nobody is in it, ever.
function makeChair(M){const g=new THREE.Group(),pu=std(0x24272d,{roughness:.8,roughnessMap:maps.rough()}),ac=std(0xa63a28,{roughness:.6}),st=std(0x565a62,{roughness:.8});
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2+.3,arm=box(.045,.032,.29,M.black,.012);const h=new THREE.Group();h.rotation.y=a;arm.position.set(0,.083,.155);arm.rotation.x=.1;h.add(arm);for(const s of[-1,1]){const w=cyl(.028,.028,.018,M.rubber,20);w.rotation.z=Math.PI/2;w.position.set(s*.014,.028,.295);h.add(w)}const hub=cyl(.012,.012,.035,M.darkMetal,12);hub.position.set(0,.055,.29);h.add(hub);g.add(h)}
  g.add(at(cyl(.045,.055,.05,M.black,24),0,.095,0),at(cyl(.026,.026,.24,M.metal,20),0,.23,0),at(cyl(.034,.034,.13,M.black,20),0,.17,0),at(box(.2,.035,.26,M.darkMetal,.01),0,.37,.0));
  // seat: accent centre panel so its emptiness reads, bolsters either side
  g.add(at(box(.44,.085,.50,pu,.04),0,.432,-.03),at(box(.27,.030,.40,ac,.014),0,.468,-.035),at(box(.095,.115,.47,pu,.045),-.222,.452,-.03),at(box(.095,.115,.47,pu,.045),.222,.452,-.03));
  for(const z of[-.15,-.03,.09])g.add(at(box(.262,.004,.005,st,.002),0,.4835,z));
  for(const s of[-1,1]){g.add(at(box(.035,.21,.055,M.black,.012),s*.302,.52,-.03),at(box(.078,.032,.28,M.rubber,.015),s*.302,.636,-.06),at(box(.09,.025,.05,M.darkMetal,.01),s*.258,.41,-.03))}
  const b=new THREE.Group();b.position.set(0,BY,BZ);b.rotation.x=TILT;g.add(b);
  const outline=(k)=>{const O=[[-.205,0],[-.250,.10],[-.245,.30],[-.285,.50],[-.288,.62],[-.262,.715],[-.20,.752],[.20,.752],[.262,.715],[.288,.62],[.285,.50],[.245,.30],[.250,.10],[.205,0]];return new THREE.CatmullRomCurve3(O.map(p=>V(p[0]*k,(p[1]-.37)*(1-(1-k)*.8)+.37,0)),true,'catmullrom',.35)};
  const sh=new THREE.Shape();sh.setFromPoints(outline(1).getPoints(140).map(p=>new THREE.Vector2(p.x,p.y)));const eg=new THREE.ExtrudeGeometry(sh,{depth:.056,bevelEnabled:true,bevelSize:.014,bevelThickness:.018,bevelSegments:4,curveSegments:8});eg.translate(0,0,-.028);const bk=new THREE.Mesh(eg,pu);bk.castShadow=bk.receiveShadow=true;b.add(bk);
  for(const z of[.0455,-.0455]){const c=new THREE.CatmullRomCurve3(outline(.93).getPoints(60).slice(0,-1).map(p=>V(p.x,p.y,z)),true);const m=new THREE.Mesh(new THREE.TubeGeometry(c,140,.0045,6,true),ac);m.castShadow=true;b.add(m)}
  // headrest: a cushion on two posts, clear of the backrest
  for(const x of[-.055,.055])b.add(at(cyl(.0065,.0065,.16,M.metal,14),x,.815,.0));b.add(at(box(.27,.105,.070,ac,.032),0,.925,-.006),at(box(.272,.012,.072,pu,.005),0,.925,-.006));
  makeHoodie(g,b);bake(g);const o=new THREE.Group();o.add(g);return o}

// ------------------------------------------------------------------ LED clock face (SDF seven segments, ghosts, halo)
function clockFace(w,h){const label=tex(1024,64,(g,W,H)=>{g.fillStyle='#000';g.fillRect(0,0,W,H);g.fillStyle='#fff';g.font='600 27px Inter';g.textAlign='center';g.textBaseline='middle';try{g.letterSpacing='7px'}catch(e){}const P=.11,G=.045,X0=-(7*P+3*G)/2;['DAYS','HOURS','MINUTES','SECONDS'].forEach((s,i)=>{const x=X0+(i*2+.5)*P+i*G;g.fillText(s,(x/w+.5)*W+3,H/2)})},{srgb:false,aniso:8});
  const u={uD:{value:new Array(8).fill(0)},uOn:{value:1},uGhost:{value:1},uAfter:{value:0},uL:{value:label},uS:{value:new THREE.Vector2(w,h)},uK:{value:2.2},uAmb:{value:.05},uFl:{value:1}};
  const m=new THREE.ShaderMaterial({uniforms:u,vertexShader:`varying vec2 vP;uniform vec2 uS;varying vec3 vW;void main(){vP=(uv-.5)*uS;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
   fragmentShader:`uniform float uD[8];uniform float uOn,uGhost,uAfter,uK,uAmb,uFl;uniform sampler2D uL;uniform vec2 uS;varying vec2 vP;varying vec3 vW;
    const float P=.11,G=.045,HW=.0345,HH=.0355,TH=.0088;
    int mask(int d){if(d==0)return 63;if(d==1)return 6;if(d==2)return 91;if(d==3)return 79;if(d==4)return 102;if(d==5)return 109;if(d==6)return 125;if(d==7)return 7;if(d==8)return 127;if(d==9)return 111;return 0;}
    float seg(vec2 q,vec2 c,bool v,float hl){q=abs(q-c);if(v)q=q.yx;return max(q.y-TH,(q.x+q.y-hl)*.7071);}
    void main(){vec2 p=vP-vec2(0.,.012);p.x-=p.y*.13;float X0=-(7.*P+3.*G)*.5;float best=9.,all=9.;float aa=max(fwidth(vP.x),fwidth(vP.y))*.75;
      for(int i=0;i<8;i++){float cx=X0+float(i)*P+floor(float(i)/2.)*G;vec2 q=p-vec2(cx,0.);if(abs(q.x)>.075)continue;int k=mask(int(uD[i]+.5));float hl=HW-.0016,vl=HH-.0016;
        for(int s=0;s<7;s++){vec2 c;bool v;if(s==0){c=vec2(0.,2.*HH);v=false;}else if(s==1){c=vec2(HW,HH);v=true;}else if(s==2){c=vec2(HW,-HH);v=true;}else if(s==3){c=vec2(0.,-2.*HH);v=false;}else if(s==4){c=vec2(-HW,-HH);v=true;}else if(s==5){c=vec2(-HW,HH);v=true;}else{c=vec2(0.);v=false;}
          float d=seg(q,c,v,v?vl:hl);all=min(all,d);if(((k>>s)&1)==1)best=min(best,d);}}
      for(int j=0;j<3;j++){float cx=X0+(float(j)*2.+1.5)*P+(float(j)+.5)*G;for(int s=0;s<2;s++){vec2 q=p-vec2(cx,s==0?.032:-.032);float d=length(q)-.0092;all=min(all,d);best=min(best,d);}}
      float lit=smoothstep(aa,-aa,best),gh=smoothstep(aa,-aa,all);float core=smoothstep(.001,-.0075,best);vec3 V=normalize(cameraPosition-vW);
      vec3 red=vec3(1.,.018,.006),c=vec3(.0035,.0025,.003);c+=vec3(.030,.0045,.004)*gh*uGhost*(1.+uAmb*6.);c+=vec3(.105,.0105,.008)*lit*uAfter;
      c+=(red*lit*(.75+.55*core)*uK+red*.16*exp(-max(best,0.)*95.)*uK*.55+red*.018*exp(-max(best,0.)*18.)*uK)*uOn*uFl;
      vec2 lu=vec2(vP.x/uS.x+.5,(vP.y+uS.y*.5+.012)/.0655);if(lu.y>0.&&lu.y<1.)c+=vec3(.30,.27,.25)*texture2D(uL,lu).r*(.10+.55*uOn*uFl+uAmb);
      float gl=pow(1.-max(V.z,0.),3.);c+=vec3(.02,.028,.04)*gl;
      gl_FragColor=vec4(c,1.);}`});
  const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);o.userData.u=u;return o}

// ------------------------------------------------------------------ monitor charts, always going up
function chartMat(kind,seed){const u={uP:{value:0},uOn:{value:1},uKind:{value:kind},uSeed:{value:seed},uC:{value:new THREE.Color(0x21e07a)},uK:{value:1.5}};
  const ui=tex(1024,576,(g,W,H)=>{const r=rng(seed*13+5);g.fillStyle='#000';g.fillRect(0,0,W,H);const bar=(x,y,w,h,a)=>{g.fillStyle=`rgba(255,255,255,${a})`;g.fillRect(x,y,w,h)};
    bar(0,0,W,30,.10);for(let i=0;i<5;i++)bar(18+i*92,11,r.range(38,70),8,i?.28:.7);bar(W-120,9,96,12,.35);
    if(kind!==3){for(let i=0;i<17;i++){const y=48+i*31;bar(866,y,r.range(40,66),8,.34);bar(W-52,y,r.range(22,38),8,r()<.8?.6:.3);if(i%4===1)bar(858,y-9,156,26,.05)}bar(850,30,1.5,H,.22)}
    },{srgb:false});u.uU={value:ui};
  const m=new THREE.ShaderMaterial({uniforms:u,vertexShader:`varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`uniform float uP,uOn,uSeed,uK;uniform int uKind;uniform vec3 uC;uniform sampler2D uU;varying vec2 vU;
    float h(float n){return fract(sin(n*12.9898+uSeed*7.13)*43758.5453);}
    float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}
    float wob(float x){return (n1(x*.23)*.55+n1(x*.61+9.)*.28+n1(x*1.7+31.)*.17)-.5;}
    float trend(float a){return .10+.74*pow(max(a,0.),1.35);}
    vec3 screen(vec2 u,vec2 fu){vec3 c=mix(vec3(.004,.012,.010),vec3(.006,.030,.020),u.y);float t=texture2D(uU,u).r;c+=vec3(.55,.8,.7)*t*.55;
      vec2 a=vec2(.018,.045),b=vec2(uKind==3?.982:.822,.925);vec2 q=(u-a)/(b-a);if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return c;vec2 fw=max(fu/(b-a),vec2(.0004));
      vec2 gr=abs(fract(q*vec2(8.,6.))-.5);vec2 gw=fw*vec2(8.,6.);c+=vec3(.02,.06,.045)*max(smoothstep(.5-gw.x*1.2,.5,gr.x),smoothstep(.5-gw.y*1.2,.5,gr.y))*.8;
      vec3 up=uC*uK,dn=vec3(.55,.09,.06)*uK*.6;
      if(uKind==0||uKind==3){float N=44.;float X=q.x*N+uP;float i=floor(X),f=fract(X)-.5;float ax=(i-uP+.5)/N;float o=trend(ax)+wob(i)*.16,cl=trend(ax+1./N)+wob(i+1.)*.16;float lo=min(o,cl),hi=max(o,cl)+.004;float wk=.02+.05*h(i+5.);bool g=cl>=o;vec3 k=g?up:dn;
        float bd=smoothstep(.34+fw.x*N,.34,abs(f))*smoothstep(lo-fw.y,lo,q.y)*smoothstep(hi+fw.y,hi,q.y);float wi=smoothstep(.05+fw.x*N,.05,abs(f))*smoothstep(lo-wk-fw.y,lo-wk,q.y)*smoothstep(hi+wk+fw.y,hi+wk,q.y);c=mix(c,k,max(bd,wi*.8));
        float vol=.03+.10*h(i+77.)*(.4+ax);c+=k*.16*smoothstep(.36+fw.x*N,.36,abs(f))*step(q.y,vol);float ma=trend(q.x-.02)+wob((q.x*N+uP)*.25)*.05-.02;c+=vec3(.9,.75,.35)*.55*smoothstep(fw.y*2.2,0.,abs(q.y-ma));}
      else{float N=26.;float x=q.x*N+uP;float y=trend(q.x)+wob(x)*.15;float y2=trend(q.x+.02)+wob(x+.02*N)*.15;float sl=(y2-y)/.02*fw.x/fw.y;float d=abs(q.y-y)/fw.y/sqrt(1.+sl*sl);c+=up*.34*step(q.y,y)*pow(clamp(q.y/max(y,.01),0.,1.),1.4)*.8;c=mix(c,up*1.35,smoothstep(2.6,1.2,d));c+=up*.22*exp(-d*.16);
        if(uKind==2){for(int j=1;j<4;j++){float fj=float(j);float yy=trend(q.x)*(1.-.17*fj)+wob(x*.8+fj*17.)*.10;c+=vec3(.12,.55,.75)*(.75-.14*fj)*smoothstep(fw.y*2.6,fw.y*.6,abs(q.y-yy));}}
        float ey=trend(1.)+wob(N+uP)*.15;c+=up*.5*smoothstep(fw.y*1.6,0.,abs(q.y-ey))*step(.5,fract(q.x*34.));}
      return c;}
    void main(){vec2 u=vU,fu=fwidth(vU);float dim=1.;if(uKind==3&&uOn>.02){ // a screenshot of a screenshot of a screenshot
        vec3 fr=vec3(0.);float hit=0.;vec2 s0=vec2(.085,.075),s1=vec2(.93,.86);float ar=1.747;
        for(int i=0;i<4;i++){vec2 q=(u-s0)/(s1-s0);if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.075){if(q.y>1.){fr=mix(vec3(.10,.13,.13),vec3(.17,.21,.20),mod(float(i),2.));vec2 b=vec2(q.x*(s1.x-s0.x)*ar,(q.y-1.0375)*(s1.y-s0.y));for(int k=0;k<3;k++){float d=length(b-vec2(.022+.024*float(k),0.))-.0072;fr=mix(fr,vec3(.42,.46,.45),smoothstep(.003,0.,d));}hit=1.;break;}u=q;fu/=(s1-s0);dim*=.93;s0=mix(s0,vec2(.11,.10),.5);s1=mix(s1,vec2(.90,.84),.5);}else break;}
        if(hit>0.){gl_FragColor=vec4(fr*dim*uOn*.9,1.);return;}}
      vec3 c=screen(u,fu);vec2 v=vU-.5;gl_FragColor=vec4(c*dim*uOn*(1.-.25*dot(v,v))+vec3(.0025,.003,.0035)+vec3(.010,.013,.020)*smoothstep(.15,1.1,vU.y*.7+vU.x*.5)*(1.-uOn),1.);}`});
  m.userData.u=u;return m}

function makeMonitor(kind,seed,M,w=.62,h=.355){const g=new THREE.Group();g.add(at(box(w+.016,h+.02,.022,M.black,.006),0,-.002,-.012),at(box(w*.55,h*.5,.03,M.black,.012),0,0,-.032));const s=new THREE.Mesh(new THREE.PlaneGeometry(w,h),chartMat(kind,seed));s.position.z=.0005;s.userData.keep=true;g.add(s);g.userData.screen=s;return g}

// ================================================================== the room
export function createRoom(ctx,opts={}){const O={time:'night',whiteboard:true,window:true,chair:true,lights:true,...opts},M=mats(),G=new THREE.Group(),S=new THREE.Group(),eve=O.time==='evening';G.add(S);const add=(...o)=>{S.add(...o);return o[0]};const r=rng(42);
  // ---- shell
  const wallM=std(0x46505f,{map:withRepeat(maps.grain(),.55,.55),roughness:.93}),sideM=std(0x3f4856,{map:withRepeat(maps.grain(),2,1.4),roughness:.95}),trim=std(0x8b8f94,{roughness:.6});
  const ws=new THREE.Shape([[-2.9,0],[5.2,0],[5.2,2.7],[-2.9,2.7]].map(p=>new THREE.Vector2(...p)));const WX0=3.55,WX1=4.65,WY0=.95,WY1=2.15;ws.holes.push(new THREE.Path([[WX0,WY0],[WX0,WY1],[WX1,WY1],[WX1,WY0]].map(p=>new THREE.Vector2(...p))));
  const wall=new THREE.Mesh(new THREE.ShapeGeometry(ws),wallM);wall.position.z=-1.6;wall.receiveShadow=true;add(wall);
  const plane=(w,h,m)=>{const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);o.receiveShadow=true;return o};
  add(at(plane(5,2.7,sideM),-2.9,1.35,.9,0,Math.PI/2,0),at(plane(5,2.7,sideM),5.2,1.35,.9,0,-Math.PI/2,0),at(plane(8.1,5,std(0x2c313a,{roughness:1})),1.15,2.7,.9,Math.PI/2,0,0));
  const floorT=tex(1024,1024,(g,W,H)=>{const q=rng(8);const rows=8,ph=H/rows;for(let y=0;y<rows;y++){let x=-q.range(0,300);while(x<W){const l=q.range(330,620),v=q.range(.68,1.05);const cr=[150*v,104*v,72*v];g.fillStyle=`rgb(${cr.map(c=>c|0)})`;g.fillRect(x,y*ph,l,ph);g.save();g.beginPath();g.rect(x,y*ph,l,ph);g.clip();for(let i=0;i<26;i++){const yy=y*ph+q()*ph;g.strokeStyle=`rgba(${q()<.6?'40,22,12':'214,170,130'},${q.range(.05,.2)})`;g.lineWidth=q.range(.6,3);g.beginPath();g.moveTo(x,yy);for(let k=0;k<=6;k++)g.lineTo(x+l*k/6,yy+Math.sin(k*1.3+i)*q.range(1,6));g.stroke()}g.restore();g.fillStyle='rgba(12,7,4,.85)';g.fillRect(x+l-2,y*ph,3,ph);x+=l}g.fillStyle='rgba(12,7,4,.9)';g.fillRect(0,y*ph,W,2.5)}},{repeat:[4.4,2.7],aniso:8});
  const floor=plane(8.1,5,std(0x9a8878,{map:floorT,roughness:.62,roughnessMap:withRepeat(maps.rough(),3,2),metalness:.0}));floor.rotation.x=-Math.PI/2;floor.position.set(1.15,0,.9);add(floor);
  add(at(box(8.1,.09,.016,trim,.004),1.15,.045,-1.592),at(box(.016,.09,5,trim,.004),-2.892,.045,.9));
  // rug
  const rugT=tex(768,512,(g,W,H)=>{g.fillStyle='#5b5a60';g.fillRect(0,0,W,H);g.strokeStyle='#8f8c88';g.lineWidth=9;g.strokeRect(26,26,W-52,H-52);g.lineWidth=3;g.strokeRect(46,46,W-92,H-92);const q=rng(4);g.globalAlpha=.5;for(let y=0;y<9;y++)for(let x=0;x<14;x++){g.strokeStyle='#77757a';g.lineWidth=4;g.beginPath();const cx=78+x*47,cy=78+y*44.5;g.moveTo(cx-16,cy);g.lineTo(cx,cy-15);g.lineTo(cx+16,cy);g.lineTo(cx,cy+15);g.closePath();g.stroke()}g.globalAlpha=1;for(let i=0;i<26000;i++){g.fillStyle=q()<.5?'rgba(0,0,0,.09)':'rgba(255,255,255,.07)';g.fillRect(q()*W,q()*H,2,3)}});
  const rug=box(2.3,.008,1.55,std(0x6d7078,{map:rugT,roughness:1}),0);rug.position.set(.15,.004,.18);add(rug);add(contact(2.5,1.75,.15,.0012,.18));
  // ---- desk
  const desk=new THREE.Group();G.add(desk);const D=(...o)=>desk.add(...o);
  D(at(box(1.8,.034,.75,M.desk,.006),0,.733,-1.225));for(const s of[-1,1]){D(at(box(.05,.03,.62,M.black,.006),s*.80,.702,-1.225),at(box(.06,.69,.06,M.black,.008),s*.80,.36,-1.30),at(box(.06,.03,.66,M.black,.008),s*.80,.016,-1.225))}D(at(box(1.55,.07,.025,M.black,.004),0,.655,-1.42),at(box(1.2,.09,.11,M.darkMetal,.006),0,.60,-1.50));
  // monitors 2x2 on arms
  const mons=[];const mp=[[-.365,1.075,-1.245,.16,3,3],[.268,1.075,-1.245,-.16,0,1],[-.365,1.462,-1.235,.16,1,2],[.268,1.462,-1.235,-.16,2,6]];for(const[x,y,z,ry,k,sd]of mp){const m=makeMonitor(k,sd,M);at(m,x,y,z,y>1.3?.09:0,ry,0);D(m);mons.push(m.userData.screen);D(tube([[x*.8,y,z-.05],[x*.45,y-.01,-1.40],[-.05,y-.02,-1.45]],.014,M.darkMetal,20,8))}
  D(at(cyl(.021,.021,.86,M.darkMetal,20),-.05,1.17,-1.45),at(box(.12,.012,.12,M.darkMetal,.004),-.05,.757,-1.45));
  // sticky notes (scribbles only)
  const note=tex(128,128,(g,W,H)=>{g.fillStyle='#fff';g.fillRect(0,0,W,H);const q=rng(12);g.strokeStyle='rgba(30,30,40,.75)';g.lineWidth=4;for(let i=0;i<4;i++){g.beginPath();for(let k=0;k<=12;k++)g.lineTo(14+k*(i===3?4:8),28+i*24+Math.sin(k*2.1+i)*q.range(3,8));g.stroke()}});
  [[-.688,.955,-1.180,0xf2d64b,.05,.17],[.592,1.36,-1.180,0xf09bb4,-.07,-.17],[-.62,1.268,-1.182,0x9ad7e6,.03,.16]].forEach(([x,y,z,c,rz,ry])=>D(at(plane(.05,.05,std(c,{map:note,roughness:.9,side:THREE.DoubleSide})),x,y,z,-.06,ry,rz)));
  // desk mat, keyboard, mouse
  D(at(box(.78,.004,.31,std(0x23272c,{roughness:.95,map:maps.fabric()}),.0018),-.04,.752,-1.03));const kb=new THREE.Group();at(kb,-.05,.754,-1.035,0,.03,0);D(kb);kb.add(at(box(.40,.018,.138,M.black,.005),0,.013,0,.06,0,0));
  const keyM=std(0x2b2f35,{roughness:.6}),keyA=std(0xc9c3b4,{roughness:.6}),keyR=std(0xb4472f,{roughness:.6});for(let y=0;y<5;y++){if(y===4){let x=-.186;for(const w of[1.25,1.25,1.25,6.2,1.25,1.25,1.25]){kb.add(at(box(w*.0268-.003,.009,.0215,w>5?keyM:keyA,.0025),x+w*.0134,.0213,.052,.06,0,0));x+=w*.0268}continue}
    let x=-.186;for(let k=0;k<14;k++){const w=k===13?(.186*2-13*.0268)/.0268:1;kb.add(at(box(w*.0268-.003,.009,.0215,(y===0&&k===0)?keyR:(k===13||k===0)?keyA:keyM,.0025),x+w*.0134,.0245-(y-2)*.0016,-.052+y*.026,.06,0,0));x+=w*.0268}}
  const under=new THREE.Mesh(new THREE.PlaneGeometry(.385,.128),glow(0x3fd6a0,.55));under.userData.keep=true;at(under,0,.0232,0,-Math.PI/2+.06,0,0);kb.add(under);
  {const ms=lathe([[0,.036],[.012,.035],[.022,.030],[.028,.020],[.030,.008],[.029,0]],std(0x9a9c9e,{roughness:.45}),28);at(ms,.265,.755,-1.0);ms.scale.z=1.75;D(ms)}D(tube([[.265,.765,-1.05],[.27,.758,-1.13],[.22,.757,-1.22],[.10,.757,-1.33],[.05,.757,-1.45]],.0022,M.rubber,28,6));
  D(contact(.12,.16,.265,.7545,-1.0),contact(.5,.24,-.05,.7543,-1.03));
  // headphones on a stand
  {const h=new THREE.Group();at(h,.79,.75,-1.34,0,-.5,0);h.add(at(cyl(.05,.055,.012,M.black,28),0,.006,0),at(cyl(.007,.007,.25,M.metal,14),0,.13,0));const band=new THREE.Mesh(new THREE.TorusGeometry(.083,.0085,10,40,Math.PI),M.black);band.castShadow=true;at(band,0,.185,0);band.scale.z=1.9;h.add(band);for(const s of[-1,1]){h.add(at(cyl(.042,.042,.03,M.black,28),s*.083,.160,0,0,0,Math.PI/2),at(cyl(.036,.040,.018,std(0x4a3b34,{roughness:.7}),28),s*.062,.160,0,0,0,Math.PI/2*s))}h.add(contact(.17,.17,0,.0014,0));D(h)}
  // phone, notebook
  D(at(box(.074,.008,.15,M.blackGloss,.004),-.40,.7585,-.95,0,.35,0),contact(.12,.2,-.40,.7544,-.95));
  D(at(box(.15,.014,.21,std(0x34404f,{roughness:.8}),.003),.62,.757,-1.17,0,-.22,0),at(box(.142,.010,.204,M.white,.001),.622,.7575,-1.17,0,-.22,0),at(cyl(.004,.004,.145,std(0xc9a23a,{roughness:.4}),10),.60,.7685,-1.16,Math.PI/2,0,1.0));
  // cans on the desk (left cluster) and one stray at the right
  const canAt=(p,k,x,y,z,ry,o)=>{const c=makeCan(k,o);at(c,x,y,z,0,ry,0);p.add(c);p.add(contact(.10,.10,x,y+.0008,z));return c};
  [[0,-.835,-1.30,.3],[0,-.768,-1.36,1.9],[1,-.845,-1.40,.8],[0,-.79,-1.21,2.6],[2,-.728,-1.275,.5],[0,.845,-1.12,1.2]].forEach(([k,x,z,ry])=>canAt(desk,k,x,.75,z,ry));canAt(desk,1,-.862,.75,-1.12,.4,{crush:.75});
  // under-desk: tower with a slow fan glow, power strip, cable nest
  {const t=new THREE.Group();at(t,.60,0,-1.28);t.add(at(box(.21,.44,.42,M.black,.012),0,.235,0),at(plane(.13,.36,M.blackGloss),0,.24,.2112));for(const y of[.15,.31]){const rg=new THREE.Mesh(new THREE.TorusGeometry(.05,.0035,8,40),glow(0x35d08a,1.5));rg.userData.keep=true;rg.name='fan';at(rg,0,y,.2125);t.add(rg);for(let i=0;i<7;i++)t.add(at(box(.012,.042,.002,M.darkMetal),Math.sin(i*.9)*.024,y+Math.cos(i*.9)*.024,.2122,0,0,-i*.9))}t.add(contact(.4,.62,0,.0016,0));D(t)}
  D(at(box(.34,.035,.06,M.white,.008),-.35,.018,-1.38));const cr=rng(77);for(let i=0;i<8;i++){const x0=cr.range(-.55,.45),x1=-.48+i*.036;D(tube([[x0,.60,-1.47],[x0+cr.range(-.06,.06),.36,-1.44+cr.range(-.05,.05)],[lerp(x0,x1,.6)+cr.range(-.1,.1),.10+cr()*.12,-1.38+cr.range(-.05,.12)],[x1+cr.range(-.05,.05),.012+cr()*.05,-1.24+cr()*.14],[x1,.04,-1.37]],.0032+cr()*.0014,cr()<.75?M.rubber:M.white,40,6))}
  // shelf above the monitors
  {const s=new THREE.Group();at(s,-.05,1.93,-1.49);D(s);s.add(at(box(1.25,.024,.21,M.desk,.004),0,0,0));for(const x of[-.45,.45])s.add(at(box(.02,.10,.15,M.black,.003),x,-.06,-.02));let x=-.58;const bc=[0x7a3b2e,0x2f4a5c,0xc7b48e,0x3c5a44,0x90753a,0x54506a];for(let i=0;i<8;i++){const w=r.range(.02,.042),h=r.range(.16,.215);s.add(at(box(w,h,.14,std(bc[i%6],{roughness:.85}),.002),x+w/2,.012+h/2,0,0,0,i===7?-.16:0));x+=w+.002}
    s.add(at(cyl(.045,.055,.03,M.blackGloss,28),-.10,.027,0),at(lathe([[0,0],[.008,0],[.008,.05],[.028,.07],[.043,.105],[.046,.14],[.042,.141],[.036,.10],[0,.075]],std(0xc9a03a,{metalness:.9,roughness:.3}),32),-.10,.042,0));
    s.add(at(makePlant({seed:9,n:9,height:.12,len:.13,width:.05,pot:false,spread:.12,color:0x3d7a45}),.42,.075,.01));s.add(at(cyl(.05,.038,.085,std(0xb9b2a4,{roughness:.8}),28),.42,.055,.01));canAt(s,1,.13,.012,.02,.5);canAt(s,1,.195,.012,-.01,1.5);canAt(s,2,.165,.162,.005,2.1)}
  // ---- posters, no text
  const poster=(k,w,h)=>{const p=new THREE.Group();const t=tex(420,600,(g,W,H)=>{const a=[['#1a2740','#e2703a','#f2c27b'],['#10201f','#3f9c86','#e8e2cc'],['#2a1830','#c94f6d','#f0b7a0']][k];const q=g.createLinearGradient(0,0,0,H);q.addColorStop(0,a[0]);q.addColorStop(1,a[1]);g.fillStyle=q;g.fillRect(0,0,W,H);g.fillStyle=a[2];if(k===0){g.beginPath();g.arc(W/2,H*.42,110,0,7);g.fill();g.fillStyle=a[0];for(let i=0;i<7;i++)g.fillRect(0,H*.44+i*22,W,4+i*2.4)}else if(k===1){for(let i=0;i<6;i++){g.strokeStyle=a[2];g.lineWidth=5;g.globalAlpha=1-i*.13;g.beginPath();g.arc(W/2,H*.62,60+i*44,Math.PI,0);g.stroke()}g.globalAlpha=1}else{g.beginPath();g.moveTo(0,H*.8);g.lineTo(W*.35,H*.4);g.lineTo(W*.55,H*.62);g.lineTo(W*.75,H*.3);g.lineTo(W,H*.7);g.lineTo(W,H);g.lineTo(0,H);g.fill()}});
    p.add(box(w+.03,h+.03,.014,M.black,.003),at(plane(w,h,std(0xb8b8b8,{map:t,roughness:.5})),0,0,.0078));return p};
  add(at(poster(0,.40,.57),1.17,2.12,-1.59),at(poster(1,.42,.60),-2.888,1.62,-.55,0,Math.PI/2,0),at(poster(2,.36,.51),-2.888,1.66,.06,0,Math.PI/2,0));
  // ---- ring light on its stand
  const ringM=glow(0xffe7cf,3.2),ring=new THREE.Group();{at(ring,1.15,0,-1.0,0,-.38,0);const h=new THREE.Group();h.position.y=1.55;h.rotation.x=.06;const hs=new THREE.Mesh(new THREE.TorusGeometry(.168,.026,14,64),M.black);hs.scale.z=.7;hs.position.z=-.012;hs.castShadow=true;const f=new THREE.Mesh(new THREE.TorusGeometry(.168,.0225,12,64),ringM);f.scale.z=.35;f.position.z=.007;f.userData.keep=true;h.add(hs,f,at(box(.016,.16,.012,M.black,.004),0,-.095,-.012),at(box(.082,.165,.010,M.blackGloss,.006),0,.0,.004),at(cyl(.012,.012,.05,M.darkMetal,14),0,-.20,-.014));ring.add(h,at(cyl(.0085,.0085,.95,M.metal,16),0,.88,-.014),at(cyl(.0125,.0125,.62,M.black,16),0,.42,-.014));for(let i=0;i<3;i++){const a=i*2.094+.4;ring.add(tube([[0,.36,-.014],[Math.sin(a)*.12,.18,-.014+Math.cos(a)*.12],[Math.sin(a)*.25,.012,-.014+Math.cos(a)*.25]],.008,M.black,8,8))}ring.add(contact(.6,.6,0,.0016,0));bake(ring);G.add(ring)}
  add(tube([[1.13,.35,-1.03],[1.17,.10,-1.2],[1.22,.008,-1.35],[1.05,.007,-1.42],[.84,.007,-1.38]],.003,M.rubber,30,6));
  // ---- clock
  const clock=new THREE.Group();at(clock,-1.75,1.55,-1.57);G.add(clock);const cb=new THREE.Group();cb.add(at(box(1.10,.26,.052,M.black,.010),0,0,0),at(box(.05,.02,.05,M.black,.004),0,-.135,-.004));for(const x of[-.532,.532])for(const y of[-.112,.112])cb.add(at(cyl(.0045,.0045,.003,M.metal,12),x,y,.0265,Math.PI/2,0,0));clock.add(bake(cb));const face=clockFace(1.045,.215);face.position.z=.0268;clock.add(face);
  const halo=blob(2.5,1.5,{color:0xff1a08,opacity:.16,additive:true});halo.rotation.set(0,0,0);halo.position.set(0,0,-.027);clock.add(halo);const pool=blob(1.7,1.1,{color:0xff1a08,opacity:.07,additive:true});pool.position.set(-1.75,.003,-1.1);G.add(pool);
  // socket and power cord: two live tubes, clock -> floor (or the mouth of the vacuum) -> plug
  const SO=V(-1.75,.12,-1.58);add(at(box(.082,.082,.012,M.white,.004),SO.x,SO.y,-1.594),at(box(.052,.046,.002,std(0xb7b3aa,{roughness:.6}),.0008),SO.x,SO.y,-1.5876));for(const q of[-1,1])add(at(box(.0045,.013,.001,M.rubber),SO.x+q*.009,SO.y+.003,-1.5863));const cordM=std(0xa9a59b,{roughness:.6});const plug=new THREE.Group();plug.add(at(box(.034,.028,.030,cordM,.007),0,0,.017),at(cyl(.007,.0045,.022,cordM,12),0,0,.041,Math.PI/2,0,0));for(const s of[-1,1])plug.add(at(cyl(.0022,.0022,.018,M.metal,8),s*.009,0,-.006,Math.PI/2,0,0));G.add(plug);
  const NS=56,NR=7,mkTube=()=>{const g=new THREE.BufferGeometry(),ix=[];g.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array((NS+1)*(NR+1)*3),3));g.setAttribute('normal',new THREE.Float32BufferAttribute(new Float32Array((NS+1)*(NR+1)*3),3));for(let i=0;i<NS;i++)for(let j=0;j<NR;j++){const a=i*(NR+1)+j,b=a+NR+1;ix.push(a,b,a+1,b,b+1,a+1)}g.setIndex(ix);const m=new THREE.Mesh(g,cordM);m.frustumCulled=false;m.castShadow=m.receiveShadow=false;G.add(m);return m};
  const setTube=(m,pts,rad=.0046)=>{const c=new THREE.CatmullRomCurve3(pts,false,'centripetal'),P=m.geometry.attributes.position,N=m.geometry.attributes.normal;const nx=V(1,0,0);for(let i=0;i<=NS;i++){const p=c.getPoint(i/NS),t=c.getTangent(i/NS);nx.addScaledVector(t,-nx.dot(t));if(nx.lengthSq()<1e-6)nx.set(0,0,1).addScaledVector(t,-t.z);nx.normalize();const bn=t.clone().cross(nx);for(let j=0;j<=NR;j++){const a=j/NR*Math.PI*2,k=i*(NR+1)+j,ca=Math.cos(a),sa=Math.sin(a);const ox=nx.x*ca+bn.x*sa,oy=nx.y*ca+bn.y*sa,oz=nx.z*ca+bn.z*sa;P.setXYZ(k,p.x+ox*rad,p.y+oy*rad,p.z+oz*rad);N.setXYZ(k,ox,oy,oz)}}P.needsUpdate=N.needsUpdate=true};
  const cordA=mkTube(),cordB=mkTube();const REST=V(-1.75,.008,-1.35);
  // pulled 0: slack on the floor, plug in the socket. 1: swallowed at `mouth`, plug dangling from it.
  const setCord=(k,mouth,tailOff)=>{const m=mouth?V(mouth.x,mouth.y,mouth.z):REST.clone();const top=V(-1.75,1.412,-1.575);const L=(a,b,q)=>a.clone().lerp(b,q);const sl=1-smooth(0,.45,k); // slack left
    const A=[top,V(-1.752,1.36,-1.585),V(-1.758+.010*sl,1.0,-1.592).lerp(L(top,m,.28),smooth(.25,.7,k)*.9),V(-1.742-.014*sl,.55,-1.592).lerp(L(top,m,.62),smooth(.2,.6,k)*.92),V(-1.80-.05*sl,.10,-1.585).lerp(L(top,m,.88),smooth(.1,.5,k)),V(-1.94,.008,-1.50).lerp(L(top,m,.95),smooth(.05,.4,k)),V(-2.00,.0065,-1.36).lerp(L(top,m,.975),smooth(0,.35,k)),V(-1.88,.0065,-1.27).lerp(L(top,m,.99),smooth(0,.35,k)),m.clone()];
    const pop=smooth(.42,.62,k),fly=smooth(.5,1,k);const to=tailOff||{x:-.13,z:.05};const end=V(m.x+to.x,.016,m.z+to.z);const yaw=Math.atan2(-to.x,-to.z);const pp=SO.clone().add(V(0,0,.012)).lerp(end,fly);pp.y+=Math.sin(fly*Math.PI)*.12;pp.z+=pop*(1-fly)*.03;plug.position.copy(pp);const wob=fly*(1-fly)*4;plug.rotation.set(wob*1.4,fly*yaw+wob*1.8,wob*2.2);const tail=V(0,0,.05).applyEuler(plug.rotation).add(pp);
    const B=[m.clone(),L(m,V(-1.62,.0065,-1.30),(1-smooth(0,.4,k))),L(L(m,tail,.35),V(-1.50,.0065,-1.38),(1-smooth(0,.45,k))),L(L(m,tail,.6),V(-1.54,.0065,-1.50),(1-smooth(0,.5,k))),L(L(m,tail,.85),V(-1.70,.045,-1.505),(1-smooth(.1,.5,k))),tail];
    for(let i=1;i<B.length-1;i++){B[i].y=Math.max(.0065,B[i].y);if(B[i].distanceTo(B[i-1])<.003)B[i].x+=.004*i}for(let i=A.length-2;i>0;i--)if(A[i].distanceTo(A[i+1])<.003)A[i].y+=.004*(A.length-i);setTube(cordA,A);setTube(cordB,B)};
  // ---- calendar
  const cal=new THREE.Group();at(cal,-.62,.75,-.95,0,.24,0);G.add(cal);const cbase=new THREE.Group();cbase.add(at(box(.128,.012,.075,M.desk,.003),0,.006,0));const TIL=[0,.0125,.024,-.26];const til=new THREE.Group();at(til,...TIL);til.add(at(box(PAGE_W+.010,PAGE_H+.022,.010,M.desk,.003),0,.062,-.024),at(box(PAGE_W,PAGE_H,.018,M.white,.001),0,.060,-.0105),at(box(PAGE_W+.004,.012,.024,M.darkMetal,.003),0,.1165,-.010));cbase.add(til,contact(.20,.14,0,.0009,0));cal.add(bake(cbase));const pg=new THREE.Group();at(pg,...TIL);cal.add(pg);const page=makePage(9);page.position.set(0,.1125,-.0006);pg.add(page);
  // ---- mugs
  const MX=[.42,.56,.70],MZ=-.93,MR=[.20,-.03,-.26];const mugs=MUGS.map((_,i)=>{const m=makeMug(i);const h=new THREE.Group();h.add(bake(m));G.add(h);const b=blob(.135,.135,{opacity:.62});G.add(b);h.userData.blob=b;return h});
  // ---- floor life
  const litter=new THREE.Group();canAt(litter,0,.70,.008,-.52,.8);canAt(litter,0,.79,.008,-.47,2.2);canAt(litter,2,-.56,.008,-.50,1);const fc=makeCan(0,{crush:.6});at(fc,-1.12,.024,-.45,Math.PI/2,0,.9);litter.add(fc,contact(.16,.12,-1.12,.0014,-.42));
  {const b=(w,h,d,x,y,z,ry)=>{litter.add(at(box(w,h,d,M.card,.004),x,y+h/2,z,0,ry,0),at(box(w+.001,.001,.05,M.tape),x,y+h+.0005,z,0,ry,0),at(box(.0508,h*.28,d+.0015,M.tape),x,y+h*.86,z,0,ry,0))};b(.52,.34,.40,3.05,0,-1.33,.05);b(.40,.24,.32,3.02,.342,-1.35,-.12);b(.30,.20,.26,3.42,0,-1.10,.35);litter.add(contact(.8,.65,3.05,.0015,-1.33),contact(.48,.42,3.42,.0015,-1.10))}
  // low cabinet under the whiteboard with a trophy pyramid of cans
  {const c=new THREE.Group();at(c,2.05,0,-1.40);c.add(at(box(1.0,.40,.36,std(0x3a3029,{map:withRepeat(maps.wood(),1,1),roughness:.7}),.006),0,.25,0));for(const x of[-.25,.25])c.add(at(box(.485,.35,.012,std(0x453a31,{map:withRepeat(maps.wood(),1,1.5),roughness:.65}),.004),x,.25,.184),at(cyl(.008,.008,.02,M.metal,12),x-Math.sign(x)*.19,.27,.198,Math.PI/2,0,0));for(const x of[-.44,.44])for(const z of[-.13,.13])c.add(at(cyl(.014,.010,.05,M.black,12),x,.025,z));c.add(contact(1.2,.55,0,.0015,.02));let y=.45;for(let n=4;n>0;n--){for(let i=0;i<n;i++)canAt(c,(n===1)?1:0,-.20+(i-(n-1)/2)*.0605,y,.02,i*1.7+n);y+=.1513}
    c.add(at(box(.20,.03,.26,std(0x2f4a5c,{roughness:.8}),.003),.27,.465,.0,0,.2,0),at(box(.17,.026,.24,std(0xb8a988,{roughness:.8}),.003),.275,.493,.0,0,-.1,0),at(box(.15,.022,.21,std(0x7a3b2e,{roughness:.8}),.003),.27,.517,.0,0,.35,0));litter.add(c)}
  // kettlebell, never lifted; plant in the corner by the clock
  {const k=new THREE.Group();at(k,1.62,0,-.70);const bm=std(0x24272b,{roughness:.6});const s=new THREE.Mesh(new THREE.SphereGeometry(.095,32,24),bm);s.position.y=.088;s.castShadow=true;const hd=new THREE.Mesh(new THREE.TorusGeometry(.055,.014,12,32),bm);hd.position.y=.19;hd.scale.y=.95;hd.castShadow=true;k.add(s,hd,contact(.28,.28,0,.0015,0));litter.add(k)}
  litter.add(at(makePlant({seed:21,n:15,height:.62,len:.26,width:.115,spread:.42,color:0x2c6137}),-2.60,0,-1.22));
  add(litter);
  // ---- whiteboard
  let whiteboard=null;if(O.whiteboard){whiteboard=new THREE.Group();at(whiteboard,2.2,1.425,-1.58);const wt=tex(1300,850,(g,W,H)=>{g.fillStyle='#f3f5f5';g.fillRect(0,0,W,H);const q=rng(33);for(let i=0;i<70;i++){g.strokeStyle=`rgba(${q()<.5?'120,140,170':'150,150,160'},${q.range(.015,.05)})`;g.lineWidth=q.range(14,46);g.lineCap='round';const x=q()*W,y=q()*H;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+q.range(60,200),y+q.range(-50,50),x+q.range(180,360),y+q.range(-20,20));g.stroke()}},{aniso:8});
    const sf=plane(1.27,.82,std(0xe6e8ea,{map:wt,roughness:.28}));sf.position.z=.0035;const fr=new THREE.Group();fr.add(at(box(1.30,.85,.012,M.alu,.002),0,0,-.004));for(const s of[-1,1])fr.add(at(box(1.30,.018,.022,M.alu,.004),0,s*.416,.002),at(box(.018,.85,.022,M.alu,.004),s*.641,0,.002));fr.add(at(box(.62,.010,.06,M.alu,.003),0,-.432,.028));[[-.12,0x1c58c9],[.05,0xc9271c]].forEach(([x,c],i)=>{const p=new THREE.Group();at(p,x,-.418,.034,0,i*.12,0);p.add(at(cyl(.0085,.0085,.10,M.white,16),0,0,0,0,0,Math.PI/2),at(cyl(.0088,.0088,.04,std(c,{roughness:.4}),16),.065,0,0,0,0,Math.PI/2));fr.add(p)});fr.add(at(box(.11,.03,.045,std(0x2d3136,{roughness:.9}),.006),.22,-.411,.032));fr.add(at(plane(1.42,.97,M.contact),0,-.02,-.0145));whiteboard.add(bake(fr),sf);whiteboard.userData.surface=sf;whiteboard.surface=sf;G.add(whiteboard)}
  // ---- window
  let win=null;if(O.window){win=new THREE.Group();G.add(win);const fr=new THREE.Group(),wm=std(0xb9bcc0,{roughness:.55});const cx=(WX0+WX1)/2,cy=(WY0+WY1)/2,ww=WX1-WX0,wh=WY1-WY0;
    fr.add(at(box(.012,wh,.14,wm),WX0+.006,cy,-1.67),at(box(.012,wh,.14,wm),WX1-.006,cy,-1.67),at(box(ww,.012,.14,wm),cx,WY1-.006,-1.67),at(box(ww+.16,.030,.20,wm,.006),cx,WY0-.012,-1.62));for(const[w,h,x,y]of[[.06,wh+.12,WX0-.03,cy],[.06,wh+.12,WX1+.03,cy],[ww+.12,.06,cx,WY1+.03]])fr.add(at(box(w,h,.018,wm,.004),x,y,-1.593));
    // open casement, hinged on the right, swung outward
    const sash=new THREE.Group();at(sash,WX1-.02,cy,-1.735,0,1.25,0);for(const[w,h,x,y]of[[.05,wh-.03,-.025,0],[.05,wh-.03,-ww+.065,0],[ww-.04,.05,-ww/2+.02,wh/2-.04],[ww-.04,.05,-ww/2+.02,-wh/2+.04],[.03,wh-.1,-ww/2+.02,0]])sash.add(at(box(w,h,.035,wm,.005),x,y,0));const gl=new THREE.Mesh(new THREE.PlaneGeometry(ww-.1,wh-.1),new THREE.MeshBasicMaterial({color:eve?0x5b5a78:0x24344f,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide}));gl.position.x=-ww/2+.02;sash.add(gl);fr.add(sash);
    // curtain gathered at the right, on a rod
    const cm=std(0x5a6270,{roughness:1,side:THREE.DoubleSide,map:withRepeat(maps.fabric(),6,8)});fr.add(surf((u,v)=>{const p=.022+.010*v;return[4.70+u*.36+.01*Math.sin(v*5+u*4),2.33-v*2.18,-1.535+p*Math.sin(u*44+Math.sin(v*3)*.8)+.012*noise1(u*6+v*3,3)]},150,24,cm,true),at(cyl(.009,.009,1.85,M.metal,12),4.18,2.345,-1.535,0,0,Math.PI/2));for(const x of[3.27,5.09])fr.add(at(cyl(.018,.018,.03,M.metal,16),x,2.345,-1.535,0,0,Math.PI/2),at(box(.012,.012,.07,M.metal),x+(x<4?.06:-.06),2.345,-1.565));win.add(bake(fr));
    const sky=tex(2048,1024,(g,W,H)=>{const q=g.createLinearGradient(0,0,0,H);(eve?[[0,'#1b2547'],[.45,'#3b3f6e'],[.66,'#7d5a78'],[.78,'#c77f63'],[.84,'#d99a66']]:[[0,'#050a18'],[.5,'#0b1730'],[.78,'#1c2c4c'],[.86,'#2f3b55']]).forEach(([k,c])=>q.addColorStop(k,c));g.fillStyle=q;g.fillRect(0,0,W,H);const p=rng(6);for(let i=0;i<(eve?40:420);i++){g.fillStyle=`rgba(235,240,255,${p.range(.25,.95)*(eve?.6:1)})`;const s=p()<.08?2.4:1.3;g.beginPath();g.arc(p()*W,p()*H*.7,s,0,7);g.fill()}
      g.fillStyle=eve?'#191722':'#04060b';g.beginPath();g.moveTo(0,H);g.lineTo(0,H*.86);let x=0;while(x<W){const w=p.range(50,120),h=H*(.80+p()*.07);g.lineTo(x,h+20);g.lineTo(x+w*.5,h-14);g.lineTo(x+w,h+20);x+=w+p.range(0,30)}g.lineTo(W,H);g.fill();for(let i=0;i<30;i++){g.fillStyle=`rgba(255,${190+p()*40|0},120,${p.range(.5,1)})`;g.fillRect(p()*W,H*(.88+p()*.07),6,7)}});
    const bd=new THREE.Mesh(new THREE.PlaneGeometry(17,8.5),new THREE.MeshBasicMaterial({map:sky}));bd.position.set(5.2,2.1,-6);bd.material.color.setScalar(eve?1.15:1.3);win.add(bd);win.backdrop=bd;win.userData.backdrop=bd;
    // moonlight on the floor
    const pt=tex(256,256,(g,W,H)=>{g.filter='blur(9px)';g.fillStyle='#fff';g.fillRect(40,40,W-80,H-80);g.globalCompositeOperation='destination-out';g.filter='blur(3px)';g.fillRect(W/2-5,20,10,H-40)},{srgb:false});const mp=new THREE.Mesh(new THREE.PlaneGeometry(1.5,1.5),new THREE.MeshBasicMaterial({map:pt,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:eve?0xc98a78:0x6f93d8,opacity:eve?.10:.11}));mp.rotation.x=-Math.PI/2;mp.position.set(3.95,.0025,-.15);mp.renderOrder=2;win.add(mp)}
  // ---- chair
  let chair=null;if(O.chair){chair=makeChair(M);at(chair,.15,.008,-.1,0,-2.06,0);G.add(chair);chair.add(contact(.95,.95,0,.0016,0))}
  bake(S);bake(desk);
  // the glow the screens throw on the wall behind them
  const wg=blob(2.9,1.9,{color:0x1fd27a,opacity:.12,additive:true});wg.rotation.set(0,0,0);wg.position.set(-.05,1.28,-1.597);G.add(wg);
  // ---- lights
  let lights=null;const base={};if(O.lights){const hemi=new THREE.HemisphereLight(eve?0x6a6f96:0x5a78a8,eve?0x4a3428:0x2a211c,eve?1.9:1.5);const key=new THREE.SpotLight(eve?0xffb27a:0xffc391,eve?40:36,0,.84,.9,1.6);key.position.set(...(eve?[2.1,1.75,2.6]:[1.0,2.45,3.0]));key.target.position.set(...(eve?[-1.1,.75,-1.4]:[-.12,.88,-1.15]));key.castShadow=true;key.shadow.mapSize.set(4096,4096);key.shadow.camera.near=.4;key.shadow.camera.far=8;key.shadow.bias=-.0006;key.shadow.normalBias=.022;key.shadow.radius=5;
    const mon=new THREE.SpotLight(0x37e58c,8.5,0,1.25,.9,1.7);mon.position.set(-.05,1.27,-1.16);mon.target.position.set(.0,.72,.6);const ringL=new THREE.SpotLight(0xffe3c8,11,0,1.15,.9,1.8);ringL.position.set(1.13,1.55,-.95);ringL.target.position.set(.35,.85,.35);const clk=new THREE.PointLight(0xff2a14,1.6,0,1.8);clk.position.set(-1.75,1.50,-1.20);const wl=new THREE.PointLight(eve?0xb98aa0:0x6f9be8,eve?3.4:4.2,0,1.8);wl.position.set(4.05,1.65,-1.05);
    lights={hemi,key,mon,ring:ringL,clock:clk,window:wl};G.add(hemi,key,key.target,mon,mon.target,ringL,ringL.target,clk,wl);for(const k in lights)base[k]=lights[k].intensity}
  // dust in the light
  const dn=150,dp=new Float32Array(dn*3),ds=new Float32Array(dn),dr=rng(314);for(let i=0;i<dn;i++){dp[i*3]=dr.range(-2.7,3.4);dp[i*3+1]=dr.range(.3,2.4);dp[i*3+2]=dr.range(-1.45,2.4);ds[i]=dr()}
  const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.BufferAttribute(dp,3));dg.setAttribute('s',new THREE.BufferAttribute(ds,1));
  const dm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uT:{value:0},uH:{value:ctx.H||1080},uK:{value:eve?.10:.12}},vertexShader:`attribute float s;uniform float uT,uH;varying float vA;void main(){vec3 p=position;float a=s*40.;p.x+=.16*sin(uT*.11+a)+.05*sin(uT*.31+a*2.);p.y+=.14*sin(uT*.09+a*1.7)-.02*sin(uT*.4+a);p.z+=.14*cos(uT*.10+a*1.3);vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=max(1.2,uH*.0022*(.6+s)/max(.35,-m.z)*2.2);vA=(.35+.65*fract(s*7.))*smoothstep(.25,.9,-m.z)*(.7+.3*sin(uT*.8+a));}`,fragmentShader:`uniform float uK;varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.9,.78)*uK*vA*smoothstep(.5,.1,d),1.);}`});
  const dust=new THREE.Points(dg,dm);dust.frustumCulled=false;dust.renderOrder=7;G.add(dust);
  const fanM=[];desk.traverse(o=>{if(o.name==='fan')fanM.push(o.material)});
  const defMugs=O.mugCount||3;
  const api={group:G,clockGroup:clock,clockFace:face,mugs,calendar:cal,calendarPage:page,desk,whiteboard,window:win,chair,dust,lights,lightBase:base,ring,screens:mons,cord:{a:cordA,b:cordB,plug,set:setCord,rest:REST,socket:SO},mugHome:MX.map((x,i)=>({x,y:.75,z:MZ,rotY:MR[i]})),
    update(t,s={}){const on=s.clockOn??1,tx=s.clock||'07:00:00:00',dg=tx.replace(/\D/g,''),u=face.userData.u;for(let i=0;i<8;i++)u.uD.value[i]=+dg[i]||0;const fl=1+.015*noise1(t*11,3);u.uOn.value=on;u.uFl.value=fl;u.uAfter.value=1-smooth(0,.6,on);halo.material.opacity=.16*on*fl;pool.material.opacity=.07*on;
      const n=s.mugCount??defMugs;mugs.forEach((m,i)=>{const h=api.mugHome[i],o=(s.mugs&&s.mugs[i])||{};m.visible=o.visible??(i<n);m.position.set(o.x??h.x,o.y??h.y,o.z??h.z);m.rotation.set(o.rotX||0,o.rotY??h.rotY,o.rotZ||0);const b=m.userData.blob,up=clamp((m.position.y-.75)/.22);b.visible=m.visible&&up<1;b.position.set(m.position.x,.7512+i*.0001,m.position.z);b.scale.setScalar(1+up*.8);b.material.opacity=.62*(1-up)**1.5});
      const mk=s.monitors??1,ph=s.chartPhase??t*.35;mons.forEach((o,i)=>{const q=o.material.userData.u;q.uOn.value=Array.isArray(mk)?mk[i]:mk;q.uP.value=ph*(1+.13*i)+i*7});const ma=Array.isArray(mk)?mk.reduce((a,b)=>a+b,0)/4:mk;wg.material.opacity=.12*ma;under.material.color.set(0x3fd6a0).multiplyScalar(.15+.4*ma);
      const rk=s.ringLight??1;ringM.color.set(0xffe7cf).multiplyScalar(.10+3.1*rk);fanM.forEach((m,i)=>m.color.set(0x35d08a).multiplyScalar((.9+.35*Math.sin(t*1.1+i))*(s.fans??1)));
      dm.uniforms.uT.value=t;setPageDay(page,s.calendarDay??23);setCord(s.cordPulled||0,s.cordMouth,s.cordTail);
      if(lights){lights.mon.intensity=base.mon*ma*(1+.03*noise1(t*2.3,8));lights.ring.intensity=base.ring*rk;lights.clock.intensity=base.clock*on*fl;lights.key.intensity=base.key*(s.key??1);lights.window.intensity=base.window*(s.windowLight??1);lights.hemi.intensity=base.hemi*(s.ambient??1)}}};
  api.update(0,{});return api}
