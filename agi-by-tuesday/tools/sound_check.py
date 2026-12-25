"""Measurements for the soundtrack: levels, silences, event onsets, voice-to-bed ratio, click scan, spectrogram images (out/sound_check/)."""
import json,os,subprocess,sys,numpy as np
from sound_dsp import *
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT=f'{R}/out/sound_check'
def env(x,ms=1.0): h=n_(ms/1000); k=len(x)//h; return np.sqrt((x[:k*h]**2).reshape(k,h,-1).mean((1,2)))
def spec(x,path,a,b,marks=(),w=1500,h=520,fmin=30,fmax=16000,rng_=85,top=-22):
    """log-frequency spectrogram, warm palette, thin lines on the marks"""
    y=x[n_(a):n_(b)].mean(1); N=8192; hop=max((len(y)-N)/w,1); win=np.hanning(N); q=np.stack([np.abs(np.fft.rfft(y[int(i*hop):int(i*hop)+N]*win)) for i in range(int(min(w,(len(y)-N)//hop)))],1)/(N/4)
    f=np.geomspace(fmax,fmin,h+1); k=np.clip((f*N/SR),0,N//2-1); P=q**2; C=np.concatenate([np.zeros((1,P.shape[1])),np.cumsum(P,0)]); im=np.empty((h,P.shape[1]))
    for r in range(h):
        hi,lo=k[r],k[r+1]
        if hi-lo<1: i=int((hi+lo)/2); im[r]=P[i]
        else: im[r]=(C[int(hi)+1]-C[int(lo)+1])/(int(hi)-int(lo)+1e-9) if int(hi)>int(lo) else P[int(lo)]
    v=np.clip((10*np.log10(im+1e-14)-top+rng_)/rng_,0,1); pal=np.array([(0,0,0),(28,8,70),(110,18,110),(205,60,70),(250,150,40),(255,250,200)],float); z=v*5; i=np.minimum(z.astype(int),4); fr=(z-i)[...,None]; rgb=pal[i]*(1-fr)+pal[i+1]*fr
    for m in marks:
        c=int((m-a)*SR/hop-N/2/hop)
        if 0<=c<rgb.shape[1]: rgb[::4,c]=(90,220,255)
    for g in (100,1000,10000): rgb[int(np.log(fmax/g)/np.log(fmax/fmin)*h),::6]=(140,140,140)
    rgb=rgb.astype(np.uint8); subprocess.run(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{rgb.shape[1]}x{h}','-i','-',path],input=rgb.tobytes(),check=True)
def main():
    T=json.load(open(f'{R}/out/timeline.json')); M,L,S=T['marks'],T['lines'],T['scenes']; os.makedirs(OUT,exist_ok=True); X={k:rdwav(f'{R}/audio/stems/{k}.wav') for k in('voice','music','sfx')}; mix=rdwav(f'{R}/out/mix.wav'); bad=[]
    print('length',len(mix)/SR,'samples',len(mix),'stem sum error (LSB)',round(float(abs(mix-sum(X.values())).max()*32768),1)); q=lambda x,a,b:float(todb(rms(x[n_(a):n_(b)])))
    if '--table' in sys.argv:
        print('sec   voice  music    sfx    mix')
        for s in range(int(T['total'])): print(f'{s:3d}  '+' '.join(f'{max(q(x,s,s+1),-120):6.1f}' for x in (*X.values(),mix)))
    print('\n-- silences (dBFS rms)')
    for n,a,b,k,lim in (('awkward pause: music',M['interrupt1']+.7,L['s1n3']['start']-.15,'music',-75),('after buzz1: music',M['buzz1']+.6,M['spin1'][0]-.01,'music',-90),('Chad in 1956: music',L['s4c1']['start'],L['s4c1']['end'],'music',-58),
        ('after reveal: music',M['reveal']+1.0,L['s6c1']['start']-.25,'music',-75),('after clock dies: music',M['clockDead']+.35,M['cutToBlack'],'music',-90),('after clock dies: sfx',M['clockDead']+.75,M['cutToBlack'],'sfx',-60),
        ('after clock dies, before voice: mix',M['clockDead']+.8,L['s7n1b']['start']-.02,'mix',-60),('after cut to black: mix',M['cutToBlack'],T['total'],'mix',-119)):
        v=q(mix if k=='mix' else X[k],a,b); ok=v<lim; bad+=[] if ok else [n]; print(f'{"ok " if ok else "BAD"} {n:38s}{a:7.2f}-{b:7.2f} {max(v,-180):7.1f}  (limit {lim})')
    print('\n-- onsets (sfx stem, ms from mark)')
    e=env(X['sfx'],1.0); hf=filt(X['sfx'].mean(1),lambda f:hp(f,300,3)); eh=env(hf[:,None],1.0); el=env(filt(X['sfx'].mean(1),lambda f:hp(f,60,2)*lp(f,330,3))[:,None],1.0); et=env(filt(X['sfx'].mean(1),lambda f:hp(f,1000,3)*lp(f,2600,3))[:,None],2.0).repeat(2)
    ev=[('buzz1',M['buzz1'])]+[(k,M[k]) for k in('buzz2','buzz3','reset1','reset2','reset3','mug2','mug3','spotsOn','markerStart','bump1','bump2','bump3','bump4','slurp','clockDead')]+[('can starts',M['clockZero']+1.15),('can stops',M['clockZero']+2.85),('plug pop',M['clockDead']-.32),('swing thunk',154.55+M['bump3']-151.2),('rise end',M['rise'][1]),('page 1',M['spin1'][0]+(M['spin1'][1]-M['spin1'][0])*.15/7),('page 8',M['spin2'][0]+(M['spin2'][1]-M['spin2'][0])*.15/7),('spin1',M['spin1'][0])]+[(f'tick -{k}',M['clockZero']-k) for k in range(10,0,-1)]+[(f'tick s7 {5-k}',M['clock5']+k) for k in range(5) if M['clock5']+k<M['clockDead']]
    row=[]
    for n,t in ev:
        i=int(round(t*1000)); E=et if 'tick' in n else el if 'mug' in n or n in('swing thunk','clockDead') else eh; w=E[i-60:i+90]; base=E[i-140:i-22]; pkv=w[38:].max(); th=max(np.percentile(base,99)*1.25,np.median(base)+(pkv-np.median(base))*.22); j=next((j for j in range(38,150) if w[j]>th),None); d=None if j is None else j-60; ok=d is not None and abs(d)<=20; bad+=[] if ok else ['onset '+n]; row.append(f'{"" if ok else "BAD "}{n} {d:+d}' if d is not None else f'BAD {n} none')
    print('; '.join(row)); mu=env(X['music'],1.0)
    for n,t in (('interrupt1',M['interrupt1']),('buzz1',M['buzz1']),('reveal+.24',M['reveal']+.24),('clockDead',M['clockDead'])): i=int(t*1000); print(f'   music cut at {n}: {todb(mu[i-60:i-15].mean()):.1f} dB before, {todb(mu[i+20:i+60].mean()):.1f} at +40 ms, {todb(mu[i+250:i+300].mean()):.1f} at +275 ms')
    print('\n-- voice above bed (dB, unweighted / K-weighted; speech level = frames within 20 dB of the loudest)')
    bed=X['music']+X['sfx']; kv,kb=kweight(X['voice']),kweight(bed); row=[]
    for i,l in L.items():
        a,b=n_(l['start']),n_(l['start']+l['dur']); r=[]
        for v,c in ((X['voice'],bed),(kv,kb)):
            ve=env(v[a:b],20); on=ve>ve.max()*.1; be=env(c[a:b],20); r.append(todb(np.sqrt((ve[on]**2).mean()))-todb(np.sqrt((be**2).mean())))
        ok=min(r)>=8; bad+=[] if ok else ['ratio '+i]; row.append(f'{"" if ok else "BAD "}{i} {r[0]:.0f}/{r[1]:.0f} [{q(X["voice"],l["start"],l["start"]+l["dur"]):.0f}]')
    print('; '.join(row))
    print('\n-- stereo correlation:',', '.join(f'{k} {np.corrcoef(x[:,0],x[:,1])[0,1]:.2f}' for k,x in (*X.items(),('mix',mix))))
    d=np.abs(np.diff(mix.mean(1),2)); loc=np.sqrt(np.convolve(d**2,np.ones(961)/961,'same'))+2e-4; r=d/loc; ii=np.flatnonzero(r>14); g=[];
    for i in ii:
        if not g or i-g[-1]>n_(.02): g.append(int(i))
    tm=[v for k in M.values() for v in (k if isinstance(k,list) else [k])]; print('\n-- isolated sample jumps (click candidates):',', '.join(f'{(i+1)/SR:.3f}s x{r[i]:.0f} ({todb(d[i]):.0f} dB)' for i in g if d[i]>db(-52)) or 'none')
    spec(mix,f'{OUT}/mix.png',0,T['total'],tm,w=1800); se=[(k,*v) for k,v in S.items()]
    if '--scenes' in sys.argv:
        for k,a,b in se: spec(mix,f'{OUT}/{k}.png',a,b,[t for t in tm if a<=t<b],w=1500,h=480)
        for k,a,b in se: spec(X['music'],f'{OUT}/{k}_music.png',a,b,[t for t in tm if a<=t<b],w=1500,h=480)
    subprocess.run(['ffmpeg','-v','error','-y','-i',f'{R}/out/mix.wav','-lavfi','showspectrumpic=s=1800x700:legend=1:scale=log:drange=95:gain=3',f'{OUT}/mix_ffmpeg.png'])
    o=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',f'{R}/out/mix.wav','-af','ebur128=peak=true:framelog=quiet','-f','null','-'],capture_output=True,text=True).stderr; print('\n-- ffmpeg ebur128:',' '.join(o[o.rindex('Summary'):].split())); print('\nRESULT:', 'all checks pass' if not bad else 'PROBLEMS: '+', '.join(bad))
if __name__=='__main__': main()
