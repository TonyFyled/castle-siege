#!/usr/bin/env python3
"""AGI by Tuesday: complete soundtrack from code. Reads out/timeline.json + audio/vo/*.wav, writes out/mix.wav and audio/stems/{voice,music,sfx}.wav.
   python3 tools/sound.py            build
   python3 tools/sound.py --check    measure the result (see sound_check.py)"""
import os,sys
for k in('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'): os.environ.setdefault(k,'1')
import json,time,numpy as np
from multiprocessing import get_context
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from sound_dsp import *
import sound_music,sound_sfx
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); T=json.load(open(f'{R}/out/timeline.json')); M,L,S=T['marks'],T['lines'],T['scenes']; NT=n_(T['total'])
TARGET_LUFS=-16.0; CEIL=-1.6                                                      # dBTP ceiling for the limiter (margin for resampling and AAC)
DUCK={'music':-9.0,'sfx':-4.5}
# ---- voices
def scene_of(t): return next((k for k,(a,b) in S.items() if a<=t<b),'s7')
def voice_job(i):
    l=L[i]; x=rdwav(f'{R}/audio/vo/{i}.wav'); w=l['who']; sc=scene_of(l['start']); x=np.concatenate([x,np.zeros(n_(1.6),np.float32)])
    if w=='N':                                                                    # nearly dry, close, a little warmth
        x=filt(x,lambda f:shelf_lo(f,190,1.2)*pk(f,5200,1.5,.8)); y=pan(x,0)*np.sqrt(2)*.7071; y=wet(y,hall('booth',.28,.002,size=.4,early=.6,bright=.8),.10); g=1.0
    elif w=='V':                                                                  # small, mono
        y=pan(filt(x,lambda f:hp(f,350,2)*lp(f,4600,2)*pk(f,1500,1.2,3)),0); y=y+.09*fconv(y,sound_sfx.arena()).mean(1,keepdims=True); g=1.05
    else:                                                                         # Chad: beside the camera, slightly off mic, a bit wide
        whisper=i=='s7c1'; off=filt(x,lambda f:hp(f,120,1)*lp(f,7800 if not whisper else 11000,1)*pk(f,420,1.2,1.0))
        room={'s1':('chadhall',.55,.006,.8,.30),'s6':('chadhall',.60,.008,.9,.30),'s7':('chadroom',.26,.003,.5,.13)}.get(sc,('chadroom',.34,.004,.6,.27)); y=pan(off,.22 if not whisper else .12); h=hall(room[0],room[1],room[2],size=room[3],early=.62,bright=.86); y=y+room[4]*fconv(pan(off,-.1),h); g=1.04
        if sc=='s1': y=y+.07*fconv(pan(off,0),hall('serverhall',2.6,.02,size=1.8))
        if sc=='s6': y=y+.13*fconv(pan(off,0),sound_sfx.arena())
        if l['start']>=M['leaveAtmosphere'] and sc=='s5':                         # by radio, from quite far away
            z=filt(x,lambda f:hp(f,430,3)*lp(f,2900,3)*pk(f,1500,1,4)); z=np.tanh(z*3.2)/2.2; z*=rms(off[:n_(l['dur'])])/rms(z[:n_(l['dur'])]); n=len(z); q=noise(rs('radio'),n,lambda f:hp(f,500,2)*lp(f,2800,2))*.0035; e=np.zeros(n,np.float32); e[:n_(l['dur']+.16)]=1; z=z+fade(q*e,.002,0); y=pan(z,.12)*.92; k=n_(.21); d=np.zeros_like(y); d[k:]=y[:-k]*.10; y=y+d[:, ::-1]; g=.95
        if whisper: g=10**(3.0/20)
    y=y*g; y[-n_(.3):]*=np.linspace(1,0,n_(.3))[:,None].astype(np.float32); return l['start'],y.astype(np.float32),i
def run(a):
    k,i=a; t=time.time(); f={'voice':lambda:voice_job(i),'music':lambda:sound_music.CUES[i](T),'sfx':lambda:sound_sfx.JOBS[i](T)}[k]; t0,x,n=f(); return k,n,t0,x,time.time()-t
def duck_curve(d,pre=.15,hold=.10,rel=.55,att=.12):
    """smooth gain computed from the timeline: down before each line, back up after it"""
    c=ctl(NT); a=np.zeros(len(c))
    for l in L.values():
        s,e=l['start']-pre,l['start']+l['dur']+hold; a=np.maximum(a,np.clip((c-s)/att,0,1)*np.clip((e+rel-c)/rel,0,1))
    a=a*a*(3-2*a); i1=M['interrupt1']                                            # let the first swell bloom just before Chad kills it
    a*=1-.44*np.clip((c-(i1-2.2))/1.9,0,1)*(c<i1); return up(10**(d*a/20),NT).astype(np.float32)[:,None]
def build(verbose=True):
    t0=time.time(); jobs=[('music',i) for i in range(len(sound_music.CUES))]+[('sfx',i) for i in range(len(sound_sfx.JOBS))]+[('voice',i) for i in L]; st={k:np.zeros((NT,2),np.float32) for k in('voice','music','sfx')}
    with get_context('fork').Pool(4) as p:
        for k,n,a,x,dt in p.imap(run,jobs):                                        # fixed order, so the sum is bit-identical on every run
            add(st[k],x,n_(a)); 
            if verbose and k!='voice': print(f'  {k:6s}{n:28s} at {a:7.2f} len {len(x)/SR:6.2f} peak {todb(abs(x).max()):6.1f} dB  {dt:5.2f}s',flush=True)
    for k in('music','sfx'): st[k]*=duck_curve(DUCK[k])
    z=np.ones(NT,np.float32); c=n_(M['cutToBlack']); k=n_(.012); z[c:]=0; z[c-k:c]=np.cos(np.linspace(0,np.pi/2,k))**2
    for k in st: st[k]*=z[:,None]; st[k]=fconv(st[k],minphase(lambda f:hp(f,24,2)*(lp(f,12500,3) if k=='sfx' else 1)))*z[:,None]
    mix=sum(st.values()); g=0.0
    for _ in range(4): g+=TARGET_LUFS-lufs(mix*db(g)*limiter_gain(mix*db(g),db(CEIL))[:,None])
    lim=limiter_gain(mix*db(g),db(CEIL))*np.float32(db(g))
    for k in st: st[k]*=lim[:,None]
    mix=st['voice']+st['music']+st['sfx']; os.makedirs(f'{R}/audio/stems',exist_ok=True); wrwav(f'{R}/out/mix.wav',mix)
    for k in st: wrwav(f'{R}/audio/stems/{k}.wav',st[k])
    print(f'mix {len(mix)/SR:.3f}s  gain {g:+.2f} dB  loudness {lufs(mix):.2f} LUFS  peak {todb(abs(mix).max()):.2f} dBFS  deepest limiting {todb(lim.min()/db(g)):.1f} dB  built in {time.time()-t0:.1f}s')
if __name__=='__main__':
    if '--check' in sys.argv: import sound_check; sound_check.main()
    else: build()
