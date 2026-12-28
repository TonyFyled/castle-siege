// What each unit is known for, measured in the running game. Every line is one promise from the codex. Run: node tools/run.mjs --own enemies,factions --script tests/factions_traits.mjs
export default async ({ ev, ff, log }) => {
  let ok = 0, bad = 0; const check = (n, v, x) => { v ? ok++ : bad++; log(`${v ? 'ok  ' : 'FAIL'} ${n} ${x === undefined ? '' : JSON.stringify(x)}`); };
  const fresh = async () => { await ev('game.state.restart(); game.state.startGame(); game.hero.reset?.(); return 1'); await ev('const E=game.enemies; window.T={ one:(t,x=0,z=90,o={})=>E.spawn(t,{x,z},{lane:"center",level:0,intro:false,...o}), hit:(u,a,type,o={})=>{ const h=u.hp; game.damage.applyDamage(u,a,null,{type,point:u.position,...o}); return Math.round((h-u.hp)*10)/10; } }; return 1'); };
  await fresh();
  // weapons and armour
  const R = await ev(`const o={}; for(const [t,a,b] of [['legionary','slash','lightning'],['bonewarrior','pierce','holy'],['troll','frost','fire'],['hellguard','fire','frost'],['firedemon','fire','holy'],['ironknight','slash','arcane']]) { const u=T.one(t,Math.random()*30-15,100); u.maxHp=u.hp=9999; o[t]=[T.hit(u,100,a,{pen:1}),T.hit(u,100,b,{pen:1})]; u.maxHp=1; } return o;`);
  for (const t in R) check(`${t} fears the right weapon`, R[t][1] > R[t][0] * 1.15, R[t]);
  await fresh();
  // closed ranks
  await ev(`window.Q=game.enemies.spawnGroup('legionary',16,'center',{level:0}); window.S=game.enemies.spawnGroup('shieldguard',12,'center',{level:0}); return 1`); await ff(9);
  const A = await ev(`const u=Q.find(e=>e.alive&&e.squad), q=u.squad, whole=!q.broken; u.maxHp=u.hp=9999; const inside=T.hit(u,100,'slash',{pen:1}); const L=q.members.slice(); for(let i=0;i<L.length-3;i++) if(L[i]!==u) game.damage.applyDamage(L[i],1e5,null,{type:'magic'}); return {whole,inside,shell:S.filter(e=>e.alive&&e.shell).length}`); await ff(1.5);
  const A2 = await ev(`const u=Q.find(e=>e.alive&&e.maxHp===9999); return {broken:u.squad.broken, alone:T.hit(u,100,'slash',{pen:1}), arrow:(()=>{ const s=S.find(e=>e.alive&&e.shell); if(!s) return null; const h=s.hp; game.damage.applyDamage(s,40,{position:{x:0,y:12,z:30},team:'defender'},{type:'pierce'}); return h-s.hp; })()}`);
  check('closed ranks protect, broken ranks do not', A.whole && A2.broken && A2.alone > A.inside * 1.15, { ...A, ...A2 }); check('the tortoise stops arrows', A.shell >= 8 && A2.arrow !== null && A2.arrow < 8, [A.shell, A2.arrow]);
  await fresh();
  // bones: up again after steel, never after holy light
  await ev(`window.B1=T.one('bonewarrior',-3,95); window.B2=T.one('bonewarrior',3,95); return 1`); await ff(1); await ev(`game.damage.applyDamage(B1,999,null,{type:'slash',point:B1.position}); game.damage.applyDamage(B2,999,null,{type:'holy',point:B2.position}); return 1`); await ff(9);
  const up = await ev(`return game.enemies.list.filter(e=>e.type==='bonewarrior').map(e=>[Math.round(e.position.x),Math.round(e.position.z),!!e.risen])`); check('bones rise after steel and stay down after holy light', up.length === 1 && up[0][0] < 0, up);
  await ev(`window.raised=0; game.bus.on(game.EV.ENEMY_SPAWN,({enemy})=>{ if(enemy.type==='bonewarrior') raised++; }); window.N=T.one('necromancer',0,100); return 1`); await ff(22); const n = await ev(`return {raised, bones:game.factions.field.bones.length, necro:N.alive}`); check('a necromancer raises the fallen', n.raised >= 1, n);
  await fresh();
  await ev(`window.W=T.one('wraith',-18,58); window.T1=T.one('troll',10,100); window.T2=T.one('troll',16,100); T1.hp=T2.hp=300; T.hit(T2,1,'fire'); window.K=T.one('berserker',-10,100); K.hp=K.maxHp*0.3; window.BZ=T.one('berserker',-16,100); window.V=T.one('winged',0,90); game.world.keep.maxHp; return 1`); const h0 = await ev('return [T1.hp,T2.hp]'); let through = false, high = 0;
  for (let i = 0; i < 24; i++) { await ff(0.5); const s = await ev(`return { z:W.alive?W.position.z:null, wall:game.world.walls.every(w=>!w.breached)&&game.world.gate.hp>0, h:V.alive?V.position.y-game.world.heightAt(V.position.x,V.position.z):0, hp:[T1.hp,T2.hp], tempo:[K.tempo,BZ.tempo] }`); if (s.z !== null && s.z < 31 && s.wall) through = true; high = Math.max(high, s.h); if (i === 6) { check('a troll heals, a burnt one does not', s.hp[0] > h0[0] + 30 && s.hp[1] <= h0[1] + 1, [h0, s.hp].map((a) => a.map(Math.round))); check('a bleeding berserker is faster', s.tempo[0] > s.tempo[1] + 0.4, s.tempo); } }
  check('a wraith walks through the wall', through); check('winged demons fly', high > 6, high);
  await fresh();
  // soldiers against the charge, arrows against wings, fire on the ground
  await ev(`window.log=[]; const say=game.factions.field.say; game.factions.field.say=(p,t,...r)=>{ log.push(t); return say(p,t,...r); }; for(const [x,z] of [[-9,46],[9,46],[0,50]]) { const s=game.defense.place('archer',{x,y:12,z},0); for(let i=0;i<3;i++) game.defense.upgrade&&game.defense.upgrade(s,'damage'); } window.V=game.enemies.spawnGroup('winged',5,'center',{level:0}); window.F=T.one('firedemon',-14,72); window.C=T.one('flamecaster',10,82); return 1`); let fire = 0; for (let i = 0; i < 24; i++) { await ff(1); fire = Math.max(fire, await ev('return game.factions.field.patches.length+game.factions.field.fires.size')); }
  check('towers shoot winged demons', (await ev('return V.filter(e=>!e.alive||e.hp<e.maxHp).length')) >= 1); check('demons leave fire', fire > 0, fire);
  await fresh();
  // the charge of a war beast: through swordsmen, not through braced spears
  const meet = async (cls) => { await fresh(); await ev(`window.log=[]; if(!window.SAY) window.SAY=game.factions.field.say; game.factions.field.say=(p,t,...r)=>{ log.push(t); return SAY(p,t,...r); }; if(!game.army.stage.R) game.jobs.flush('army'); window.SQ=game.army.spawnSquad('${cls}',10,{free:true,pos:{x:0,z:68}}); return 1`); await ff(4); await ev(`window.M=T.one('warbeast',0,93); window.full=SQ.units.reduce((a,e)=>a+e.hp,0); return 1`); let worst = 1e9; for (let i = 0; i < 12; i++) { await ff(1); worst = Math.min(worst, await ev('return SQ.units.reduce((a,e)=>a+(e.alive?e.hp:0),0)/full')); } return { worst: Math.round(worst * 100), beast: await ev('return M.alive?Math.round(100*M.hp/M.maxHp):0'), log: await ev('return [...new Set(log)]') }; };
  const a = await meet('spear'), b = await meet('sword'); check('braced spears stop the charge', a.log.includes('Stopped by spears'), a); check('the charge hurts swordsmen more than spearmen', b.worst < 100 && b.worst < a.worst && !b.log.includes('Stopped by spears'), b);
  log(`traits ${ok} ok, ${bad} failed`); if (bad) throw new Error('trait checks failed');
};
