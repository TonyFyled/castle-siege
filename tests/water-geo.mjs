// numeric survey of the river: shore distance on both sides of the centreline, by station
export default async ({ ev, log }) => {
  log(await ev(`const w=game.world, WL=-3.4; const R=[[70,-330],[-20,-165],[-90,-120],[-150,-65],[-186,20],[-208,120],[-262,330]]; const o=[];
  for(let i=0;i<R.length-1;i++){ const a=R[i],b=R[i+1],n=8; for(let k=0;k<n;k++){ const t=k/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t; o.push([x|0,z|0,+w.heightAt(x,z).toFixed(1)].join(',')); } } return o.join(' | ')+' trees '+Object.keys(w).join(',');`));
};
