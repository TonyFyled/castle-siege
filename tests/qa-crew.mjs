import { setup } from './qa-lib.mjs';
// The three systems that are easy to fake: crews must restore hit points and close a breach, spikes must wound, slow and splinter, oil must scald and burn.
export default async (api) => {
  const { ev, ff, cam, shot, log } = api; const { ok, done } = await setup(api, 'crew'); await ev(`game.state.startGame()`); await ff(1);
  // crews
  await ev(`const w=game.world.walls; const f=w.filter(q=>q.def.side==='front-left'); window.__a=f[1]; window.__b=game.world.walls.find(q=>q.def.side==='front-right'); game.damage.applyDamage(__a,__a.maxHp*0.5,null,{type:'siege'}); game.damage.applyDamage(__b,__b.maxHp*2,null,{type:'siege'}); window.__c=[game.defense.place('repair',{x:0,z:0}),game.defense.place('repair',{x:0,z:0})]`);
  const r0 = await ev(`return [__a.hp,__b.hp,__b.breached,__c[0].members.length]`); await ff(9); const wk = await ev(`return __c.map(c=>[c.target&&(c.target.id||c.target.kind),c.members.map(m=>[+m.position.x.toFixed(1),+m.position.z.toFixed(1),+m.work.toFixed(1)])])`); log('crews after 9 s', JSON.stringify(wk));
  const p = await ev(`const m=__c.flatMap(c=>c.members).find(m=>m.work>.5)||__c[0].members[0]; return [m.position.x,m.position.y,m.position.z]`); await cam([p[0] * 0.75, p[1] + 3.4, p[2] - 7.5, p[0], p[1] + 1.4, p[2]]); await shot('shots/qa/crew.png');
  await ff(44); const r1 = await ev(`return [__a.hp,__b.hp,__b.breached]`); ok('8b', 'Repair crews restore walls', r1[0] > r0[0] + 100, `${r0[0]} -> ${Math.round(r1[0])} hp`); ok('8c', 'Repair crews close a breach', r0[2] && !r1[2], `hp ${Math.round(r1[1])}`);
  ok('8d', 'Crew upgrade raises masonry', await ev(`const a=game.defense.stat(__c[0],'speed'); game.defense.upgrade(__c[0],'speed'); return game.defense.stat(__c[0],'speed')>a`));
  await ev(`const m=__c[0].members[0]; game.damage.applyDamage(m,999,null,{type:'pierce'}); window.__m=m`); await ff(1); const dead = await ev(`return !__m.alive`); await ff(23); ok('8e', 'A mason can be killed and is replaced', dead && (await ev(`return __m.alive`)));
  await done();
};
