import { setup } from './qa-lib.mjs';
export default async (api) => {
  const { page, ev, ff, cam, shot, log } = api; const { ok, cnt, spots, place, newGame, done } = await setup(api, 'perf');
  // large battle CPU cost
  const { front } = await spots(); await newGame(9999); for (const s of front.slice(0, 5)) await place('archer', s); await ev(`game.waves.startNextWave()`); await ff(6); await ev(`for(const [t,n,l] of [['infantry',40,'center'],['infantry',30,'left'],['archer',20,'right'],['mage',6,'center'],['brute',8,'right']]) game.enemies.spawnGroup(t,n,l,{})`); await ff(20);
  const perf = await ev(`const t={};for(const m of game.managers){}const names=['world','fx','audio','damage','projectiles','defense','enemies','state','economy','waves','build','ui','cameraCtl'];for(const n of names){const m=game[n];if(!m)continue;let a=0;const t0=performance.now();for(let i=0;i<120;i++){if(m.fixedUpdate)m.fixedUpdate(1/60);}a=(performance.now()-t0)/120;const t1=performance.now();for(let i=0;i<60;i++){if(m.update)m.update(1/60,1/60);}t[n]=+(a+(performance.now()-t1)/60).toFixed(2);}t.enemiesAlive=game.enemies.getActiveEnemies().length;return t`);
  const tot = Object.entries(perf).filter(([k]) => k !== 'enemiesAlive').reduce((a, [, v]) => a + v, 0); ok(25, 'CPU frame cost in a large battle < 10 ms', tot < 10, `${tot.toFixed(2)} ms total ${JSON.stringify(perf)}`); await shot('shots/qa/battle.png');
  await done();
};
