export default async ({ ev, ff, cam, shot, log }) => {
  await ev(`document.getElementById('ui').style.display='none'; game.state.startGame(); const D=game.defense; window.T=[D.place('archer',{x:-9,z:60},.25),D.place('cannon',{x:0,z:61},.1),D.place('mage',{x:9,z:60},-.2),D.place('spikes',{x:-2,z:74},0.2)];`);
  await ff(2.2); const y = await ev(`return game.world.heightAt(0,60)`), y2 = await ev(`return game.world.heightAt(-2,74)`);
  await cam([-0.5, y2 + 3.4, 80, -2, y2 + 0.6, 74]); await shot('shots/defense/d_spikes.png');
  await ev(`for(const s of T.slice(0,3)) { for(let i=0;i<4;i++) game.damage.applyDamage(s,s.maxHp*.14,null,{type:i%2?'fire':'siege',point:s.position.clone().add({x:Math.sin(i)*2,y:1.5+i*1.4,z:2.2})}); }`);
  await ff(.1); await cam([2.5, y + 5, 71, 0.5, y + 4, 61]); await shot('shots/defense/d_close.png');
};
