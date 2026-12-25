import { setup } from './qa-lib.mjs';
// The three systems that are easy to fake: crews must restore hit points and close a breach, spikes must wound, slow and splinter, oil must scald and burn.
export default async (api) => {
  const { ev, ff, cam, shot, log } = api; const { ok, done } = await setup(api, 'spikes'); await ev(`game.state.startGame()`); await ff(1);
  // spikes
  const z = 58; await ev(`window.__s=game.defense.place('spikes',{x:0,z:${z}},0)`); const sp = await ev(`return !!window.__s`); await ff(1.5);
  await ev(`window.__e=[0,1,2].map(i=>game.enemies.spawn('infantry',{x:-1+i,z:${z}+5},{lane:'center'})); window.__h=__e.map(e=>e.hp); window.__min=9`); for (let i = 0; i < 24; i++) { await ff(0.15); await ev(`window.__min=Math.min(window.__min,...__e.filter(e=>e.alive).map(e=>e.ts))`); if (i === 14) { await cam([5, 16.5, z + 9, 0, 13, z]); await shot('shots/qa/spikes.png'); } }
  const s1 = await ev(`return [__e.map((e,i)=>__h[i]-e.hp),__s.uses,__s.def.uses,__min]`); ok('7b', 'Spikes wound and slow attackers', sp && s1[0].some((d) => d > 10) && s1[3] < 0.6, `wounds ${s1[0].map(Math.round)}, slowest x${s1[3].toFixed(2)}, blows left ${s1[1]}/${s1[2]}`);
  for (let i = 0; i < 12 && (await ev(`return __s.alive`)); i++) { await ev(`for(let i=0;i<4;i++) game.enemies.spawn('infantry',{x:-1.5+i,z:${z}+2.2},{lane:'center'})`); await ff(3); } ok('7c', 'Spikes splinter when used up', !(await ev(`return __s.alive`)));
  await done();
};
