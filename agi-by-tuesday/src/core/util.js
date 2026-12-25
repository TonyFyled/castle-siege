import * as THREE from 'three';
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const lerp=(a,b,k)=>a+(b-a)*k;
export const inv=(a,b,x)=>clamp((x-a)/(b-a));              // 0..1 progress of x between a and b, clamped
export const smooth=(a,b,x)=>{const k=inv(a,b,x);return k*k*(3-2*k)};
export const ease={
  lin:k=>k, in2:k=>k*k, out2:k=>1-(1-k)*(1-k), io2:k=>k<.5?2*k*k:1-2*(1-k)*(1-k),
  in3:k=>k**3, out3:k=>1-(1-k)**3, io3:k=>k<.5?4*k**3:1-4*(1-k)**3,
  outBack:k=>1+2.2*(k-1)**3+1.2*(k-1)**2, outExpo:k=>k>=1?1:1-2**(-10*k),
  outBounce:k=>{const n=7.5625,d=2.75;if(k<1/d)return n*k*k;if(k<2/d)return n*(k-=1.5/d)*k+.75;if(k<2.5/d)return n*(k-=2.25/d)*k+.9375;return n*(k-=2.625/d)*k+.984375}
};
// Keyframes: track(t,[[t0,v0],[t1,v1,'io3'],...]) ; v = number or array. Easing belongs to the arriving key.
export function track(t,keys){
  if(t<=keys[0][0])return keys[0][1];
  for(let i=1;i<keys.length;i++){const[a,va]=keys[i-1],[b,vb,e]=keys[i];
    if(t<b){const k=(ease[e||'io2'])((t-a)/(b-a));return Array.isArray(va)?va.map((v,j)=>lerp(v,vb[j],k)):lerp(va,vb,k)}}
  return keys[keys.length-1][1];
}
export function rng(seed){let a=seed>>>0;const f=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296};
  f.range=(lo,hi)=>lo+(hi-lo)*f();f.int=(lo,hi)=>Math.floor(f.range(lo,hi+1));f.pick=a=>a[Math.floor(f()*a.length)];return f}
export const hash=(n)=>{let h=Math.imul((n|0)^0x9E3779B9,0x85EBCA6B);h^=h>>>13;h=Math.imul(h,0xC2B2AE35);h^=h>>>16;return(h>>>0)/4294967296};
export function noise1(x,seed=0){const i=Math.floor(x),f=x-i,u=f*f*(3-2*f);return lerp(hash(i+seed*7919),hash(i+1+seed*7919),u)*2-1}
// Handheld / tripod breathing. amp in metres-ish / radians. Pure function of t.
export function breathe(cam,t,amp=.004,speed=.35,seed=1){
  cam.position.x+=noise1(t*speed,seed)*amp;cam.position.y+=noise1(t*speed,seed+1)*amp;
  cam.rotation.z+=noise1(t*speed*.8,seed+2)*amp*.25;cam.rotation.x+=noise1(t*speed,seed+3)*amp*.35;cam.rotation.y+=noise1(t*speed,seed+4)*amp*.35;cam.updateMatrixWorld()}
export function look(cam,pos,target,fov){cam.position.set(...pos);cam.up.set(0,1,0);cam.lookAt(...target);if(fov&&cam.fov!==fov){cam.fov=fov;cam.updateProjectionMatrix()}cam.updateMatrixWorld()}
// Canvas helpers
export function canvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h);return c}
export function tex(w,h,draw,{srgb=true,repeat=null,aniso=4,mips=true}={}){const x=new THREE.CanvasTexture(canvas(w,h,draw));x.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;x.anisotropy=aniso;
  if(repeat){x.wrapS=x.wrapT=THREE.RepeatWrapping;x.repeat.set(...repeat)}if(!mips){x.generateMipmaps=false;x.minFilter=THREE.LinearFilter}return x}
// Tileable value-noise fbm in a Float32Array 0..1
export function fbmField(n,seed,base=4,oct=5){const o=new Float32Array(n*n);let amp=.5,tot=0;for(let k=0,f=base;k<oct&&f<=n;k++,f*=2){const g=new Float32Array(f*f),r=rng(seed+k*101);for(let i=0;i<g.length;i++)g[i]=r();
  for(let y=0;y<n;y++){const fy=y/n*f,iy=fy|0,ty=fy-iy,uy=ty*ty*(3-2*ty),y1=(iy+1)%f;for(let x=0;x<n;x++){const fx=x/n*f,ix=fx|0,tx=fx-ix,ux=tx*tx*(3-2*tx),x1=(ix+1)%f;
    o[y*n+x]+=amp*lerp(lerp(g[iy*f+ix],g[iy*f+x1],ux),lerp(g[y1*f+ix],g[y1*f+x1],ux),uy)}}tot+=amp;amp*=.5}for(let i=0;i<o.length;i++)o[i]/=tot;return o}
