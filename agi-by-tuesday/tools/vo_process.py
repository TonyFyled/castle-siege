#!/usr/bin/env python3
"""Trim, level and colour the raw voice takes -> audio/vo/*.wav (48k mono) + audio/vo/vo.json (measured durations + word times)."""
import json,subprocess,os,numpy as np,wave
from concurrent.futures import ThreadPoolExecutor
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SR=48000
D=json.load(open(f'{R}/script/lines.json'))
# split = cut one take in two at the pause before this text; hard_end = clip the tail (the narrator is cut off)
SPLIT={'s7n1':'on a'}; HARD={'s1n1'}
TARGET={'N':-20.5,'C':-18.5,'V':-19.5}; WHISPER={'s7c1':-24.0,'s6c1':-20.0}
FX={'N':'highpass=f=70,equalizer=f=220:t=q:w=1:g=1.5,equalizer=f=3200:t=q:w=1.2:g=1,acompressor=threshold=-22dB:ratio=2.2:attack=12:release=160',
    'C':'highpass=f=110,equalizer=f=2600:t=q:w=1:g=2,acompressor=threshold=-20dB:ratio=3:attack=5:release=120',
    'V':'asetrate=44100*1.32,aresample=48000,atempo=0.86,highpass=f=320,lowpass=f=5200,acompressor=threshold=-20dB:ratio=4'}
def dec(p,fx): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-af',fx,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout,np.float32).copy()
def save(p,x):
    w=wave.open(p,'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x,-1,1)*32767).astype('<i2').tobytes()); w.close()
def span(x):
    h=SR//100; e=np.sqrt(np.convolve(x**2,np.ones(h)/h,'same'))[::h]; on=np.where(e>max(e.max()*.025,.0015))[0]; return max(on[0]/100-.03,0),min(on[-1]/100+.09,len(x)/SR)
def robot(x):
    t=np.arange(len(x))/SR; y=.55*x+.75*x*np.sign(np.sin(2*np.pi*62*t))*.8          # gentle ring gate
    d=int(.0075*SR); z=y.copy(); z[d:]+=.45*y[:-d]; z=np.round(z*60)/60                # short comb + light bitcrush
    k=np.ones(5)/5; return np.convolve(z,k,'same')
def words(al,off):
    o=[];c='';s=None
    for ch,a,b in zip(al['characters'],al['character_start_times_seconds'],al['character_end_times_seconds']):
        if ch.isspace():
            if c: o.append([c,round(s-off,3),round(e-off,3)]); c=''
        else:
            if not c: s=a
            c+=ch; e=b
    if c: o.append([c,round(s-off,3),round(e-off,3)])
    return o
def job(L):
    i,w=L['id'],L['who']; x=dec(f'{R}/audio/vo_raw/{i}.mp3',FX[w]); al=json.load(open(f'{R}/audio/vo_raw/{i}.json'))['alignment']
    if w=='V': x=robot(x)
    a,b=span(x); 
    if i in HARD: b-=.16
    y=x[int(a*SR):int(b*SR)]; g=10**((WHISPER.get(i,TARGET[w])-20*np.log10(np.sqrt((y**2).mean())))/20); y=y*g; pk=abs(y).max(); y=np.tanh(y*1.0/.92)*.92 if pk>.92 else y
    n=int(.012*SR); y[:n]*=np.linspace(0,1,n); m=int((.012 if i in HARD else .05)*SR); y[-m:]*=np.linspace(1,0,m)
    W=[] if w=='V' else words(al,a); out={}
    if i in SPLIT:
        txt=' '.join(q[0] for q in W); idx=len(txt[:txt.index(SPLIT[i])].split()); cut=(W[idx-1][2]+W[idx][1])/2
        # land the cut in the quietest 20 ms of the pause
        h=int(.02*SR); lo,hi=int((cut-.2)*SR),int((cut+.2)*SR); k=min(range(lo,hi,h),key=lambda q:(y[q:q+h]**2).sum()); cut=k/SR
        for suf,(p,q),ww in (('a',(0,cut),W[:idx]),('b',(cut,len(y)/SR),W[idx:])):
            z=y[int(p*SR):int(q*SR)]; a2,b2=span(z); z=z[int(a2*SR):int(b2*SR)]; save(f'{R}/audio/vo/{i}{suf}.wav',z); out[i+suf]={'who':w,'dur':round(len(z)/SR,3),'words':[[c,round(s-p-a2,3),round(e-p-a2,3)] for c,s,e in ww]}
    else: save(f'{R}/audio/vo/{i}.wav',y); out[i]={'who':w,'dur':round(len(y)/SR,3),'words':W}
    return out
with ThreadPoolExecutor(4) as ex: V={k:v for o in ex.map(job,D['lines']) for k,v in o.items()}
json.dump(V,open(f'{R}/audio/vo/vo.json','w'),indent=0); print({k:v['dur'] for k,v in V.items()}); print('total speech',round(sum(v['dur'] for v in V.values()),1))
