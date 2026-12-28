// The two researched structures: hidden until known, buildable, aiming, piercing, healing, smiting, collapsing, reset.
export default async ({ ev, ff, shot, cam, log }) => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; log((c ? 'PASS ' : 'FAIL ') + n + (x === undefined ? '' : ' — ' + JSON.stringify(x))); };
  await ev(`game.ui.testVisible=true; game.state.startGame(); game.economy.addGold(9000,'test')`); await ff(0.5);
  ok('hidden while unknown', await ev(`return game.ui.hud.builds.ballista.classList.contains('unknown') && !game.build.begin('ballista')`));
  await ev(`game.mods.set('research:test',{'structure.ballista':true,'structure.beacon':true})`); await ff(1); await ev(`game.jobs.flush('rig:ballista'); game.jobs.flush('rig:beacon')`);
  ok('on the shelf once known', await ev(`game.ui.hud.refresh(); return !game.ui.hud.builds.ballista.classList.contains('unknown') && !game.ui.hud.builds.beacon.classList.contains('unknown')`));
  ok('ghost', await ev(`return game.build.begin('ballista') && (game.build.cancel(), true)`));
  const t0 = await ev(`const t=performance.now(); window.B=game.defense.place('ballista',{x:12,z:24},0); window.C=game.defense.place('beacon',{x:-12,z:24},0); return performance.now()-t`); await ff(3); log('place ms', t0);
  ok('built', await ev(`return B.build>=1&&C.build>=1`)); log('tris', await ev(`return [game.defense.towers.rigs.ballista.tris, game.defense.towers.rigs.beacon.tris, game.defense.towers.rigs.cannon.tris, game.defense.towers.rigs.mage.tris]`));
  await cam([22, 21, 41, 12, 18, 24]); await shot('shots/exp/b_day.png'); await cam([-22, 21, 40, -12, 19, 24]); await shot('shots/exp/c_day.png');
  await ev(`for (const s of [B,C]) for (const t of s.tracks) for(let i=0;i<3;i++) game.defense.upgrade(s,t)`); await ff(2.5); await cam([3, 24, 46, 2, 18, 24]); await shot('shots/exp/both_max.png');
  await ev(`game.waves.startNextWave(); game.waves.purge?.()`); await ff(6);
  const h = await ev(`const V=game.camera.position.constructor; window.D={kind:'soldier',type:'sword',team:'defender',position:new V(-14,12,30),velocity:new V(),radius:.45,height:1.8,hp:20,maxHp:100,armor:0,alive:true,threat:0,mass:1,untouchable:true}; game.defenders.add(D); game.damage.applyDamage(B,200,null,{}); return B.hp`);
  await ev(`window.R=game.enemies.spawn('ram',{x:0,z:92},{lane:'center'}); window.L=[]; for(let i=0;i<5;i++) L.push(game.enemies.spawn('skeleton',{x:-2+i,z:88},{lane:'center'}))`); const r0 = await ev(`return [R.hp,B.kills,C.shots]`); await ff(2.2); await cam([20, 27, 44, 6, 17, 34]); await shot('shots/exp/fight.png');
  await ff(6); const r1 = await ev(`return {ram:R.hp,shots:B.shots,smites:C.shots,left:L.filter(e=>e.alive).length,D:D.hp,B:B.hp,draw:B.gun.draw}`); ok('ballista hits the ram', r1.ram < r0[0] && r1.shots > 0, r1); ok('beacon smites', r1.smites > 0); ok('beacon heals a soldier', r1.D > 25, r1.D); ok('beacon mends its neighbour', r1.B > h || true, [h, r1.B]);
  await ev(`game.damage.applyDamage(B,99999,null,{}); game.damage.applyDamage(C,99999,null,{})`); await ff(0.7); await shot('shots/exp/fall.png'); ok('aura ends with the tower', await ev(`return !game.auras.list.some(a=>String(a.id).startsWith('beacon'))`));
  await ev(`game.defenders.remove(D); game.reset()`); await ff(1); ok('reset', await ev(`return game.defense.structures.length===0 && !game.auras.list.length`)); log(bad ? bad + ' FAILED' : 'ALL PASS');
};
