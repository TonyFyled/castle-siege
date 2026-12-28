import { setup } from './qa-lib.mjs';
export default async (api) => {
  const { page, ev, ff, cam, shot, log } = api; const { ok, cnt, spots, place, newGame, done } = await setup(api, 'spells');
  // spells
  const { front } = await spots(); await newGame(5000); await place('mage', front[0]); await ff(3);
  await ev(`game.waves.startNextWave()`); await ff(6); await ev(`game.defense.setAuto('lightning',false);game.defense.setAuto('frost',false);game.defense.setAuto('meteor',false)`);
  const spell = await ev(`const out={};const s=game.defense.structures.find(s=>s.type==='mage');const a=[];for(let i=0;i<8;i++){const e=game.enemies.spawn('infantry',{x:s.position.x+(i%4)*2,z:52+Math.floor(i/4)*2},{lane:'center'});a.push(e);} window.__sp=a; return s.position.z`);
  const res = {}; for (const n of ['lightning', 'frost', 'meteor']) { const b = await ev(`return window.__sp.reduce((q,e)=>q+e.hp,0)`); const cast = await ev(`const l=window.__sp.find(e=>e.alive)||window.__sp[0];return game.defense.castSpell('${n}',l.position.clone(),{manual:true})`); await ff(4.5); const a = await ev(`return window.__sp.reduce((q,e)=>q+e.hp,0)`); const st = await ev(`return game.defense.spellStatus('${n}')`); res[n] = [cast, Math.round(b - a), +st.remaining.toFixed(1)]; if (n !== 'meteor') await ev(`const s=game.defense.structures.find(s=>s.type==='mage'); for(const e of window.__sp) if(e.alive) game.damage.applyDamage(e,1e6,null,{type:'blunt'}); window.__sp=[]; for(let i=0;i<8;i++) window.__sp.push(game.enemies.spawn('infantry',{x:s.position.x+(i%4)*2,z:52+Math.floor(i/4)*2},{lane:'center'}));`); /* fresh men for every spell */ }
  ok(16, 'All mage spells work', Object.values(res).every((r) => r[0] && r[1] > 0), JSON.stringify(res));
  await done();
};
