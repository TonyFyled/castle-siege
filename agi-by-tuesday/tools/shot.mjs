// Test stills: node tools/shot.mjs --t 23.5,24,25 --scale 0.5 --out shots/me [--sheet 3] [--aa 0]
// --range a,b,step also works. Writes <out>/<frame>.png and, with --sheet N (columns), <out>/sheet.png
import {open,args,ROOT} from './page.mjs';import path from 'path';import {execFileSync} from 'child_process';
const o=args(),s=+(o.scale||.5),out=path.resolve(ROOT,o.out||'shots/tmp');let T=o.t?String(o.t).split(',').map(Number):[];
if(o.range){const[a,b,d]=o.range.split(',').map(Number);for(let t=a;t<b;t+=d)T.push(t)}
const g=await open({w:Math.round(1920*s/2)*2,h:Math.round(1080*s/2)*2,aa:o.aa??4,out});const files=[];
for(const t of T){const f=Math.round(t*30);const r=await g.page.evaluate(f=>capture(f),f);files.push(path.join(out,String(f).padStart(5,'0')+'.png'));console.log(t,`frame ${f}`,JSON.stringify(r))}
console.log(JSON.stringify(await g.page.evaluate('stats()')));await g.close();
if(o.sheet){const c=+o.sheet,n=files.length;execFileSync('ffmpeg',['-v','error','-y',...files.flatMap(f=>['-i',f]),'-filter_complex',files.map((_,i)=>`[${i}]scale=${Math.floor(1920/c/2)*2}:-2,drawtext=text='${T[i].toFixed(1)}':x=8:y=6:fontsize=20:fontcolor=yellow:box=1:boxcolor=black@.5[v${i}]`).join(';')+';'+files.map((_,i)=>`[v${i}]`).join('')+(n>1?`xstack=inputs=${n}:fill=black:layout=${files.map((_,i)=>{const C=i%c,R=i/c|0;return (C?Array.from({length:C},(_,k)=>'w'+k).join('+'):'0')+'_'+(R?Array.from({length:R},(_,k)=>'h'+k*c).join('+'):'0')}).join('|')}`:'null'),'-frames:v','1',path.join(out,'sheet.png')]);console.log(path.join(out,'sheet.png'))}
process.exit(g.errs.length?1:0);
