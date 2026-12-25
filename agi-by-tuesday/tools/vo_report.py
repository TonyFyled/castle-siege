#!/usr/bin/env python3
"""Per-line report: speech start/end, internal pauses, level, median pitch, transcript timings."""
import json,subprocess,sys,os,numpy as np
from concurrent.futures import ThreadPoolExecutor
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SR=44100
def load(p): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32)
def f0(x):
    o=[]; n=2048
    for i in range(0,len(x)-n,1024):
        w=x[i:i+n]*np.hanning(n)
        if np.sqrt((w**2).mean())<.02: continue
        a=np.fft.irfft(np.abs(np.fft.rfft(w,2*n))**2)[:n]; lo,hi=SR//400,SR//65; k=lo+a[lo:hi].argmax()
        if a[k]>.45*a[0]: o.append(SR/k)
    return o
def rep(i):
    x=load(f'{R}/audio/vo_raw/{i}.mp3'); h=441; e=np.sqrt(np.convolve(x**2,np.ones(h)/h,'same'))[::h]; th=max(e.max()*.03,.002); on=np.where(e>th)[0]
    a,b=on[0]/100,on[-1]/100; gaps=[(round(on[k]/100,2),round(on[k+1]/100,2)) for k in range(len(on)-1) if on[k+1]-on[k]>18]
    p=f0(x); return f"{i:6s} dur {len(x)/SR:5.2f} speech {a:4.2f}-{b:5.2f} ({b-a:4.2f}s) pk {abs(x).max():.2f} rms {20*np.log10(np.sqrt((x[int(a*SR):int(b*SR)]**2).mean())):5.1f} f0 med {np.median(p) if p else 0:4.0f} iqr {np.subtract(*np.percentile(p,[75,25])) if p else 0:3.0f} gaps {gaps}"
ids=sys.argv[1:] or [l['id'] for l in json.load(open(f'{R}/script/lines.json'))['lines']]
with ThreadPoolExecutor(4) as ex: print('\n'.join(ex.map(rep,ids)))
