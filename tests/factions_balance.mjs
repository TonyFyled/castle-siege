// what marches each night: counts, summed hit points and strength (hp x damage per second), over many seeds. Run: node tools/run.mjs --own enemies,factions --script tests/factions_balance.mjs
export default async ({ ev, log }) => {
  const r = await ev(`const W = game.waves, out = []; const B = game.factions; for (let n = 1; n <= 30; n++) { const w = W.composition(n), t = {}; let hp = 0; for (const g of w.groups) { t[g.type] = (t[g.type] || 0) + g.count; hp += g.count * game.config?.ENEMIES?.[g.type]?.hp || 0; } out.push([n, w.faction + (w.ally ? '+' + w.ally : ''), w.plan, w.total, Math.round(w.might / 1000), w.lanes.join(','), Object.entries(t).map(([k, c]) => c + ' ' + k).join(', ')]); } return out;`);
  for (const l of r) log(l.join(' | '));
};
