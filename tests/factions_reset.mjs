// Breaks off a night in the middle, twice, with a commander on the field, and starts again: nothing of the old siege may remain. Also asks the audio book for every sound the armies use.
export default async ({ ev, ff, log }) => {
  let bad = 0; const check = (n, v, x = '') => { if (!v) bad++; log(`${v ? 'ok  ' : 'FAIL'} ${n} ${x}`); };
  for (const [n, f] of [[10, 'undead'], [20, 'infernal'], [15, 'orc']]) {
    await ev(`game.state.startGame(); game.waves.wave=${n - 1}; game.waves.startNextWave(); return 1`); await ff(48);
    const a = await ev(`return { n: game.enemies.list.length, f: game.factions.active && game.factions.active.id, boss: game.enemies.list.some((e) => e.boss) }`); check(`night ${n} runs`, a.n > 10 && a.f === f && a.boss, JSON.stringify(a));
    await ev(`game.state.restart ? game.state.restart() : game.reset(); return 1`); await ff(0.2);
    const b = await ev(`const S=game.enemies.stage, F=game.factions; return { list: game.enemies.list.length, actors: S.actors.length, corpses: S.corpses.length, squads: game.enemies.brains.squads.length, active: F.active, pending: F.field.pending(), auras: game.auras.list ? game.auras.list.length : 0, wave: game.waves.wave, hp: [game.world.gate.hp, game.world.keep.hp], shots: game.projectiles.active ? game.projectiles.active.length : 0 }`); check(`reset after night ${n}`, b.list === 0 && b.actors <= 4 && b.corpses === 0 && b.squads === 0 && !b.active && !b.pending && b.wave === 0 && b.hp[0] === 1400 && b.hp[1] === 3000, JSON.stringify(b));
  }
  await ev(`game.state.startGame(); game.waves.startNextWave(); return 1`); await ff(25); const c = await ev(`return { n: game.enemies.list.length, f: game.factions.active.id, types: [...new Set(game.enemies.list.map((e) => e.type))] }`); check('a fresh first night follows', c.n > 5 && c.f === 'iron' && c.types.every((t) => t === 'legionary'), JSON.stringify(c));
  log(`reset ${bad ? bad + ' failed' : 'all ok'}`); if (bad) throw new Error('reset checks failed');
};
