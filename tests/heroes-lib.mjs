// Shared by the hero tests: helpers inside the page, and a list of PASS/FAIL lines.
export const HELP = `window.RUN=(s,each)=>{const n=Math.round(s*60);for(let i=0;i<n;i++){game.simulate(1/60);each&&each(i/60);}};
window.CL=()=>{for(const e of [...game.enemies.queryRadius(0,0,400,[])]) game.damage.applyDamage(e,1e7,null,{});RUN(0.3);};
window.HERO=()=>game.hero.hero;window.CTL=()=>game.hero.control;
window.FO=(n,r,type='infantry',arc=6.283,mid=0)=>{const p=HERO().pos,o=[];for(let i=0;i<n;i++){const a=mid+(arc>6?i/n*arc:(n>1?(i/(n-1)-0.5)*arc:0));const e=game.enemies.spawn(type,{x:p.x+Math.sin(a)*r,y:p.y,z:p.z+Math.cos(a)*r});o.push(e);}return o;};
window.PUT=(x,z,yaw=0)=>{const H=HERO();H.endAction();H.pos.set(x,game.paths.surfaceAt(x,z,13),z);H.vel.set(0,0,0);H.push.set(0,0,0);H.yaw=yaw;CTL().yaw=yaw;CTL().pitch=0.16;H.e.hp=H.e.maxHp;for(const k in H.cd)H.cd[k]=0;RUN(0.5);};
window.LMB=()=>{CTL().pointer('down',{button:0});CTL().pointer('up',{button:0});};
window.KEY=(k,up=true)=>{CTL().key(k,true,{});if(up)CTL().key(k,false,{});};
window.OPEN=()=>Object.defineProperty(game.hero,'unlocked',{value:()=>true,configurable:true});
window.FRESH=(id)=>{const d=game.progress.heroData(id);d.level=1;d.xp=0;d.points=0;d.skills={};};
window.GO=(id,ctl=true)=>{game.reset();RUN(0.1);game.ui.testVisible=true;OPEN();FRESH(id);game.hero.choose(id);game.state.startGame();RUN(0.4);const ok=ctl?game.hero.takeControl():true;RUN(1);return ok;};
window.SND=[];{const p=game.audio.play;game.audio.play=function(n,...a){SND.push(n);if(SND.length>400)SND.splice(0,200);return p.call(this,n,...a);};}
window.HITS=new Map();game.bus.on('damage:dealt',({target,amount,source})=>{if(game.hero.active&&source===game.hero.active){const h=HITS.get(target)||{n:0,sum:0};h.n++;h.sum+=amount;HITS.set(target,h);}});
window.CAST=(s,point,target)=>{HITS.clear();SND.length=0;const H=HERO();for(const k in H.cd)H.cd[k]=0;if(s==='f')H.ult=1;return H.act(s,{point:point||H.pos.clone(),target:target||null});};
window.SQ=(cls,n,x,z)=>{const s=game.army.spawnSquad(cls,n,{free:true,pos:{x,y:12,z}});return s?s.units:[];};
window.NIGHT=(n=1,full=false)=>{game.waves.wave=n-1;game.waves.startNextWave();if(full)for(let i=0;i<40&&game.state.phase!=='night';i++)RUN(0.5);else if(game.state.phase!=='night')game.state.set('night');};
window.R=(v,d=1)=>+(+v).toFixed(d);`;
export function report(log) {
  let good = 0, bad = 0; const ok = (name, pass, detail = '') => { if (pass) good++; else bad++; log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : '  · ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`); return pass; };
  return { ok, end() { log(`${good} passed, ${bad} failed`); if (bad) throw new Error(`${bad} hero checks failed`); } };
}
