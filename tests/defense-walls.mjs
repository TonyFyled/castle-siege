import { execSync } from 'node:child_process';
export default async ({ ev, ff, cam, shot, log }) => {
  await ev(`document.getElementById('ui').style.display='none'; game.state.startGame(); window.W=game.world; window.cnt={}; for(const k of ['wall:stage','wall:breach','wall:repaired','gate:breach','gate:repaired','nav:dirty','keep:destroyed']) game.bus.on(k,()=>cnt[k]=(cnt[k]||0)+1);
    window.hit=(t,a,x,y,type='siege')=>{ const w=t.def, p=w? {x:w.x+Math.cos(w.yaw)*x+Math.sin(w.yaw)*1.7, y:12+y, z:w.z-Math.sin(w.yaw)*x+Math.cos(w.yaw)*1.7}:{x,y:12+y,z:t.kind==='gate'?38:-3.4}; game.damage.applyDamage(t,a,null,{type,point:game.world.keep.position.clone().set(p.x,p.y,p.z)}); };`);
  const w = await ev(`const d=W.walls[4].def; return {x:d.x,z:d.z,n:[d.normal.x,d.normal.z],i:d.index}`); const C = (k, h, s = 0) => [w.x + w.n[0] * k + s, 12 + h, w.z + w.n[1] * k, w.x, 12 + 4.6, w.z];
  const S = async (n) => shot(`shots/defense/${n}.png`), F = `const w=W.walls[4];`;
  await ff(.1); await cam(C(21, 6, 4));
  await ev(`${F} hit(w,260/.999,-1.4,5.5); hit(w,120,1.2,7,'fire');`); await ff(1.2); await S('w1');
  await ev(`${F} hit(w,200,.4,4.6); hit(w,100,-.6,3)`); await ff(1.4); await S('w2');
  await ev(`${F} hit(w,400,0,4)`); await ff(.55); await S('w3'); await ff(.8); await S('w4'); await ff(5); await S('w5');
  await cam([w.x + w.n[0] * 9 + 6, 12 + 11, w.z + w.n[1] * 9, w.x, 13, w.z]); await S('w6');
  log(JSON.stringify(await ev(`${F} return {cnt,hp:w.hp,bodies:game.defense.ruin.bodies.length,stones:game.defense.ruin.rubble.mesh.count}`)));
  await ev(`${F} game.damage.heal(w,w.maxHp*.31)`); await ff(1.5); await cam(C(21, 6, 4)); await S('w7'); await ev(`${F} game.damage.heal(w,w.maxHp*.3)`); await ff(1.5); await S('w8'); await ev(`${F} game.damage.heal(w,w.maxHp)`); await ff(3); await S('w9');
  log(JSON.stringify(await ev(`${F} return {cnt,hp:w.hp,stage:w.stage,home:w.recs.every(r=>r.state===0&&r.shown),stones:game.defense.ruin.rubble.stones.filter(s=>s.on&&s.owner===w.index).length}`)));
  execSync(`python3 -c "
from PIL import Image
import os
p='shots/defense/'
im=[Image.open(p+'w%d.png'%i).convert('RGB') for i in range(1,10)]
W,H=im[0].size
s=Image.new('RGB',(W*3,H*3))
for i,m in enumerate(im): s.paste(m,((i%3)*W,(i//3)*H))
s.save(p+'walls.png')
[os.remove(p+'w%d.png'%i) for i in range(1,10)]"`, { cwd: '/home/user/castle-siege-src' });
};
