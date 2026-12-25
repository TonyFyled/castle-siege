import { setup } from './qa-lib.mjs';
// Dark mages: fireballs must hurt masonry, wards must absorb damage, skeletons must rise from the ground.
export default async (api) => {
  const { ev, ff, night } = api; const { ok, done } = await setup(api, 'magic'); await ev(`game.state.startGame()`); await ff(0.5); await night?.(1);
  await ev(`window.__fb=0; const f=game.projectiles.fire; game.projectiles.fire=function(o){ if(o.type==='fireball') __fb++; return f.call(this,o); }; window.__sk=0; window.__cast={}; window.__m=[0,1,2].map(i=>game.enemies.spawn('mage',{x:-6+i*6,z:78},{lane:'center'})); window.__i=[0,1,2,3,4,5].map(i=>game.enemies.spawn('infantry',{x:-7+i*2.6,z:75},{lane:'center'})); window.__hp0=game.world.walls.reduce((s,w)=>s+w.hp,0)+game.world.gate.hp; window.__sh=null;`);
  for (let i = 0; i < 34; i++) { await ff(1); await ev(`__sk=Math.max(__sk,game.enemies.list.filter(e=>e.type==='skeleton').length); if(!__sh){ const e=game.enemies.list.find(q=>q.shield>20&&q.type==='infantry'); if(e){ const h=e.hp,s=e.shield; game.damage.applyDamage(e,18,null,{type:'magic'}); __sh=[h-e.hp,s-e.shield]; } }`); }
  const r = await ev(`return [__fb,__sk,__sh,__hp0-game.world.walls.reduce((s,w)=>s+w.hp,0)-game.world.gate.hp]`);
  ok('26a', 'Dark mages hurl fireballs that damage masonry', r[0] > 1 && r[3] > 30, `${r[0]} fireballs, ${Math.round(r[3])} damage`); ok('26b', 'Skeletons are summoned', r[1] >= 3, `${r[1]} risen`); ok('26c', 'Mage wards absorb damage', r[2] && r[2][0] < 0.01 && r[2][1] > 10, `health lost ${r[2]?.[0]}, ward lost ${r[2]?.[1]?.toFixed?.(0)}`);
  await done();
};
