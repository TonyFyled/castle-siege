// The Iron Legion in the merged game: composition of a real night, close look, soldiers against legionaries, the General arrives and can die.
import { setup } from './qa-lib.mjs';
export default async (T) => {
  const { ev, ff, cam, shot, log } = T, { ok, cnt, newGame, done } = await setup(T, 'legion');
  await newGame(6000); await ff(0.3); const c = await ev(`return [4,5].map(n=>{const p=game.waves.preview(n);return [n,p.faction,p.factionName,p.bossTitle||null,JSON.stringify(game.waves.composition(n)).slice(0,260)]})`); log(JSON.stringify(c));
  ok('F1', 'Night 4 belongs to the Iron Legion', JSON.stringify(c[0]).includes('iron')); ok('F2', 'Night 5 brings the General', /general/i.test(JSON.stringify(c[1])));
  await ev(`game.army.spawnSquad('sword',6,{free:true,pos:{x:0,z:118}}); game.army.spawnSquad('spear',6,{free:true,pos:{x:6,z:118}}); game.waves.jump?game.waves.jump(5):(game.waves.wave=4); game.waves.startNextWave()`); await ff(16);
  const types = await ev(`const o={}; for(const g of game.waves.composition(5).groups) o[g.type]=(o[g.type]||0)+g.count; return o`); log('night 5', JSON.stringify(types)); ok('F3', 'Night 5 has at least four kinds of legionary', Object.keys(types).length >= 4);
  const p = await ev(`const L=game.enemies.getActiveEnemies(); const e=L.reduce((a,b)=>a.position.z<b.position.z?a:b); return [e.position.x,e.position.y,e.position.z]`); await cam([p[0] + 7, p[1] + 4.5, p[2] - 9, p[0], p[1] + 1.2, p[2] + 6]); await shot('shots/exp/legion1.png');
  await ff(16); const f = await ev(`return {foes:game.enemies.getActiveEnemies().length, hurt:game.enemies.getActiveEnemies().filter(e=>e.hp<e.maxHp).length, men:game.army.units.length, menHurt:game.army.units.filter(u=>u.hp<u.maxHp).length, kills:game.army.kills}`); ok('F4', 'Soldiers and legionaries hurt each other', (f.hurt > 0 || f.kills > 0) && (f.men < 12 || f.menHurt > 0), JSON.stringify(f)); await cam([15, 14, 104, 3, 3, 122]); await shot('shots/exp/legion2.png');
  const b = await ev(`const b=game.enemies.getActiveEnemies().find(e=>e.isBoss||e.def.boss||/general/i.test(e.type)); window.BO=b; return b?[b.type,b.name||b.def.name,Math.round(b.hp),b.position.x,b.position.y,b.position.z]:null`); ok('F5', 'The General is on the field', b, JSON.stringify(b));
  if (b) { await cam([b[3] + 4.5, b[4] + 3.4, b[5] - 7.5, b[3], b[4] + 1.8, b[5]]); await shot('shots/exp/legion3.png'); await ev(`game.damage.applyDamage(BO,1e6,null,{})`); await ff(1.5); ok('F6', 'Boss death reaches the kingdom', (await cnt('faction:boss-defeated')) > 0); }
  await ev(`game.reset()`); await ff(0.4); ok('F7', 'Reset clears the field', await ev(`return game.enemies.getActiveEnemies().length===0`)); done();
};
