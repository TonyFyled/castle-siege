// Awkward moments: pause, pages, dawn, defeat of the castle and reset while the player is inside the hero; masonry and camera; the hero on his own.
// node tools/run.mjs --own heroes --script tests/heroes-edge.mjs   (PART=a|b|c, default a and b)
import { HELP, report } from './heroes-lib.mjs';
export default async ({ ev, log }) => {
  const T = report(log), part = process.env.PART || 'ab'; await ev(HELP); let r;
  if (part.includes('a')) {
    r = await ev(`GO('warlord');const o={};o.ctl=game.hero.controlling;o.mode=game.cameraCtl.mode;o.input=game.input.mode;KEY('KeyG');RUN(1.5);o.left=!game.hero.controlling;o.back=game.cameraCtl.mode;o.in2=game.input.mode;o.again=game.hero.takeControl();RUN(1);return o`);
    T.ok('Control is taken and given back, camera and keys follow', r.ctl && r.mode === 'rig' && r.input === 'hero' && r.left && r.back !== 'rig' && r.in2 === 'strategic' && r.again, r);
    r = await ev(`const H=HERO();CTL().key('KeyW',true,{});RUN(0.4);game.state.pause?game.state.pause():game.setPaused?.(true);const p=H.pos.clone();const was=!!game.paused;for(let i=0;i<30;i++){game.debug.frame?0:0;game.simulate(0)}const moved=H.pos.distanceTo(p);game.state.resume?game.state.resume():game.setPaused?.(false);RUN(0.3);CTL().key('KeyW',false,{});return {paused:was,moved:R(moved,3),on:game.hero.controlling,after:R(H.pos.distanceTo(p)),keys:Object.keys(game.state).join(' ').slice(0,200)}`);
    T.ok('Pause freezes the hero and control goes on afterwards', r.paused && r.moved === 0 && r.on, r);
    r = await ev(`const o={};game.ui.openPage('heroes');RUN(0.5);o.page=game.ui.page;o.ctl=game.hero.controlling;o.staged=game.hero.page?.staged;game.ui.closePage?.();game.ui.back?.();RUN(0.6);o.after=game.ui.page;if(game.paused)game.setPaused?.(false);o.can=game.hero.controlling||game.hero.takeControl();RUN(0.5);o.mode=game.cameraCtl.mode;return o`);
    T.ok('A page opened in hero mode and closed again leaves a hero one can control', r.page === 'heroes' && !r.staged && !r.after && r.can && r.mode === 'rig', r);
    r = await ev(`const o={};CL();NIGHT(1);RUN(1);o.phase=game.state.phase;o.on=game.hero.controlling||game.hero.takeControl();RUN(1);game.state.set('dawn');RUN(6);o.after=game.state.phase;o.still=game.hero.controlling;o.alive=HERO().e.alive;return o`);
    T.ok('The night ends while the hero is controlled', r.phase === 'night' && r.after !== 'night' && r.alive, r);
    r = await ev(`const o={};if(!game.hero.controlling)game.hero.takeControl();RUN(0.5);NIGHT(1);RUN(0.5);game.damage.applyDamage(game.world.keep,1e8,null,{type:'siege'});RUN(3);o.phase=game.state.phase;o.ctl=game.hero.controlling;o.mode=game.cameraCtl.mode;o.input=game.input.mode;return o`);
    T.ok('The castle falls while the hero is controlled: control ends', r.phase === 'gameover' && !r.ctl && r.mode !== 'rig' && r.input === 'strategic', r);
    r = await ev(`const o={};for(let k=0;k<2;k++){GO(k?'paladin':'archmage');NIGHT(2);RUN(1);FO(8,6);CAST('e',HERO().pos.clone());RUN(0.5);CAST('f',HERO().pos.clone());RUN(0.7);game.reset();RUN(0.2)}o.active=game.hero.active;o.ctl=game.hero.controlling;o.wards=game.hero.wards.length;o.auras=game.auras.list.filter(a=>/hero/.test(a.id)).length;o.def=game.defenders.list?game.defenders.list.filter(e=>e.kind==='hero').length:0;o.mods=game.mods.has?.('hero:down')||false;o.mode=game.cameraCtl.mode;return o`);
    T.ok('Reset twice in mid-fight leaves nothing behind', !r.active && !r.ctl && r.wards === 0 && r.auras === 0 && r.def === 0 && r.mode !== 'rig', r);
  }
  if (part.includes('b')) {
    // ------------------------------------------------------------ walls and camera: run along the ward for a while and look at every step
    r = await ev(`GO('ranger');CL();const H=HERO(),C=CTL(),P=game.paths,cam=game.camera.position;let inside=0,camIn=0,n=0,far=0;const spots=[[0,10],[14,4],[-14,2],[20,22],[-20,24],[8,-24],[0,26],[0,34]];let worst='';for(const [x,z] of spots){PUT(x,z,0);for(let k=0;k<4;k++){C.yaw=k*1.571+0.4;C.key('KeyW',true,{});RUN(1.1,()=>{n++;if(P.insideSolid(H.pos.x,H.pos.z,0.02)&&H.pos.y<14)inside++;const y=game.world.heightAt(cam.x,cam.z);if(cam.y<y+0.1||C.stone(cam.x,cam.y,cam.z,0.02)){camIn++;worst=[x,z,k,R(cam.x),R(cam.y),R(cam.z)].join(' ')}});C.key('KeyW',false,{});}}return {steps:n,inside,camIn,worst}`);
    T.ok('Running into walls everywhere: neither hero nor camera ends up inside stone', r.inside < r.steps * 0.005 && r.camIn < r.steps * 0.01, r);
    // ------------------------------------------------------------ on their own
    for (const id of ['warlord', 'archmage', 'ranger', 'paladin']) {
      r = await ev(`GO('${id}',false);CL();const H=HERO();NIGHT(1);RUN(0.3);for(const e of [...game.enemies.queryRadius(0,0,400,[])])game.damage.applyDamage(e,1e7,null,{});H.stat.kills=0;HITS.clear();const used={};game.bus.on('hero:ability-used',({ability})=>used[ability]=(used[ability]||0)+1);const p=H.pos.clone();const a=[];for(let i=0;i<7;i++)a.push(game.enemies.spawn('infantry',{x:-4+i*1.4,y:12,z:41}));game.damage.applyDamage(game.world.gate,1e7,null,{type:'siege'});let t=0,first=0;RUN(24,()=>{t+=1/60;if(!first&&HITS.size)first=t});return {kills:a.filter(e=>!e.alive).length,mine:H.stat.kills,first:R(first),used,hp:R(H.e.hp/H.e.maxHp,2),pos:[R(H.pos.x),R(H.pos.y),R(H.pos.z)]}`);
      T.ok(`${id} on their own meets seven infantry at a broken gate`, r.mine >= 3 && Object.keys(r.used).length >= 1, r);
    }
    r = await ev(`GO('paladin',false);CL();const H=HERO();const ok=game.hero.orderTo(14,16);let t=0,at=0;RUN(9,()=>{t+=1/60;if(!at&&Math.hypot(H.pos.x-14,H.pos.z-16)<1.6)at=t});return {ok,at:R(at),pos:[R(H.pos.x),R(H.pos.z)]}`); T.ok('Sent to a place by the commander', r.at > 0, r);
  }
  if (part.includes('c')) {
    // enemies hack at the front wall, far from the post: a hero left free goes there, one who was ordered to hold does not
    for (const id of ['warlord', 'archmage', 'ranger', 'paladin']) for (const hold of [true, false]) {
      r = await ev(`GO('${id}',false);CL();NIGHT(1);const H=HERO();for(const e of [...game.enemies.queryRadius(0,0,400,[])])if(e.position.z>70)e.hp=0.1;
        const p0=${/warlord|paladin/.test(id)} ? [6,12] : [14,33];const y=${/warlord|paladin/.test(id)}?12:21;if(${hold})game.hero.orderTo(p0[0],p0[1],y);RUN(1);if(${hold})for(let i=0;i<50&&Math.hypot(H.pos.x-p0[0],H.pos.z-p0[1])>1.6;i++)RUN(0.5);const a=[];for(let i=0;i<4;i++)a.push(game.enemies.spawn('infantry',{x:-27+i*1.3,y:12,z:36}));
        const q=${hold}?{x:p0[0],z:p0[1]}:H.pos.clone();let far=0,t=0,done=0;RUN(${hold}?30:75,()=>{t+=1/60;far=Math.max(far,Math.hypot(H.pos.x-q.x,H.pos.z-q.z));if(!done&&a.every(e=>!e.alive))done=t});return {far:R(far),left:a.filter(e=>e.alive).length,done:R(done),ordered:game.hero.ai.ordered,hp:R(H.e.hp/H.e.maxHp,2)}`);
      if (hold) T.ok(`${id} ordered to hold stays at the post`, r.far < 3 && r.ordered, r); else T.ok(`${id} left free goes for those at the wall`, r.left === 0, r);
    }
  }
  T.end();
};
