// verifies the shared layer: modifiers, prices, run events, defenders, tools, camera rig, pages, docks, combat words
export default async ({ page, ev, ff, shot, log }) => {
  let bad = 0; const ok = (n, p, d = '') => { if (!p) bad++; log(`${p ? 'PASS' : 'FAIL'} ${n}${d !== '' ? ' — ' + JSON.stringify(d) : ''}`); };
  await ev(`game.ui.testVisible=true; window.L=[]; for (const k in game.EV) game.bus.on(game.EV[k],(d)=>{ if (/RUN|DAY|NIGHT|WAVE_DONE|CAMERA/.test(k)) L.push(k+(d&&d.reason?':'+d.reason:'')); });
    game.ui.addIcon('testic','<circle cx="12" cy="12" r="8"/>'); window.hits=0; game.ui.addDock({id:'t1',icon:'testic',label:'Army',key:'V',run(){hits++},badge:()=>3}); game.ui.addDock({id:'t2',icon:'power',label:'Research',run(){}}); game.ui.addDock({id:'t3',icon:'shield',label:'Relics',run(){}}); game.ui.addDock({id:'t4',icon:'skull',label:'Enemy',run(){}});
    const h=game.ui.dom.h; game.ui.addPage('tp', h('div',{class:'veil'}, h('div',{class:'vellum sheet'}, h('header',null,h('h2',null,'Test page'),h('p',null,'sub'),h('div',{class:'tabs'},h('button',{class:'on'},'One'),h('button',null,'Two'))), h('div',{class:'body scroll'},'body text'), h('div',{class:'foot'},game.ui.menus.item('Close',()=>game.ui.back())))),'Test',{onOpen(){L.push('open')},onClose(){L.push('close')}});
    game.ui.slot('events').append(h('div',{class:'chip',html:game.ui.icon('sun')+'Blood Moon <small>0:40</small>'}),h('div',{class:'chip',html:game.ui.icon('frost')+'Blizzard <small>1:10</small>'}));
    game.ui.slot('side').append(h('div',{class:'plate',style:'position:relative;padding:1em;width:100%'},'A caravan asks for shelter'));
    game.ui.slot('hero').append(h('div',{class:'plate',style:'position:relative;padding:1em'},'Hero portrait')); game.ui.slot('squads').append(h('div',{class:'chip'},'Squad 1'),h('div',{class:'chip'},'Squad 2')); game.ui.slot('heroBar').append(h('div',{class:'plate',style:'position:relative;padding:1.4em 6em'},'Hero bar'));`);
  await ev(`game.mods.set('t',{'gold.start':{add:100}}); game.state.startGame(); game.hero.reset?.(); game.ui.menus.close();`);
  ok('start gold modifier', await ev(`return game.economy.gold`) === 750, await ev(`return game.economy.gold`));
  ok('run + day events', await ev(`return L.join().includes('RUN_START') && L.join().includes('DAY')`), await ev(`return L`));
  await ev(`game.economy.addGold(5000,'t'); game.defense.place('archer',{x:13,z:24},0); window.T=game.defense.structures[0]; window.b0=[game.defense.stat(T,'damage'),game.defense.stat(T,'range'),T.maxHp,game.world.walls[0].maxHp,game.economy.structCost('cannon'),game.world.keep.maxHp];`);
  await ev(`game.mods.set('t',{'tower.damage':1.5,'tower.archer.range':1.2,'tower.hp':1.25,'wall.hp':1.2,'build.cost':.8,'keep.hp':1.1,'enemy.hp':2,'enemy.taken':.5});`); await ff(0.2);
  const a = await ev(`return [game.defense.stat(T,'damage')/b0[0],game.defense.stat(T,'range')/b0[1],T.maxHp/b0[2],game.world.walls[0].maxHp/b0[3],game.economy.structCost('cannon')/b0[4],game.world.keep.maxHp/b0[5],game.world.walls[0].hp/game.world.walls[0].maxHp]`);
  ok('modifiers reach towers, walls, prices', a.map((v) => v.toFixed(2)).join() === '1.50,1.20,1.25,1.20,0.80,1.10,1.00', a);
  ok('shelf shows effective price', await ev(`return document.querySelectorAll('.tile .cost')[1].textContent === String(game.economy.structCost('cannon'))`));
  // defenders: enemies must see, march to, hit and be able to kill one
  await ev(`const V=game.camera.position.constructor; window.D={ id:'d1', kind:'soldier', type:'swordsman', team:'defender', position:new V(4,0,60), velocity:new V(), radius:.45, height:1.8, hp:60, maxHp:60, armor:0, alive:true, mob:0, threat:1, mass:1, onStatus(){}, onPush(){}, onDeath(){ this.alive=false; } }; D.position.y=game.world.heightAt(4,60); game.defenders.add(D); window.E1=game.enemies.spawn('infantry',new V(2,0,72),{lane:'center'}); window.E2=game.enemies.spawn('archer',new V(8,0,84),{lane:'center'});`);
  const hp = await ev(`return [E1.maxHp]`); await ff(5); const s = await ev(`return {hp:D.hp,alive:D.alive,st:E1.state,tgt:E1.tgt&&E1.tgt.kind,x:E1.position.x,z:E1.position.z,s2:E2.state,t2:E2.tgt&&E2.tgt.kind}`); ok('enemies fight a defender', s.hp < 60, { ...s, hp });
  for (let i = 0; i < 6 && await ev('return D.alive'); i++) await ff(3); ok('defender can die', await ev(`return !D.alive`), await ev(`return D.hp`)); await ev(`game.defenders.remove(D)`);
  // damage classes
  const m = await ev(`const e=game.enemies.spawn('brute',new (game.camera.position.constructor)(0,0,90),{resist:{fire:2,frost:.5}}); game.mods.clear('t'); const h0=e.hp; let info=[]; const off=game.bus.on(game.EV.DAMAGE,(d)=>{if(d.target===e)info.push([d.cls,d.mult,Math.round(d.amount)])}); game.damage.applyDamage(e,20,null,{type:'magic',cls:'fire'}); game.damage.applyDamage(e,20,null,{type:'magic',cls:'frost'}); game.damage.applyDamage(e,20,null,{type:'magic'}); return info`); ok('damage classes', m.length === 3 && m[0][1] === 2 && m[1][1] === 0.5, m);
  await ff(0.1); ok('combat word shown', await ev(`return [...document.querySelectorAll('.cword.on')].map(e=>e.textContent)`).then((l) => l.includes('Weak')), await ev(`return [...document.querySelectorAll('.cword.on')].map(e=>e.textContent)`));
  // tools
  await ev(`window.K=[]; game.build.addTool({priority:1,click(c){K.push('c'+c.button+(c.shift?'s':'')+(c.ground()?'g':''));return c.button===2},dragStart(c){K.push('ds');return true},drag(c){K.push('d')},dragEnd(c){K.push('de'+Math.round(c.x-c.x0))}}); game.enemies.clear&&game.enemies.clear();`);
  await page.mouse.click(800, 420); await page.mouse.click(800, 420, { button: 'right' }); await page.mouse.move(600, 300); await page.mouse.down(); await page.mouse.move(700, 380, { steps: 3 }); await page.mouse.up();
  const k = await ev(`return K`); ok('battlefield tools', k[0] === 'c0g' && k[1] === 'c2g' && k.includes('ds') && k.includes('de100'), k);
  await shot('shots/exp/hud_slots.png');
  // dock, page
  await page.click('.d-t1'); ok('dock button', await ev(`return hits`) === 1);
  await ev(`game.ui.openPage('tp')`); await ev(`game.debug.frame()`); await page.waitForTimeout(450); ok('page opens and pauses', await ev(`return game.paused && game.ui.page==='tp'`)); await shot('shots/exp/page.png'); await page.keyboard.press('Escape'); ok('page closes', await ev(`return !game.paused && !game.ui.page`)); ok('hooks', await ev(`return L.includes('open')&&L.includes('close')`));
  // hero input + camera rig
  await ev(`window.R=[]; window.rider={key(c,d){ if(c==='KeyQ'||c==='KeyW'||c==='Space'){R.push(c+d);return true} },pointer(k,e){R.push(k+e.button)},wheel(){R.push('wheel')},blur(){R.push('blur')}}; window.camR={run(dt,p,l){p.set(0,20,50);l.set(0,12,20);return 55}}; window.c0=game.camera.position.toArray(); window.took=game.cameraCtl.takeover(camR,.3); game.input.take(rider); game.ui.heroMode(true);`);
  await ff(1); await page.keyboard.press('q'); await page.keyboard.press('Space'); await page.mouse.click(800, 400); await page.mouse.wheel(0, 100); await page.keyboard.press('1');
  const r = await ev(`return {R,p:game.camera.position.toArray().map(v=>+v.toFixed(1)),fov:game.camera.fov,mode:game.cameraCtl.mode,placing:game.build.placing,targeting:game.build.targeting}`); ok('hero takes input and camera', r.R.includes('KeyQtrue') && r.R.includes('down0') && r.R.includes('wheel') && Math.abs(r.p[1] - 20) < 0.3 && r.mode === 'rig' && !r.placing && !r.targeting, r);
  await shot('shots/exp/hud_hero.png');
  await ev(`game.input.release(rider); game.ui.heroMode(false); game.cameraCtl.release();`); await ff(2); const c = await ev(`return game.camera.position.toArray().map((v,i)=>Math.abs(v-c0[i]))`); ok('camera returns', Math.max(...c) < 1.5, c);
  await ev(`window.pl=game.cameraCtl.play({dur:1.2,run(t,p,l){p.set(30,30,30);l.set(0,10,0)},onEnd(){L.push('filmend')}})`); await ff(0.9); const f = await ev(`return game.camera.position.toArray()`); await ff(2.2); ok('short film', await ev(`return pl&&L.includes('filmend')&&!game.cameraCtl.intro`), f);
  // run lifecycle
  await ev(`game.world.keep.hp=1; game.damage.applyDamage(game.world.keep,99999,null,{type:'siege'});`); await ff(1); ok('defeat ends the run once', (await ev(`return L.filter(x=>x.startsWith('RUN_ENDED'))`)).join() === 'RUN_ENDED:defeat', await ev(`return L`)); await ev(`game.state.restart()`); await ev(`game.state.toMenu()`); ok('leaving abandons', await ev(`return L.filter(x=>x.startsWith('RUN_ENDED')).join()`) === 'RUN_ENDED:defeat,RUN_ENDED:abandoned');
  ok('modifiers cleared by reset', await ev(`game.mods.set('x',{'tower.damage':3}); game.reset(); return game.mods.mul('tower.damage')`) === 1);
  log(bad ? `${bad} FAILED` : 'ALL PASS');
};
