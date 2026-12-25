"""DSP toolbox for the AGI by Tuesday soundtrack. numpy only, every random stream is seeded by name."""
import os, zlib, wave, numpy as np
SR=48000; CB=64                                              # CB = control block (samples per control point)
def rs(*k): return np.random.default_rng(zlib.crc32('|'.join(map(str,k)).encode()))
def db(x): return 10.0**(x/20)
def todb(x): return 20*np.log10(np.maximum(x,1e-9))
def n_(t): return int(round(t*SR))
def fastlen(n):
    best=1<<int(np.ceil(np.log2(max(n,2))))
    for a in (1,3,5,9,15,25,27,45,75,81,125):
        k=a
        while k<n: k*=2
        best=min(best,k)
    return best
def fconv(x,h,full=False):
    """linear convolution; x (n,) or (n,2), h (m,) or (m,2); trimmed to len(x) unless full"""
    n=len(x)+len(h)-1; N=fastlen(n); X=np.fft.rfft(x,N,axis=0); H=np.fft.rfft(h,N,axis=0)
    if X.ndim==2 and H.ndim==1: H=H[:,None]
    if X.ndim==1 and H.ndim==2: X=X[:,None]
    y=np.fft.irfft(X*H,N,axis=0); return y[:n if full else len(x)].astype(np.float32)
# ---- magnitude responses
def lp(f,fc,o=2): return 1/np.sqrt(1+(f/fc)**(2*o))
def hp(f,fc,o=2): r=(np.maximum(f,1e-3)/fc)**o; return r/np.sqrt(1+r*r)
def pk(f,f0,q,g):
    A=db(g/2); w=np.maximum(f,1e-3)/f0; n=(1-w*w)**2; return np.sqrt((n+(A*w/q)**2)/(n+(w/(A*q))**2))
