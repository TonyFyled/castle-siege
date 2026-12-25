export default async ({ ev, ff, shot, page }) => {
  const S = async (n) => { await page.waitForTimeout(700); await shot(`shots/economy/${n}.png`); };
  await ev(`game.ui.testVisible=true; game.ui.testCoach=true; game.ui.prefs.coached=false`); await ff(0.3); await page.keyboard.press('Enter'); await ff(0.5); await S('big_coach'); await ev(`game.ui.coach.step(1)`); await ff(0.2);
  await page.keyboard.press('1'); const p = await ev(`const V=game.camera.position.clone().set(20,game.world.heightAt(20,50),50).project(game.camera); return [(V.x*.5+.5)*game.width,(-V.y*.5+.5)*game.height]`); await page.mouse.move(p[0] - 3, p[1]); await page.mouse.move(...p); await ff(0.5); await S('big_place');
  await page.keyboard.press('Escape'); await ev(`game.ui.coach.end(); game.waves.wave=10; game.economy.addGold(2000,'x'); game.build.buy('cannon',18,20,0); game.build.select(game.defense.structures[0])`); await page.keyboard.press('KeyL'); await ff(1); await S('big_lanes');
};
