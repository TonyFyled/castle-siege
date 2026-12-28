// Weather in real combat on the merged game: walking pace, damage of each kind and reach are measured, not read from the table. Then a combination, expiry and the end at dawn.
import { setup } from './qa-lib.mjs';
export default async (T) => {
  const { ev, ff, log } = T, { ok, newGame, done } = await setup(T, 'weather');
  const lab = async (id) => { await newGame(5000); await ff(0.3); if (id) { for (const x of [].concat(id)) await ev(`return game.events.trigger('${x}',{force:true,quiet:true})`); await ff(9); }
    return ev(`const o={}; const A=game.defense.structures[0]||game.defense.place('archer',{x:14,z:20},0); o.reach=+game.defense.stat(A,'range').toFixed(2);
      const e=game.enemies.spawn('infantry',{x:0,z:120},{lane:'center'}); for(let i=0;i<60;i++) game.simulate(1/60); const z0=[e.position.x,e.position.z]; for(let i=0;i<180;i++) game.simulate(1/60); o.pace=+(Math.hypot(e.position.x-z0[0],e.position.z-z0[1])/3).toFixed(2);
      for (const t of ['fire','frost','lightning','holy','arcane','physical']) { const b=game.enemies.spawn('brute',{x:20,z:130},{lane:'center'}); const h=b.hp; game.damage.applyDamage(b,50,null,{type:t,damageType:t}); o[t]=+(h-b.hp).toFixed(1); } return o`); };
  const clear = await lab(null), rain = await lab('rain'), storm = await lab('storm'), snow = await lab('blizzard'), blood = await lab('bloodmoon'), arc = await lab('arcanestorm'); log(JSON.stringify({ clear, rain, storm, snow, blood, arc }));
  const less = (a, b, k) => a[k] < b[k] * 0.97, more = (a, b, k) => a[k] > b[k] * 1.03;
  ok('W1', 'Rain: fire weaker, reach shorter, enemy slower', less(rain, clear, 'fire') && less(rain, clear, 'reach') && less(rain, clear, 'pace')); ok('W2', 'Storm: lightning stronger, fire weaker', more(storm, clear, 'lightning') && less(storm, clear, 'fire')); ok('W3', 'Blizzard: frost stronger, everybody slower', more(snow, clear, 'frost') && less(snow, clear, 'pace')); ok('W4', 'Blood Moon: holy stronger, enemy faster', more(blood, clear, 'holy') && more(blood, clear, 'pace')); ok('W5', 'Arcane Storm: arcane damage stronger', more(arc, clear, 'arcane'));
  // a combination: fog under a blood moon
  await newGame(3000); const c = await ev(`game.waves.wave=8; const a=game.events.trigger('bloodmoon',{force:true,quiet:true}), b=game.events.trigger('fog',{force:true,quiet:true}); return [a,b,game.events.active.map(e=>e.id),+game.mods.mul('tower.range').toFixed(3),+game.mods.mul('enemy.damage').toFixed(3)]`); ok('W6', 'Fog and Blood Moon act together', c[2].length === 2 && c[3] < 0.9 && c[4] > 1.1, JSON.stringify(c));
  await ev(`game.state.startNight?.(); if(game.state.building) game.waves.startNextWave(); for (const e of game.events.active) e.left=4`); await ff(14); const x = await ev(`return [game.events.active.length,game.mods.mul('tower.range'),game.mods.mul('enemy.damage')]`); ok('W7', 'Both expire and the numbers go back', x[0] === 0 && x[1] === 1 && x[2] === 1, JSON.stringify(x)); done();
};
