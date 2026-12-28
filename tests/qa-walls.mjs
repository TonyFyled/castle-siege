import { setup } from './qa-lib.mjs';
export default async (api) => {
  const { page, ev, ff, cam, shot, log } = api; const { ok, cnt, spots, place, newGame, done } = await setup(api, 'walls');
  // walls under real attack with no towers and no hero: alone, the Warlord cuts down everybody who comes in
  await newGame(); await ev(`game.hero.reset()`); await ff(1); await ev(`game.waves.startNextWave()`); await ff(7); await ev(`game.enemies.spawnGroup('brute',10,'left',{}); game.enemies.spawnGroup('infantry',12,'left',{})`);
  let dmg = false; for (let i = 0; i < 30 && !dmg; i++) { await ff(5); dmg = await ev(`return game.world.walls.some(w=>w.hp<w.maxHp)||game.world.gate.hp<game.world.gate.maxHp`); } ok(12, 'Enemies damage walls/gate', dmg);
  let br = 0; for (let i = 0; i < 60 && !br; i++) { await ff(5); br = await ev(`return game.world.walls.filter(w=>w.breached).length+(game.world.gate.breached?1:0)`); } ok(13, 'Crack stages then collapse', br > 0 && (await cnt('wall:stage')) >= 1, `stages ${await cnt('wall:stage')}, breaches ${br}`);
  let inside = 0; for (let i = 0; i < 20 && !inside; i++) { await ff(3); inside = await ev(`return game.enemies.getActiveEnemies().filter(e=>game.world.isInsideCastle(e.position.x,e.position.z)&&Math.hypot(e.position.x,e.position.z+13)<38).length`); } ok(14, 'Enemies stream through the breach', inside > 0, `${inside} inside`);
  await shot('shots/qa/breach.png');
  await done();
};
