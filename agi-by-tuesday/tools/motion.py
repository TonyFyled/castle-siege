#!/usr/bin/env python3
"""Frame-to-frame change over a range, to spot jumps, flicker, dropped or blank frames. motion.py from to"""
import subprocess,sys,numpy as np,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); a,b=int(sys.argv[1]),int(sys.argv[2])
x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-framerate','30','-start_number',str(a),'-i',f'{R}/frames/%05d.png','-frames:v',str(b-a),'-vf','scale=160:90:flags=area,format=gray','-f','rawvideo','-'],capture_output=True).stdout,np.uint8).reshape(-1,90,160).astype(np.float32)
d=np.abs(np.diff(x,axis=0)).mean((1,2)); m=x.mean((1,2)); print('frames',len(x),'mean luma min/max',m.min().round(1),m.max().round(1))
med=np.array([np.median(d[max(0,i-8):i+9]) for i in range(len(d))]); s=[(i+a+1,round((i+a+1)/30,2),round(float(d[i]),2),round(float(med[i]),2)) for i in range(len(d)) if d[i]>4*med[i]+.8]
print('spikes (frame, time, change, typical):',s or 'none')
for k in range(0,len(d),max(1,len(d)//24)): print(f"{(k+a)/30:7.2f}s d={d[k:k+30].mean():.2f} luma={m[k]:.0f}",end=' | ')
print()
