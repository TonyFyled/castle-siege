// behaviour checks: the current moves, lightning lights it, it survives restart and quality changes, and no error is raised
export default async ({ ev, ff, cam, shot, night, log }) => {
  const C = [-137.5, -1.5, -63, -150, -3.8, -46]; await ev(`document.getElementById('ui').style.display='none'; game.state.startGame()`); await ff(1);
  await cam(C); await shot('shots/water/t0.png'); await ev('game.simulate(0.4,99)'); await cam(C); await shot('shots/water/t1.png');
  await night(1); await cam(C); await ev('const e=game.world.env; e.lightning=1; game.simulate(0.001)'); await cam(C); await shot('shots/water/flash.png');
  await ev('game.world.env.lightning=0; game.fx.flash({x:-146,y:2,z:-50},0xffa050,120,30,5); game.simulate(0.02)'); await cam(C); await shot('shots/water/fire.png');
  await ev('game.setQuality("high"); game.simulate(0.02)'); await night(0); await cam([-95, 22, -30, -165, -4, -20]); await shot('shots/water/high.png');
  await ev('game.setQuality("low"); game.simulate(0.02)'); await cam(C); await shot('shots/water/low.png');
  await ev('game.state.restart?.()'); await ff(1); log('uniforms ok', await ev('const m=game.fx.water.mesh; return [m.visible, m.material.defines, game.scene.children.filter((o)=>o.name==="river").length]'));
};
