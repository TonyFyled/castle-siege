export default async ({ ev, ff, shot, cam, log }) => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; log((c ? 'PASS ' : 'FAIL ') + n + (x === undefined ? '' : ' — ' + JSON.stringify(x))); };
  await ev(`game.state.startGame(); game.mods.set('research:b',{'castle.barrier':true,'barrier.strength':1.25})`); await ff(0.3); await ev(`game.waves.startNextWave()`); await ff(9);
  const G = 'game.world.gate', a = await ev(`window.S={team:'attacker',kind:'enemy',position:{x:0,y:12,z:60}}; const h=${G}.hp; game.damage.applyDamage(${G},200,S,{type:'siege',point:game.camera.position.clone().set(0,17,54)}); return [h,${G}.hp,game.defense.barrier.wards[0].hp]`);
  ok('ward swallows the blow', a[0] === a[1] && Math.round(a[2]) === 275, a); await ff(0.25); await cam([12, 22, 78, 0, 17, 46]); await shot('shots/exp/ward.png'); await cam([40, 40, 70, 0, 18, 10]); await shot('shots/exp/ward2.png');
  const b = await ev(`const h=${G}.hp; game.damage.applyDamage(${G},400,S,{type:'siege'}); return [h-${G}.hp, game.defense.barrier.wards[0].hp]`); ok('breaks and lets the rest through', b[0] > 100 && b[0] < 130 && b[1] === 0, b);
  await ff(20); ok('comes back when left alone', await ev(`return game.defense.barrier.wards[0].hp`) > 50, await ev(`return game.defense.barrier.wards[0].hp`)); const c = await ev(`const h=${G}.hp; game.damage.applyDamage(${G},30,null,{type:'siege'}); return h-${G}.hp`); ok('our own accidents are not stopped', c > 0, c);
  await ev(`game.reset()`); await ff(0.3); ok('reset', await ev(`return game.defense.barrier.wards.every(w=>w.hp===0&&!w.fx)`)); log(bad ? bad + ' FAILED' : 'ALL PASS');
};
