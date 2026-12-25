// Scene 7, the closer (159.4 to 180). Mugs, a wanderer, a cord. The clock dies at 00:00:00:01.
import * as THREE from 'three';
import {createRoom,clockText} from '../kit/room.js';
import {createVacuum} from '../kit/vacuum.js';
import {look,breathe,track,lerp,ease,inv,smooth,hash,noise1,clamp} from '../core/util.js';
export default async function create(ctx){const{M,L,start}=ctx;const scene=new THREE.Scene();scene.background=new THREE.Color(0x020306);const cam=new THREE.PerspectiveCamera(35,ctx.aspect,.05,60);
  const room=createRoom(ctx,{time:'evening'});scene.add(room.group);const vac=createVacuum(ctx);scene.add(vac.group);
  const T0=M.vacEnter,TC=M.slurp-.15,ZERO=M.clock5+5;                         // TC: mouth meets cord; ZERO: when the countdown would have ended
  // the walk: out from under the desk, a lazy left turn, along the floor to the cord
  const keys=[[.27,-1.28],[.27,-1.02],[.20,-.80],[-.02,-.70],[-.40,-.715],[-.80,-.765],[-1.08,-.96],[-1.27,-1.17],[-1.40,-1.250],[-1.485,-1.272]].map(p=>new THREE.Vector3(p[0],0,p[1]));
  const path=new THREE.CatmullRomCurve3(keys,false,'centripetal'),LEN=path.getLength();
  const dist=t=>LEN*track(t,[[T0,0],[T0+.5,.03,'in2'],[TC,.97,'lin'],[TC+.25,.97],[M.clockDead-.05,1,'io2']]);
  const cut1=162.5,cut2=L.s7n1a.start-.1;
  const fwd=new THREE.Vector3(),mouth=new THREE.Vector3(),rest=room.cord.rest;
  return{update(t){const d=dist(t),u=clamp(d/LEN),p=path.getPointAt(u);path.getTangentAt(u,fwd);fwd.y=0;fwd.normalize();
    const eat=inv(M.slurp-.06,M.clockDead-.06,t),busy=smooth(TC,TC+.1,t)*(1-smooth(M.clockDead+.1,M.clockDead+.5,t));
    const yaw=Math.atan2(fwd.x,fwd.z)+.05*noise1(t*.9,4)*(1-smooth(TC-.6,TC,t))+.022*busy*Math.sin(t*61);
    vac.group.position.set(p.x+.0012*busy*Math.sin(t*83),0,p.z);vac.group.rotation.y=yaw;
    const stop=M.clockDead+.45;const led=t<TC?.9:t<stop?1.25:.85+.25*Math.sin((t-stop)*1.7);
    vac.update(t,{spin:d/.032,led,brush:Math.min(t,stop)*13,tilt:.012*busy*Math.sin(t*47),bump:0});
    mouth.set(p.x+Math.sin(yaw)*.158,.020,p.z+Math.cos(yaw)*.158);const m=rest.clone().lerp(mouth,smooth(TC-.02,TC+.22,t));
    // the clock: counts honestly, then loses its supply
    const q=t-M.clockDead,fl=inv(-.32,0,q);const on=q>=0?(q<.12?.5*Math.exp(-q*30):0):fl>0?(hash(Math.floor(t*30+.01)*31+7)<.42+.2*fl?.18:1-.35*fl):1;
    const sec=fl>0?.5:ZERO-t;
    const tug=smooth(M.slurp+.1,M.clockDead-.1,t);room.clockGroup.rotation.z=-.030*tug+.012*Math.exp(-Math.max(0,t-M.slurp-.25)*9)*Math.sin((t-M.slurp)*52)*tug;
    room.update(t,{clock:clockText(sec),clockOn:on,ringLight:0,monitors:0,fans:.35,calendarDay:30,cordPulled:eat,cordMouth:m,cordTail:{x:fwd.x*.125-fwd.z*.03,z:fwd.z*.125+fwd.x*.03},mugs:t<cut2?[{rotY:.87},{rotY:.78},{rotY:.68}]:[{rotY:-.32},{rotY:-.35},{rotY:-.38}]});
    room.chair.visible=t>=cut1&&t<cut2; // otherwise its shadow would fall across the cord
    let post;
    if(t<cut1){const k=inv(start,cut1,t);look(cam,[lerp(1.30,1.265,k),lerp(.935,.93,k),lerp(-.21,-.235,k)],[lerp(.471,.436,k),lerp(.94,.935,k),lerp(-.769,-.794,k)],30);breathe(cam,t,.001,.35,3);post={focus:track(t,[[start,.98],[cut1,.95]]),aperture:1,maxBlur:15,exposure:1.45}}
    else if(t<cut2){const k=ease.io2(inv(cut1-.3,cut2+.3,t));look(cam,[lerp(-.72,-.80,k),.115,lerp(-.16,-.22,k)],[lerp(.16,-.16,k),.105,-.86],30);breathe(cam,t,.0012,.4,5);post={focus:cam.position.distanceTo(vac.group.position)-.1,aperture:1,maxBlur:15,exposure:2.1}}
    else{ // locked. Clock upper left, cord and floor below it, the row of mugs on the desk at right.
      const k=ease.io2(inv(L.s7n1b.start,M.cutToBlack+.4,t));look(cam,[lerp(-.90,-.98,k),1.16,lerp(3.05,2.78,k)],[lerp(-.90,-.98,k),lerp(.665,.70,k),-1.57],31);if(t<L.s7n1b.start)breathe(cam,t,.0008,.3,7);post={focus:lerp(4.55,4.25,k),aperture:.25,maxBlur:7,exposure:1.7}}
    return{scene,camera:cam,post}}}}
