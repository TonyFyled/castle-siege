#!/usr/bin/env python3
"""Checks on the finished MP4: format, blank frames, voice sync at every line, event sync (sound vs picture), last frame before black.
Audio, picture decode and black detection run side by side."""
import json,subprocess,os,sys,wave,numpy as np
from concurrent.futures import ThreadPoolExecutor
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); F=sys.argv[1] if len(sys.argv)>1 else f'{R}/out/agi-by-tuesday.mp4'; T=json.load(open(f'{R}/out/timeline.json')); M=T['marks']; SR=16000; ok=True
run=lambda a:subprocess.run(a,capture_output=True)
def audio(): return np.frombuffer(run(['ffmpeg','-v','error','-i',F,'-ac','1','-ar',str(SR),'-f','f32le','-']).stdout,np.float32)
def luma(): return np.frombuffer(run(['ffmpeg','-v','error','-i',F,'-vf','scale=64:36:flags=area,format=gray','-f','rawvideo','-']).stdout,np.uint8).reshape(-1,36,64).astype(np.float32)
def probe(): return json.loads(run(['ffprobe','-v','error','-count_packets','-show_streams','-show_format','-of','json',F]).stdout)
with ThreadPoolExecutor(3) as ex: a,l,p=[f.result() for f in (ex.submit(audio),ex.submit(luma),ex.submit(probe))]
def chk(n,c,d=''):
    global ok; ok&=bool(c); print(('PASS ' if c else 'FAIL ')+n,d)
v=next(s for s in p['streams'] if s['codec_type']=='video'); au=next(s for s in p['streams'] if s['codec_type']=='audio')
chk('video format',v['codec_name']=='h264' and v['width']==1920 and v['height']==1080 and v['pix_fmt']=='yuv420p' and v['r_frame_rate']=='30/1',f"{v['codec_name']} {v['width']}x{v['height']} {v['pix_fmt']} {v['r_frame_rate']} {int(v['bit_rate'])//1000} kb/s")
chk('audio format',au['codec_name']=='aac',f"{au['codec_name']} {au['sample_rate']} Hz {au['channels']} ch {int(au['bit_rate'])//1000} kb/s")
dv,da=float(v['duration']),float(au['duration']); chk('duration',abs(dv-T['total'])<.05 and abs(da-dv)<.05,f'video {dv:.3f}s audio {da:.3f}s frames {len(l)}')
# voice sync: best lag of each dry line inside the final mix
bad=[];lags=[]
for i,L in T['lines'].items():
    w=wave.open(f'{R}/audio/vo/{i}.wav'); d=np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(np.float32)/32768; d=np.interp(np.arange(0,len(d),48000/SR),np.arange(len(d)),d)
    s=int(L['start']*SR); m=int(.3*SR); seg=a[max(0,s-m):s+len(d)+m]; hp=lambda x:np.diff(x)
    X,Y=hp(seg),hp(d); n=1<<int(np.ceil(np.log2(len(X)+len(Y)))); c=np.fft.irfft(np.fft.rfft(X,n)*np.conj(np.fft.rfft(Y,n)),n)[:max(1,len(X)-len(Y)+1)]
    lag=(int(np.argmax(np.abs(c)))-(s-max(0,s-m)))/SR*1000; lags.append((i,round(lag,1))); 
    if abs(lag)>25: bad.append((i,round(lag,1)))
chk('voice sync, all lines within 25 ms',not bad,f'worst {max(abs(x[1]) for x in lags)} ms' if not bad else bad)
mean=l.mean((1,2)); sd=l.std((1,2)); end=int(round(M['cutToBlack']*30)); dark=[i for i in range(24,end) if mean[i]<5 and sd[i]<3]
runs=[];
for i in dark:
    if runs and i==runs[-1][1]+1: runs[-1][1]=i
    else: runs.append([i,i])
print('near-black stretches before the end:',[(round(x/30,2),round(y/30,2)) for x,y in runs] or 'none')
chk('black after cutToBlack',mean[end:].max()<2,f'{len(l)-end} frames, max luma {mean[end:].max():.1f}'); chk('last picture frame is not black',mean[end-1]>3,f'luma {mean[end-1]:.1f} at {(end-1)/30:.2f}s')
e=lambda t,d=.05:20*np.log10(np.sqrt((a[int(t*SR):int((t+d)*SR)]**2).mean())+1e-9)
for k in ('buzz1','buzz2','buzz3','mug2','mug3','bump1','bump2','bump3','bump4','clockDead'): print(f"  {k:9s} {M[k]:7.2f}s  before {e(M[k]-.06):6.1f} dB  after {e(M[k]+.01):6.1f} dB")
g=[(172.6-1.6,172.5),(T['lines']['s7n1b']['end']+.4,T['lines']['s7c1']['start']-.05),(T['lines']['s7c1']['end']+.3,M['cutToBlack']),(M['cutToBlack'],180)]
print('  silences after the clock dies:',[f'{x:.1f}-{y:.1f}: {e(x,y-x):.0f} dB' for x,y in g])
print('ALL PASS' if ok else 'PROBLEMS'); sys.exit(0 if ok else 1)
