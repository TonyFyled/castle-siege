// numeric checks of damage + projectiles
export default async ({ ev, ff, cam, shot, log }) => {
  const r = await ev(`
    const V=(x,y,z)=>game.scene.position.clone().set(x,y,z), out={}; game.state.startGame();
    const ev={}; for(const k of ['WALL_STAGE','WALL_BREACH','WALL_REPAIRED','GATE_BREACH','GATE_REPAIRED','KEEP_DESTROYED','KEEP_DAMAGED','NAV_DIRTY']) { ev[k]=0; game.bus.on(game.EV[k],()=>ev[k]++); }
    window.__ev=ev; const w=game.world.walls[1], D=game.damage;
    out.d1=D.applyDamage(w,w.maxHp*.31,null,{type:'siege'}); out.s1=w.stage; D.applyDamage(w,w.maxHp*.4,null,{type:'siege'}); out.s2=w.stage; D.applyDamage(w,99999,null,{type:'siege'}); out.s3=[w.stage,w.breached,w.alive,w.hp]; out.again=D.applyDamage(w,50,null,{}); out.ev1=JSON.parse(JSON.stringify(ev));
    D.heal(w,w.maxHp*.2); out.h1=[w.stage,w.breached]; D.heal(w,w.maxHp*.15); out.h2=[w.stage,w.breached,w.alive]; D.heal(w,99999); out.h3=[w.stage,w.hp]; out.ev2=JSON.parse(JSON.stringify(ev));
    // armour
    const e=game.enemies.spawn('brute',{x:0,z:60},{}); out.pierce=D.applyDamage(e,10,null,{type:'pierce'}); out.siege=D.applyDamage(e,10,null,{type:'siege'}); e.modifyDamage=(a)=>a*.5; out.mod=D.applyDamage(e,10,null,{type:'magic'}); delete e.modifyDamage;
    return out;`);
  log(JSON.stringify(r));
  // accuracy: fire at walkers from a tower height, count hits
  const acc = await ev(`
    const V=(x,y,z)=>game.scene.position.clone().set(x,y,z); let hits=0,n=0; const res={};
    for(const [type,z,sp] of [['arrow',80,46],['cannonball',85,60],['fireball',70,34]]){ hits=0;n=0; game.enemies.reset(); for(let i=0;i<10;i++){ const e=game.enemies.spawn('infantry',{x:-14+i*3,z},{lane:'center'}); }
      game.debug.ff(.5); for(const e of game.enemies.getActiveEnemies()){ n++; game.projectiles.fire({type,from:V(14,24,18),target:e,speed:sp,damage:1,team:'defender',onImpact:(p,h)=>{ if(h) hits++; }}); } game.debug.ff(4); res[type]=[hits,n]; }
    // boulder from a catapult at 85 m at a wall, and one lobbed at a tower behind the wall
    game.enemies.reset(); const w=game.world.walls[4]; const hp0=w.hp; let who=[]; const src=V(43,8,100); src.y=game.world.heightAt(43,100)+4;
    const t=game.defense.place('archer',{x:20,z:14},0);
    game.projectiles.fire({type:'boulder',from:src,target:w,speed:34,damage:150,radius:4,team:'attacker',onImpact:(p,h)=>who.push(h?h.id||h.type:null)});
    game.projectiles.fire({type:'arrow',from:src,target:t,speed:46,damage:11,team:'attacker',onImpact:(p,h)=>who.push(h?h.id||h.type:null)});
    game.projectiles.fire({type:'fireball',from:src,target:game.world.gate,speed:34,damage:60,team:'attacker',onImpact:(p,h)=>who.push(h?h.id||h.type:null)});
    game.debug.ff(6); res.who=who; res.wall=[hp0,w.hp]; res.live=game.projectiles.active.length; return res;`);
  log(JSON.stringify(acc));
  await ev(`game.reset(); game.state.startGame(); const V=(x,y,z)=>game.scene.position.clone().set(x,y,z); let i=0; for(const type of ['arrow','cannonball','boulder','rock','fireball']) { game.projectiles.fire({type,from:V(-4+i*2,30,60),to:V(-4+i*2+8,8,92),speed:20,arc:.05,damage:0,team:'defender'}); i++; } for(let k=0;k<5;k++) game.projectiles.fire({type:'arrow',from:V(-6+k,30,60),to:V(0+k,8,63+k),speed:45,damage:0,team:'defender'}); game.debug.ff(.12);`);
  const p = await ev(`const a=game.projectiles.active; const c=a[2].pos; return [c.x,c.y,c.z]`);
  await cam([p[0] + 2, p[1] + 1.4, p[2] + 7, p[0], p[1], p[2]]); await shot('shots/defense/proj.png');
};
