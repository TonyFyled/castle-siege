// Static server + headless Chromium page. Frames come back as PNG over a local PUT.
import http from 'http';import fs from 'fs';import path from 'path';import {createRequire} from 'module';
export const ROOT=path.resolve(new URL('..',import.meta.url).pathname);
const {chromium}=createRequire(import.meta.url)('playwright');
const MIME={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png'};
export async function open({w=1920,h=1080,aa=4,out}){fs.mkdirSync(out,{recursive:true});
  const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
    if(q.method==='PUT'){const c=[];q.on('data',d=>c.push(d));q.on('end',()=>{const f=path.join(out,path.basename(u));fs.writeFileSync(f+'.tmp',Buffer.concat(c));fs.renameSync(f+'.tmp',f);r.end('ok')});return}
    const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}r.setHeader('content-type',MIME[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))});
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));const port=srv.address().port;
  const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});const p=await b.newPage({viewport:{width:w,height:h}});const errs=[];
  p.on('console',m=>{if(['error','warning'].includes(m.type())&&!/GPU stall|GL Driver Message|favicon/.test(m.text())){errs.push(m.text());console.log('[page]',m.text().slice(0,1500))}});p.on('pageerror',e=>{errs.push(String(e));console.log('[pageerror]',e.stack||e)});
  await p.goto(`http://127.0.0.1:${port}/src/index.html?w=${w}&h=${h}&aa=${aa}`);await p.waitForFunction('window.ready',null,{timeout:60000});
  return{page:p,errs,close:async()=>{await b.close();srv.close()}}}
export const args=()=>{const o={};const a=process.argv.slice(2);for(let i=0;i<a.length;i++)if(a[i].startsWith('--')){const k=a[i].slice(2);o[k]=a[i+1]&&!a[i+1].startsWith('--')?a[++i]:true}return o};
