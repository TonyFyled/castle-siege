// Opens every page of the expansion as a player would and photographs it. SIZE from --size. PAGES=title,barracks,realm,armoury,codex,heroes,pause
export default async ({ page, ev, ff, shot, log }) => {
  await ev(`game.ui.testVisible=true`); await page.waitForTimeout(300); const tag = process.env.TAG || ''; const L = (process.env.PAGES || 'title,barracks,realm,armoury,pause').split(',');
  await ev(`game.progress.grant({renown:400},'test'); for (const r of ['dragonHeart','kingsCrown','frozenSoul']) game.progress.relics.give(r,'test'); for(let i=0;i<6;i++) game.progress.grant({item:true},'test')`).catch((e) => log('grant', e.message.slice(0, 120)));
  for (const p of L) { if (p === 'title') { await ev(`game.debug.frame()`); await page.waitForTimeout(500); await shot(`shots/exp/pg_title${tag}.png`); continue; } if (await ev(`return !game.state.playing`)) { await ev(`game.ui.menus.close(); game.state.startGame(); game.economy.addGold(3000,'t')`); await ff(0.5); }
    const r = await ev(`game.ui.menus.close(); game.ui.menus.open('${p}'); return game.ui.menus.active`); await page.waitForTimeout(500); if (r !== p) log('FAIL page ' + p + ' did not open: ' + r); else log('PASS page ' + p); await shot(`shots/exp/pg_${p}${tag}.png`); await ev(`game.ui.menus.close()`); }
};
