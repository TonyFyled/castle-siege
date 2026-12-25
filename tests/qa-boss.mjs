import { setup } from './qa-lib.mjs';
export default async (api) => {
  const { page, ev, ff, cam, shot, log } = api; const { ok, cnt, spots, place, newGame, done } = await setup(api, 'boss');
  // ogre every fifth wave
  await ev(`game.reset(); game.state.startGame()`); const boss = []; for (let w = 1; w <= 10; w++) { await ev(`window.__b=0; if(!window.__bh){window.__bh=1;game.bus.on('boss:spawn',()=>window.__b++);} game.waves.startNextWave()`); let i = 0; while (i++ < 80) { await ff(2); await ev(`for(const e of [...game.enemies.getActiveEnemies()]) game.damage.applyDamage(e,1e7,null,{type:'magic'}); game.world.keep.hp=game.world.keep.maxHp`); if ((await ev(`return game.state.phase`)) !== 'night' && (await ev(`return game.state.phase`)) !== 'dusk') break; } boss.push(await ev(`return window.__b`)); let j = 0; while ((await ev(`return game.state.phase`)) !== 'day' && j++ < 20) await ff(2); }
  ok(18, 'Ogre appears on waves 5 and 10 only', boss[4] >= 1 && boss[9] >= 1 && boss.filter((b, i) => i !== 4 && i !== 9).every((b) => b === 0), 'bosses per wave ' + boss.join(','));
  await done();
};
