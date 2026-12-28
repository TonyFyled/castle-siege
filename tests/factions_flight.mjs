// The Overlord's flight: at two thirds of his life he takes wing, burns lines across the defences and lands again. Heights, damage and pictures.
export default async ({ page, ev, ff, cam, shot, night, log }) => {
  await ev(`game.state.startGame(); game.economy.addGold(99999,'t'); window.HIT={}; game.bus.on(game.EV.DAMAGE,({target,amount,source})=>{ if(source&&source.type==='overlord'&&target.team!=='attacker') HIT[target.kind||'?']=Math.round((HIT[target.kind||'?']||0)+amount); });
    for (const s of [['archer',-9,46],['archer',9,46],['cannon',-20,44],['cannon',20,44]]) game.defense.place(s[0],{x:s[1],z:s[2]},0); game.enemies.need("overlord"); window.U=game.enemies.spawn('overlord',{x:0,z:72},{level:19}); return 1`);
  await page.addStyleTag({ content: '#ui,.cs{visibility:hidden !important}' }); await night(1); await ff(6); await ev('game.damage.applyDamage(U,U.hp*0.42,null,{type:"siege",point:U.position}); return 1');
  let top = 0, up = 0, runs = 0, was = false, landed = null, pics = 0; for (let i = 0; i < 160 && landed === null; i++) {
    await ff(0.25); const s = await ev('return {h:U.position.y-game.world.heightAt(U.position.x,U.position.z), y:U.position.y, x:U.position.x, z:U.position.z, fly:U.fly, run:!!U.strafe&&U.strafe.t>0.5, stage:U.stage, alive:U.alive}');
    top = Math.max(top, s.h); if (s.h > 3) up += 0.25; if (s.run && !was) { runs++; if (pics++ < 2) { await cam([s.x + 15, s.y + 3, s.z + 17, s.x, s.y + 2.4, s.z]); await shot(`shots/factions/flight${pics}.png`); } } was = s.run; if (up > 2 && !(s.fly > 0) && s.h < 1) landed = +(i * 0.25).toFixed(2); if (!s.alive) break;
  }
  log((top > 6 && runs >= 2 && landed !== null ? 'ok   ' : 'FAIL ') + 'the Overlord flies, burns and lands', JSON.stringify({ top: +top.toFixed(1), secondsUp: up, runs, landed, hit: await ev('return HIT') }));
};
