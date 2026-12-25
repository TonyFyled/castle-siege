// Scene 2, the habitat (21 to 46.6). Six shots, one mug, clock in real time.
import * as THREE from 'three';
import {createRoom,clockText,makePlant} from '../kit/room.js';
import {look,breathe,track,lerp,ease,inv} from '../core/util.js';
export default async function create(ctx){const{M,L,start,end}=ctx;const scene=new THREE.Scene();scene.background=new THREE.Color(0x020306);const cam=new THREE.PerspectiveCamera(35,ctx.aspect,.05,60);
  const room=createRoom(ctx,{mugCount:1});scene.add(room.group);const chair0=room.chair.rotation.y;
  // the undergrowth: two plants right in front of the lens, only for the first shot
  const under=new THREE.Group();const p1=makePlant({seed:5,n:20,height:1.05,len:.36,width:.15,spread:.62,color:0x2c6137});p1.position.set(-1.32,0,2.35);const p2=makePlant({seed:12,n:16,height:.95,len:.34,width:.14,spread:.6,color:0x2f6a3c});p2.position.set(-.38,0,2.62);p2.scale.setScalar(.92);under.add(p1,p2);scene.add(under);
  // cut points
  const cCans=L.s2n2.start-.1,cScreens=L.s2n2.start+2.28,cCreep=L.s2n3.start-.3,cClock=M.clockReveal,cMug=L.s2n4.end+.35;
  const mug0={rotY:.60},heart=new THREE.Vector3(.2,.85,0);
  return{update(t){let post={},chairY=chair0;under.visible=t<cCans;
    if(t<cCans){ // through the leaves, then the den opens up
      const k=ease.io2(inv(start-.6,cCans+1.2,t));look(cam,[lerp(-2.05,-.42,k),lerp(1.12,1.24,k),lerp(3.30,3.02,k)],[lerp(-.55,.02,k),lerp(1.10,1.10,k),-1.2],38);breathe(cam,t,.006,.4,3);
      post={focus:track(t,[[start,1.05],[start+1.0,1.1],[start+3.0,4.1,'io3']]),aperture:track(t,[[start,1.1],[start+3,.9]]),maxBlur:17,exposure:1.15}}
    else if(t<cScreens){ // its diet
      const k=inv(cCans,cScreens,t);look(cam,[lerp(-.335,-.385,k),lerp(.872,.864,k),lerp(-.935,-.985,k)],[lerp(-.775,-.80,k),.812,-1.285],29);breathe(cam,t,.0012,.4,5);post={focus:lerp(.56,.50,k),aperture:1,maxBlur:16,exposure:1.6}}
    else if(t<cCreep){ // screenshots of screenshots
      const k=ease.io2(inv(cScreens-.3,cCreep+.2,t));look(cam,[lerp(.10,-.300,k),lerp(1.30,1.085,k),lerp(-.12,-.74,k)],[lerp(-.06,-.345,k),lerp(1.24,1.068,k),-1.24],38);breathe(cam,t,.0015,.4,7);post={focus:lerp(1.15,.52,k),aperture:.5,maxBlur:12,exposure:1.05,bloom:.4}}
    else if(t<cClock){ // very quiet now: creeping up on an empty chair
      const k=ease.io2(inv(cCreep-.4,M.quiet,t));look(cam,[lerp(1.10,.62,k),lerp(.42,.88,k),lerp(3.10,1.84,k)],[lerp(.16,.06,k),lerp(.72,.80,k),-.10],36);breathe(cam,t,lerp(.006,.0014,k),.45,9);
      const w=ease.io2(inv(L.s2c1.start+.25,L.s2c1.end-.1,t));chairY=chair0-.10*w;post={focus:cam.position.distanceTo(heart),aperture:1,maxBlur:16,exposure:1.12}}
    else if(t<cMug){ // the clock
      const k=inv(cClock,cMug,t);look(cam,[lerp(-1.62,-1.66,k),lerp(1.40,1.42,k),lerp(.42,.27,k)],[-1.72,1.50,-1.57],35);breathe(cam,t,.0016,.35,11);post={focus:1.95,aperture:.8,maxBlur:14,exposure:1.05}}
    else{ // the mug, waiting
      const k=inv(cMug,end,t);look(cam,[lerp(.835,.815,k),lerp(.868,.862,k),lerp(-.40,-.42,k)],[lerp(.300,.302,k),.845,-1.03],33);breathe(cam,t,.001,.35,13);post={focus:lerp(.65,.62,k),aperture:1.2,maxBlur:17,exposure:1.15}}
    room.chair.visible=t<cCans||(t>=cCreep&&t<cClock);room.chair.rotation.y=chairY; // out of the lens's way on the close shots
    room.update(t,{clock:clockText(M.clockZero-t),mugCount:1,mugs:[mug0],calendarDay:9});
    return{scene,camera:cam,post}}}}
