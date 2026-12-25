import { execSync } from 'node:child_process';
export default async ({ ev, ff, cam, shot, log }) => {
  const day = process.env.DAY; await ev(`document.getElementById('ui').style.display='none'; game.state.startGame(); ${day ? '' : 'game.world.env.target=1; game.world.env.night=1;'} const D=game.defense; window.M=[D.place('mage',{x:-6,z:52},0),D.place('mage',{x:8,z:52},0)]; for(const n of ['lightning','frost','meteor']) D.setAuto(n,false); window.sp=()=>{ window.E=[]; for(let i=0;i<16;i++) E.push(game.enemies.spawn(i%5===4?'brute':'infantry',{x:-6+(i%6)*2.6,z:78+Math.floor(i/6)*3},{lane:'center'})); };`);
  await ff(2.5); await ev(`sp()`); await ff(.1); const y = await ev(`return game.world.heightAt(0,78)`); let i = 0; const S = () => shot(`shots/defense/p${i++}.png`); const st = (n) => ev(`return game.defense.spellStatus('${n}')`);
  await cam([19, y + 15, 92, 0, y + 5, 66]); log(JSON.stringify(await st('lightning')));
  log(await ev(`return game.defense.castSpell('lightning',null,{manual:true})`)); await ff(.45); await S(); await ff(.2); await S(); await ff(.12); await S(); log(JSON.stringify(await st('lightning')), await ev(`return E.map(e=>Math.round(e.hp))`));
  await ff(.6); await cam([17, y + 11, 95, 0, y + 1, 79]); log(await ev(`return game.defense.castSpell('frost',E[7].position,{manual:true})`)); await ff(1.05); await S(); await ff(.7); await S(); await ff(4.6); await S(); await ff(1); log(await ev(`return [game.defense.spells.shards.filter(s=>s.on).length]`));
  await cam([30, y + 16, 108, 0, y + 9, 76]); log(await ev(`sp(); return game.defense.castSpell('meteor',E[7].position,{manual:true})`)); await ff(1.2); await S(); await ff(1.05); await S(); await ff(.2); await S(); await ff(.12); await S(); await ff(.5); await S(); await ff(4); await S();
  log(JSON.stringify(await ev(`return {alive:E.filter(e=>e.alive).length,dark:game.world.env.darken,cds:M.map(m=>m.mage.cds),st:game.defense.spellStatus('meteor'),far:game.defense.castSpell('meteor',{x:0,y:0,z:300},{manual:true})}`)));
  for (const n of ['lightning', 'frost', 'meteor']) await ev(`game.defense.setAuto('${n}',true)`); await ev(`window.casts=[]; game.bus.on('spell:cast',e=>casts.push(e.spell+(e.manual?'M':'')))`); await ff(3); await ev(`sp()`); await ff(20); log(await ev(`return casts.join(' ')`)); await ev(`game.defense.reset()`); log(JSON.stringify(await ev(`return [game.world.env.darken,game.defense.spells.meteors.length,game.defense.structures.length]`)));
  execSync(`python3 -c "
from PIL import Image
import os
p='shots/defense/'; n=${i}
im=[Image.open(p+'p%d.png'%i).convert('RGB') for i in range(n)]
W,H=im[0].size
s=Image.new('RGB',(W*3,H*((n+2)//3)))
for i,m in enumerate(im): s.paste(m,((i%3)*W,(i//3)*H))
s.save(p+'spells.png')
[os.remove(p+'p%d.png'%i) for i in range(n)]"`, { cwd: '/home/user/castle-siege-src' });
};
