// flank squads keep marching speed, reach the wall, and ladders never stand on a fire, obstacle or tower
export default async ({ ev, ff, log }) => {
  await ev(`game.state.startGame()`); await ff(1); await ev(`window.__sq=['left','right','center'].map((l)=>game.enemies.spawnSquad?game.enemies.spawnSquad('infantry',8,l):null)`);
  if (!(await ev(`return !!window.__sq[0]`))) { await ev(`for(const l of ['left','right','center']) game.enemies.spawnGroup ? game.enemies.spawnGroup('infantry',8,l) : 0`); }
  log('active', await ev(`return game.enemies.getActiveEnemies().length`));
  for (let i = 0; i < 7; i++) { await ff(8); log((i + 1) * 8 + 's', await ev(`return JSON.stringify(game.enemies.brains.squads.map((q)=>[q.lane,q.phase,q.size,+q.v.toFixed(2),+(q.lag||0).toFixed(1)]))`), await ev(`return JSON.stringify(game.enemies.ladders.list.map((L)=>[L.state,L.seg,+L.wallX.toFixed(1),game.world.fires.some((f)=>Math.hypot(f.position.x-L.base.x,f.position.z-L.base.z)<1.4)]))`)); }
};
