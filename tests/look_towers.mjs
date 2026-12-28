export default async ({ ev, ff, shot, cam, night, log }) => {
  await ev(`game.state.startGame(); game.mods.set('research:test',{'structure.ballista':true,'structure.beacon':true}); game.jobs.flush('rig:ballista'); game.jobs.flush('rig:beacon')`);
  await ev(`window.B=game.defense.place('ballista',{x:14,z:70},0.35); window.C=game.defense.place('beacon',{x:-3,z:70},0); window.M=game.defense.place('mage',{x:-18,z:70},0)`); await ff(3);
  const y = await ev(`return game.world.heightAt(5,80)`); await cam([22, y + 9.5, 87, 13, y + 5.5, 70]); await shot('shots/exp/lt1.png'); await cam([-1, y + 9, 89, -3, y + 7, 70]); await shot('shots/exp/lt2.png');
  await ev(`for (const s of [B,C]) for (const t of s.tracks) for(let i=0;i<3;i++) game.defense.upgrade(s,t)`); await ff(2.5); await cam([10, y + 11, 82, 14, y + 8.6, 70]); await shot('shots/exp/lt3.png');
  await night(1); await ev(`game.enemies.spawn('ram',{x:10,z:105},{lane:'center'})`); await ff(1.2); await cam([-14, y + 14, 88, 0, y + 7, 72]); await shot('shots/exp/lt4.png');
};
