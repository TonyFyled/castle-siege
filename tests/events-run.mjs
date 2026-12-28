// Events in a natural run: nothing is forced. Ten days and nights pass from the run seed; the log shows what came by itself, and nothing may stay behind at the end.
//   SEED=7 NIGHTS=10 node tools/run.mjs --own events,world --size 480x270 --quality low --script tests/events-run.mjs
const SEED = +(process.env.SEED || 7), NIGHTS = +(process.env.NIGHTS || 10);
export default async ({ ev, ff, log }) => {
  await ev(`game.state.startGame(); game.events.seed=${SEED}; game.economy.addGold(4000,'test'); for(let i=0;i<4;i++)game.defense.place('archer',{x:-12+i*8,z:18},0); window.__log=[]; const now=()=>game.waves.wave+' '+game.state.phase; game.bus.on('event:started',({event:e})=>__log.push('+'+e.id+' ('+now()+')')); game.bus.on('event:ended',({event:e})=>__log.push('-'+e.id+' ('+now()+') '+(e.survived?'survived':'lost'))); return 1`);
  let most = 0, dc = 0;
  for (let n = 1; n <= NIGHTS; n++) {
    await ff(40); await ev(`game.ui.startNight?game.ui.startNight():game.waves.startNextWave(); return 1`);
    for (let k = 0; k < 40; k++) { await ff(5); const s = await ev(`const E=game.enemies.getActiveEnemies(); for(const u of [...E]) if(u.alive&&(u.age===undefined||u.position.z<70)) game.damage.applyDamage(u,1e6,null,{}); for(const w of [game.world.keep,game.world.gate]) if(w&&w.hp<w.maxHp) game.damage.heal(w,1e5); return {p:game.state.phase,a:game.events.active.length,d:game.events.drawCalls}`); most = Math.max(most, s.a); dc = Math.max(dc, s.d); if (s.p === 'day') break; }
  }
  const r = await ev(`return {log:__log,past:game.events.past.map(p=>p.night+': '+p.name+': '+p.outcome),phase:game.state.phase,wave:game.waves.wave}`); console.log(r.log.join('\n')); console.log(r.past.join('\n'));
  const started = r.log.filter((l) => l[0] === '+').length, ids = new Set(r.log.filter((l) => l[0] === '+').map((l) => l.split(' ')[0])); await ev(`game.reset(); return 1`); await ff(0.1); const mods = await ev(`return [...game.mods.src.keys()].filter(k=>k.startsWith('event')).length+game.events.active.length+game.events.people.list.length`);
  log(`${started >= NIGHTS * 0.5 && ids.size >= 4 && !mods ? 'PASS' : 'FAIL'}  ${NIGHTS} nights, seed ${SEED}: ${started} events, ${ids.size} kinds, at most ${most} at once, ${dc} draw calls, wave ${r.wave}`);
};
