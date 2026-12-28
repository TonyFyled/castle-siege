// Real armies, real evil days, real lords: five nights with the systems of the others, watched only through the ledger and the finds.
export default async ({ ev, ff, log, shot }) => {
  let bad = 0; const ok = (name, pass, info = '') => { if (!pass) bad++; log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  — ' + info : ''}`); };
  await ev(`localStorage.removeItem('cs_kingdom'); game.progress.memory.reset(); game.ui.testVisible=true; window.P=game.progress; window.K=P.kingdom; game.state.startGame(); game.events.trigger||0;
    window.until=(f,max)=>{ const t=game.time+max; while(!f()&&game.time<t) game.simulate(1/20); return f(); }; window.cull=()=>{ for(const e of [...game.enemies.list]) if(e.alive&&!e.boss) game.damage.applyDamage(e,1e7,game.hero.active,{type:'slash',cls:'physical',team:'defender'}); };`); await ff(1);
  const seen = [];
  for (let n = 1; n <= 5; n++) {
    const evil = { 2: 'rain', 3: 'storm', 4: 'blizzard', 5: 'bloodmoon' }[n];
    const r = await ev(`const before=Object.assign({},P.memory.data.earned); ${evil ? `var t=game.events.trigger('${evil}',{force:true});` : 'var t=null;'} game.world.keep.hp=game.world.keep.maxHp; game.waves.startNextWave(); until(()=>game.state.phase==='night',30); const met=Object.keys(P.memory.data.factions); let boss=null, bk=0; const stop=game.time+230; while(game.state.phase==='night'&&game.time<stop){ for(let i=0;i<40;i++) game.simulate(1/20); cull(); const b=game.enemies.list.find(e=>e.boss&&e.alive); if(b){ boss=b.name||b.def?.name||b.type; game.damage.applyDamage(b,1e8,game.hero.active,{type:'slash',cls:'physical',team:'defender'}); bk++; } } const e=P.memory.data.earned, d={}; for(const k in e) if(e[k]!==before[k]) d[k]=e[k]-before[k]; return {n:game.waves.wave,phase:game.state.phase,t,met,boss,bk,d,relics:Object.keys(P.memory.data.relics),items:P.memory.data.items.length}`);
    seen.push(r); log('      ' + JSON.stringify(r));
  }
  const last = seen[4], L = await ev(`return K.run.lines.map(l=>l.join?l.join(' '):JSON.stringify(l)).slice(-14)`);
  ok('armies are met by name', last.met.length >= 1, last.met.join(' ')); ok('a mild day pays nothing, hard ones do', !seen[1].d.events && seen[2].d.events > 0 && seen[3].d.events > 0 && seen[4].d.events > seen[2].d.events, seen.map((s) => s.d.events || 0).join(' '));
  ok('the blizzard leaves the Frozen Soul', seen[3].relics.includes('frozenSoul')); ok('the lord of the fifth night pays and leaves his relic', !!last.boss && last.d.bosses > 20 && last.relics.length >= 2, `${last.boss}: ${last.d.bosses} renown; ${last.relics.join(' ')}`); ok('his spoils hold a piece of equipment', last.items > seen[3].items, `${seen[3].items} → ${last.items}`);
  log('      ledger: ' + L.join(' | ')); await ff(1); await shot('shots/progress/bossdawn.png');
  await ev(`game.damage.applyDamage(game.world.keep,1e9,null,{type:'siege'})`); await ff(15); const sum = await ev(`return [K.last?.renown ?? null, document.querySelector('.progress-recap')?.innerText.replace(/\\s+/g,' ').slice(0,400)]`); await shot('shots/progress/over.png'); ok('the last page tells it', !!sum[1], sum.join(' '));
  await ev(`game.reset(); game.reset()`); const c = await ev(`return [[...game.mods.src.keys()].join(','),game.auras.list.length,document.querySelectorAll('.progress-cards:not(.inpage) .pg-card').length]`); ok('nothing stays after two resets', !c[0] && !c[1] && !c[2], c.join(' '));
  log(bad ? `${bad} FAILED` : 'ALL PASSED');
};
