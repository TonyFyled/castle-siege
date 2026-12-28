// The four commanders as the player sees them at night on low quality: from the castle side at 74 metres out, and close.
export default async ({ page, ev, cam, shot, night, log }) => {
  await ev('game.state.startGame()'); await page.addStyleTag({ content: '#ui,.cs{visibility:hidden !important}' }); await night(1);
  await ev(`const D={general:[.098,.0062,.0075],lichking:[.03,.04,.04],warchief:[.2,.105,.035],overlord:[.09,.016,.01]}; const S=game.enemies.stage; window.P=[]; let i=0; for (const k in D) { game.enemies.need(k); const A=S.spawn(k); A.x=-15+i*10; A.z=74; A.y=game.world.heightAt(A.x,A.z); A.yaw=Math.PI; A.fade=0; A.guard=.4; A.look.crowd.setTint(A.slot,...D[k],.3); P.push(A); i++; } for(let f=0;f<40;f++) S.update(1/60); return 1`);
  await cam([0, 26, 38, 0, 9, 74]); await shot('shots/factions/lead_far.png'); await cam([0, 15.5, 52, 0, 11.2, 74]); await shot('shots/factions/lead_near.png'); log(JSON.stringify(await ev('return {programs:game.renderer.info.programs.length}')));
};
