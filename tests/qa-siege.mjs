import { setup } from './qa-lib.mjs';
export default async (api) => {
  const { page, ev, ff, cam, shot, log } = api; const { ok, cnt, spots, place, newGame, done } = await setup(api, 'siege');
  // siege
  await ev(`game.reset(); game.state.startGame(); game.waves.startNextWave()`); await ff(6); await ev(`game.enemies.spawn('ram',{x:1,z:98},{lane:'center'}); game.enemies.spawn('catapult',{x:-30,z:120},{lane:'left'})`); const gh = await ev(`return [game.world.gate.hp, game.world.walls.reduce((a,w)=>a+w.hp,0)]`); await ff(60);
  const gh2 = await ev(`return [game.world.gate.hp, game.world.walls.reduce((a,w)=>a+w.hp,0)]`); ok(17, 'Ram batters the gate, catapult batters walls', gh2[0] < gh[0] && gh2[1] < gh[1], `gate ${gh[0]}→${gh2[0].toFixed(0)}, walls ${gh[1]}→${gh2[1].toFixed(0)}`);
  await shot('shots/qa/siege.png');
  await done();
};
