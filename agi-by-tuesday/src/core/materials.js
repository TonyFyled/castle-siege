import * as THREE from 'three';
import {fbmField,rng,lerp,tex} from './util.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export {RoundedBoxGeometry,mergeGeometries};
const cache=new Map(); const memo=(k,f)=>{if(!cache.has(k))cache.set(k,f());return cache.get(k)};
function fieldTex(n,fn,srgb,repeat){const t=tex(n,n,(g)=>{const im=g.createImageData(n,n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const c=fn(x,y);const i=(y*n+x)*4;im.data[i]=c[0];im.data[i+1]=c[1];im.data[i+2]=c[2];im.data[i+3]=255}g.putImageData(im,0,0)},{srgb,repeat:repeat||[1,1]});return t}
// Shared procedural maps. Greyscale around 1.0 so they multiply material.color.
export const maps={
  grain:()=>memo('grain',()=>{const f=fbmField(256,11,8,5);return fieldTex(256,(x,y)=>{const v=200+f[y*256+x]*70;return[v,v,v]},true)}),       // painted wall / plastic mottling
  rough:()=>memo('rough',()=>{const f=fbmField(256,23,6,6);return fieldTex(256,(x,y)=>{const v=120+f[y*256+x]*150;return[v,v,v]},false)}),     // roughness smudges
  wood:()=>memo('wood',()=>{const n=512,f=fbmField(n,5,3,6),h=fbmField(n,9,64,3);return fieldTex(n,(x,y)=>{const w=f[y*n+((x>>3)%n)]*7+f[y*n+x]*1.2;const ring=.5+.5*Math.sin(w*9+y*.09);const fi=h[y*n+((x>>4)%n)];const v=150+ring*50+fi*55;return[v,v*.93,v*.86]},true)}), // grain runs along U
  concrete:()=>memo('concrete',()=>{const f=fbmField(512,31,4,7);return fieldTex(512,(x,y)=>{const v=150+f[y*512+x]*110;return[v,v,v]},true)}),
  fabric:()=>memo('fabric',()=>fieldTex(256,(x,y)=>{const a=((x>>1)+(y>>1))&1,b=Math.sin(x*.8)*Math.sin(y*.8);const v=190+a*22+b*22;return[v,v,v]},true)),
  fabricBump:()=>memo('fabricBump',()=>fieldTex(256,(x,y)=>{const v=128+70*Math.sin(x*.785)*Math.sin(y*.785);return[v,v,v]},false)),
};
export const withRepeat=(t,u,v)=>{const c=t.clone();c.wrapS=c.wrapT=THREE.RepeatWrapping;c.repeat.set(u,v);c.needsUpdate=true;return c};
export const std=(color,o={})=>new THREE.MeshStandardMaterial({color,roughness:.7,metalness:0,...o});
export const glow=(color,k=1,o={})=>{const m=new THREE.MeshBasicMaterial({color,...o});m.color.multiplyScalar(k);return m};  // unlit HDR emitter; >1 blooms
export function box(w,h,d,mat,r=0){const m=new THREE.Mesh(r>0?new RoundedBoxGeometry(w,h,d,3,Math.min(r,w/2,h/2,d/2)):new THREE.BoxGeometry(w,h,d),mat);m.castShadow=m.receiveShadow=true;return m}
export function cyl(r0,r1,h,mat,seg=32,open=false){const m=new THREE.Mesh(new THREE.CylinderGeometry(r0,r1,h,seg,1,open),mat);m.castShadow=m.receiveShadow=true;return m}
export function lathe(pts,mat,seg=48){const m=new THREE.Mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(...p)),seg),mat);m.castShadow=m.receiveShadow=true;return m}
export function tube(points,r,mat,seg=48,rs=8){const m=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),seg,r,rs),mat);m.castShadow=m.receiveShadow=true;return m}
export const at=(o,x,y,z,rx=0,ry=0,rz=0)=>{o.position.set(x,y,z);o.rotation.set(rx,ry,rz);return o};
// Soft contact shadow / light pool card: radial gradient, multiply-dark or additive.
export function blob(w,d,{color=0x000000,opacity=.6,additive=false}={}){const map=memo('blob',()=>tex(128,128,(g,W,H)=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.45,'rgba(255,255,255,.55)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,W,H)}));
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({map,color,transparent:true,opacity,depthWrite:false,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending}));m.rotation.x=-Math.PI/2;m.renderOrder=2;return m}
// Fake volumetric beam: open cone (apex at origin, pointing -Y, length len), soft edges by view angle, fades along length, drifting haze.
export function beam(len,r0,r1,color,strength=1){const g=new THREE.CylinderGeometry(r0,r1,len,40,1,true);g.translate(0,-len/2,0);
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{uC:{value:new THREE.Color(color)},uK:{value:strength},uT:{value:0},uL:{value:len}},
  vertexShader:`varying vec3 vN,vV;varying float vL;varying vec3 vW;uniform float uL;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vL=-position.y/uL;vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`uniform vec3 uC;uniform float uK,uT;varying vec3 vN,vV;varying float vL;varying vec3 vW;void main(){float e=abs(dot(normalize(vN),normalize(vV)));e=smoothstep(0.,.9,e);e*=e;float f=pow(1.-vL,1.6);float h=.8+.2*sin(vW.x*1.7+uT*.5+sin(vW.y*2.1-uT*.3)*1.4);gl_FragColor=vec4(uC*uK*e*f*h,1.);}`});
  const o=new THREE.Mesh(g,m);o.renderOrder=5;o.userData.u=m.uniforms;return o}
// Soft haze card facing +Z, drifting noise; use a few layers for fog/dust.
export function haze(w,h,color,strength=.3,scale=1,seed=0){const map=memo('haze',()=>{const f=fbmField(256,77,4,5);const t=fieldTex(256,(x,y)=>{const v=Math.max(0,f[y*256+x]*2-.55)*230;return[v,v,v]},false);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t});
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{uM:{value:map},uC:{value:new THREE.Color(color)},uK:{value:strength},uT:{value:0},uS:{value:scale},uO:{value:seed*.37}},
  vertexShader:`varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D uM;uniform vec3 uC;uniform float uK,uT,uS,uO;varying vec2 vU;void main(){vec2 p=vU*uS+uO;float n=texture2D(uM,p+vec2(uT*.013,uT*.004)).r*texture2D(uM,p*1.7-vec2(uT*.009,-uT*.006)).r*2.;vec2 e=smoothstep(0.,.35,vU)*smoothstep(0.,.35,1.-vU);gl_FragColor=vec4(uC*uK*n*e.x*e.y,1.);}`});
  const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);o.renderOrder=6;o.userData.u=m.uniforms;return o}
