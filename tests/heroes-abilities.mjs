// The sixteen abilities: does each one do what its description says?   node tools/run.mjs --own heroes --script tests/heroes-abilities.mjs
import { HELP, report } from './heroes-lib.mjs';
export default async ({ ev, log }) => {
  const T = report(log); await ev(HELP); let r;
  // ---------------------------------------------------------------- Warlord
  await ev(`GO('warlord')`);
  r = await ev(`CL();PUT(0,12);const f=FO(6,3);RUN(0.02);const z=HERO().pos.z;CAST('q');CTL().keys.f=1;RUN(1.8);CTL().keys.f=0;const n=f.map(e=>HITS.get(e)?.n||0);return {hits:n,moved:R(HERO().pos.z-z),cd:R(HERO().cd.q),alive:f.filter(e=>e.alive).length}`);
  T.ok('Whirlwind: several blows on everybody around, walking while spinning', r.hits.filter((n) => n >= 2).length >= 5 && r.moved > 1 && r.cd > 5, r);
  r = await ev(`CL();PUT(0,12);const a=FO(5,5,'infantry',2),b=FO(1,5,'ogre',1,1.6);RUN(0.02);const d0=a.map(e=>e.position.distanceTo(HERO().pos));CAST('e',b[0].position.clone(),b[0]);let st=0;RUN(1.6,()=>{st=Math.max(st,a.filter(e=>e.stunT>0).length)});const s=(e)=>R(HITS.get(e)?.sum||0,0);return {foot:a.map(s),giant:s(b[0]),stunned:st,pushed:R(a.reduce((m,e,i)=>m+e.position.distanceTo(HERO().pos)-d0[i],0)/5)}`);
  T.ok('Groundbreaker: shockwave hits all, staggers, extra damage to large enemies', r.foot.filter((v) => v > 30).length >= 4 && r.stunned >= 4 && r.giant > Math.max(...r.foot) * 1.15, r);
  r = await ev(`CL();PUT(0,12);const u=SQ('sword',6,3,10);RUN(0.5);const b=[game.auras.on(u[0],'damage'),game.auras.on(u[0],'rate')];CAST('r');let ch=0;RUN(1.5,()=>{ch=Math.max(ch,u.filter(x=>/cheer|rally|victory|salute/.test(String(x.cname||x.clip?.name||x.anim||x.state||''))).length)});const a=[game.auras.on(u[0],'damage'),game.auras.on(u[0],'rate')];RUN(3);return {n:u.length,before:b,after:a.map(v=>R(v,2)),drums:SND.filter(n=>n==='heroDrums').length,cheering:ch}`);
  T.ok('Battle Cry: soldiers nearby hit harder and faster, war drums beat', r.n === 6 && r.after[0] >= 1.2 && r.after[1] >= 1.15 && r.drums >= 1, r);
  r = await ev(`CL();PUT(0,8);const a=FO(7,6,'infantry',0.7),b=FO(2,4,'infantry',1,3.14);RUN(0.02);CAST('f',a[3].position.clone(),a[3]);RUN(3.2);return {ahead:a.map(e=>R(HITS.get(e)?.sum||0,0)),behind:b.map(e=>R(HITS.get(e)?.sum||0,0)),ult:R(HERO().ult,2)}`);
  T.ok('King’s Wrath: a wave forward through many, nobody behind him', r.ahead.filter((v) => v > 80).length >= 5 && r.behind.every((v) => v === 0) && r.ult === 0, r);
  // ---------------------------------------------------------------- Archmage
  await ev(`GO('archmage')`);
  r = await ev(`CL();PUT(0,8);const b=FO(1,16,'brute')[0],o=FO(2,16,'infantry',0.5);RUN(0.02);CAST('q',b.position.clone(),b);RUN(1.4);return {brute:R(HITS.get(b)?.sum||0,0),others:o.map(e=>HITS.get(e)?.n||0),cd:HERO().cdMax.q}`);
  T.ok('Arcane Bolt: one precise shot, high damage, nobody else hurt', r.brute > 110 && r.others.every((n) => n === 0), r);
  r = await ev(`CL();PUT(0,6);const a=FO(6,14,'infantry',0.5),far=FO(1,24)[0],o=FO(1,14,'ogre',0.1,0.2)[0];RUN(0.02);const c=a[2].position.clone();CAST('e',c,a[2]);RUN(1.3);const f=a.filter(e=>e.frostT>0||!e.alive),p=f.map(e=>e.position.clone());RUN(1);return {frozen:f.length,moved:R(f.reduce((m,e,i)=>m+(e.alive?e.position.distanceTo(p[i]):0),0)/Math.max(1,f.length),2),far:far.frostT||0,ogre:[R(o.frostT||0),R(o.frostK??o.frostFactor??0,2)]}`);
  T.ok('Frost Prison: freezes everybody in the circle, nobody outside', r.frozen >= 5 && r.moved < 0.3 && !(r.far > 0), r);
  r = await ev(`CL();PUT(0,8);const u=SQ('sword',5,0,16);RUN(0.5);CAST('r',u[0].position.clone());RUN(1.1);const w=game.hero.wards[0],p0=w&&w.pool,h0=u[0].hp;game.damage.applyDamage(u[0],50,null,{type:'slash'});const lost=h0-u[0].hp,pool=w&&p0-w.pool;let hit=null;const A=new game.camera.position.constructor(w.position.x,w.position.y+3,w.position.z+22);const s0=SND.length;game.projectiles.fire({type:'arrow',from:A,to:u[1].position.clone().setY(13.2),speed:40,damage:30,team:'attacker',source:null,onImpact:(p,e)=>{hit=e}});const h1=u.map(x=>x.hp);RUN(1.2);const arrow=u.map((x,i)=>h1[i]-x.hp).reduce((a,b)=>a+b,0);return {ward:!!w,lost:R(lost),pool:R(pool),arrowHurt:R(arrow),swallowed:SND.includes('heroWardHit')}`);
  T.ok('Arcane Shield: soldiers inside keep nine tenths, shots are swallowed', r.ward && r.lost < 8 && r.pool > 0 && r.arrowHurt <= 0 && r.swallowed, r);
  r = await ev(`CL();PUT(0,8);const k=game.world.keep;CAST('r',k.position.clone());RUN(1.1);const w=game.hero.wards[0],h=k.hp;game.damage.applyDamage(k,100,null,{type:'siege'});const lost=h-k.hp;w.drain(1e5);RUN(0.2);const h2=k.hp;game.damage.applyDamage(k,100,null,{type:'siege'});return {radius:R(w.radius),lost:R(lost),after:R(h2-k.hp),left:game.hero.wards.length}`);
  T.ok('Arcane Shield over the keep, breaks when its strength is used up', r.radius > 15 && r.lost < r.after * 0.2 && r.left === 0, r);
  r = await ev(`CL();PUT(0,4);const a=FO(10,17,'infantry',0.7);RUN(0.02);const c=a[5].position.clone();CAST('f',c,a[5]);RUN(4.6);return {hit:a.map(e=>R(HITS.get(e)?.sum||0,0)),dead:a.filter(e=>!e.alive).length,ult:R(HERO().ult,2),snd:SND.includes('heroCataclysm')}`);
  T.ok('Arcane Cataclysm: explosion over the chosen area', r.hit.filter((v) => v > 0).length >= 9 && r.dead >= 8 && r.snd && r.ult < 0.05, r);
  // ---------------------------------------------------------------- Ranger
  await ev(`GO('ranger')`);
  r = await ev(`CL();PUT(0,4);const a=[8,10,12,14,16].map(r=>FO(1,r)[0]);a.forEach(e=>game.enemies.applyStatus(e,'stun',{duration:3}));RUN(0.02);CAST('q',a[0].position.clone(),a[0]);RUN(1.6);return {hit:a.map(e=>R(HITS.get(e)?.sum||0,0)),armour:a.map(e=>R(e.armor,2)),hp:a.map(e=>R(e.hp,0))}`);
  T.ok('Piercing Shot: goes through several enemies in a line', r.hit.filter((v) => v > 30).length >= 3, r);
  r = await ev(`CL();PUT(0,4);const a=FO(7,14,'infantry',0.45);RUN(0.02);CAST('e',a[3].position.clone(),a[3]);RUN(1.6);return {hit:a.map(e=>R(HITS.get(e)?.sum||0,0)),burning:a.filter(e=>e.burnT>0||!e.alive).length}`);
  T.ok('Explosive Arrow: bursts among a group', r.hit.filter((v) => v > 30).length >= 4, r);
  r = await ev(`CL();game.economy.earn?.(4000);const t=game.defense.place?game.defense.place('archer',12,12,{free:true}):null;PUT(0,8);const near=FO(3,24,'infantry',0.3),m=FO(1,34,'brute')[0];RUN(0.02);CAST('r',m.position.clone(),m);RUN(0.7);const h=m.hp;game.damage.applyDamage(m,20,null,{type:'magic'});const taken=h-m.hp,u=SQ('archer',5,4,10);RUN(2.5);const tg=u.map(x=>x.target).filter(Boolean),tw=game.defense.structures.filter(s=>s.kind==='tower'||s.men);return {marked:R(m.markT||0),takes:R(taken),archersOnIt:tg.filter(x=>x===m).length+'/'+tg.length,towerTargets:tw.map(s=>(s.targets||[s.target]).map(x=>x===m)),place:!!t}`);
  T.ok('Hunter’s Mark: the marked enemy takes more damage', r.marked > 5 && r.takes > 20, r);
  r = await ev(`CL();PUT(0,4);const a=FO(9,16,'infantry',0.6);RUN(0.02);CAST('f',a[4].position.clone(),a[4]);RUN(5.5);return {n:a.map(e=>HITS.get(e)?.n||0),sum:a.map(e=>R(HITS.get(e)?.sum||0,0))}`);
  T.ok('Rain of Arrows: volley after volley on the chosen area', r.n.filter((n) => n >= 2).length >= 6, r);
  // ---------------------------------------------------------------- Paladin
  await ev(`GO('paladin')`);
  r = await ev(`CL();PUT(0,12);const u=SQ('sword',6,2,10);RUN(0.5);u.forEach(x=>x.hp=x.maxHp*0.4);HERO().e.hp=200;const h=u.map(x=>x.hp),me=200;CAST('q');RUN(3);return {gain:u.map((x,i)=>R(x.hp-h[i],0)),max:u[0].maxHp,self:R(HERO().e.hp-me,0)}`);
  T.ok('Healing Light: soldiers nearby and the paladin recover', r.gain.filter((g) => g > 30 || g >= r.max * 0.5).length >= 5 && r.self > 20, r);
  r = await ev(`CL();PUT(0,12);const u=SQ('sword',4,1,11);RUN(0.4);CAST('e');RUN(1.2);const h=u[0].hp;game.damage.applyDamage(u[0],40,null,{type:'slash'});const lost=h-u[0].hp;const c=HERO().pos,h1=u.map(x=>x.hp),A=new game.camera.position.constructor(c.x,c.y+3,c.z+22);game.projectiles.fire({type:'arrow',from:A,to:u[1].position.clone().setY(13.2),speed:40,damage:30,team:'attacker',source:null});RUN(1.2);const f=FO(1,9)[0];return {lost:R(lost),arrowHurt:R(u.reduce((a,x,i)=>a+h1[i]-x.hp,0)),auras:game.auras.list.map(a=>a.id)}`);
  T.ok('Divine Barrier: halves blows and stops shots over an area', r.lost > 0 && r.lost < 24 && r.arrowHurt <= 0, r);
  r = await ev(`CL();PUT(0,20);const u=SQ('sword',4,2,18),g=game.world.gate;RUN(0.4);const hit=(e,a)=>{const h=e.hp;game.damage.applyDamage(e,a,null,{type:'slash'});return h-e.hp};const b=[hit(u[0],10),hit(g,20)];CAST('r');RUN(1.2);const a=[hit(u[0],10),hit(g,20)];return {soldier:[R(b[0]),R(a[0])],gate:[R(b[1]),R(a[1])],snd:SND.includes('heroValor')}`);
  T.ok('Shield of Valor: troops and structures take less', r.soldier[1] < r.soldier[0] * 0.8 && r.gate[1] < r.gate[0] * 0.8, r);
  r = await ev(`CL();PUT(0,14);const u=SQ('sword',6,2,12),g=game.world.gate,k=game.world.keep;RUN(0.4);game.damage.applyDamage(g,g.maxHp*0.4,null,{type:'siege'});u.forEach(x=>x.hp=x.maxHp*0.3);const h=u.map(x=>x.hp),gh=g.hp;const f=FO(4,5,'infantry',1);CAST('f');RUN(3.4);const hh=u[0].hp;game.damage.applyDamage(u[0],10,null,{type:'slash'});return {gain:u.map((x,i)=>R((x.hp-h[i])/x.maxHp,2)),gate:R((g.hp-gh)/g.maxHp,2),taken:R(hh-u[0].hp),foes:f.map(e=>R(HITS.get(e)?.sum||0,0))}`);
  T.ok('Divine Intervention: restores friends, mends the walls, strengthens the defence', r.gain.filter((g) => g >= 0.4).length >= 5 && r.gate > 0.03 && r.taken < 8, r);
  T.end();
};
