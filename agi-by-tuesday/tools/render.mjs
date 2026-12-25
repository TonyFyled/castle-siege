// Render frames to frames/NNNNN.png. node tools/render.mjs [--from 0 --to 5400] [--workers 4] [--scene s3] [--force]
// Every frame is a pure function of its number, so any split across workers gives identical pictures. Existing frames are skipped.
import {open,args,ROOT} from './page.mjs';import fs from 'fs';import path from 'path';
const o=args(),tl=JSON.parse(fs.readFileSync(ROOT+'/out/timeline.json')),out=path.resolve(ROOT,o.out||'frames');
let from=+(o.from||0),to=+(o.to||tl.frames);if(o.scene){const l=String(o.scene).split(',');from=Math.round(tl.scenes[l[0]][0]*30);to=Math.round(tl.scenes[l.at(-1)][1]*30)}
fs.mkdirSync(out,{recursive:true});const have=f=>fs.existsSync(path.join(out,String(f).padStart(5,'0')+'.png'));
const todo=[];for(let f=from;f<to;f++)if(o.force||!have(f))todo.push(f);
const CH=15,chunks=[];for(let i=0;i<todo.length;i+=CH)chunks.push(todo.slice(i,i+CH));let done=0;const t0=Date.now();
console.log(`${todo.length} frames to render`);
async function worker(id){let g=await open({w:+(o.w||1920),h:+(o.h||1080),aa:o.aa??4,out}),n=0;
  while(chunks.length){const c=chunks.shift();for(const f of c){for(let k=0;;k++){try{await g.page.evaluate(f=>capture(f),f);break}catch(e){console.log(`worker ${id} frame ${f}: ${String(e).slice(0,200)}`);if(k>2)throw e;await g.close().catch(()=>{});g=await open({w:+(o.w||1920),h:+(o.h||1080),aa:o.aa??4,out})}}
    done++;n++;if(done%150===0||done===todo.length){const s=(Date.now()-t0)/1000;console.log(`${done}/${todo.length}  ${(s/done).toFixed(2)} s/frame  eta ${((todo.length-done)*s/done/60).toFixed(1)} min`)}}}
  if(g.errs.length)console.log(`worker ${id} page messages:`,[...new Set(g.errs)].slice(0,5));await g.close()}
await Promise.all(Array.from({length:+(o.workers||4)},(_,i)=>worker(i)));console.log('done',((Date.now()-t0)/1000).toFixed(0),'s');process.exit(0);
