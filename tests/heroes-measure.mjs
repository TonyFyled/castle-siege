// Numbers: draw calls and triangles of a hero, cost per step, damage per second, and what a hero is worth in the first nights.
// node tools/run.mjs --own heroes --script tests/heroes-measure.mjs   (PART=cost|night, NIGHTS=1,3, IDS=…)
import { HELP } from './heroes-lib.mjs';
export default async ({ ev, log }) => {
  await ev(HELP); const part = process.env.PART || 'cost', ids = (process.env.IDS || 'warlord,archmage,ranger,paladin').split(',');
  for (const id of ids) {
    if (part === 'cost') log(id + ' ' + JSON.stringify(await ev(`GO('${id}');CL();PUT(0,14);const H=HERO(),o={};
      // drawn meshes belong to the heroes when the calls drop as heroes' things are hidden; the shadow map is drawn anew only now and then
      const info=game.renderer.info,A=()=>{info.reset();const k=info.autoReset;info.autoReset=false;game.debug.frame();info.autoReset=k;return [info.render.calls,info.render.triangles]};
      let body=null;game.scene.traverse(q=>{if(q.isMesh&&q.name==='hero-${id}')body=q});A();const x=A();body.visible=false;const y=A();body.visible=true;o.body=[x[0]-y[0],x[1]-y[1]];
      const foes=FO(14,7),own=()=>{const l=[];game.scene.traverse(q=>{if(q.isMesh&&q.visible&&q!==body&&/hero/i.test((q.name||'')+(q.material?.name||''))&&(q.count===undefined||q.count>0)&&(q.geometry.instanceCount===undefined||q.geometry.instanceCount>0))l.push(q)});return l.length};
      let t1=0,n=0,m=0;const f=game.hero.fixedUpdate,u=game.hero.update;game.hero.fixedUpdate=function(h){const s=performance.now();f.call(this,h);const d=performance.now()-s;t1+=d;m=Math.max(m,d);n++};let t2=0,k=0,peak=0;game.hero.update=function(...q){const s=performance.now();u.apply(this,q);t2+=performance.now()-s;k++};
      for(const s of ['q','e','r','f'])  {CAST(s,H.pos.clone(),foes.find(e=>e.alive)||null);RUN(1.5,()=>{peak=Math.max(peak,own())})}game.hero.fixedUpdate=f;game.hero.update=u;o.effectMeshes=peak;o.stepMs=R(t1/n,3);o.worst=R(m,2);o.frameMs=R(t2/k,3);return o`)));
    else for (const n of (process.env.NIGHTS || '1,3').split(',')) log(`${id} night ${n} ` + JSON.stringify(await ev(`GO('${id}',false);const H=HERO();if(${+n}>1){H.gainXp(${process.env.XP || 170}*(${n}-1));}NIGHT(${n},true);const g0=game.economy.gold;H.stat.kills=0;HITS.clear();let t=0,low=1;const gate=game.world.gate,keep=game.world.keep;while(game.state.phase==='night'&&t<170){RUN(2);t+=2;low=Math.min(low,H.down?0:H.e.hp/H.e.maxHp)}let sum=0;for(const h of HITS.values())sum+=h.sum;return {lvl:H.level,secs:t,phase:game.state.phase,left:game.enemies.count??game.enemies.queryRadius(0,0,400,[]).length,kills:H.stat.kills,dealt:R(sum,0),dps:R(sum/t),low:R(low,2),downs:H.stat.downs,gate:R(gate.hp/gate.maxHp,2),keep:R(keep.hp/keep.maxHp,2)}`)));
  }
};
