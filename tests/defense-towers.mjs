export default async ({ ev, ff, cam, shot, night, log }) => {
  await ev(`document.getElementById('ui').style.display='none'; game.state.startGame(); const D=game.defense; window.T=[D.place('archer',{x:-9,z:60},.25),D.place('cannon',{x:0,z:61},.1),D.place('mage',{x:9,z:60},-.2),D.place('spikes',{x:-4,z:66},0)];`);
  await ff(2.2); const y = await ev(`return game.world.heightAt(0,60)`);
  log('tris', await ev(`return Object.fromEntries(Object.entries(game.defense.towers.rigs).map(([k,r])=>[k,r.tris]))`));
  if (!process.env.ONLY || process.env.ONLY === 'a') { await cam([-1, y + 9, 84, -1, y + 6.4, 60]); await shot('shots/defense/t0.png'); }
  if (!process.env.ONLY || process.env.ONLY === 'b') { await ev(`for(const s of T) for(const k of s.tracks) for(let i=0;i<3;i++) game.defense.upgrade(s,k); for(let i=0;i<8;i++) game.enemies.spawn('infantry',{x:i*2-6,z:104},{lane:'center'});`); await ff(3); await cam([8, y + 13, 82, -1, y + 8, 60]); await shot('shots/defense/t3.png'); }
};
