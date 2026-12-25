import { setup } from './qa-lib.mjs';
// Same opening as qa-spells, but records why a manual cast is accepted or refused.
export default async (api) => {
  const { ev, ff, log } = api; const { spots, place, newGame } = await setup(api, 'defspells');
  const { front } = await spots(); await newGame(5000); await ev(`window.casts=[]; game.bus.on('spell:cast',e=>casts.push([e.spell,e.manual,+game.time?.toFixed?.(1)||0]))`); await place('mage', front[0]); await ff(3); await ev(`game.waves.startNextWave()`); await ff(6);
  await ev(`for(const n of ['lightning','frost','meteor']) game.defense.setAuto(n,false)`);
  log('before', JSON.stringify(await ev(`const s=game.defense.structures.find(s=>s.type==='mage'); return {casts,cds:s.mage.cds,busy:!!s.mage.busy,st:game.defense.spellStatus('lightning')}`)));
  await ev(`const s=game.defense.structures.find(s=>s.type==='mage'); window.__sp=[]; for(let i=0;i<8;i++) __sp.push(game.enemies.spawn('infantry',{x:s.position.x+(i%4)*2,z:52+Math.floor(i/4)*2},{lane:'center'}));`);
  const now = await ev(`return game.defense.castSpell('lightning',__sp[0].position.clone(),{manual:true})`); await ff(7.2); const b = await ev(`return __sp.reduce((q,e)=>q+Math.max(0,e.hp),0)`); const later = await ev(`const l=__sp.find(e=>e.alive); return game.defense.castSpell('lightning',l.position.clone(),{manual:true})`); await ff(2); const a = await ev(`return __sp.reduce((q,e)=>q+Math.max(0,e.hp),0)`);
  log('lightning immediately', now, '| after its cooldown', later, 'damage', Math.round(b - a));
};
