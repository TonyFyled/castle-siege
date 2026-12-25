"""Score and instruments. Every cue is an independent job: cue(T) -> (start seconds, stereo array, info). All positions come from the timeline.
A small theme (A D E F# | D E G | F# G A ...) returns through the film and is never allowed to resolve: Chad steals its last note in scene 1,
the dying clock steals it in scene 7. It only lands once, in space, where nobody asked for it."""
import numpy as np
from sound_dsp import *
NOTE={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def N(s):
    if not isinstance(s,str): return float(s)
    a=NOTE[s[0]]; i=1
    while s[i] in '#b': a+=1 if s[i]=='#' else -1; i+=1
    return 12*(int(s[i:])+1)+a
def hz(m): return 440*2**((np.asarray(m,float)-69)/12)
# section: players, pan centre, pan width, register for bow position, body eq
SEC={'v1':(6,-.55,.30),'v2':(5,-.18,.28),'va':(4,.20,.24),'vc':(4,.48,.24),'bs':(3,.30,.20),'solo':(1,-.12,0),'sva':(1,.12,0),'svc':(1,.30,0),'syn':(6,0,.9),'choir':(7,0,.8)}
def body(sec):
    r=rs('body',sec); lo,hi=(230,5200) if sec[0]!='b' and 'c' not in sec else (90,3600); c=[(np.exp(r.uniform(np.log(lo),np.log(hi))),r.uniform(6,14),r.uniform(-4.5,4)) for _ in range(22)]
    big={'v1':[(285,4,3),(480,3,3.5),(1100,2,-2.5),(2500,1.4,3.5)],'v2':[(285,4,3),(470,3,3),(1100,2,-2.5),(2300,1.4,2.5)],'solo':[(285,4,3.5),(520,3,4),(1150,2,-2),(2700,1.3,5)],
         'va':[(225,4,3),(380,3,3.5),(900,2,-2),(1900,1.4,2.5)],'sva':[(225,4,3.5),(380,3,4),(1900,1.4,3)],'vc':[(105,4,3),(200,3,3),(420,3,2),(700,2,-2.5),(1500,1.4,2)],
         'svc':[(105,4,3),(210,3,4),(450,3,2),(1600,1.4,3)],'bs':[(62,4,3),(110,3,3),(300,2,1),(900,1.4,1)]}.get(sec,[])
    if sec=='syn': return lambda f:hp(f,28,2)*lp(f,6500,1)
    if sec=='choir': return lambda f:hp(f,110,2)*lp(f,4200,2)*(.25+1.6*np.exp(-((f-620)/190)**2)+1.0*np.exp(-((f-1080)/210)**2)+.42*np.exp(-((f-2550)/380)**2)+.25*np.exp(-((f-3400)/450)**2))
    lc={'v':185,'s':150,'b':34}[sec[0]] if sec not in('vc','svc','va','sva') else {'vc':60,'svc':60,'va':120,'sva':120}[sec]; hc={'bs':1900,'vc':3400,'svc':3800,'va':4200,'sva':4400}.get(sec,5600)
    def H(f):
        y=hp(f,lc,2)*lp(f,hc,2)
        for a,q,g in c+big: y=y*pk(f,a,q,g)
        return y
    return H
TAB={}
def bowtab(f0,sec):
    k=(round(float(f0),1),sec)
    if k not in TAB:
        n=np.arange(1,int(min(13000/f0,220))+2); f=n*f0
        if sec=='syn': a=1/n; d=a/(1+(f/420)**2)**.9; b=a/(1+(f/3800)**2)**.7
        elif sec=='choir': a=1/n**1.15; d=a/(1+(f/900)**2)**.6; b=a/(1+(f/2600)**2)**.5
        else:
            be={'b':.13,'v':.117,'s':.121}[sec[0]]; a=(.30+.70*np.abs(np.sin(np.pi*n*be))/(np.pi*n*be+.25)*np.minimum(n*be*np.pi+.25,1.4))/n
            fd,fb=(500,1700) if sec=='bs' else (700,2600) if sec in('vc','svc') else (1000,3400); d=a/(1+(f/fd)**2)**1.0; b=a/(1+(f/fb)**2)**.75
        TAB[k]=(table(d,7),table(b,7))
    return TAB[k]
class Cue:
    def __init__(s,name,t0,t1,tail=3.0): s.name=name; s.t0=t0; s.n=n_(t1-t0+tail); s.t1=t1; s.bus={}; s.nz={}; s.k=0; s.dyn=None; s.perc=np.zeros((s.n,2),np.float32)
    def _b(s,sec):
        if sec not in s.bus: s.bus[sec]=np.zeros((s.n,2),np.float32); s.nz[sec]=np.zeros(s.n//CB+2)
        return s.bus[sec]
    def bow(s,sec,note,t,d,v=.6,a=.28,r=.45,gl=None,vib=1.0,trem=0,bright=None,players=None,spread=1.0,swell=.18,loose=.045):
        """one note for a whole section, every player slightly different. gl=[(time offset, note)...] glides"""
        P,pc,pw=SEC[sec]; P=players or P; B=s._b(sec); s.k+=1; solo=P==1
        for p in range(P):
            R=rs(s.name,sec,s.k,p); dt=0 if solo else abs(R.normal(0,loose)); st=t+dt; aa=a*R.uniform(.85,1.25); rr=r*R.uniform(.8,1.3); n=n_(d-dt+rr); tc=ctl(n); m=len(tc)
            f0=hz(N(note)); cents=R.normal(0,4.5 if not solo else 1.5)*spread*(2.2 if sec=='syn' else 1)+drift(R,m,1.6)*(3.0 if not solo else 2.2)
            rate=R.uniform(5.0,6.1); depth=R.uniform(9,15)*vib*(1.5 if solo else 1)*(.5 if sec=='bs' else 0 if sec=='syn' else 1.5 if sec=='choir' else 1); on=np.clip((tc-R.uniform(.18,.42))/.55,0,1)
            vp=2*np.pi*(rate*tc+.12*drift(R,m,2)+R.uniform(0,1)); cents=cents+depth*on*np.sin(vp)-(14 if solo else 7)*np.exp(-tc/.045)*(sec not in('syn','choir'))
            mid=N(note)+ (seg(tc,[(-1,0)]+[(x,N(q)-N(note)) for x,q in gl]) if gl else 0)
            fc=hz(mid+cents/100); env=np.sin(np.clip(tc/aa,0,1)*np.pi/2)**2*np.cos(np.clip((tc-(d-dt))/rr,0,1)*np.pi/2)**2*(1+swell*(np.sin(np.pi*np.clip(tc/max(d,.1),0,1))-.5))
            env*=1+.09*drift(R,m,4)+(.05*on*np.sin(vp+.8)*vib if sec not in('syn',) else 0); lev=v*(s.dyn(st+tc) if s.dyn else 1)
            if trem:
                w=(trem*tc*(1+.0*tc)+.25*drift(R,m,3)+R.uniform(0,1)); env*=.30+.70*np.abs(np.sin(np.pi*w))**.7
            br=np.clip((lev if bright is None else bright*(s.dyn(st+tc) if s.dyn else 1))*(.55+.45*env/1.1),0,1)*.95
            T0,T1=bowtab(f0,sec); ph=phase(fc,n,R.uniform(0,1)); E=up(env*lev**1.25,n).astype(np.float32); b=up(br,n).astype(np.float32); x0=look(T0,ph); x=(x0+(look(T1,ph)-x0)*b)*E*(1.6/P**.62)
            pp=pc+(0 if P==1 else pw*(p/(P-1)*2-1)); i=n_(st-s.t0); add(B,pan(x,np.clip(pp,-1,1)),i)
            j=int((st-s.t0)*SR/CB); e=env*lev**1.3/P; k=min(len(e),len(s.nz[sec])-j)
            if j>=0 and k>0 and sec not in('syn',): s.nz[sec][j:j+k]+=e[:k]*(1+2.2*np.exp(-tc[:k]/.05))
    def chord(s,parts,t,d,v=.5,**k):
        for sec,ns in parts.items():
            for x in ([ns] if isinstance(ns,str) else ns): s.bow(sec,x,t,d,v,**k)
    def pluck(s,note,t,v=.5,p=0.0,kind='pizz',players=1,ring=None):
        """additive plucked or struck strings: pizz, harp, piano, cel"""
        s.k+=1; f0=float(hz(N(note)))
        for q in range(players):
            R=rs(s.name,'pl',s.k,q); st=t+(abs(R.normal(0,.007)) if players>1 else 0); f=f0*2**(R.normal(0,2.5 if players>1 else .6)/1200)
            if kind=='pizz': L=.55+60/f; k=np.arange(1,int(min(22,7500/f))+1); a=np.abs(np.sin(np.pi*k*.21))/k**1.15*np.exp(-k*f/(2600*(.5+v))); dc=(2.4+f/190+1.3*k**1.25)*1.35; inh=1.5e-5
            elif kind=='harp': L=ring or 2.6; k=np.arange(1,int(min(20,8000/f))+1); a=np.abs(np.sin(np.pi*k*.32))/k**1.5*np.exp(-k*f/(3000*(.4+v))); dc=.9+f/520+.55*k**1.2; inh=3e-5
            elif kind=='piano': L=ring or 5.0; k=np.arange(1,int(min(26,6500/f))+1); a=(.25+.75*np.abs(np.sin(np.pi*k/7.6)))/k**1.0*np.exp(-k*f/(1050*(.45+1.3*v))); dc=.35+f/900+.22*k**1.25; inh=2.2e-4
            else: L=2.2; k=np.array([1,2.0,4.02,6.7]); a=np.array([1,.12,.22,.05])*np.exp(-k*f/9000); dc=np.array([2.2,3.5,7,16.])*(.6+f/2200); inh=0
            n=n_(L); tt=(np.arange(n)/SR).astype(np.float32); x=np.zeros(n,np.float32); reps=2 if kind=='piano' else 1
            for u in range(reps):
                fk=f*k*np.sqrt(1+inh*k*k)*(2**(R.uniform(-1.1,1.1)/1200) if reps>1 else 1)
                for fi,ai,di in zip(fk,a,dc):
                    if ai<1e-4 or fi>16000: continue
                    m=min(n,n_(7.5/di)); w=np.sin((2*np.pi*fi)*tt[:m].astype(np.float64)+R.uniform(0,.5)).astype(np.float32); e=np.exp(-di*tt[:m])
                    if kind=='piano': e=.75*e+.25*np.exp(-di*.32*tt[:m])
                    x[:m]+=w*e*ai/reps
            z=noise(R,n_(.05),lambda g:hp(g,120,1)*lp(g,1400 if kind=='piano' else 2600,1)); z*=np.exp(-np.arange(len(z))/SR/(.006 if kind!='piano' else .012)).astype(np.float32); x[:len(z)]+=z*{'pizz':.10,'harp':.03,'piano':.045,'cel':.012}[kind]
            x=fade(x,.0012 if kind!='piano' else .004,.12); pp=p+(R.uniform(-.22,.22) if players>1 else 0); add(s.perc,pan(x,np.clip(pp,-1,1)),n_(st-s.t0),v**1.2*(1/players**.7)*(1.35 if kind=='pizz' else 1))
    def render(s,peak=-20,ir=None,send=.42,cut=None,tail=.16,psend=.38,noise_db=-33,post=None,airy=1.0):
        out=np.zeros((s.n,2),np.float32); snd=np.zeros((s.n,2),np.float32); c=n_(cut-s.t0) if cut else None
        for sec,b in s.bus.items():
            if sec!='syn': z=noise(rs(s.name,sec,'bow'),s.n,lambda f:hp(f,900,1)*lp(f,5200,1))*up(s.nz[sec],s.n).astype(np.float32)*db(noise_db)*1.6; b=b+pan(z,SEC[sec][1])
            b=fconv(b,minphase(body(sec))); g={'bs':1.15,'vc':.95,'v1':.95,'v2':.85,'va':.9,'syn':.9,'choir':1.0}.get(sec,1.0); out+=b*g; snd+=b*g*send*(.55 if sec=='bs' else 1)
        P=fconv(s.perc,minphase(lambda f:hp(f,45,2)*pk(f,240,1.2,2)*lp(f,7500,1))); out+=P; snd+=P*psend
        if c is not None: g=np.ones(s.n,np.float32); k=n_(.012); g[c:]=0; g[c-k:c]=np.cos(np.linspace(0,np.pi/2,k))**2; out*=g[:,None]; snd*=g[:,None]
        out+=wet(snd,hall('music',2.5,bright=.92) if ir is None else ir,1.0)-snd
        if c is not None: g=np.ones(s.n); g[c:]=np.exp(-np.arange(s.n-c)/SR/tail); out*=g[:,None].astype(np.float32)
        if post: out=post(out)
        ref=winrms(out); out*=db(peak)/max(ref,1e-9)
        return s.t0,fade(out,.004,.05),s.name
# =====================================================================  SCORE
def cold_open(T):
    M,L=T['marks'],T['lines']; cut=M['interrupt1']; b=cut/16; q=Cue('s1a',0,cut,.8); B=lambda k:k*b
    q.dyn=lambda t:seg(t,[(0,.05),(1.2,.50),(B(4),.60),(B(8),.66),(B(12),.80),(cut-.1,1.12)])
    # bass and cello
    for n,k,d in (('D2',0,4),('B1',4,4),('G2',8,2),('E2',10,2),('A1',12,4)): q.bow('bs',n,B(k),B(d),.55,a=.4)
    for n,k,d in (('D3',0,2),('A2',2,2),('F#3',4,3),('D3',7,1),('D3',8,2),('G3',10,2),('E3',12,2),('A2',14,2)): q.bow('vc',n,B(k),B(d),.6)
    for n,k,d in (('F#3',0,4),('A3',4,2),('B3',6,2),('B3',8,4),('A3',12,2),('G3',14,2)): q.bow('va',n,B(k),B(d),.55)
    for n,k,d in (('D4',.6,3.4),('D4',4,4),('D4',8,2),('E4',10,2),('D4',12,2),('C#4',14,2)): q.bow('v2',n,B(k),B(d),.55)
    for n,k,d in (('A4',4,2),('F#4',6,2),('G4',8,2),('B4',10,2),('A4',12,2),('G4',14,2)): q.bow('v2',n,B(k),B(d),.42,players=3)
    for n,k,d in (('A4',1,2),('D5',3,.98),('E5',4,1),('F#5',5,2.4),('E5',7.4,.6),('D5',8,1.5),('E5',9.5,.5),('G5',10,2),('F#5',12,1),('G5',13,1),('A5',14,2.2)): q.bow('v1',n,B(k),B(d),.74,a=.22,r=.3)
    for n,k,d in (('A4',12,1),('B4',13,1),('C#5',14,2.2)): q.bow('v1',n,B(k),B(d),.5,players=3)
    for i,n in enumerate(['D3','A3','D4','F#4','A4']): q.pluck(n,M['titleIn']+.07*i,.42,-.4+.1*i,'harp')
    for k,ns in ((4,['B2','F#3','D4']),(8,['G2','D3','B3']),(10,['E3','B3','G4']),(12,['A2','E3','D4']),(14,['A3','C#4','G4'])):
        for i,n in enumerate(ns): q.pluck(n,B(k)+.06*i,.3,-.35+.12*i,'harp')
    return q.render(-17.5,cut=cut,tail=.17)
def shy(T):
    M,L=T['marks'],T['lines']; a=L['s1n3']['start']; e=T['scenes']['s1'][1]; q=Cue('s1b',a-.1,e,1.6)
    q.bow('sva','A3',a+.10,.42,.34,a=.10,r=.2); q.bow('sva','D4',a+.52,.38,.36,a=.10,r=.2); q.bow('sva','F#4',a+.92,e-a-.55,.36,a=.14,r=.7)
    q.bow('svc','D3',a+.9,e-a-.5,.3,a=.25,r=.7); q.bow('v2','A3',a+.98,e-a-.6,.22,a=.3,r=.7,players=2); return q.render(-31)
def habitat(T):
    M=T['marks']; t0=T['scenes']['s2'][0]; te=M['quiet']; k=max(4,round((te-t0)/2.1)); b=(te-t0)/k; e8=b/8; q=Cue('s2a',t0,te+1.4,1.2); L=T['lines']
    q.dyn=lambda t:seg(t,[(t0,.8),(t0+b,1),(te-b,1),(te-.3,.62),(te+1.2,.3)])
    bars=[([(0,'B2'),(2,'C#3'),(3,'D3'),(5,'F#3')],['B1','F#2'],('D4','F#4'),'F#5',('B2','D4')),
          ([(0,'G3'),(2,'F#3'),(4,'D3'),(7,'D3')],['B1',None],('D4','F#4'),'F#5',('B2','D4')),
          ([(0,'E3'),(2,'F#3'),(3,'G3'),(5,'B3')],['E2','B1'],('E4','G4'),'G5',('B2','E4')),
          ([(0,'B3'),(2,'A#3'),(4,'F#3'),(6,'C#3')],['F#2','C#2'],('A#3','E4'),'E5',('C#3','E4')),
          ([(0,'B2'),(2,'C#3'),(3,'D3'),(5,'F#3'),(7,'A3')],['B1','F#2'],('D4','F#4'),'D5',('B2','F#4')),
          ([(0,'G3'),(2,'B3'),(3,'D4'),(5,'C#4'),(7,'B3')],['G2','D2'],('B3','D4'),'B4',('D3','G4')),
          ([(0,'G3'),(2,'E3'),(4,'C3')],['C2','G2'],('E4','G4'),'G5',('C3','E4')),
          ([(0,'F#3'),(4,'F#2')],['F#2',None],None,'F#5',('C#3','A#3'))]
    order=list(range(k)) if k<=8 else [i%6 for i in range(k-2)]+[6,7]
    if k<8: order=list(range(k-2))+[6,7]
    for i,o in enumerate(order):
        mel,bas,off,hi,mid=bars[o]; s=t0+.06+i*b; g=.62 if i<k-1 else .42
        for p,n in mel: q.pluck(n,s+p*e8,g*(1 if p==0 else .85),.42,'pizz',3)
        for p,n in zip((0,4),bas):
            if n: q.pluck(n,s+p*e8,.6 if i<k-1 else .4,.25,'pizz',2)
        if off and i>0:
            for p in (2,6):
                for n in off: q.pluck(n,s+p*e8,.27,.1,'pizz',2)
        last=i==k-1; q.bow('v1',hi,s,b if not last else b+.9,.30,a=.7,r=.7,vib=.5,players=4); q.bow('vc',mid[0],s,b,.34,a=.6,r=.6); q.bow('va',mid[1],s,b*(1 if not last else .7),.34,a=.6,r=.6)
    for key,ns in (('s2n1',['F#6','D6','B5']),('s2n2',['G6','E6','C6'])):                # celesta answers in the gaps between sentences
        s=t0+.06+np.ceil((L[key]['end']+.02-t0)/e8)*e8
        for i,n in enumerate(ns): q.pluck(n,s+i*e8*.5,.34,-.45,'cel')
    q.bow('solo','F#6',te,1.0,.16,a=.5,r=.7,vib=.2); return q.render(-21.5,psend=.30)
def tension(T):
    M=T['marks']; a=M['clockReveal']; z=M['buzz1']; D=z-a; q=Cue('s2b',a,z,.6); w=lambda k:a+D*k/10
    q.dyn=lambda t:seg(t,[(a,.20),(w(3),.32),(w(5),.45),(w(8),.78),(w(9.95),1.25)])
    for k,ds in ((0,[('vc','B2',10),('bs','B1',10)]),(2.5,[('va','F#3',7.5)]),(4,[('va','C4',6)]),(5,[('v2','F#4',5)]),(6,[('v2','G4',4)]),(7,[('v1','C5',3),('vc','F3',3)]),(8,[('v1','F5',2),('v2','B4',2)]),(9,[('v1','G5',1),('v1','B5',1)])):
        for sec,n,d in ds: q.bow(sec,n,w(k),D*d/10,.62,a=.5 if k<8 else .15,r=.1,trem=12.5 if sec!='bs' else 0,vib=.4)
    q.bow('v1','F#5',w(5),D*.5,.52,a=1.2,r=.05,gl=[(0,'F#5'),(D*.25,'G5'),(D*.5,'F#6')],trem=13.5,vib=.3); q.bow('v2','B3',w(5),D*.5,.5,a=1.2,r=.05,gl=[(0,'B3'),(D*.3,'C4'),(D*.5,'B4')],trem=12,vib=.3)
    k=0.0
    while k<9.99:                                                                                # heartbeat, doubling as zero approaches
        q.pluck('B1',w(k),.50+.045*k,.2,'pizz',3); q.pluck('B2',w(k),.28+.035*k,.4,'pizz',2)
        if k<5: q.pluck('B1',w(k)+D*.026,.3+.03*k,.2,'pizz',2)
        k+=1 if k<5 else .5 if k<8 else .25
    return q.render(-16.5,cut=z,tail=.12,send=.3)
def montage(T):
    M,L=T['marks'],T['lines']; a=M['spin1'][0]; e=T['scenes']['s3'][1]; q=Cue('s3',a,e,1.4)
    def run(t0,t1,ns,bas,off=None,v=.62,stop=0):
        k=len(ns); d=(t1-t0)/k
        for i,n in enumerate(ns):
            if t0+i*d>t1-stop: break
            q.pluck(n,t0+i*d,v*(1 if i%2==0 else .8),-.35,'pizz',3)
            if i%2==0: q.pluck(bas[(i//2)%len(bas)],t0+i*d,.6,.35,'pizz',2)
            elif off:
                for o in off: q.pluck(o,t0+i*d,.25,.1,'pizz',2)
    run(a,M['buzz2'],['D4','F#4','A4','D5','C#5','A4','B4','C#5'],['D3','A2','D3','A2'],('F#3','A3'))
    q.pluck('D6',M['mug2']+.13,.5,-.4,'cel'); q.pluck('F#6',M['mug2']+.13,.3,-.4,'cel')
    s=M['mug2']+.19*1.0; run(s,M['reset2'],['E4','G4','B4','E5','D5','B4','G4'],['E3','B2','E3','G2'],('G3','B3'))
    run(M['reset2'],M['spin2'][0],['A4','C#5','E5','G5','F#5','E5','C#5','A4'],['A2','E3','A2','C#3'],('G3','C#4'))
    run(M['spin2'][0],M['buzz3'],['D5','E5','F#5','G5','A5','B5','C#6'],['D3','F#3','A3','A2'],('F#4','A4'),.7)
    q.pluck('F#6',M['mug3']+.13,.5,-.4,'cel'); q.pluck('A6',M['mug3']+.13,.3,-.4,'cel')
    run(M['mug3']+.2,M['reset3'],['A4','C#5','E5','G5'],['A2','E3'],None,.6)
    for n,p,v in (('D3',.4,.8),('A3',.3,.5),('F#4',0,.6),('D5',-.4,.7)): q.pluck(n,M['reset3'],v,p,'pizz',3)
    # the flat line: a straight-faced hymn, then a two-note full stop
    l=L['s3n1']; h=(l['end']-l['start'])/2; t=l['start']-.25
    q.dyn=None
    for x,d,c in ((t,h+.1,{'bs':'G2','vc':'D3','va':'B3','v2':'G4','v1':'D5'}),(t+h,h*.55,{'bs':'E2','vc':'E3','va':'B3','v2':'G4','v1':'B4'}),(t+h*1.55,l['end']-(t+h*1.55)-.05,{'bs':'A2','vc':'E3','va':'A3','v2':'G4','v1':'C#5'})): q.chord(c,x,d,.285,a=.35,r=.35)
    z=l['end']+.16
    for n,p,v in (('A2',.35,.6),('E3',.3,.3)): q.pluck(n,z,v,p,'pizz',3)
    for n,p,v in (('D3',.35,.62),('F#3',.1,.3),('A3',0,.25)): q.pluck(n,z+.34,v,p,'pizz',3)
    return q.render(-20,psend=.28)
def film(x,name,startup=0.0,stop=0.0):
    """1950s optical soundtrack: mono, band-limited, gently overloaded, wow and flutter, motor run-up"""
    m=x.mean(1); n=len(m); tc=ctl(n); R=rs('film',name); sp=1+.0035*np.sin(2*np.pi*.55*tc)+.0011*np.sin(2*np.pi*6.3*tc)+.002*drift(R,len(tc),1.2)
    if startup: sp=sp*(1-.55*np.exp(-tc/startup*2.6))
    pos=phase(sp*SR,n); pos=pos-pos[-1]+n-1 if startup else pos; i=np.clip(pos,0,n-2).astype(np.int64); fr=(pos-i).astype(np.float32); y=np.where(pos>=0,m[i]+(m[i+1]-m[i])*fr,0)
    y/=winrms(y)+1e-9; y=np.tanh(y*.55)/.55; y=filt(y,lambda f:hp(f,210,2)*lp(f,2900,3)*pk(f,1300,1.1,4)); return np.stack([y,y],1)
def newsreel(T):
    M,L=T['marks'],T['lines']; a=T['scenes']['s4'][0]+1.0; z=L['s4c1']['start']-.12; k=max(3,round((z-a)/1.92)); b=(z-a)/k; u=b/3; q=Cue('s4a',a,z,1.0)
    F=[('F3',('A3','C4'),[('A4',2),('C5',1)],'F3'),('D3',('A3','F4'),[('F5',2),('E5',1)],'D3'),('G3',('Bb3','D4'),[('D5',2),('Bb4',1)],'G2'),('C3',('Bb3','E4'),[('A4',1),('G4',2)],'C3'),
       ('A2',('C4','F4'),[('A4',2),('C5',1)],'A2'),('Bb2',('D4','F4'),[('D5',1),('F5',1),('A5',1)],'Bb2'),('C3',('Bb3','E4'),[('G5',2),('E5',1)],'C3'),('F3',('A3','C4'),[('F5',3)],'F2')]
    order=[i%8 for i in range(k-1)]
    for i,o in enumerate(order):
        bas,ch,mel,lo=F[o]; s=a+i*b; q.pluck(bas,s,.62,.3,'pizz',2); q.bow('vc',lo,s,b,.36,a=.3,r=.3); q.bow('va',ch[0],s,b,.30,a=.3,r=.3)
        for j in (1,2):
            for n in ch: q.pluck(n,s+j*u,.34,.0,'pizz',2)
        p=0
        for n,d in mel: q.bow('solo',n,s+p*u,d*u,.6,a=.09,r=.16,vib=1.25); q.bow('v2',N(n)-12,s+p*u,d*u,.28,a=.15,r=.2,players=3); p+=d
    s=a+(k-1)*b; q.pluck('C3',s,.6,.3,'pizz',2); q.bow('solo','G5',s,b-.1,.6,a=.12,r=.12,vib=1.3); q.bow('vc','C3',s,b-.1,.36,a=.2,r=.12); q.bow('va','Bb3',s,b-.1,.3,a=.2,r=.12); q.bow('v2','E4',s,b-.1,.3,a=.2,r=.12,players=3)
    return q.render(-22.5,ir=hall('schoolroom',.9,.006,size=.7),send=.3,cut=z,tail=.1,post=lambda x:film(x,'a',1.3))
def newsreel_end(T):
    L=T['lines']['s4n3']; e=T['scenes']['s4'][1]; a=L['start']-.12; h=(L['end']-a)*.62; q=Cue('s4b',a,e,.2)
    q.chord({'vc':'Bb2','va':'F3','v2':['Db4','G4']},a,h,.38,a=.3,r=.35); q.bow('solo','Db5',a+.05,h,.5,a=.25,r=.25,vib=1.2)
    r=e-a-h-.55; q.chord({'vc':'F2','va':'C4','v2':['A3','F4']},a+h,r,.36,a=.25,r=.45); q.bow('solo','C5',a+h,r,.5,a=.12,r=.45,vib=1.2); q.pluck('F2',a+h,.5,.3,'pizz',2)
    return q.render(-25,ir=hall('schoolroom',.9,.006,size=.7),send=.3,post=lambda x:film(x,'b'))
def wonder(T):
    M,L=T['marks'],T['lines']; a=T['scenes']['s5'][0]; e=T['scenes']['s5'][1]; ms,ob,ow,at=M['markerStart'],M['offBoard'],M['outWindow'],M['leaveAtmosphere']; zo=L['s5c2']['start']; q=Cue('s5',a,e-.2,.4)
    q.dyn=lambda t:seg(t,[(a,.50),(ms,.55),(ob,.62),(ow-.2,.84),(ow,.92),(L['s5n1']['end']-.6,.95),(at,1.22),(at+1.0,1.12),(zo-.15,.42),(zo+.6,.30),(e,.30)])
    # room: a clockwork of harp and pizzicato that starts with the pen
    k0=max(1,round((ms-a)/2.2)); b0=(ms-a)/k0
    for i in range(k0):
        for j,n in ((0,'D4'),(3,'A4'),(4,'E5'),(7,'A4')): q.pluck(n,a+.12+i*b0+j*b0/8,.34,-.25,'cel' if j in(3,4) else 'harp')
    kb=max(1,round((ow-ms)/2.2)); b1=(ow-ms)/kb; pat=['D4','A4','E5','A4','F#5','A4','E5','A4']
    for i in range(kb):
        for j,n in enumerate(pat): t=ms+(i+j/8)*b1; g=.34+.22*(t-ms)/(ow-ms); q.pluck(n,t,g,-.3+.08*j,'harp',ring=1.6); q.pluck(N(pat[j])-12,t,g*.9,.3,'pizz',2)
    q.bow('vc','D3',ms,ow-ms,.5,a=.8,r=.3); q.bow('vc','A2',ob,ow-ob,.5,a=.8,r=.3); q.bow('va','A3',ob,ow-ob,.5,a=.8,r=.3); q.bow('v2','D4',ob,(ow-ob)*.5,.5,a=.8); q.bow('v2','E4',ob+(ow-ob)*.5,(ow-ob)*.5,.55,a=.3)
    q.bow('v1','F#4',ob+(ow-ob)*.5,(ow-ob)*.5,.5,a=.5,gl=None)
    # out of the window: B flat, the ground falls away
    kc=3; b=(at-ow)/kc; h=b/2; u=b/4
    for t,d,c in ((ow,b,{'bs':'Bb1','vc':['Bb2','F3'],'va':'D4','v2':['F4','Bb4']}),(ow+b,h,{'bs':'A1','vc':['A2','F3'],'va':'C4','v2':['F4','C5']}),(ow+b+h,h,{'bs':'G1','vc':['G2','D3'],'va':'Bb3','v2':['G4','D5']}),
                  (ow+2*b,h,{'bs':'A1','vc':['A2','E3'],'va':'A3','v2':['D4','A4']}),(ow+2*b+h,h,{'bs':'A1','vc':['A2','E3'],'va':'G3','v2':['C#4','A4']})): q.chord(c,t,d,.62,a=.25,r=.35)
    for n,k,d in (('D5',0,1.5),('F5',1.5,.5),('Bb5',2,2),('A5',4,1),('C6',5,1),('Bb5',6,1.5),('A5',7.5,.5),('D6',8,2),('C#6',10,1),('E6',11,1)): q.bow('v1',n,ow+k*u,d*u,.76,a=.16,r=.25); q.bow('v2',N(n)-12,ow+k*u,d*u,.5,a=.16,r=.25,players=3)
    for i in range(int(kc*8)):
        c=[['Bb3','F4','D5','F4'],['A3','F4','C5','F4'],['A3','E4','A4','E4']][min(i//8,2)]; q.pluck(c[i%4],ow+i*b/8,.40,-.5+.06*(i%8),'harp',ring=1.4)
    # leaving the atmosphere: the theme's last note, at last
    q.chord({'bs':['D1','D2'],'vc':['A2','D3'],'va':['F#3','A3'],'v2':['D5','F#5'],'v1':['A5','F#6']},at,zo-at-.25,.80,a=.12,r=.7); q.bow('choir','D4',at,zo-at-.3,.5,a=.3,r=.8); q.bow('choir','A4',at,zo-at-.3,.5,a=.3,r=.8)
    for i,n in enumerate(['D3','F#3','A3','D4','F#4','A4','D5','F#5','A5','D6','F#6','A6']): q.pluck(n,at-.62+.052*i,.5,-.6+.1*i,'harp')
    # space: almost nothing
    t=zo-.3; q.bow('v1','A6',t,L['s5n2']['start']-t-.7,.22,a=1.0,r=.8,vib=.25,players=3); q.bow('v2','D6',t+.6,L['s5n2']['start']-t-1.4,.2,a=1.0,r=.8,vib=.25,players=2)
    s=L['s5n2']['end']+.45; d=min((e-.5-s)/4,.55)
    for i,n in enumerate(['A5','D6','E6','F#6']): q.pluck(n,s+i*d,.40-.05*i,-.2+.12*i,'cel')
    return q.render(-15.5,send=.5)
def launch(T):
    M,L=T['marks'],T['lines']; a=M['spotsOn']; r0,r1=M['rise']; cut=M['reveal']+.24; q=Cue('s6a',a,cut,.9); h=(r1-r0)/3
    q.dyn=lambda t:seg(t,[(a,.02),(a+1.4,.36),(L['s6n1']['end'],.42),(r0+h,.62),(r0+2*h,.84),(r1-.12,1.05),(r1,1.3),(cut,1.35)])
    q.chord({'syn':['D1','D2','A2'],'bs':'D1'},a,r0-a+.2,.7,a=1.6,r=.5); q.bow('syn','D3',a+2,r0-a-1.8,.4,a=2,r=.5)
    for i,c in enumerate(({'syn':['D1','D2','A2','F3'],'bs':'D2','vc':'A2','choir':['D4']},{'syn':['D1','Bb1','F3','D3'],'bs':'Bb1','vc':['F3','Bb2'],'va':'D4','choir':['D4','F4']},{'syn':['C2','G2','E3','G3'],'bs':'C2','vc':['G2','E3'],'va':'C4','v2':['E4','G4'],'choir':['E4','G4']})): q.chord(c,r0+i*h,h,.7,a=.5 if i else .8,r=.35)
    q.bow('v1','D5',r0+h,h,.5,a=.8,r=.3); q.bow('v1','E5',r0+2*h,h*.5,.6,a=.3,r=.3); q.bow('v1','G5',r0+2.5*h,h*.5,.7,a=.2,r=.2)
    q.chord({'syn':['D1','D2','A2','D3','F#3','A3','D4'],'bs':['D1','D2'],'vc':['A2','D3'],'va':['F#3','A3'],'v2':['D4','F#4','A4'],'v1':['D5','A5','F#5','D6'],'choir':['D4','F#4','A4','D5']},r1,cut-r1+.1,.85,a=.05,r=.1,loose=.012)
    n=n_(1.6); t=np.arange(n)/SR; x=(np.sin(2*np.pi*(58*t+1.1*(1-np.exp(-t*22))))*np.exp(-t*3.2)).astype(np.float32); add(q.perc,pan(x,0),n_(r1-a),1.5)      # timpani and gong-like bloom
    z=noise(rs('gong'),n,lambda f:hp(f,260,1)*lp(f,2600,1)); add(q.perc,pan(z*(np.minimum(t/.05,1)*np.exp(-t*2.2)).astype(np.float32),.1),n_(r1-a),.16)
    return q.render(-13.5,ir=hall('arena',3.0,.03,size=2.2),send=.45,cut=cut,tail=.13)
def pathetic(T):
    M,L=T['marks'],T['lines']; a=L['s6c1']['start']-.2; q=Cue('s6b',a,M['bump4'],1.6); b2,b3,b4=M['bump2'],M['bump3'],M['bump4']; K=dict(vib=2.0,r=.16,a=.12)
    d=(b2-a)/5.2; q.bow('solo','A4',a,d*.95,.52,**K); q.bow('solo','F5',a+d,d*1.6,.60,gl=[(0,'D5'),(.16,'F5')],**K); q.bow('solo','E5',a+2.6*d,d*.8,.52,**K); q.bow('solo','D5',a+3.4*d,b2-a-3.4*d-.06,.5,gl=[(0,'D5'),(b2-a-3.4*d-.24,'D5'),(b2-a-3.4*d-.05,'C#5')],vib=2.2,r=.05,a=.1)
    q.bow('svc','D3',a+.15,2.6*d,.34,a=.5,r=.4); q.bow('svc','A2',a+2.7*d,b2-a-2.8*d,.34,a=.3,r=.1)
    s=L['s6c2']['start']-.1; w=b3-s; q.bow('solo','Bb4',s,w*.28,.46,**K); q.bow('solo','G5',s+w*.28,w*.42,.6,gl=[(0,'E5'),(.15,'G5')],**K); q.bow('solo','F5',s+w*.70,w*.30-.05,.55,gl=[(0,'F5'),(w*.30-.22,'F5'),(w*.30-.04,'E5')],vib=2.2,r=.05,a=.1); q.bow('svc','G2',s,w-.1,.34,a=.4,r=.1)
    s=L['s6n2']['start']; e=L['s6n2']['end']; q.bow('svc','Bb2',s,(e-s)*.45,.3,a=.8,r=.5); q.bow('sva','F3',s+.1,(e-s)*.45,.26,a=.8,r=.5); q.bow('svc','A2',s+(e-s)*.45,(e-s)*.55,.3,a=.6,r=.4); q.bow('sva','E3',s+(e-s)*.45,(e-s)*.55,.26,a=.6,r=.4)
    s=e-.15; q.bow('solo','A4',s,.32,.42,vib=1.5,r=.1,a=.08); q.bow('solo','C#5',s+.32,b4-s-.34,.5,vib=2.4,r=.03,a=.08)      # one more hopeful leading note, one more bump
    return q.render(-24,ir=hall('arena',3.0,.03,size=2.2),send=.5)
def evening(T):
    M=T['marks']; c5=M['clock5']; dead=M['clockDead']; a=T['scenes']['s7'][0]; q=Cue('s7',a,dead,.8); g=c5-6; P=lambda n,k,v,p=.0:q.pluck(n,g+k,v,p,'piano') if a+.2<=g+k<dead-.05 else None
    for n,k,v in (('A4',0,.50),('D5',1,.52),('E5',1.5,.46),('F#5',2,.56),('D5',4,.46),('E5',5,.48),('G5',6,.54),('F#5',8,.46),('G5',9,.42),('A5',10,.44)): P(n,k,v,.12)
    for n,k,v in (('D3',0,.42),('A3',.5,.30),('B2',2,.42),('F#3',2.5,.30),('D4',3,.28),('G2',4,.42),('D3',4.5,.30),('B3',5,.26),('E3',6,.38),('B3',6.5,.24),('A2',8,.36),('E3',8.5,.24),('C#4',9.5,.22)): P(n,k,v,-.18)
    return q.render(-28.5,ir=hall('parlour',1.3,.01,size=.8,bright=.85),psend=.34,cut=dead,tail=.06)
CUES=[cold_open,shy,habitat,tension,montage,newsreel,newsreel_end,wonder,launch,pathetic,evening]
