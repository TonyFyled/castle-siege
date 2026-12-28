// Shared helpers for the integration QA parts (the 25 scenarios from the directive).
export async function setup({ page, ev, log }, part) {
  // tests of walls, ladders, mages, spells … run without a hero, who would hunt down whoever they watch
  const bare = ['walls', 'crew', 'spikes', 'oil', 'spells', 'siege', 'magic', 'ladders', 'ogre', 'defspells'].includes(part);
  const R = [], errs = [];
  const ok = (n, name, pass, detail = '') => { R.push({ n, pass: !!pass }); log(`${pass ? 'PASS' : 'FAIL'} ${String(n).padStart(2)} ${name}${detail ? ' — ' + detail : ''}`); };
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await ev(`window.__log={}; for (const k in game.EV) game.bus.on(game.EV[k],(d)=>{ const n=game.EV[k]; (window.__log[n]=window.__log[n]||[]).push(d&&d.to||1); });`);
  const cnt = (n) => ev(`return (window.__log['${n}']||[]).length`);
  const spots = async () => { const a = await ev(`const o=[];for(let r=8;r<90;r+=3)for(let a=0;a<360;a+=9){const x=Math.sin(a*Math.PI/180)*r,z=Math.cos(a*Math.PI/180)*r;if(z>-20&&!o.some(p=>Math.hypot(p[0]-x,p[1]-z)<10)&&game.defense.canPlace('cannon',x,z).ok)o.push([x,z,game.world.isInsideCastle(x,z)]);}return o`);
    return { front: a.filter((s) => s[2]).sort((p, q) => q[1] - p[1]), outs: a.filter((s) => !s[2]).sort((p, q) => Math.abs(p[0]) + Math.abs(p[1] - 55) - Math.abs(q[0]) - Math.abs(q[1] - 55)) }; };
  const place = (type, s) => ev(`return !!game.defense.place('${type}',{x:${s[0]},z:${s[1]}},0)`);
  const newGame = (gold = 0) => ev(`game.reset(); game.state.startGame(); ${bare ? 'game.hero.reset();' : ''} ${gold ? `game.economy.addGold(${gold},'test');` : ''}`);
  const done = () => { ok(24, `No console errors (part ${part})`, !errs.length, errs.slice(0, 3).join(' | ')); const f = R.filter((r) => !r.pass); log(`part ${part}: ${R.length - f.length}/${R.length} passed${f.length ? '; FAILED ' + f.map((r) => r.n).join(',') : ''}`); };
  return { ok, cnt, spots, place, newGame, done };
}
