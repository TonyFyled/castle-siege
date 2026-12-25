import * as THREE from 'three';
import {Post} from './core/post.js';
const q=new URLSearchParams(location.search),W=+q.get('w')||1920,H=+q.get('h')||1080,SAMPLES=q.has('aa')?+q.get('aa'):4;
const tl=await(await fetch('/out/timeline.json')).json();
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
renderer.setPixelRatio(1);renderer.setSize(W,H);renderer.outputColorSpace=THREE.LinearSRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;document.body.append(renderer.domElement);
await Promise.all(['400','600','700'].map(w=>document.fonts.load(`${w} 40px Inter`).catch(()=>{})));
const post=new Post(renderer,W,H,SAMPLES),ctx={THREE,renderer,tl,M:tl.marks,L:tl.lines,W,H,aspect:W/H},made={};
const names=Object.keys(tl.scenes);
async function get(n){if(!made[n])made[n]=await(await import(`/src/scenes/${n}.js`)).default({...ctx,name:n,start:tl.scenes[n][0],end:tl.scenes[n][1]});return made[n]}
window.renderFrame=async f=>{const t=f/tl.fps;const n=names.find(k=>t>=tl.scenes[k][0]-1e-6&&t<tl.scenes[k][1]-1e-6)||names.at(-1);
  if(t>=tl.marks.cutToBlack-1e-6){renderer.setRenderTarget(null);renderer.setClearColor(0x000000,1);renderer.clear();return n+' black'}
  const s=await get(n);const o=s.update(t,f);o.camera.updateMatrixWorld();post.render(o.scene,o.camera,o.post||{},f);
  const i=renderer.info.render;return `${n}`};
window.stats=()=>({calls:renderer.info.render.calls,tris:renderer.info.render.triangles,geo:renderer.info.memory.geometries,tex:renderer.info.memory.textures,programs:renderer.info.programs.length});
window.capture=async f=>{const t0=performance.now();const n=await renderFrame(f);renderer.getContext().finish();const t1=performance.now();
  const b=await new Promise(r=>renderer.domElement.toBlob(r,'image/png'));const r=await fetch('/put/'+String(f).padStart(5,'0')+'.png',{method:'PUT',body:b});if(!r.ok)throw new Error('put '+r.status);return{n,ms:Math.round(t1-t0),png:Math.round(performance.now()-t1)}};
window.ready=true;
