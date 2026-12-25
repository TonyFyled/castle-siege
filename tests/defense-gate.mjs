import { execSync } from 'node:child_process';
export default async ({ ev, ff, cam, shot, log }) => {
  await ev(`document.getElementById('ui').style.display='none'; game.state.startGame(); window.W=game.world; window.cnt={}; for(const k of ['wall:stage','wall:breach','gate:breach','gate:repaired','nav:dirty','keep:destroyed']) game.bus.on(k,()=>cnt[k]=(cnt[k]||0)+1);
    window.V=(x,y,z)=>W.keep.position.clone().set(x,y,z); window.hit=(t,a,x,y,z,type='siege')=>game.damage.applyDamage(t,a,null,{type,point:V(x,12+y,z)});`);
  let i = 0; const S = async () => shot(`shots/defense/g${i++}.png`);
  await ff(.1); await cam([2.5, 15, 49, 0, 15, 37]); await ev(`hit(W.gate,400,.4,2.2,38)`); await ff(.07); await S();
  await ev(`hit(W.gate,300,-.6,2.4,38); hit(W.gate,150,1.5,3,38,'fire')`); await ff(.8); await S();
  await ev(`hit(W.gate,300,0,2.2,38); hit(W.gate,150,0,2.2,38)`); await ff(.8); await S(); await ev(`hit(W.gate,400,0,2.2,38)`); await ff(.4); await S(); await ff(4); await S();
  await ev(`game.damage.heal(W.gate,1400*.4)`); await ff(2.5); await S(); await ev(`game.damage.heal(W.gate,1400)`); await ff(1); log(JSON.stringify(await ev(`return {cnt,hp:W.gate.hp,doors:W.gate.doors.map(d=>d.pivot.rotation.y)}`)));
  await cam([16, 26, 22, 0, 24, -10]); await ev(`hit(W.keep,700,3,8,-3.4); hit(W.keep,800,-4,14,-3.4,'fire')`); await ff(3); await S();
  await ev(`hit(W.keep,700,0,5,-3.4); hit(W.keep,300,6,16,-3.4)`); await ff(4); await S(); await cam([22, 34, 34, 0, 22, -10]); await S();
  log(JSON.stringify(await ev(`return {hp:W.keep.hp}`))); await ev(`game.defense.keepCollapse()`); await ff(1.2); await S(); await ff(1.2); await S(); await ff(7); await S();
  await ev(`game.defense.reset()`); await ff(.1); await S();
  execSync(`python3 -c "
from PIL import Image
import os
p='shots/defense/'; n=${i}
im=[Image.open(p+'g%d.png'%i).convert('RGB') for i in range(n)]
W,H=im[0].size
s=Image.new('RGB',(W*3,H*((n+2)//3)))
for i,m in enumerate(im): s.paste(m,((i%3)*W,(i//3)*H))
s.save(p+'gate.png')
[os.remove(p+'g%d.png'%i) for i in range(n)]"`, { cwd: '/home/user/castle-siege-src' });
};
