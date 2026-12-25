import { execFileSync } from 'child_process';
export default async ({ ev, ff, cam, shot, night, log }) => {
  await ev(`document.getElementById('ui').style.display='none'; game.state.startGame(); const D=game.defense; window.T=[D.place('archer',{x:-9,z:60},.25),D.place('cannon',{x:0,z:61},.1),D.place('mage',{x:9,z:60},-.2),D.place('spikes',{x:-2,z:70},0)];`);
  await ff(1.0); const y = await ev(`return game.world.heightAt(0,60)`); await cam([6, y + 10, 88, 0, y + 5, 60]); await shot('shots/defense/s_build.png');
  await ff(1.5); await ev(`for(let i=0;i<6;i++) { const e=game.enemies.spawn('brute',{x:i*2.5-14,z:92},{lane:'center'}); e.hp=e.maxHp=1e6; e.def=Object.assign({},e.def,{speed:0}); }`); await ff(2.2);
  const m = await ev(`const s=T[0],m=s.men[0]; const v=game.scene.position.clone(); game.defense.garrison.crowd.socket(m.id,game.defense.garrison.crowd.bone.chest,v); return [v.x,v.y,v.z,s.men.map(q=>[q.u,q.ready])]`); log(JSON.stringify(m));
  await ev(`T[0].men[0].u=.8; game.debug.ff(.02)`); await cam([m[0] + 1.5, m[1] + 0.9, m[2] + 4.4, m[0], m[1] + 0.05, m[2]]); await shot('shots/defense/s_archer.png');
  await cam([m[0] + 14, m[1] + 2.2, m[2] + 4.0, m[0] + 9, m[1] + 0.2, m[2]]); await shot('shots/defense/s_gun.png');
  await cam([-2, y + 3.4, 76, -2, y + 0.6, 70]); await shot('shots/defense/s_spikes.png');
  await ev(`for(const s of T.slice(0,3)) { for(let i=0;i<5;i++) game.damage.applyDamage(s,s.maxHp*.15,null,{type:i%2?'fire':'siege',point:s.position.clone().add({x:Math.sin(i)*2,y:1.5+i*1.4,z:2.2})}); }`); await cam([6, y + 10, 88, 0, y + 5, 60]); await ff(0.1); await shot('shots/defense/s_dmg.png');
  await ev(`for(const s of T.slice(0,3)) game.damage.applyDamage(s,9999,null,{type:'siege'}); `); await ff(0.75); await shot('shots/defense/s_col1.png'); await ff(1.6); await shot('shots/defense/s_col2.png');
  await ff(9); log(JSON.stringify(await ev(`return {left:game.defense.towers.leaving.length,structs:game.defense.structures.length,high:Object.values(game.defense.towers.rigs).map(r=>r.high),rows:[...game.defense.dmg.used].reduce((a,b)=>a+b,0),men:[...game.defense.garrison.crowd.used].reduce((a,b)=>a+b,0)}`)));
  await ev(`game.enemies.reset(); let i=0; for(const t of ['archer','cannon','mage','spikes']) { const g=game.defense.createGhost(t); g.position.set(-10+i*7,game.world.heightAt(-10+i*7,60),60); g.setValid(i%2===0); game.scene.add(g); i++; }`); await shot('shots/defense/s_ghost.png');
  execFileSync('python3', ['-c', `
from PIL import Image
import os
fs=['s_build','s_dmg','s_col1','s_col2','s_ghost','s_spikes']
ims=[Image.open('shots/defense/'+f+'.png') for f in fs]
w,h=ims[0].size
o=Image.new('RGB',(w*2,h*3))
for i,m in enumerate(ims): o.paste(m,((i%2)*w,(i//2)*h))
o.save('shots/defense/sheet1.png')
ims=[Image.open('shots/defense/'+f+'.png') for f in ['s_archer','s_gun']]
o=Image.new('RGB',(w*2,h))
for i,m in enumerate(ims): o.paste(m,(i*w,0))
o.save('shots/defense/sheet2.png')
`]);
};
