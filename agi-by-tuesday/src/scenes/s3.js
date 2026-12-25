// Scene 3, the resets (46.6 to 72.8). Tension, a very long nothing, then the montage and the row of mugs.
import * as THREE from 'three';
import {createRoom,clockText,makePage,makeCan,PAGE_H} from '../kit/room.js';
import {blob} from '../core/materials.js';
import {look,breathe,track,lerp,ease,inv,rng,smooth,clamp} from '../core/util.js';
const WEEK=604800;
export default async function create(ctx){const{M,L,start,end}=ctx;const scene=new THREE.Scene();scene.background=new THREE.Color(0x020306);const cam=new THREE.PerspectiveCamera(35,ctx.aspect,.04,60);
  const room=createRoom(ctx);scene.add(room.group);

  // ---- flying calendar pages: seven per week, torn off while the clock spins
  const cal=room.calendar,holder=new THREE.Group();holder.position.set(0,.0125,.024);holder.rotation.x=-.26;cal.add(holder); // same tilt as the page block
  const R=rng(909),pages=[];for(const[wk,[a,b]]of[M.spin1,M.spin2].entries())for(let k=0;k<7;k++){const m=makePage(9+wk*7+k,6);m.frustumCulled=false;holder.add(m);const sd=k%2?1:-1;pages.push({m,wk,k,t0:lerp(a,b,(k+.15)/7),life:wk?.75:.95,vx:sd*R.range(.12,.62),vy:R.range(.42,.85),vz:R.range(.55,1.15),rx:R.range(5,10),ry:R.range(-5,5),rz:R.range(-5,5),cu:R.range(14,24),base:Float32Array.from(m.geometry.attributes.position.array)})}
  const bend=(p,cu)=>{const a=p.m.geometry.attributes.position,b=p.base;for(let i=0;i<a.count;i++){const s=-b[i*3+1];if(Math.abs(cu)<.05)a.setXYZ(i,b[i*3],b[i*3+1],0);else a.setXYZ(i,b[i*3],-Math.sin(cu*s)/cu,(1-Math.cos(cu*s))/cu)}a.needsUpdate=true;p.m.geometry.computeVertexNormals()};
  const setPages=t=>{for(const p of pages){const q=t-p.t0;p.m.visible=q>=0&&q<p.life;if(!p.m.visible)continue;const tear=smooth(0,.10,q),fly=Math.max(0,q-.07);bend(p,p.cu*(tear*(.55+.45*Math.sin(q*13+p.k))));const drag=(1-Math.exp(-fly*2.2))/2.2;p.m.position.set(p.vx*drag*1.6,.1125+p.vy*drag-.95*fly*fly,.002+p.vz*drag*1.7);p.m.rotation.set(-tear*.9-p.rx*fly*.55,p.ry*fly*.6,p.rz*fly*.7)}};
  const weekDay=t=>{let d=9;for(const p of pages)if(t>=p.t0)d++;return d};
  // where the pages end up
  const fallen=new THREE.Group();scene.add(fallen);const S=rng(55);const drop=(day,x,y,z,ry,cu,from)=>{const m=makePage(day,4);const a=m.geometry.attributes.position;for(let i=0;i<a.count;i++){const s=-a.getY(i)-PAGE_H/2;a.setXYZ(i,a.getX(i),-s,cu*s*s)}m.geometry.computeVertexNormals();m.rotation.set(-Math.PI/2,0,ry,'XYZ');m.position.set(x,y+.0022,z);m.userData.from=from;const b=blob(.15,.15,{opacity:.4});b.position.set(x+.004,y+.0009,z+.004);b.userData.from=from;fallen.add(m,b)};
  const e1=M.pages1[1],e2=M.pages2[1];drop(10,-.50,.75,-.905,.5,1.6,e1);drop(13,-.86,.008,-.42,-.9,2,e1);drop(11,-.34,.016,-.58,1.9,2.2,e1);drop(15,.98,.008,-.42,.7,1.5,e1);
  drop(17,.155,.756,-.915,-.35,1.8,e2);drop(20,-1.22,.0,-.86,.3,2,e2);drop(22,.42,.016,-.40,-1.1,1.8,e2);

  // ---- the one thing that happens when nothing happens: a can gives up
  const can=new THREE.Group(),cg=makeCan(0);cg.position.y=-.075;const spin=new THREE.Group();spin.add(cg);can.add(spin);scene.add(can);const canBlob=blob(.09,.19,{opacity:.6});scene.add(canBlob);
  const setCan=t=>{const x=track(t,[[M.clockZero+1.15,-.60],[M.clockZero+2.85,-1.20,'out3']]);can.position.set(x,.0285+.0005,-.79);const roll=-(x+.60)/.0285;can.rotation.set(Math.PI/2,0,0);spin.rotation.y=-roll+.4;canBlob.position.set(x+.006,.0022,-.79)};

  // ---- a mug arrives: a short drop, one bounce, a wobble that rings out
  const land=(t,T,i)=>{const h=room.mugHome[i],q=t-T;if(q<-.17)return{visible:false};if(q<0){const k=-q/.17;return{visible:true,y:h.y+.26*k*(.35+.65*k),rotZ:.10*k,rotX:-.05*k}}
    const b1=.13,hop=q<b1?4*.013*(q/b1)*(1-q/b1):q<b1+.07?4*.0035*((q-b1)/.07)*(1-(q-b1)/.07):0;const w=Math.exp(-q*7.5);return{visible:true,y:h.y+hop,rotZ:.055*w*Math.sin(q*38),rotX:.035*w*Math.sin(q*31+1),rotY:h.rotY+.09*Math.exp(-q*9)*Math.cos(q*16)}};
  const nudge=(t,T,i,k)=>{const h=room.mugHome[i],q=t-T;if(q<0||q>1)return null;const w=Math.exp(-q*11)*k;return{rotZ:.016*w*Math.sin(q*44),y:h.y}};

  const spinSec=(t,[a,b],from)=>{const k=inv(a,b,t);return from*Math.pow(1-k,1.55)};
  const secs=t=>{if(t<M.clockZero)return M.clockZero-t;if(t<M.reset1)return 0;if(t<M.spin1[0])return WEEK-(t-M.reset1);if(t<M.buzz2)return spinSec(t,M.spin1,WEEK-1.9);if(t<M.reset2)return 0;if(t<M.spin2[0])return WEEK-(t-M.reset2);if(t<M.buzz3)return spinSec(t,M.spin2,WEEK-1.5);if(t<M.reset3)return 0;return WEEK-(t-M.reset3)};

  // ---- shots
  const wide=[[-.62,1.25,2.72],[-.55,.915,-1.4],41];           // the frame we keep coming back to
  const shots=[
    {to:48.15,f:(t,k)=>{look(cam,[lerp(-1.18,-1.28,k),lerp(1.22,1.27,k),lerp(-.02,-.16,k)],[-1.73,1.52,-1.57],36);breathe(cam,t,.002,.5,3);return{focus:1.75,aperture:.8,maxBlur:14,exposure:1.05}}},
    {to:49.35,f:(t,k)=>{look(cam,[lerp(-.345,-.365,k),lerp(.850,.856,k),lerp(-.50,-.54,k)],[-.735,.905,-.98],34);breathe(cam,t,.0015,.5,5);return{focus:lerp(.50,.45,k),aperture:1,maxBlur:15,exposure:1.15}}},
    {to:50.45,f:(t,k)=>{look(cam,[lerp(.60,.585,k),.835,lerp(-.565,-.60,k)],[.425,.806,-.95],30);breathe(cam,t,.0012,.5,7);return{focus:.38,aperture:1.2,maxBlur:16,exposure:1.15}}},
    {to:M.clockZero,f:(t,k)=>{look(cam,[lerp(-1.40,-1.41,k),1.55,lerp(-.88,-1.02,k)],[-1.385,1.558,-1.57],34);breathe(cam,t,.0015,.6,9);return{focus:.6,aperture:.4,maxBlur:10,exposure:1.0}}},
    // nothing. locked off, no breathing at all.
    {to:M.spin1[0],chair:1,f:()=>{look(cam,...wide);return{focus:4.1,aperture:.35,maxBlur:10,exposure:1.2}}},
    {to:59.32,f:(t,k)=>{look(cam,[lerp(-1.75,-1.75,k),1.545,lerp(-.42,-.62,ease.in2(k))],[-1.75,1.548,-1.57],52);return{exposure:1.0,aberration:.004*k}}},
    {to:M.buzz2,f:(t,k)=>{look(cam,[-.40,.90,lerp(-.36,-.40,k)],[-.60,.93,-.95],42);breathe(cam,t,.003,1.2,11);return{focus:.58,aperture:.7,maxBlur:14,exposure:1.2}}},
    {to:60.72,f:(t,k)=>{look(cam,[-1.52,1.50,-.62],[-1.56,1.548,-1.57],42);const q=t-M.buzz2;cam.rotation.z+=.012*Math.exp(-q*14)*Math.sin(q*90);return{exposure:1.0}}},
    {to:62.2,f:(t,k)=>{look(cam,[lerp(.60,.58,k),.862,-.385],[lerp(.505,.50,k),.80,-.95],33);breathe(cam,t,.0012,.5,13);return{focus:.56,aperture:1,maxBlur:15,exposure:1.15}}},
    {to:M.spin2[0],chair:1,f:()=>{look(cam,...wide);return{focus:4.1,aperture:.35,maxBlur:10,exposure:1.2}}},
    {to:64.45,f:(t,k)=>{look(cam,[-1.75,1.545,lerp(-.50,-.72,ease.in2(k))],[-1.75,1.548,-1.57],52);return{exposure:1.0,aberration:.006*k}}},
    {to:M.buzz3,f:(t,k)=>{look(cam,[-.84,.90,lerp(-.40,-.43,k)],[-.62,.93,-.95],42);breathe(cam,t,.003,1.2,15);return{focus:.58,aperture:.7,maxBlur:14,exposure:1.2}}},
    {to:65.55,f:(t,k)=>{look(cam,[-1.40,1.55,-.86],[-1.40,1.553,-1.57],40);const q=t-M.buzz3;cam.rotation.z+=.012*Math.exp(-q*14)*Math.sin(q*90);return{exposure:1.0}}},
    {to:66.5,f:(t,k)=>{look(cam,[lerp(.655,.645,k),.862,-.375],[.585,.80,-.95],34);breathe(cam,t,.0012,.5,17);return{focus:.55,aperture:1,maxBlur:15,exposure:1.15}}},
    {to:67.05,f:(t,k)=>{look(cam,[-1.75,1.545,-.52],[-1.75,1.55,-1.57],50);return{exposure:1.0}}},
    // the collection
    {to:end+.1,f:(t,k)=>{const e=ease.io2(k);look(cam,[lerp(.475,.60,e),lerp(.862,.850,e),lerp(-.34,-.40,e)],[lerp(.567,.580,e),.792,-.95],33);breathe(cam,t,.001,.35,19);return{focus:lerp(.62,.55,e),aperture:1.1,maxBlur:15,exposure:1.2}}}];
  let a=start;for(const s of shots){s.from=a;a=s.to}
  return{update(t){const s=shots.find(q=>t<q.to-1e-6)||shots.at(-1);const post=s.f(t,clamp((t-s.from)/(s.to-s.from)));
    room.chair.visible=!!s.chair;setPages(t);setCan(t);fallen.children.forEach(o=>o.visible=t>=o.userData.from);
    const mug0={rotY:t<M.buzz2?.46:room.mugHome[0].rotY},m=[mug0,land(t,M.mug2,1),land(t,M.mug3,2)];const n1=nudge(t,M.mug2,0,1)||nudge(t,M.mug3,0,.5);if(n1)m[0]={...mug0,...n1};const n2=nudge(t,M.mug3,1,1);if(n2)m[1]={...m[1],...n2,visible:true};
    room.update(t,{clock:clockText(secs(t)),mugCount:3,mugs:m,calendarDay:weekDay(t)});
    return{scene,camera:cam,post}}}}
