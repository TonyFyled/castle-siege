export default async ({ ev, ff, shot, log, page }) => {
  await ev(`game.state.startGame()`); await ff(1); await ev(`game.debug.frame()`);
  await ev(`game.economy.addGold(3000,'test'); game.defense.place('archer',{x:14,z:18},0); game.defense.place('mage',{x:-14,z:16},0); game.defense.place('spikes',{x:12,z:56},0); game.waves.startNextWave()`);
  await ff(8); await ev(`game.enemies.spawn('ogre',{x:4,z:90},{lane:'center'}); game.enemies.spawn('ram',{x:0,z:80},{lane:'center'}); game.damage.applyDamage(game.world.walls[1], 99999, null, {})`); await ff(4); await ev(`game.debug.frame()`);
  log('smoke state', JSON.stringify(await ev(`return {phase:game.state.phase, wave:game.waves.wave, enemies:game.enemies.getActiveEnemies().length, gold:game.economy.gold}`)));
  await ev(`game.reset()`); await ff(1); await ev(`game.debug.frame()`);
};
