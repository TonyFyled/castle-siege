// The same fortress against the same night in any build of the game (also the one before the armies): how long it takes and what is left. NIGHTS=14,16  TOWERS="archer:-9:46:3,…"
export default async ({ ev, ff, log }) => {
  const towers = (process.env.TOWERS || 'archer:-9:46:3,archer:9:46:3,cannon:-20:44:2,cannon:20:44:2,mage:-12:22:3,mage:12:22:3,archer:-30:44:2,archer:30:44:2,mage:-26:20:2,mage:26:20:2').split(',').map((s) => s.split(':').map((v, i) => (i ? +v : v)));
  for (const n of (process.env.NIGHTS || '14,16,18').split(',').map(Number)) {
    await ev(`game.state.restart(); game.state.startGame(); const H=game.hero&&game.hero.active; for (const [t,x,z,l] of ${JSON.stringify(towers)}) { const s=game.defense.place(t,{x,y:12,z},0); if(!s) continue; for (const k in s.levels) for(let i=0;i<l;i++) game.defense.upgrade(s,k); } game.waves.wave=${n - 1}; game.waves.startNextWave(); return 1`);
    let t = 0, s; while (t < 210) { await ff(5); t += 5; s = await ev(`const W=game.world; return {phase:game.state.phase, left:game.enemies.getActiveEnemies().length, killed:game.waves.killed, towers:game.defense.structures.filter(q=>q.kind==='tower').length, down:W.walls.filter(w=>w.breached).length, gate:Math.round(W.gate.hp), keep:Math.round(W.keep.hp), breachAt:0}`); if (s.phase !== 'night' && s.phase !== 'dusk') break; } log(`night ${n}: ${t}s`, JSON.stringify(s));
  }
};
