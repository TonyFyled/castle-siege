// Selecting, moving, fighting, growing, equipping, falling and rising.   node tools/run.mjs --own heroes --script tests/heroes-core.mjs   (PART=a|b, default both)
import { HELP, report } from './heroes-lib.mjs';
export default async ({ ev, log }) => {
  const T = report(log), part = process.env.PART || 'ab'; await ev(HELP); let r;
  if (part.includes('a')) {
    // ------------------------------------------------------------ all four: select, walk, turn, sprint, jump aside, attack
    for (const id of ['warlord', 'archmage', 'ranger', 'paladin']) {
      r = await ev(`const ok=GO('${id}');CL();PUT(0,10);const H=HERO(),C=CTL(),p=H.pos.clone();C.key('KeyW',true,{});let t90=0,t=0;RUN(1.5,(dt)=>{t+=1/60;if(!t90&&H.vel.length()>H.def.stats.speed*0.9)t90=t});const v=H.vel.length();C.key('ShiftLeft',true,{});RUN(0.8);const s=H.vel.length();C.key('ShiftLeft',false,{});C.key('KeyW',false,{});let stop=0;t=0;RUN(1,()=>{t+=1/60;if(!stop&&H.vel.length()<0.4)stop=t});const fwd=H.pos.z-p.z;PUT(0,10);C.key('KeyD',true,{});RUN(0.6);C.key('KeyD',false,{});const side=H.pos.x;RUN(0.3);const q=H.pos.clone();KEY('Space');RUN(0.1);const inv=H.iT>0;RUN(0.9);return {ok,id:game.hero.id,ctl:game.hero.controlling,v:R(v,2),t90:R(t90,2),sprint:R(s,2),stop:R(stop,2),fwd:R(fwd),side:R(side),dodge:R(H.pos.distanceTo(q)),inv}`);
      T.ok(`${id}: chosen, controlled, walks, sprints, stops, dodges with safe frames`, r.ok && r.id === id && r.ctl && r.v > 5 && r.t90 < 0.45 && r.sprint > r.v * 1.2 && r.stop < 0.4 && r.fwd > 8 && Math.abs(r.side) > 1.5 && r.dodge > 2.5 && r.inv, r);
      r = await ev(`CL();PUT(0,10);HITS.clear();const e=FO(1,${id === 'warlord' || id === 'paladin' ? 3 : 10},'brute')[0];RUN(0.05);const h=e.hp;const times=[];let last=0,t=0;RUN(3.2,(dt)=>{t+=1/60;if(Math.floor(t/0.12)!==Math.floor((t-1/60)/0.12))LMB();const n=HITS.get(e)?.n||0;if(n>last){times.push(R(t,2));last=n}});CTL().pointer('down',{button:2});RUN(0.12);CTL().pointer('up',{button:2});RUN(1.2);return {dealt:R(HITS.get(e)?.sum||0,0),blows:times,after:HITS.get(e)?.n||0}`);
      T.ok(`${id}: combination of basic blows lands on time`, r.blows.length >= 4 && r.dealt > 100, r);
    }
    // ------------------------------------------------------------ cooldowns, ultimate, refusing
    r = await ev(`GO('warlord');CL();PUT(0,10);const H=HERO();H.ult=0;const a=H.act('f');H.charge(0.4);const mid=H.ult;H.charge(0.7);const full=H.ult;CAST('q');RUN(2);const cd=H.cd.q;const again=H.ready('q');RUN(cd+0.1);return {emptyUlt:!!a&&H.action&&H.action.name==='f',mid:R(mid,2),full:R(full,2),cd:R(cd),again,later:H.ready('q')}`);
    T.ok('Cooldowns run and refuse; the ultimate needs a full meter', !r.emptyUlt && r.mid > 0.3 && r.full === 1 && !r.again && r.later, r);
    r = await ev(`CL();PUT(0,10);const H=HERO();H.ult=0;const e=FO(1,3,'brute')[0];RUN(0.05);H.strike(e,130,{type:'slash'});const d=H.ult;H.ult=0;game.damage.applyDamage(H.e,120,e,{type:'slash'});return {dealt:R(d,3),taken:R(H.ult,3),hp:R(H.e.hp),max:R(H.e.maxHp)}`);
    T.ok('Ultimate charges from damage dealt and taken; armour softens blows', r.dealt > 0 && r.taken > 0 && r.max - r.hp < 118, r);
    r = await ev(`CL();PUT(0,10);const H=HERO();H.e.hp=100;RUN(3);const a=H.e.hp;RUN(9);return {soon:R(a),later:R(H.e.hp)}`); T.ok('Health returns after a while without blows', r.later > r.soon + 20, r);
  }
  if (part.includes('b')) {
    // ------------------------------------------------------------ levels, skills
    r = await ev(`GO('warlord');CL();const H=HERO(),m0=H.e.maxHp,d0=H.num('q','damage');let ups=0;const f=()=>ups++;game.bus.on('hero:level-up',f);H.gainXp(2000);RUN(0.5);const o={level:H.level,points:H.data.points,ups,hp:[R(m0,0),R(H.e.maxHp,0)],saved:game.progress.heroData('warlord').level,q:[R(d0),R(H.num('q','damage'))]};return o`);
    T.ok('Experience raises levels, health, damage and gives points; it is saved', r.level > 5 && r.points >= r.level - 1 && r.hp[1] > r.hp[0] && r.saved === r.level && r.q[1] > r.q[0], r);
    r = await ev(`const H=HERO();const b=H.def.tree,o={};const q0=H.num('q','damage');o.rank=H.rankUp('q');o.q=[R(q0),R(H.num('q','damage'))];o.edge=[0,1,2].map(()=>H.learnNode(b[0].nodes[0],b[0]));o.more=H.learnNode(b[0].nodes[0],b[0]);o.deep=b[0].nodes.slice(1).map(n=>H.learnNode(n,b[0]));o.fork=[b[0].nodes[2],b[0].nodes[3]].map(n=>H.skill(n.id));o.pts=H.data.points;o.sk=JSON.stringify(H.data.skills);H.respec();o.back=[H.data.points,Object.keys(H.data.skills).length];return o`);
    T.ok('Skill tree: ranks, gates, a fork that lets one of two be learned, taking points back', r.rank && r.q[1] > r.q[0] && r.edge.every(Boolean) && !r.more && r.fork.reduce((a, b) => a + b, 0) <= 1 && r.back[1] === 0 && r.back[0] > r.pts, r);
    // every node of every hero changes something the rules read
    r = await ev(`const out=[];for(const id of ['warlord','archmage','ranger','paladin']){GO(id,false);const H=HERO();H.data.level=20;H.data.points=99;for(const b of H.def.tree)for(const n of b.nodes){H.data.skills={};const was=JSON.stringify(H.sk);H.data.skills[n.id]=1;H.learn();if(JSON.stringify(H.sk)===was)out.push(id+':'+n.id);H.data.skills={};H.learn();}FRESH(id);H.load();}return out`);
    T.ok('Every skill of every hero feeds a value into the rules', r.length === 0, r);
    // ------------------------------------------------------------ equipment
    r = await ev(`const I=game.progress.kingdom.items||game.progress.items;GO('warlord');const H=HERO(),a=[H.e.maxHp,H.num('f','damage')];const got=['fallenKing','dragonhide','arcaneCrystal'].map(id=>{const g=I.give(id);return g&&(g.uid||g)});const res=got.map(uid=>I.wear('warlord',uid).ok);RUN(0.4);const L=game.progress.loadout('warlord');const b=[H.e.maxHp,H.num('f','damage')];return {got,res,look:L.weapon&&L.weapon.look.shape+'/'+(L.armour&&L.armour.look.shape)+'/'+(L.accessory&&L.accessory.look.shape),hp:[R(a[0],0),R(b[0],0)],wrath:[R(a[1],0),R(b[1],0)]}`);
    T.ok('Equipment: look changes, health and ability damage rise', r.res.every(Boolean) && r.look === 'kingsword/dragonhide/crystal' && r.hp[1] > r.hp[0] && r.wrath[1] > r.wrath[0], r);
    // ------------------------------------------------------------ defeat and return
    r = await ev(`GO('warlord');CL();PUT(0,20);const H=HERO(),o={};let ev1=0,ev2=0;game.bus.on('hero:knocked-down',()=>ev1++);game.bus.on('hero:revived',()=>ev2++);const e=FO(1,3)[0];game.damage.applyDamage(H.e,99999,e,{type:'slash'});RUN(1);o.down=H.down;o.ctl=game.hero.controlling;o.wait=R(H.downMax,0);o.cost=H.cost;CL();NIGHT(1);RUN(0.2);const c0=H.downT;RUN(3);o.rate=R((c0-H.downT)/3,2);game.hero.pay?.();game.economy.earn?.(500);const g0=game.economy.gold;o.paid=H.payUp();o.spent=R(g0-game.economy.gold,0);RUN(2.5);o.up=!H.down&&H.e.alive;o.hp=R(H.e.hp/H.e.maxHp,2);o.at=[R(H.pos.x),R(H.pos.z)];game.damage.applyDamage(H.e,99999,null,{type:'slash'});RUN(0.5);if(!H.down)game.damage.applyDamage(H.e,99999,null,{type:'slash'});RUN(3);if(!H.down){game.damage.applyDamage(H.e,99999,null,{type:'slash'});RUN(0.3)}o.cost2=H.cost;o.wait2=R(H.downMax,0);RUN(H.downT+2.5);o.self=!H.down;o.hp2=R(H.e.hp/H.e.maxHp,2);o.ev=[ev1,ev2];return o`);
    T.ok('Defeat: knocked down, timer, gold buys the return, second fall costs more and lasts longer', r.down && r.paid && r.spent === r.cost && r.up && r.cost2 > r.cost && r.wait2 > r.wait && r.self && r.ev[0] >= 2 && r.ev[1] >= 2, r);
  }
  T.end();
};
