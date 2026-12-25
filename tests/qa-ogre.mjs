import { setup } from './qa-lib.mjs';
// The boss must use every special move and each must do something to the defence.
export default async (api) => {
  const { ev, ff, night } = api; const { ok, done } = await setup(api, 'ogre'); await ev(`game.state.startGame()`); await ff(0.5); await night?.(1);
  await ev(`window.__t=[[-9,56],[9,56],[0,24],[-14,24]].map(([x,z],i)=>game.defense.place(i%2?'cannon':'archer',{x,z},0)).filter(Boolean); window.__p={}; window.__o=game.enemies.spawn('ogre',{x:0,z:92},{lane:'center'}); __o.hp=__o.maxHp=9000; const pl=__o.play; __o.play=function(c,...a){ __p[c]=(__p[c]||0)+1; return pl.call(this,c,...a); }; window.__s0=__t.reduce((s,q)=>s+q.hp,0); window.__g0=game.world.gate.hp+game.world.walls.reduce((s,w)=>s+w.hp,0);`);
  for (let i = 0; i < 14; i++) { await ff(5); if (i === 7) await ev(`__o.hp=__o.maxHp*0.3`); }
  const r = await ev(`return [JSON.stringify(__p),__s0-__t.reduce((s,q)=>s+Math.max(0,q.hp),0),__g0-game.world.gate.hp-game.world.walls.reduce((s,w)=>s+w.hp,0),__o.alive,__o.rage]`); ok('28a', 'Ogre uses several special moves', Object.keys(JSON.parse(r[0])).length >= 3, r[0]); ok('28b', 'Ogre smashes towers, gate or walls', r[1] + r[2] > 400, `towers ${Math.round(r[1])}, masonry ${Math.round(r[2])}, rage ${r[4]}`);
  await done();
};
