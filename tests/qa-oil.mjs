import { setup } from './qa-lib.mjs';
// The three systems that are easy to fake: crews must restore hit points and close a breach, spikes must wound, slow and splinter, oil must scald and burn.
export default async (api) => {
  const { ev, ff, cam, shot, log } = api; const { ok, done } = await setup(api, 'oil'); await ev(`game.state.startGame()`); await ff(1);
  // oil
  ok('16b', 'Oil refuses without the upgrade', !(await ev(`return game.defense.pourOil()`))); await ev(`game.economy.addGold(2000,'test'); game.defense.setCastleUpgrade('oil',1); window.__e=[-2,-1,0,1,2].map(x=>game.enemies.spawn('infantry',{x,z:42.4},{lane:'center'})); window.__h=__e.map(e=>e.hp)`); await ff(1);
  const poured = await ev(`return game.defense.pourOil()`); await ff(1.2); await cam([9, 17, 55, 0, 18, 39]); await shot('shots/qa/oil1.png'); await ff(1.0); await cam([9, 15, 55, 0, 16, 39]); await shot('shots/qa/oil2.png'); await ff(3); await shot('shots/qa/oil3.png'); await ff(3);
  const o = await ev(`return [__e.map((e,i)=>Math.round(__h[i]-Math.max(0,e.hp))),__e.filter(e=>!e.alive).length,game.defense.oilStatus()]`); ok('16c', 'Oil scalds and burns attackers at the gate', poured && o[0].every((d) => d > 20), `wounds ${o[0]}, dead ${o[1]}, cooldown ${o[2].remaining.toFixed(1)}`);
  await done();
};
