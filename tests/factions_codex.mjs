// The codex page: which plates open, the stills, the card, three window sizes, storage, the words over the fight.
import fs from 'fs';
export default async ({ page, ev, log }) => {
  fs.mkdirSync('shots/factions', { recursive: true }); let ok = 0, bad = 0; const check = (n, v, x = '') => { v ? ok++ : bad++; log(`${v ? 'ok  ' : 'FAIL'} ${n} ${x}`); };
  await ev('game.ui.testVisible=true; game.state.startGame(); return 1');
  await ev(`const F=game.factions,E=game.enemies; for(const id of ${process.env.FACS || "['iron','infernal']"}) { const f=F.byId(id); for(const t of [...f.units,f.boss]) { const u=E.spawn(t,{x:Math.random()*40-20,z:120},{lane:'center',level:2,intro:false}); if(u) game.damage.applyDamage(u,1e6,null,{type:'magic'}); } } return 1`);
  check('met units are stored', await ev(`return Object.keys(game.factions.codex.store.met).length`) >= 12); check('kills are counted', await ev(`return Object.values(game.factions.codex.store.kills).reduce((a,b)=>a+b,0)`) >= 10); check('commander counted', await ev(`return Object.keys(game.factions.codex.store.won).length`) >= 1);
  await page.keyboard.press('KeyJ'); check('J opens the page', await ev(`return game.ui.page`) === 'codex');
  const sizes = { iron: [1600, 900], infernal: [1280, 720], orc: [2560, 1080], undead: [1600, 900] };
  for (const id of (process.env.PAGES || 'iron,infernal,orc').split(',')) { const [w, h] = sizes[id]; await page.setViewportSize({ width: w, height: h }); await ev(`game.factions.codex.show('${id}'); for(let i=0;i<30;i++) game.factions.codex.update(0.1,0.1); return 1`); await page.waitForTimeout(400); await page.screenshot({ path: `shots/factions/codex_${id}.png` }); const o = await page.evaluate(() => { const r = document.querySelector('.cdx').getBoundingClientRect(), L = [...document.querySelectorAll('.cdx .pl')], c = document.querySelector('.cdx .card'); return { inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, plates: L.length, pics: L.filter((x) => x.querySelector('img')).length, sealed: L.filter((x) => x.classList.contains('sealed')).length, over: [c.scrollHeight - c.clientHeight, document.querySelector('.cdx .scroll').scrollHeight - document.querySelector('.cdx .scroll').clientHeight] }; }); check(`${id} page`, o.inside && o.pics + o.sealed === o.plates, JSON.stringify(o)); }
  await page.keyboard.press('KeyJ'); check('J closes it', (await ev(`return game.ui.page`)) !== 'codex');
  log(`codex ${ok} ok, ${bad} failed`); if (bad) throw new Error('codex checks failed');
};
