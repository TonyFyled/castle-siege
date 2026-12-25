// Builds out/timeline.json from the measured voice durations. Everything (picture, sound, subtitles) reads this file.
import fs from 'fs';
const R=new URL('..',import.meta.url).pathname, vo=JSON.parse(fs.readFileSync(R+'audio/vo/vo.json')), FPS=30, q=t=>Math.round(t*FPS)/FPS;
const script=JSON.parse(fs.readFileSync(R+'script/lines.json'));
const L={}; const say=(id,start)=>{const v=vo[id];L[id]={id,who:v.who,start:q(start),end:+(q(start)+v.dur).toFixed(3),dur:v.dur,words:v.words};return L[id].end};
const word=(id,re)=>{const w=L[id].words.find(w=>re.test(w[0]));return q(L[id].start+w[1])};
const M={},S={};
// 1 cold open
M.titleIn=.8;M.titleOut=3.5; say('s1n1',4.0); say('s1c1',12.2); M.interrupt1=L.s1c1.start; say('s1n2',14.4); say('s1c2',15.75); say('s1n3',19.35); S.s1=[0,21];
// 2 habitat. clockZero = first time the countdown reaches zero; the clock runs in real time up to it.
say('s2n1',22.4); say('s2n2',27.1); say('s2n3',33.9); M.quiet=37.8; say('s2c1',38.9); say('s2n4',41.7); M.clockReveal=41.6; M.clockZero=51.6; S.s2=[21,46.6];
// 3 resets
M.buzz1=51.6; say('s3c1',55.0); M.reset1=word('s3c1',/next/i); M.spin1=[58.4,60.1]; M.buzz2=60.1; M.mug2=60.9; say('s3c2',61.4); M.reset2=q(L.s3c2.start+1.0); M.spin2=[63.9,65.0]; M.buzz3=65.0; M.mug3=65.8; M.reset3=66.6; say('s3n1',67.2);
M.pages1=[58.4,61.2]; M.pages2=[63.9,66.0]; S.s3=[46.6,72.8];
// 4 1956
M.captionIn=74.0;M.captionOut=81.0; say('s4n1',75.6); say('s4n2',83.7); M.boardReveal=90.0; say('s4c1',91.3); say('s4n3',94.3); S.s4=[72.8,97.6];
// 5 the line
say('s5c1',99.2); M.markerStart=102.0; M.offBoard=103.6; M.outWindow=106.4; say('s5n1',108.0); M.leaveAtmosphere=112.4; say('s5c2',114.4); M.moonPass=[116.0,119.0]; say('s5n2',118.6); S.s5=[97.6,122.6];
// 6 tuesday
M.spotsOn=123.4; say('s6n1',124.8); M.rise=[129.4,136.0]; M.reveal=136.4; M.drive1=[137.8,140.2]; M.bump1=140.2; say('s6v1',141.3); say('s6c1',143.7); M.back1=[143.2,144.8]; M.drive2=[145.6,147.6]; M.bump2=147.6; say('s6c2',148.6); M.back2=[148.4,149.6]; M.drive3=[149.9,151.2]; M.bump3=151.2; say('s6n2',152.1); M.back3=[155.0,156.4]; M.drive4=[156.8,158.2]; M.bump4=158.2; S.s6=[122.6,159.4];
// 7 closer: clock shows 5 at clock5, then ticks once a second; dies while showing 1
M.vacEnter=160.6; say('s7n1a',165.0); M.clock5=165.9; M.slurp=170.05; M.clockDead=170.75; say('s7n1b',172.6); say('s7c1',175.4); M.cutToBlack=178.6; S.s7=[159.4,180];
const total=180;
// subtitles: split long lines at the spoken word times
const subs=[]; const norm=s=>s.toLowerCase().replace(/[^a-z0-9']/g,'');
for(const l of script.lines){const parts=[L[l.id],L[l.id+'a'],L[l.id+'b']].filter(Boolean);const W=parts.flatMap(p=>(p.words.length?p.words:[['',0,p.dur]]).map(w=>({raw:w[0],w:norm(w[0]),s:p.start+w[1],e:Math.min(p.start+w[2],p.end),pe:p.end})));
  let depth=0;const spoken=W.filter(w=>{if(w.raw.includes('['))depth++;const tag=depth>0;if(w.raw.includes(']'))depth--;return !tag}); let i=0;
  l.sub.forEach((txt,k)=>{if(l.sub.length===1){subs.push({who:l.who,text:txt,start:parts[0].start,end:parts.at(-1).end});return}
    const n=txt.split(/\s+/).filter(norm).length;const a=spoken[i],b=spoken[Math.min(i+n,spoken.length)-1];i+=n;subs.push({who:l.who,text:txt,start:a.s,end:b.e})})}
subs.sort((a,b)=>a.start-b.start);
subs.forEach((s,i)=>{const nx=subs[i+1];s.end=Math.min(s.end+.45,nx?nx.start-.04:s.end+.45,total);if(nx&&nx.start-s.end<.3&&nx.start-s.end>.04)s.end=nx.start-.04;s.start=+Math.max(0,s.start-.03).toFixed(3);s.end=+s.end.toFixed(3)});
fs.writeFileSync(R+'out/timeline.json',JSON.stringify({fps:FPS,total,frames:total*FPS,scenes:S,marks:M,lines:L,subs},null,1));
let prev=null;for(const l of Object.values(L).sort((a,b)=>a.start-b.start)){console.log(l.id.padEnd(6),l.start.toFixed(2),'->',l.end.toFixed(2),prev?'gap '+(l.start-prev).toFixed(2):'');prev=l.end}
for(const s of subs)console.log(s.start.toFixed(2),s.end.toFixed(2),s.text);
