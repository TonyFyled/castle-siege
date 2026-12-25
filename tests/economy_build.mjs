export default async ({ ev, ff, shot, log, page, cam }) => {
  await ev(`game.state.startGame()`); await ff(0.2); await cam([10, 62, 118, 0, 10, 40]);
  const at = async (x, z) => ev(`const V=game.camera.position.clone().set(${x},game.world.heightAt(${x},${z}),${z}).project(game.camera); return [(V.x*.5+.5)*game.width,(-V.y*.5+.5)*game.height]`);
  const st = () => ev(`return {placing:game.build.placing,valid:game.build.valid,reason:game.build.reason,gold:game.economy.gold,n:game.defense.structures.length,yaw:+game.build.yaw.toFixed(2)}`);
  await ev(`game.build.begin('archer')`); let p = await at(22, 48); await page.mouse.move(...p); await ff(0.3); log('hover', JSON.stringify(await st()));
  await ev(`game.build.toggleLanes(true); game.waves.wave=5; game.build.toggleLanes(true)`); await ff(1); await shot('shots/economy/overlay_place.png');
  await page.keyboard.down('Shift'); await page.mouse.wheel(0, 100); await ff(0.1); log('rot', JSON.stringify(await st())); await page.mouse.click(...p); await page.keyboard.up('Shift'); await ff(0.2); log('placed+shift', JSON.stringify(await st()));
  p = await at(0, 60); await page.mouse.move(...p); await ff(0.3); log('road', JSON.stringify(await st())); await page.mouse.click(...p); await ff(0.1); log('refused', JSON.stringify(await st()));
  await page.mouse.click(...p, { button: 'right' }); await ff(0.1); log('cancel', JSON.stringify(await st()));
  await ev(`game.waves.wave=0; game.build.select(game.defense.structures[0])`); await ff(0.6); await ev(`game.build.targeting='frost'`); await page.mouse.move(...(await at(-18, 56))); await ff(0.6); await shot('shots/economy/overlay_select.png');
};
