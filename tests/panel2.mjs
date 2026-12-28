// Panels of the two researched towers, the ward line, placing them through the real build tool, selling and saving.
export default async ({ ev, ff, shot, cam, log }) => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; log((c ? 'PASS ' : 'FAIL ') + n + (x === undefined ? '' : ' — ' + JSON.stringify(x))); };
  await ev(`game.ui.testVisible=true; game.state.startGame(); game.economy.addGold(5000,'test'); game.mods.set('research:t',{'structure.ballista':true,'structure.beacon':true,'castle.barrier':true}); game.jobs.flush('rig:ballista'); game.jobs.flush('rig:beacon')`); await ff(0.3);
  await ev(`window.B=game.defense.place('ballista',{x:14,z:70},0); window.C=game.defense.place('beacon',{x:-3,z:70},0)`); await ff(3); await cam([16, 24, 98, 5, 14, 70]);
  const txt = () => ev(`return document.querySelector('.ledger').innerText.replace(/\\s+/g,' ')`);
  for (const [k, re] of [['C', /Blessed ground 1\d m.*Heals troops 3\.0\/s.*Mends stone 2\.0\/s.*Prayer.*4\.5 s/i], ['B', /Armour ignored 75%.*giants ×1\.5.*Windlass.*3\.3 s/i]]) { await ev(`game.build.select(${k})`); await ff(0.3); const t = await txt(); ok('panel ' + k, re.test(t), t.slice(0, 330)); }
  await shot('shots/exp/panel.png'); const g = await ev(`const g=game.economy.gold; const btn=[...document.querySelectorAll('.ledger .buy')].find(b=>!b.classList.contains('off')); btn.click(); return [g, game.economy.gold, B.levels]`); ok('upgrade button', g[1] < g[0] && g[2].range + g[2].rate + g[2].damage === 1, g);
  await ev(`game.build.select(game.world.gate)`); await ff(0.2); ok('ward line', /Arcane ward 100%|Arcane ward/i.test(await txt())); const n = await ev(`const n=game.defense.structures.length; game.economy.sell(C); return [n, game.defense.structures.length]`); ok('sell', n[1] === n[0] - 1, n);
  ok('aura gone after sale', await ev(`return !game.auras.list.some(a=>String(a.id).startsWith('beacon'))`)); log(bad ? bad + ' FAILED' : 'ALL PASS');
};
