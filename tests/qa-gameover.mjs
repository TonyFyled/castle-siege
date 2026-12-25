import { setup } from './qa-lib.mjs';
export default async (api) => {
  const { page, ev, ff, cam, shot, log } = api; const { ok, cnt, spots, place, newGame, done } = await setup(api, 'gameover');
  await newGame(); await ff(1);
  // game over + restart
  await ev(`game.waves.startNextWave()`); await ff(6); await ev(`game.damage.applyDamage(game.world.keep,1e9,null,{type:'siege'})`); await ff(12); const over = await ev(`return [game.state.phase, document.querySelector('#ui').innerText.slice(0,400)]`); ok(20, 'Keep destruction → game over screen', over[0] === 'gameover' && /night|kill|gold/i.test(over[1])); await shot('shots/qa/gameover.png');
  const btn = await page.$$('#ui button'); let clicked = false; for (const b of btn) { const t = (await b.innerText().catch(() => '')) || ''; if (/restart|again|defend|new siege|rebuild/i.test(t) && (await b.isVisible())) { await b.click(); clicked = true; break; } } await ff(3);
  const rs = await ev(`return {phase:game.state.phase,wave:game.waves.wave,gold:game.economy.gold,structs:game.defense.structures.length,en:game.enemies.getActiveEnemies().length,keep:game.world.keep.hp/game.world.keep.maxHp,br:game.world.walls.filter(w=>w.breached).length}`); ok(21, 'Restart button resets without reload', clicked && rs.phase === 'day' && rs.structs === 0 && rs.en === 0 && rs.keep === 1 && rs.br === 0 && rs.wave <= 1, JSON.stringify(rs));
  // camera
  await ev(`game.cameraCtl.free=false; game.cameraCtl.setMode('strategic')`); await ff(1); const c0 = await ev(`return game.camera.position.toArray()`); await page.mouse.move(480, 300); await page.mouse.down({ button: 'right' }); await page.mouse.move(600, 320, { steps: 5 }); await page.mouse.up({ button: 'right' }); await ff(0.6); const c1 = await ev(`return game.camera.position.toArray()`); await page.mouse.wheel(0, -400); await ff(0.6); const c2 = await ev(`return game.camera.position.toArray()`); await page.keyboard.down('KeyW'); await ff(0.6); await page.keyboard.up('KeyW'); const c3 = await ev(`return game.camera.position.toArray()`); await page.keyboard.press('Space'); await ff(0.3); const mode = await ev(`return game.cameraCtl.mode`); await page.keyboard.press('Space');
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); ok(22, 'Orbit, zoom, pan, cinematic', D(c0, c1) > 1 && D(c1, c2) > 1 && D(c2, c3) > 1 && mode === 'cinematic', `${D(c0, c1).toFixed(1)}, ${D(c1, c2).toFixed(1)}, ${D(c2, c3).toFixed(1)}, ${mode}`);
  ok(23, 'Audio context runs after interaction', await ev(`game.audio.unlock(); await new Promise(r=>setTimeout(r,300)); return (game.audio.ctx||game.audio.context||{}).state==='running'`));
  await done();
};
