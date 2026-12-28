// What marches each night: counts, summed hit points and strength (hp x damage per second) of the book, over several seeds, next to the strength of the first ten nights before the armies.
// Run: node tools/run.mjs --own enemies,factions --script tests/factions_balance.mjs
const OLD = [12, 15, 25, 68, 279, 90, 92, 93, 137, 426, 272, 308, 340, 349, 871, 404, 419, 454, 485, 1015];
export default async ({ ev, log }) => {
  const r = await ev(`const W = game.waves, out = []; for (let n = 1; n <= 30; n++) { const w = W.composition(n), t = {}; for (const g of w.groups) t[g.type] = (t[g.type] || 0) + g.count; out.push([n, w.faction + (w.ally ? '+' + w.ally : ''), w.plan, w.total, w.hp, Math.round(w.might / 1000), Object.entries(t).map(([k, c]) => c + ' ' + k).join(', ')]); } return out;`);
  let bad = 0; for (const l of r) { const o = OLD[l[0] - 1], q = o ? l[5] / o : 0, lim = l[0] <= 10 ? 0.16 : 0.26, ok = !o || (q > 1 - lim && q < 1 + lim); if (!ok) bad++; log(`n${l[0]} ${l[1]} ${l[2]} | ${l[3]} units | hp ${l[4]} | strength ${l[5]}k${o ? ` (${Math.round(q * 100)} % of before)` : ''} | ${l[6]}${ok ? '' : ' <-- outside the limits'}`); }
  log(`${bad} nights outside the limits`);
};
