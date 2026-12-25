export default async ({ ev, ff, log }) => {
  await ev(`window.__log=[]; for (const k of ['STATE','WAVE_START','WAVE_END','BOSS_SPAWN']) game.bus.on(game.EV[k],(e)=>window.__log.push([k,JSON.stringify(e.from?e:{wave:e.wave,lanes:e.lanes,boss:e.boss,bonus:e.bonus})])); game.state.startGame()`);
  log(JSON.stringify(await ev(`const o=[];for(let i=1;i<=20;i++){const p=game.waves.preview(i);o.push(i+':'+p.total+'/'+Math.round(p.threat)+' '+p.types.map(t=>t.type+t.count).join(' ')+' | '+p.lanes.map(l=>l.id).join(','))}return o`), null, 1));
  await ev(`game.economy.addGold(9000,'test'); for (const [x,z] of [[14,18],[-14,18],[8,46],[-8,46]]) { const s=game.defense.place('archer',{x,z},0); for(let i=0;i<3;i++){game.defense.upgrade(s,'damage');game.defense.upgrade(s,'rate')} }`);
  for (let i = 0; i < 2; i++) { await ev(`game.waves.startNextWave()`); for (let k = 0; k < 40 && !(await ev(`return game.state.phase==='day'`)); k++) await ff(5); log(JSON.stringify(await ev(`return {phase:game.state.phase,wave:game.waves.wave,gold:game.economy.gold,stats:game.economy.stats,t:game.time|0,alive:game.waves.alive}`))); }
  log(JSON.stringify(await ev(`return window.__log`)));
  await ev(`game.damage.applyDamage(game.world.keep,1e9,null,{})`); await ff(3); log(JSON.stringify(await ev(`return {phase:game.state.phase,ts:game.timeScale}`)));
  await ev(`game.state.restart()`); await ff(1); log(JSON.stringify(await ev(`return {phase:game.state.phase,wave:game.waves.wave,gold:game.economy.gold,stats:game.economy.stats,ts:game.timeScale}`)));
};