def shelf_lo(f,fc,g): return 1+(db(g)-1)*lp(f,fc,1)**2
def minphase(H,n=8192):
    """causal minimum-phase FIR from a magnitude function (no pre-ringing in front of transients)"""
    f=np.fft.rfftfreq(n,1/SR); m=np.log(np.maximum(H(f),1e-5)); c=np.fft.irfft(m,n); w=np.zeros(n); w[0]=1; w[1:n//2]=2; w[n//2]=1
    h=np.fft.irfft(np.exp(np.fft.rfft(c*w)),n); k=n//2; h=h[:k]; h[-k//4:]*=np.linspace(1,0,k//4)**2; return h
def filt(x,H,n=8192): return fconv(x,minphase(H,n))
# ---- control signals
def up(c,n):
    """linear interpolation of control points (every CB samples) to n audio samples"""
    c=np.asarray(c,np.float64); m=(n+CB-1)//CB
    if len(c)<m+1: c=np.concatenate([c,np.full(m+1-len(c),c[-1])])
    r=np.arange(CB)/CB; return (c[:m,None]+(c[1:m+1]-c[:m])[:,None]*r).reshape(-1)[:n]
def ctl(n): return np.arange((n+CB-1)//CB+1)*CB/SR
def drift(r,m,rate=3.0):
    """smooth random curve, about +-1, `rate` wiggles per second at control rate"""
    k=max(int(m*CB/SR*rate)+4,5); p=r.standard_normal(k)*.6; x=np.linspace(0,k-3.001,m); i=x.astype(int); u=x-i; u=u*u*(3-2*u); return p[i]*(1-u)+p[i+1]*u
def seg(t,pts):
    """piecewise curve through (time,value) with smooth corners"""
    a=np.array([p[0] for p in pts],float); v=np.array([p[1] for p in pts],float); i=np.clip(np.searchsorted(a,t,'right')-1,0,len(a)-2)
    u=np.clip((t-a[i])/np.maximum(a[i+1]-a[i],1e-6),0,1); u=u*u*(3-2*u); return v[i]*(1-u)+v[i+1]*u
def lag(x,tau_up,tau_dn):
    y=np.empty(len(x)); s=x[0]; a=1-np.exp(-CB/SR/tau_up); b=1-np.exp(-CB/SR/tau_dn)
    for i,v in enumerate(x.tolist()): s+=(v-s)*(a if v>s else b); y[i]=s
    return y
# ---- sources
def table(amps,seed=0,N=4096):
    S=np.zeros(N//2+1,complex); k=min(len(amps),N//2-1); S[1:k+1]=-1j*np.asarray(amps[:k])
    if seed: S[1:k+1]*=np.exp(1j*rs('tab',seed).uniform(-.9,.9,k))
    w=np.fft.irfft(S,N)*N/2; return np.append(w,w[0]).astype(np.float32)
def look(tab,ph):
    x=(ph-np.floor(ph))*(len(tab)-1); i=x.astype(np.int32); fr=(x-i).astype(np.float32); a=tab[i]; return a+(tab[i+1]-a)*fr
def phase(fc,n,p0=0.0):
    """audio-rate phase (cycles) from control-rate frequency"""
    m=(n+CB-1)//CB; fc=np.asarray(fc,float)[:m]; st=np.concatenate([[p0],p0+np.cumsum(fc)[:-1]*CB/SR]); return (st[:,None]+fc[:,None]*(np.arange(CB)/SR)).reshape(-1)[:n]
def white(r,n): return r.standard_normal(n,dtype=np.float32)
def noise(r,n,H,ch=1):
    """noise with magnitude response H(f), unit rms, seamless"""
    N=fastlen(n); f=np.fft.rfftfreq(N,1/SR); g=H(f); o=[]
    for _ in range(ch):
        x=np.fft.irfft(np.fft.rfft(white(r,N))*g,N)[:n]; o.append((x/(x.std()+1e-12)).astype(np.float32))
    return o[0] if ch==1 else np.stack(o,1)
def pink(f): return 1/np.sqrt(np.maximum(f,20))
def modes(n,fs,ds,gs,seed=0):
    t=np.arange(n)/SR; r=rs('modes',seed); return sum(g*np.sin(2*np.pi*f*t+r.uniform(0,.6))*np.exp(-t/d) for f,d,g in zip(fs,ds,gs)).astype(np.float32)
def pan(x,p):
    """equal power, p -1..1 (scalar or array)"""
    a=(np.asarray(p)+1)*np.pi/4; return np.stack([x*np.cos(a),x*np.sin(a)],1).astype(np.float32)*1.0
def fade(x,a,b):
    x=x.copy(); n=min(n_(a),len(x)); m=min(n_(b),len(x)); sh=(slice(None),)+(None,)*(x.ndim-1)
    if n: x[:n]*=(np.sin(np.linspace(0,np.pi/2,n))**2).astype(np.float32)[sh]
    if m: x[-m:]*=(np.cos(np.linspace(0,np.pi/2,m))**2).astype(np.float32)[sh]
    return x
def add(buf,x,i,g=1.0):
    if i<0: x=x[-i:]; i=0
    k=min(len(x),len(buf)-i)
    if k>0: buf[i:i+k]+=x[:k]*g
def rms(x): return float(np.sqrt(np.mean(np.asarray(x,np.float64)**2))) if len(x) else 0.0
def winrms(x,w=.4):
    """loudest window rms"""
    e=(x.astype(np.float64)**2); e=e.mean(1) if e.ndim==2 else e; h=n_(w)//2; k=len(e)//h
    if k<2: return np.sqrt(e.mean())
    b=e[:k*h].reshape(k,h).mean(1); return float(np.sqrt(((b[1:]+b[:-1])/2).max()))
# ---- rooms
def hall(seed,rt=2.2,pre=.018,bright=1.0,early=.35,size=1.0,n=None):
    """stereo impulse: sparse early taps + noise tail whose decay is faster at high frequencies, unit energy"""
    r=rs('hall',seed); L=n_(min(rt*1.25,3.6)) if n is None else n; t=np.arange(L)/SR; o=np.zeros((L+n_(pre),2)); ed=[0,180,360,720,1440,2880,5760,30000]
    dec=[1.05,1.1,1.0,.92,.78,.58,.36]; f=np.fft.rfftfreq(L,1/SR)
    for c in (0,1):
        W=np.fft.rfft(r.standard_normal(L)); y=np.zeros(L)
        for i in range(7):
            m=((f>=ed[i])&(f<ed[i+1])).astype(float); g=bright**max(i-2,0)*(.35 if i==0 else 1)
            y+=np.fft.irfft(W*m,L)*np.exp(-6.91*t/(rt*dec[i]))*g
        y*=1-np.exp(-t/(.012*size)); o[n_(pre):,c]=y/np.sqrt((y**2).sum())*np.sqrt(1-early**2)
        for k in range(9):
            d=(.006+.007*k+r.uniform(0,.006))*size; o[n_(pre*.4+d),c]+=early*.5*(.82**k)*r.choice([-1,1])
    return o.astype(np.float32)
def wet(x,ir,g):
    if x.ndim==1: x=np.stack([x,x],1)
    m=x*.8+x[:,::-1]*.2; return x+g*fconv(m,ir)
# ---- files
def rdwav(p):
    with wave.open(p) as w: x=np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(np.float32)/32768; c=w.getnchannels(); assert w.getframerate()==SR
    return x if c==1 else x.reshape(-1,c)
def wrwav(p,x):
    y=np.clip(np.round(x*32767),-32768,32767).astype('<i2')
    with wave.open(p+'.part','wb') as w: w.setnchannels(1 if x.ndim==1 else x.shape[1]); w.setsampwidth(2); w.setframerate(SR); w.writeframes(y.tobytes())
    os.replace(p+'.part',p)
# ---- loudness (BS.1770)
def kweight(x):
    N=fastlen(len(x)+4096); f=np.fft.rfftfreq(N,1/SR); z=np.exp(-2j*np.pi*f/SR)
    H1=(1.53512485958697-2.69169618940638*z+1.19839281085285*z*z)/(1-1.69065929318241*z+.73248077421585*z*z)
    H2=(1-2*z+z*z)/(1-1.99004745483398*z+.99007225036621*z*z); return np.fft.irfft(np.fft.rfft(x,N,axis=0)*(H1*H2)[:,None],N,axis=0)[:len(x)]
def lufs(x):
    p=(kweight(x)**2).sum(1); h=n_(.1); k=len(p)//h; b=p[:k*h].reshape(k,h).mean(1); e=np.convolve(b,np.ones(4)/4,'valid'); L=-.691+10*np.log10(e+1e-12)
    g=e[L>-70]; r=-.691+10*np.log10(g.mean())-10; g=e[(L>-70)&(L>r)]; return -.691+10*np.log10(g.mean())
def over4(x,fn=None):
    """4x oversampled absolute peak per sample (max over channels)"""
    out=np.abs(x).max(1)
    for k in (1,2,3):
        hk=np.sinc(np.arange(-24,25)+k/4)*np.kaiser(49,6)
        for c in range(x.shape[1]): y=np.abs(fconv(np.pad(x[:,c],(24,24)),hk,True)[48:48+len(x)]); np.maximum(out,y,out=out)
    return out
def limiter_gain(x,ceil,look_ms=4,rel_ms=60):
    p=over4(x); g=np.minimum(1,ceil/np.maximum(p,1e-9)); L=n_(look_ms/1000); k=L                   # block-wise sliding minimum then smoothing
    m=len(g)//k+3; q=np.ones(m*k); q[k:k+len(g)]=g; b=q.reshape(m,k).min(1); c=np.minimum(np.minimum(b,np.roll(b,1)),np.roll(b,-1)); ls=np.log(c)
    a=np.exp(-k/SR/(rel_ms/1000)); y=ls.copy()
    for i in range(1,m): y[i]=min(ls[i],y[i-1]*a)
    y=np.minimum(y,np.minimum(np.roll(y,1),np.roll(y,-1))); xs=np.arange(m)*k+k/2; return np.exp(np.interp(np.arange(len(g))+k,xs,y)).astype(np.float32)
