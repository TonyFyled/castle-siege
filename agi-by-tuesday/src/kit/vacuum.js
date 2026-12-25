// The robot vacuum. Origin on the floor at its centre, forward = +Z, 0.34 m across, 0.09 m tall. No brand, no face, no apologies.
// createVacuum(ctx, {shadow:true}) -> { group, body, bumper, led, update(t, state) }
// update(t, { spin, led, brush, tilt, bump })  all optional, all pure:
//   spin  wheel angle in radians (distance / 0.032)           default 0
//   led   0..1.5 status LED brightness                         default slow idle breathing
//   brush side brush angle in radians                          default t*13 (running); pass a constant to stop it
//   tilt  pitch in radians, nose up positive, about the wheels default 0
//   bump  0..1 bumper compression                              default 0
import * as THREE from 'three';
import {mergeGeometries,RoundedBoxGeometry,blob,maps,withRepeat} from '../core/materials.js';
import {tex,rng,clamp} from '../core/util.js';
const V2=(a)=>a.map(p=>new THREE.Vector2(...p));
const flat=g=>{const k=g.index?g.toNonIndexed():g;for(const n of Object.keys(k.attributes))if(!['position','normal','uv'].includes(n))k.deleteAttribute(n);return k};
const merge=l=>mergeGeometries(l.map(flat));
const lat=(pts,seg=96,a=0,b=Math.PI*2)=>new THREE.LatheGeometry(V2(pts),seg,a,b);
// rounded arc block: ring segment between r0..r1, half-angle ha about +Z, from y0 to y1
function arc(r0,r1,ha,y0,y1,bev,seg=48){const s=new THREE.Shape(),c=-Math.PI/2;s.absarc(0,0,r1-bev,c-ha,c+ha,false);s.absarc(0,0,r0+bev,c+ha,c-ha,true);
  const g=new THREE.ExtrudeGeometry(s,{depth:y1-y0-2*bev,bevelEnabled:true,bevelThickness:bev,bevelSize:bev,bevelSegments:3,curveSegments:seg});g.rotateX(-Math.PI/2);g.translate(0,y0+bev,0);return g}
