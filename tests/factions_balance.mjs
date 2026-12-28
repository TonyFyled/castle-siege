// What marches each night: counts, the hit points that really stand on the field (level and the nightly bonus included) and the strength of the book
// (base hit points x damage per second, before level and bonus) next to the same number for the first twenty nights before the armies; both games raise the level alike.
// Run: node tools/run.mjs --own enemies,factions --script tests/factions_balance.mjs
const OLD = [12, 15, 25, 68, 279, 90, 92, 93, 137, 426, 272, 308, 340, 349, 871, 404, 419, 454, 485, 1015];
export default async ({ ev, ff, log }) => {
  await ev(`const W = game.waves, base = window.BASE = {}; game.state.startGame();
    for (let n = 1; n <= 30; n++) for (const g of W.composition(n).groups) if (!base[g.type]) { game.enemies.need(g.type); const u = game.enemies.spawn(g.type, { x: 0, z: 120 }, { lane: 'center', level: 0 }); base[g.type] = [u.def.hp, u.boss]; }
    return 1`);
  // the nightly bonus is set when dusk is over: let every night begin before reading it
  const r = []; for (let n = 1; n <= 30; n++) { await ev(`game.state.restart(); game.state.startGame(); game.waves.wave = ${n - 1}; game.waves.startNextWave(); return 1`); await ff(5.5); r.push(await ev(`const w = game.waves.composition(${n}), t = {}, men = game.mods.mul('enemy.hp'), lead = (1 + men) / 2, lv = 1 + 0.085 * w.level; let hp = 0, chief = 0;
      for (const g of w.groups) { t[g.type] = (t[g.type] || 0) + g.count; const o = g.opts || {}, q = g.count * BASE[g.type][0] * (o.hp || 1) * (1 + 0.12 * (o.rank || 0)) * lv; if (BASE[g.type][1]) chief += q * lead; else hp += q * men; }
      return [${n}, w.faction + (w.ally ? '+' + w.ally : ''), w.plan, w.total, Math.round(hp / 1000), Math.round(chief / 1000), Math.round(w.might / 1000), Object.entries(t).map(([k, c]) => c + ' ' + k).join(', ')];`)); }
  let bad = 0; for (const l of r) { const o = OLD[l[0] - 1], q = o ? l[6] / o : 0, lim = l[0] <= 5 ? 0.16 : l[0] <= 9 ? 0.6 : 0.26, ok = !o || (q > 1 - lim && q < 1 + lim); if (!ok) bad++; log(`n${l[0]} ${l[1]} ${l[2]} | ${l[3]} units | hp ${l[4]}k${l[5] ? ` + commanders ${l[5]}k` : ''} | book ${l[6]}k${o ? ` (${Math.round(q * 100)} % of before)` : ''} | ${l[7]}${ok ? '' : ' <-- outside the limits'}`); }
  log(`${bad} nights outside the limits`);
  // the table is arithmetic: hold it against a commander who really marches
  await ev('game.state.restart(); game.state.startGame(); game.world.gate.hp=game.world.gate.maxHp=1e6; game.waves.wave=19; game.waves.startNextWave(); return 1'); let live = 0; for (let i = 0; i < 9 && !live; i++) { await ff(5); live = await ev('const b=game.enemies.list.find((e)=>e.boss); return b?b.maxHp:0'); }
  const told = r[19][5]; log(`${Math.abs(live / 1000 - told) <= 1 ? 'ok  ' : 'FAIL'} the Overlord of night 20 has ${live} hit points, the table says ${told}k`);
};