export function createVacuum(ctx,{shadow=true}={}){
  const group=new THREE.Group(),body=new THREE.Group();group.add(body);
  const smudge=maps.rough();
  const white=new THREE.MeshStandardMaterial({color:0xe9e8e3,roughness:.42,roughnessMap:withRepeat(smudge,2,2)});
  const deckTex=tex(512,512,(g,W)=>{const c=W/2;g.fillStyle='#fff';g.fillRect(0,0,W,W);const r=rng(5);   // very faint wear: it has bumped into things before
    for(let i=0;i<70;i++){const a=r()*6.28,d=Math.sqrt(r())*c*.95,x=c+Math.cos(a)*d,y=c+Math.sin(a)*d;g.strokeStyle=`rgba(90,88,84,${.03+r()*.07})`;g.lineWidth=.6+r()*.8;g.beginPath();g.moveTo(x,y);g.lineTo(x+r.range(-22,22),y+r.range(-22,22));g.stroke()}});
  const deck=new THREE.MeshStandardMaterial({color:0xf1f0ec,roughness:.34,map:deckTex});
  const graphite=new THREE.MeshStandardMaterial({color:0x2b2d31,roughness:.55});
  const bumperMat=new THREE.MeshStandardMaterial({color:0x3a3d42,roughness:.48});
  const dark=new THREE.MeshStandardMaterial({color:0x0b0c0e,roughness:.8});
  const gloss=new THREE.MeshStandardMaterial({color:0x101216,roughness:.12,metalness:.1});
  const chrome=new THREE.MeshStandardMaterial({color:0xb9bcc0,roughness:.3,metalness:.8});
  const add=(g,m,p=body)=>{const o=new THREE.Mesh(g,m);o.castShadow=o.receiveShadow=true;p.add(o);return o};
  // chassis + shell
  add(lat([[0,.013],[.150,.013],[.160,.018],[.1625,.026],[.1625,.031]]),graphite);
  add(lat([[.1625,.031],[.1605,.0315],[.1605,.0335],[.1625,.034]]),dark);
  const shell=[lat([[.1625,.034],[.1640,.037],[.1645,.052],[.1625,.062],[.1575,.0692],[.1510,.0728],[.1470,.0735]])];
  add(merge(shell),white);
  add(lat([[.1470,.0735],[.1462,.0722],[.1440,.0722],[.1432,.0735]]),dark);                       // groove round the deck
  const dk=lat([[.1432,.0735],[.1424,.0745],[.055,.0748],[0,.0748]]);{const p=dk.attributes.position,u=dk.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,.5+p.getX(i)/.3,.5+p.getZ(i)/.3)}add(dk,deck);
  // little sensor turret, a bit aft of centre
  const tz=-.028;const T=(g)=>{g.translate(0,0,tz);return g};
  add(T(lat([[.047,.0742],[.047,.0765],[.0455,.0772]],64)),graphite);
  add(T(lat([[.0430,.0765],[.0430,.0835]],64)),gloss);
  add(T(lat([[.0455,.0828],[.0462,.0838],[.0455,.0872],[.0425,.0893],[.030,.0900],[0,.0902]],64)),white);
  // posts in the turret slot, dust-bin seam, vents, buttons
  {const p=[];for(let i=0;i<6;i++){const a=i/6*Math.PI*2+.3,g=new THREE.BoxGeometry(.004,.008,.003);g.translate(0,.0797,.0438);g.rotateY(a);g.translate(0,0,tz);p.push(g)}add(merge(p),graphite)}
  {const p=[];const r=new THREE.RingGeometry(.1125,.1137,64,1,Math.PI*1.12,Math.PI*.76);r.rotateX(-Math.PI/2);r.scale(1,1,-1);r.index&&(()=>{const a=r.index.array;for(let i=0;i<a.length;i+=3){const k=a[i];a[i]=a[i+1];a[i+1]=k}})();r.computeVertexNormals();r.translate(0,.0752,-.002);p.push(r);
    for(let i=-3;i<=3;i++){const g=new RoundedBoxGeometry(.0035,.006,.014,2,.0015);g.translate(0,.050,-.1605);g.rotateY(i*.11);p.push(g)}add(merge(p),dark)}
  {const g=lat([[0,.0772],[.0085,.0772],[.0098,.0762],[.0098,.0740]],40);g.translate(0,0,.066);add(g,white);const h=lat([[.0098,.0753],[.0118,.0753]].reverse(),40);h.translate(0,0,.066);add(h,dark)}
  // bumper: its own group, slides back into the shell
  const bumper=new THREE.Group();body.add(bumper);
  add(arc(.158,.1705,1.42,.020,.0560,.0035),bumperMat,bumper);
  add(arc(.1690,.1722,1.36,.0300,.0365,.0012),dark,bumper);                                        // rubber strip
  add(arc(.1560,.1600,1.44,.018,.058,.001),dark);                                                  // shadow gap behind it
  // status LED: a small pill on the front bevel, visible from the front and from above
  const ledMat=new THREE.MeshBasicMaterial({color:0xffffff});
  const bez=add(new RoundedBoxGeometry(.034,.0035,.0125,3,.0017),gloss);bez.position.set(0,.0713,.1545);bez.rotation.x=.62;
  const led=add(new RoundedBoxGeometry(.022,.003,.0062,3,.0015),ledMat);led.position.set(0,.0726,.1552);led.rotation.x=.62;led.castShadow=false;
  const halo=blob(.062,.026,{color:0xffffff,opacity:0,additive:true});halo.position.set(0,.0752,.1535);halo.rotation.x=-Math.PI/2+.62;halo.material.depthTest=true;body.add(halo);
  // wheels and caster
  const wheels=[];for(const s of [-1,1]){const w=new THREE.Group();w.position.set(s*.105,.032,-.004);const g=new THREE.CylinderGeometry(.032,.032,.018,40);g.rotateZ(Math.PI/2);add(g,dark,w);const treads=[];for(let i=0;i<14;i++){const b=new THREE.BoxGeometry(.019,.003,.004);b.translate(0,.0315,0);b.rotateX(i/14*Math.PI*2);treads.push(b)}add(merge(treads),graphite,w);group.add(w);wheels.push(w)}
  {const g=new THREE.SphereGeometry(.011,20,12);g.translate(0,.011,.112);add(g,chrome)}
  // side brush, front right (its right = -X when facing +Z)
  const brush=new THREE.Group();brush.position.set(-.116,.010,.108);body.add(brush);
  {const hub=new THREE.CylinderGeometry(.011,.013,.008,20);add(hub,graphite,brush);const br=[],r=rng(12);
    for(let i=0;i<3;i++)for(let k=0;k<11;k++){const L=.066+r()*.010,g=new THREE.CylinderGeometry(.0005,.0007,L,4,3);const p=g.attributes.position;for(let j=0;j<p.count;j++){const y=p.getY(j)/L+.5;p.setX(j,p.getX(j)-y*y*.012);}g.rotateZ(-Math.PI/2);g.translate(L/2+.006,0,0);g.rotateZ(-.075-r()*.03);g.rotateY(i/3*Math.PI*2+(k-5)*.028);br.push(g)}
    add(merge(br),new THREE.MeshStandardMaterial({color:0x55585e,roughness:.8}),brush)}
  let sh=null;if(shadow){sh=blob(.47,.47,{opacity:.62});sh.position.y=.0016;group.add(sh);const c=blob(.33,.33,{opacity:.6});c.position.y=.0022;group.add(c)}
  const cOn=new THREE.Color(0x7fe9ff),cOff=new THREE.Color(0x141d22);
  function update(t,{spin=0,led:L,brush:B,tilt=0,bump=0}={}){
    const l=L??(.45+.3*Math.sin(t*1.9));ledMat.color.copy(cOff).lerp(cOn,clamp(l*1.6)).multiplyScalar(.5+Math.max(0,l)*3.2);halo.material.color.copy(cOn);halo.material.opacity=clamp(l,0,1.6)*.42;halo.visible=l>.02;
    for(const w of wheels)w.rotation.x=spin;brush.rotation.y=B??t*13;bumper.position.z=-.0105*clamp(bump);
    body.rotation.x=-tilt;const py=.032,s=Math.sin(tilt),c=Math.cos(tilt);body.position.set(0,py-py*c,py*s);   // pitch about the axle height
    group.updateMatrixWorld()}
  update(0,{});
  return{group,body,bumper,led,wheels,brush,update}}
