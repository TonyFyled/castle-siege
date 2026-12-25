"""Beds and sound effects. Every job(T) returns (start seconds, stereo array, name). Event onsets sit exactly on the timeline marks."""
import numpy as np
from sound_dsp import *
def buf(t0,t1): return np.zeros((n_(t1-t0),2),np.float32)
def ticks_ir(ms,H,seed):
    n=n_(ms/1000*6); return (noise(rs('tick',seed),n,H)*np.exp(-np.arange(n)/SR/(ms/1000))).astype(np.float32)
def beep(f,d,v=1,harm=.18):
    n=n_(d); t=np.arange(n)/SR; x=np.sin(2*np.pi*f*t)+harm*np.sin(2*np.pi*2*f*t)+harm*.5*np.sin(2*np.pi*3*f*t); return fade(x.astype(np.float32)*v,.0015,min(.02,d*.4))
def small(seed='closet',rt=.32): return hall(seed,rt,.003,size=.45,early=.5,bright=.95)
def server_hall(T):
    a,b=T['scenes']['s1']; x=buf(a,b); n=len(x); t=np.arange(n)/SR
    x+=noise(rs('hall-low'),n,lambda f:pink(f)*hp(f,45,2)*lp(f,260,2),2)*.60; x+=noise(rs('hall-air'),n,lambda f:pink(f)*hp(f,500,1)*lp(f,2600,2),2)*.20
    x+=noise(rs('hall-fan'),n,lambda f:np.exp(-((f-355)/26)**2)+.7*np.exp(-((f-512)/30)**2)+.3*np.exp(-((f-1040)/40)**2),2)*.16
    r=rs('hall-hum')
    for f,g in ((60,.24),(120,.34),(180,.10),(240,.12),(360,.05),(480,.03)):
        for c in (0,1): x[:,c]+=(g*np.sin(2*np.pi*(f+r.uniform(-.12,.12))*t+r.uniform(0,6))).astype(np.float32)
    x*=.0085/rms(x); ev=np.zeros_like(x); q=1.1
    while q<b-a-.2:                                                                   # an occasional relay, tiny, somewhere down the aisle
        k=ticks_ir(1.3,lambda f:hp(f,1500,2)*lp(f,6500,2),r.integers(3)); g=r.uniform(.25,1); p=r.uniform(-.8,.8); i=n_(q); add(ev,pan(k,p),i,.013*g)
        if r.random()<.5: add(ev,pan(k,p),i+n_(r.uniform(.05,.11)),.008*g)
        q+=r.uniform(.8,2.6)
    x+=ev+.55*fconv(ev,hall('serverhall',2.6,.02,size=1.8)); return a,fade(x,.8,.12),'server hall'
def pcroom(t0,t1,seed,level,ring=1.0,fan=1.0,a=.05,b=.05):
    x=buf(t0,t1); n=len(x); t=np.arange(n)/SR; r=rs('room',seed)
    x+=fan*noise(r,n,lambda f:pink(f)*hp(f,70,2)*lp(f,650,1)*pk(f,190,2,5)*lp(f,5000,2),2)*.9; w=(1+.12*up(drift(r,len(ctl(n)),.7),n)).astype(np.float32); x*=w[:,None]
    x+=fan*noise(r,n,lambda f:np.exp(-((f-147)/3)**2)+.5*np.exp(-((f-294)/5)**2)+.15*np.exp(-((f-441)/8)**2))[:,None]*.35
    for f,g in ((120,.42),(240,.20),(360,.13),(480,.05),(600,.05)): x+=(ring*g*np.sin(2*np.pi*f*t+f))[:,None].astype(np.float32)*np.array([.85,1.0],np.float32)
    return t0,fade(x*level/rms(x),a,b),'room '+seed
def room2(T): return pcroom(T['scenes']['s2'][0],T['scenes']['s3'][1],'habitat',.0050,1.0,1.0,.05,.03)
def room5(T):
    M=T['marks']; a,x,n=pcroom(T['scenes']['s5'][0],M['outWindow']+1.2,'proof',.0050,.9,1.0,.03,.05); t=np.arange(len(x))/SR+a; x*=seg(t,[(a,1),(M['outWindow']+.10,1),(M['outWindow']+.95,0)])[:,None].astype(np.float32); return a,x,n
def room7(T):
    """evening: a slow fan and the street outside; after the clock dies only a breath of air is left, then nothing"""
    M=T['marks']; a=T['scenes']['s7'][0]; d,c=M['clockDead'],M['cutToBlack']; _,x,_=pcroom(a,c,'evening',.0030,.12,.8,.05,.0); n=len(x); r=rs('evening-out'); t=np.arange(n)/SR+a
    x+=.0011*noise(r,n,lambda f:pink(f)*hp(f,300,1)*lp(f,1400,1),2); x+=crickets(n,'evening',.0009,3)
    g=seg(t,[(a,1),(d,1),(d+.42,.0)]); y=x*g[:,None].astype(np.float32); y+=.00021*noise(rs('breath'),n,lambda f:pink(f)*hp(f,90,1)*lp(f,2500,1),2)*(seg(t,[(a,0),(d,0),(d+.4,1),(c-.9,1),(c-.02,.15)])[:,None]).astype(np.float32); return a,fade(y,.05,.012),'evening room'
def crickets(n,seed,level,k=5):
    x=np.zeros((n,2),np.float32); r=rs('crickets',seed); t=np.arange(n)/SR
    for i in range(k):
        f=r.uniform(4050,4750); per=r.uniform(.42,.78); q=r.uniform(0,per); p=r.uniform(-.9,.9); g=r.uniform(.35,1); np_=int(r.integers(3,5)); one=np.sin(2*np.pi*f*np.arange(n_(.017))/SR)*np.hanning(n_(.017)); tr=np.zeros((n,),np.float32)
        while q*SR<n:
            for j in range(np_): add(tr,one.astype(np.float32),n_(q+j*.031),g*(.7+.3*np.sin(j+1)))
            q+=per*r.uniform(.94,1.07)
        x+=pan(tr,p)
    x+=.25*fconv(x,hall('yard',.5,.02,early=.2)); return x*level/max(rms(x),1e-9)
def clock_ticks(T):
    """one tick per change of the LED seconds, a little more urgent each time"""
    M=T['marks']; a=M['clockReveal']; z=M['clockZero']; x=buf(a,M['clock5']+8); k=int(round(z-a)); out=[]
    def one(t,u,g):
        c=ticks_ir(1.6,lambda f:hp(f,900,1)*lp(f,7000,2),'clk'); add(x,pan(c,-.35),n_(t-a),.075*g); add(x,pan(beep(1046*2**(u*3/12),.055+.03*u,.05*g,.25),-.35),n_(t-a)); out.append(t)
    for i in range(k): u=i/(k-1); one(z-k+i,u,.42+.75*u*u+.10*u)
    for i in range(5):
        t=M['clock5']+i
        if t<M['clockDead']-.02: one(t,.10*i/4,.66)
    x+=.30*fconv(x,small()); return a,x,'clock ticks'
def buzzer(d,seed,f0=103.0):
    n=n_(d); t=np.arange(n)/SR; sag=1-.035*np.exp(-t/.03)-.02*np.clip((t-d*.55)/d,0,1); ph=np.cumsum(f0*sag)/SR; sq=lambda p,k:np.tanh(k*np.sin(2*np.pi*p))
    x=sq(ph,9)+.8*sq(ph*1.503+.2,7)+.55*sq(ph*2.01+.4,5); x*=.62+.38*np.tanh(3*np.sin(2*np.pi*t*61+1)); x=x.astype(np.float32)+.25*noise(rs('buzz',seed),n,lambda f:hp(f,800,1)*lp(f,4000,2))*(np.abs(x)>.8)
    x=filt(np.tanh(x*.9).astype(np.float32),lambda f:hp(f,170,2)*lp(f,3600,3)*pk(f,620,2,7)*pk(f,1500,2.5,6)*pk(f,2700,3,3),4096); x=fade(x/abs(x).max(),.0015,.012); tail=np.zeros(n_(.5),np.float32); y=np.concatenate([x,tail]); add(y,modes(n_(.4),(412,933,1710),(.09,.06,.04),(.05,.035,.02),'cage'),n); return y
def buzzers(T):
    M=T['marks']; a=M['buzz1']; x=buf(a,M['buzz3']+2.0); H=small('buzzroom',.55)
    for k,(m,d,g) in enumerate((('buzz1',.90,.60),('buzz2',.46,.42),('buzz3',.38,.42))): add(x,pan(buzzer(d,k,103*(1+.03*k)),-.22),n_(M[m]-a),g)
    x+=.35*fconv(x,H); return a,x,'buzzers'
def resets(T):
    M=T['marks']; a=M['reset1']; x=buf(a,M['reset3']+1)
    for m in ('reset1','reset2','reset3'): i=n_(M[m]-a); add(x,pan(beep(880,.075,.085),-.3),i); add(x,pan(beep(1318.5,.13,.085),-.3),i+n_(.095))
    for m in ('spin1','spin2'):                                                      # digits whirring down, slowing into zero
        s,e=M[m]; d=e-s; n=n_(d); u=np.arange(n)/n; rate=16+42*np.sin(np.pi*np.minimum(u*1.05,1))**.8*(1-.35*u); ph=np.cumsum(rate)/SR; k=np.flatnonzero(np.diff(np.floor(ph),prepend=-1)); y=np.zeros(n,np.float32); c=ticks_ir(1.1,lambda f:hp(f,1100,2)*lp(f,6500,2),'whirr')
        for j,i in enumerate(k): add(y,c,i,.032*(1+.25*(j%2))); add(y,beep(1500-650*i/n,.009,.013),i)
        fc=(420+520*np.sin(np.pi*ctl(n)/d)**.7); w=look(table([1,.4,.2,.1]),phase(fc,n))*up(np.sin(np.pi*np.clip(ctl(n)/d,0,1))**.5,n)*.010; add(x,pan(fade(y+w.astype(np.float32),.001,.02),-.3),n_(s-a))
    x+=.28*fconv(x,small()); return a,x,'resets and digits'
def paper(r,g=1.0,d=.17):
    n=n_(d+.22); t=np.arange(n)/SR; fr=r.uniform(24,40); e=np.minimum(t/.005,1)*np.exp(-t/(.035))+.50*np.exp(-((t-.075)/.030)**2)*(.35+.65*np.abs(np.sin(2*np.pi*fr*t+r.uniform(0,3))))+.10*np.exp(-t/.07)*np.abs(np.sin(2*np.pi*fr*.6*t))
    lo=r.uniform(700,1100); x=noise(r,n,lambda f:hp(f,lo,1.5)*lp(f,5600,3)*pk(f,r.uniform(1800,3200),2,5)); cr=filt((np.abs(white(r,n))>2.6)*white(r,n)*.8,lambda f:lp(f,5000,2),512); return fade((x*e*(1+.4*cr)).astype(np.float32)*g,.0008,.06)
def page_times(M):
    """seven sheets per week, torn off while the digits spin (s3.js)"""
    return [[a+(b-a)*(k+.15)/7 for k in range(7)] for a,b in (M['spin1'],M['spin2'])]
def pages(T):
    M=T['marks']; a=M['pages1'][0]; x=buf(a,M['pages2'][1]+1.2)
    for w,ts in enumerate(page_times(M)):
        r=rs('pages',w)
        for k,t in enumerate(ts): p=-.35+(.3 if k%2 else -.3); add(x,pan(paper(r,r.uniform(.85,1)),p),n_(t-a),.038); add(x,pan(paper(r,.30),p*1.6),n_(t+r.uniform(.26,.34)-a),.038)
        for d in (-.10,.02,.16): add(x,pan(paper(r,.22),r.uniform(-.7,.2)),n_(M['pages%d'%(w+1)][1]+d-a),.038)                                                                                      # and down they come
    x+=.2*fconv(x,small()); return a,x,'calendar pages'
def clunk(seed,g=1.0):
    n=n_(.5); x=np.zeros(n,np.float32); r=rs('mug',seed); k=1+r.uniform(-.04,.05); cer=lambda v:modes(n_(.28),np.array((1240,2710,3980,5230))*k,(.055,.034,.02,.012),(.30,.22,.12,.06),seed)*v
    add(x,modes(n_(.25),(142,236,415),(.032,.028,.018),(1.0,.6,.4),'desk'+str(seed)),0); add(x,ticks_ir(1.4,lambda f:hp(f,500,1)*lp(f,5000,2),'mug'),0,.35); add(x,cer(1),0)
    for d,v in ((.13,.36),(.20,.20),(.243,.10),(.275,.05)): add(x,cer(v),n_(d)); add(x,modes(n_(.1),(210,390),(.014,.012),(.4,.3),'d')*v,n_(d))
    return x*g
def mugs(T):
    M=T['marks']; a=M['mug2']; x=buf(a,M['mug3']+1.5)
    for i,m in enumerate(('mug2','mug3')): add(x,pan(clunk(i),.22+.08*i),n_(M[m]-a),.20)
    x+=.30*fconv(x,small()); return a,x,'mugs'
def deadair(T):
    """after the first zero nothing happens, except that a can gives up: 0.6 m across the floor, slowing down (s3.js: clockZero+1.15 .. +2.85, cubic ease out)"""
    M,L=T['marks'],T['lines']; a=M['buzz1']; b=L['s3c1']['start']; x=np.zeros(n_(b-a),np.float32); s,e=M['clockZero']+1.15-a,M['clockZero']+2.85-a; D,Rr,K=.60,.0285,38; r=rs('can'); face=.25+.75*r.random(K)**2; face[5]=2.1; face[23]=1.5
    ir=[modes(n_(.16),np.array((655,1240,2130,3420,5100))*q,(.030,.026,.017,.010,.006),(.75,1.0,.6,.32,.14),'can%d'%j)+modes(n_(.16),(185,330),(.020,.014),(.55,.35),'boards') for j,q in enumerate((1,1.035,.97))]; N=int(D/(2*np.pi*Rr)*K)
    for i in range(N):
        k=i/N; u=1-(1-k)**(1/3); v=(1-u)**2; add(x,ir[i%3],n_(s+(e-s)*u*.97+(r.uniform(-.0015,.0015) if i else 0)),.0260*face[i%K]*(v**.55+.05))
    n=n_(e-s); u=np.arange(n)/n; hs=noise(r,n,lambda f:hp(f,350,1)*lp(f,2600,1)*pk(f,1240,5,9)); add(x,fade((hs*(1-u)**1.7).astype(np.float32),.02,.05),n_(s),.0050)
    add(x,ir[1],n_(e-.21),.015); add(x,ir[0],n_(e),.034); add(x,ir[2],n_(e+.055),.010); y=pan(x,-.32); y+=.35*fconv(y,small()); return a,fade(y,0,.05),'the can'
def projector(T):
    a,b=T['scenes']['s4']; n=n_(b-a); t=np.arange(n)/SR; r=rs('projector'); tc=ctl(n); sp=1-.94*np.exp(-np.maximum(tc-.10,0)*3.4)*1.0; sp=np.where(tc<.10,.0,np.clip(sp,0,1)); ph=phase(24*sp,n); x=np.zeros(n,np.float32)
    k=np.flatnonzero(np.diff(np.floor(ph),prepend=0)>0); c1=ticks_ir(3.2,lambda f:hp(f,350,1)*lp(f,3000,2)*pk(f,900,2,6),'claw'); c2=ticks_ir(1.8,lambda f:hp(f,900,1)*lp(f,4200,2),'gate'); c3=modes(n_(.05),(170,310),(.012,.009),(.8,.5),'frame')
    for i in k: g=1+r.uniform(-.18,.18); add(x,c1,i,.55*g); add(x,c2,i+n_(.0135),.35*g); add(x,c3,i,.35*g)
    s=up(sp,n).astype(np.float32); x+=(.16*look(table([1,.5,.35,.2,.12,.08]),phase(118*sp+.01,n))*s+.22*noise(r,n,lambda f:pink(f)*hp(f,150,1)*lp(f,2600,1))*s).astype(np.float32); x*=(1+.10*up(drift(r,len(tc),1.5),n)).astype(np.float32)
    add(x,clunk('switch')*.0+modes(n_(.5),(190,520,1350,2400),(.02,.012,.006,.004),(1.4,1.0,.8,.5),'switch'),0,1.0)
    dust=np.zeros(n,np.float32); q=r.uniform(.2,.5)                                                                                     # optical crackle
    while q<b-a-.05: add(dust,ticks_ir(.5,lambda f:hp(f,800,1)*lp(f,5000,2),int(r.integers(5))),n_(q),r.uniform(.05,.30)); q+=r.exponential(.16)
    y=pan(x*.62+dust*.5,.0)+.25*fconv(pan(x,.25),hall('schoolroom2',.6,.006,size=.7)); ref=rms(y[n_(4):n_(10)]); g=seg(t,[(0,1.9),(1.4,1.7),(3.0,1.0),(b-a,1.0)]).astype(np.float32); return a,fade(y*(.0088/ref)*g[:,None],.0,.025),'projector'
def schoolroom(T):
    """a period wall clock and one tap of chalk where the board is revealed"""
    M=T['marks']; a,b=T['scenes']['s4']; x=buf(a,b); tk=ticks_ir(2.0,lambda f:hp(f,600,1)*lp(f,3800,2)*pk(f,1500,2,5),'wall'); q=M['boardReveal']-1
    q=M['boardReveal']; i=0
    cd=T['lines']['s4n3']['start']-.18                                                  # last shot: the hands start to race and seventy summers go by (s4.js)
    while q<b-.06: u=max(q-cd,0); add(x,pan(tk,-.35),n_(q-a),(.040 if u==0 else .034)*(1 if i%2==0 else .72)); q+=.5 if u==0 and q+.5<cd else max(.066,.5*np.exp(-u*1.9)); i+=1
    x+=.35*fconv(x,hall('schoolroom2',.6,.006,size=.7)); return a,fade(x,0,.02),'schoolroom'
def marker(T):
    """felt tip on whiteboard, then on wallpaper, then on nothing at all"""
    M=T['marks']; a=M['markerStart']; e=T['scenes']['s5'][1]; ob,ow,at=M['offBoard'],M['outWindow'],M['leaveAtmosphere']; n=n_(e-a); tc=ctl(n)+a; m=len(tc); r=rs('marker'); t=np.arange(n)/SR+a
    pf=1420+380*drift(r,m,3.2)+230*drift(r,m,11)+260*np.sin(np.pi*np.clip((tc-a)/(ob-a),0,1)); pf*=seg(tc,[(a,.82),(a+.25,1.0),(ob-.02,1.08),(ob+.05,.70),(ow,.80),(at,.86),(e,.9)]); pf*=1+.02*np.sin(2*np.pi*37*tc)
    sq=look(table([1,.55,.42,.20,.12]),phase(pf,n)); chat=np.clip(.55+.75*drift(r,m,17)+.35*drift(r,m,6),0,1.4); wall=seg(tc,[(ob,0),(ob+.06,1)]); chat=chat*(1-.35*wall); squeak=sq*up(chat,n)
    fr=noise(r,n,lambda f:hp(f,1700,1.5)*lp(f,6500,2)); fw=noise(r,n,lambda f:hp(f,500,1)*lp(f,2600,2)); w=up(wall,n); x=(squeak*(.65-.22*w)+fr*.30*(1-w)+fw*.42*w*up(1+.4*drift(r,m,18),n)).astype(np.float32)
    x=filt(x,lambda f:hp(f,450,2)*lp(f,5200,2)*pk(f,2600,1,-3)); near=seg(t,[(a,0),(a+.010,1),(ob,1),(ow-.10,.92),(ow+.35,.40),(ow+1.2,.26),(ow+2.0,.17),(ow+2.55,.05),(ow+3.1,.0)]); p=seg(t,[(a,-.05),(ob,.18),(ow,.60),(ow+1.0,.15),(ow+1.9,-.25),(ow+2.6,.1)]); y=pan(x*near.astype(np.float32),p)
    add(y,pan(modes(n_(.08),(330,820,1900),(.012,.008,.005),(.8,.6,.3),'edge'),.15),n_(ob-a),.9)
    # in space it is still, somehow, squeaking
    zo=T['lines']['s5c2']; far=filt((squeak*(.7+.3*np.sin(2*np.pi*.8*t))).astype(np.float32),lambda f:hp(f,700,2)*lp(f,2400,2)); g=seg(t,[(a,0),(zo['end']+.25,0),(zo['end']+.9,1),(e-1.0,1),(e-.15,.0)]); y=y*.034+pan(far*g.astype(np.float32),.25)*.0100
    y+=.22*fconv(y,small()); return a,fade(y,.0,.05),'marker'
def night(T):
    """street with crickets, the camera's whip round over the roof (yaw peaks ow+1.35, s5.js), wind on the climb, a muffled cloud, then no air at all"""
    M=T['marks']; a=M['outWindow']-.35; ow,at=M['outWindow'],M['leaveAtmosphere']; e=at+1.4; n=n_(e-a); t=np.arange(n)/SR+a; r=rs('night'); G=lambda pts:seg(t,pts)[:,None].astype(np.float32); x=crickets(n,'yard',.0105,6)*G([(a,0),(ow+.15,.35),(ow+.9,1),(ow+3.0,.8),(ow+4.7,.0),(e,0)])
    x+=noise(r,n,lambda f:pink(f)*hp(f,60,1)*lp(f,420,1),2)*.0055*G([(a,0),(ow+.8,1),(at-.9,.9),(at+.4,0),(e,0)]); tc=ctl(n)+a; m=len(tc)
    for f0,q,ph in ((260,.5,0),(520,.6,1),(980,.5,2)):
        cl=(.75,.22,.05)[ph]; g=np.clip(.62+.5*drift(r,m,.9)+.22*drift(r,m,2.7),0,1.6)*seg(tc,[(a,0),(ow+.6,.05),(ow+1.4,.45),(ow+3.1,.55),(at-1.05,1.15),(at-.50,cl),(at+.05,cl*.6),(at+.6,.0),(e,0)]); x+=noise(r,n,lambda f:np.exp(-(np.log2(np.maximum(f,1)/f0)/q)**2),2)*.024*[1,.7,.42][ph]*up(g,n)[:,None].astype(np.float32)
    x+=noise(r,n,lambda f:hp(f,45,1)*lp(f,300,2),2)*.0150*G([(a,0),(at-1.0,0),(at-.45,1),(at-.05,.55),(at+.35,0),(e,0)])                                                                          # inside the cloud
    def sweep(t0,tp,t1,f,oct_,g,p0,p1):                                                                                                                                                          # air moving past the lens
        k=n_(t1-t0); u=np.arange(k)/SR+t0; en=np.where(u<tp,np.clip((u-t0)/(tp-t0),0,1)**2.2,np.clip((t1-u)/(t1-tp),0,1)**1.8); y=np.zeros(k,np.float32); c=np.clip(1-np.abs(u-tp)/(t1-t0)*1.7,0,1)*3
        for i in range(4): y+=noise(r,k,lambda q:np.exp(-(np.log2(np.maximum(q,1)/(f*2**(i*oct_)))/.55)**2))*np.exp(-((c-i)/.95)**2).astype(np.float32)*(1,.85,.6,.38)[i]
        add(x,pan(fade((y*en).astype(np.float32),.01,.05),np.interp(u,[t0,t1],[p0,p1])),n_(t0-a),g)
    sweep(ow+.75,ow+1.42,ow+2.95,190,.95,.072,-.65,.65); sweep(ow+2.3,ow+2.85,ow+3.6,420,.75,.016,.1,.0)                                                                                        # the whip, then the line racing away
    return a,fade(x,.02,.05),'night, whip and wind'
def thunk(seed,g=1.0):
    n=n_(.7); t=np.arange(n)/SR; x=(np.sin(2*np.pi*(52*t+.9*(1-np.exp(-t*45))))*np.exp(-t/.11)).astype(np.float32); add(x,modes(n_(.5),(184,395,870,1430,2210),(.05,.04,.05,.035,.02),(.5,.35,.16,.10,.06),'sp'+str(seed)),0); add(x,ticks_ir(2.2,lambda f:hp(f,300,1)*lp(f,5200,2),'br'),0,.55); return x*g
def arena(): return hall('arena',3.0,.03,size=2.2)
def spots(T):
    """twelve lamps struck round the rig, 0.17 s apart, as in the picture (s6.js); they get lighter once the narrator speaks"""
    M=T['marks']; a=M['spotsOn']; w=T['lines']['s6n1']['start']-a; x=buf(a,a+w+3.2); O=[0,11,5,6,3,8,2,9,1,10,4,7]
    for k,i in enumerate(O): d=k*.17; add(x,pan(thunk(k%5),.8*np.cos((i+.5)/12*2*np.pi)),n_(d),.19*(1.0 if k==0 else .62)*(1 if d<w-.2 else .30))
    r=rs('lamps'); n=len(x); t=np.arange(n)/SR; x+=.45*fconv(x,arena()); x+=noise(r,n,lambda f:sum(np.exp(-((f-k*120)/2)**2)/k for k in range(1,9)),2)*.0022*seg(t,[(0,0),(1.2,1),(n/SR-1.5,.6),(n/SR,0)])[:,None].astype(np.float32); return a,x,'spotlights'
def swing(T):
    """last wide of scene 6: ten lamps leave the platform and swing to the corner, staggered (s6.js: 152.3 + .13 k, 1.6 s each)"""
    s0=152.3+T['marks']['bump3']-151.2; a=s0-.05; x=buf(a,s0+5.5); r=rs('swing'); O=[5,6,3,8,2,9,1,10,4,7]; m=n_(3.0); u=np.arange(m)/SR; e=np.sin(np.pi*np.clip(u/2.8,0,1))**2; y=np.zeros((m,2),np.float32)
    for f0,g,pw in ((150,1,1),(330,.8,1.6),(700,.42,2.4)): y+=noise(r,m,lambda f:np.exp(-(np.log2(np.maximum(f,1)/f0)/.6)**2),2)*(g*e**pw)[:,None].astype(np.float32)
    add(x,y*np.stack([np.interp(u,[0,2.8],[1.1,.55]),np.interp(u,[0,2.8],[.7,1.2])],1).astype(np.float32),n_(.05),.0125)
    for k,i in enumerate(O):
        n=n_(1.6); w=np.sin(np.pi*ctl(n)/1.6); p0=.8*np.cos((i+.5)/12*2*np.pi); z=look(table([1,.45,.5,.2,.15]),phase(92+9*k%31+70*w,n))*up(w**1.5,n)*.0030; add(x,pan(z.astype(np.float32),np.interp(np.arange(n),[0,n],[p0,.45])),n_(.05+k*.13)); add(x,pan(filt(thunk(k%5),lambda f:lp(f,1300,1)),.45),n_(.05+k*.13+1.6),.020)
    add(x,pan(filt(thunk('all'),lambda f:lp(f,650,1)*pk(f,60,1,3)),.35),n_(.05+5*.13+1.6),.135)                                                                                                    # and settle, together, on something very small
    x+=.50*fconv(x,arena()); return a,fade(x,.0,.3),'spotlights swing'
def fog(T):
    M=T['marks']; a,b=T['scenes']['s6']; n=n_(b-a); t=np.arange(n)/SR+a; r=rs('fog'); m=len(ctl(n)); r0,r1=M['rise']; end=M['reveal']+.24
    g=seg(t,[(a,0),(a+.35,.9),(M['spotsOn'],1.0),(M['spotsOn']+1.1,.55),(r0,.35),(r0+.4,.9),(r1,.8),(end,.45),(end+.5,.07),(b-1,.06),(b,.06)]); x=noise(r,n,lambda f:hp(f,1800,1.5)*lp(f,9000,1.5)*pk(f,4200,1,3),2)*.0165*(1+.18*up(drift(r,m,3),n))[:,None].astype(np.float32); x*=g[:,None].astype(np.float32)
    x+=noise(rs('arena-air'),n,lambda f:pink(f)*hp(f,40,1)*lp(f,300,1),2)*.0030*seg(t,[(a,0),(a+1,1),(b,1)])[:,None].astype(np.float32); return a,fade(x,.05,.03),'fog and arena air'
def platform(T):
    M=T['marks']; r0,r1=M['rise']; a=r0; n=n_(r1-r0+2.6); t=np.arange(n)/SR; tc=ctl(n); D=r1-r0; r=rs('platform'); m=len(tc); on=seg(t,[(0,0),(.25,1),(D-.12,1),(D,.0),(n/SR,0)]).astype(np.float32); x=np.zeros((n,2),np.float32); build=seg(t,[(0,.55),(D,1.0)]).astype(np.float32)
    x+=noise(r,n,lambda f:hp(f,26,2)*lp(f,85,3),2)*(.038*on*build)[:,None]*(1+.3*up(drift(r,m,6),n))[:,None].astype(np.float32); f=52+10*tc/D; sub=(look(table([1,.35,.2]),phase(f*.75,n))+.6*look(table([1,.3]),phase(f*.752+1.3,n)))*.029*on*build; x+=pan(sub.astype(np.float32),0)
    w=look(table([1,.5,.6,.25,.3,.12,.1]),phase(118+92*np.clip(tc/D,0,1)+1.5*drift(r,m,7),n))*.0085*on; x+=pan(w.astype(np.float32),-.2); x+=noise(r,n,lambda f:hp(f,700,1)*lp(f,3200,1))[:,None]*(.0055*on)[:,None]                                    # hydraulic pump and valve
    q=n_(1.55); u=np.arange(q)/q; ir=noise(r,q,lambda f:hp(f,240,2)*lp(f,2400,1)*pk(f,520,3,6)*pk(f,1130,4,5))*(np.sin(np.pi*u)**.8)*(.6+.4*np.abs(np.sin(2*np.pi*(7*u+5*u*u)))); add(x,pan(ir.astype(np.float32),np.linspace(-.35,.35,q)),0,.022); add(x,pan(filt(thunk('iris'),lambda f:lp(f,1800,1)),.15),n_(1.5),.055)      # the floor slides open
    add(x,pan(thunk('start'),.1),0,.12); k=n_(D); add(x,pan(thunk('stop',1.0),0),k,.34); add(x,pan(modes(n_(1.2),(41,63,97,241),(.30,.22,.14,.06),(1,.7,.5,.3),'dock'),0),k,.17)
    x+=.30*fconv(x,arena()); return a,fade(x,.0,.2),'platform'
def vacmotor(n,sp,load,seed):
    """a small earnest motor: brushed DC buzz, gear whine, airflow and a side brush. sp, load are control-rate curves"""
    r=rs('vac',seed); m=len(sp); f=88+128*sp-34*load+2.2*drift(r,m,6); on=np.clip(sp/.12,0,1); ph=phase(f,n); T0=table([1,.62,.7,.35,.42,.22,.2,.12,.1,.07,.05]); T1=table([1,.2,.1]); x=look(T0,ph)*up(on*(.40+.35*sp+.25*load),n)+.20*look(T1,ph*7.02)*up(on*(.35+.65*sp),n)+.055*look(T1,ph*13.1+.3)*up(on*sp,n)
    air=noise(r,n,lambda q:hp(q,500,1)*lp(q,3400,1.5)*pk(q,1250,1.2,5)); x=x+.42*air*up(on*sp**1.2,n); br=noise(r,n,lambda q:hp(q,1500,1)*lp(q,6500,2)); gate=np.clip(np.sin(2*np.pi*phase(3.1+5.2*sp,n))*1.6-.55,0,1); return (x+.55*br*gate*up(on*(.25+.75*sp),n)).astype(np.float32)
def bump(seed):
    n=n_(.4); x=np.zeros(n,np.float32); k=1+.03*seed; add(x,modes(n_(.2),np.array((168,322,605,985,1480))*k,(.028,.022,.014,.009,.006),(1.0,.75,.5,.28,.14),'shell'),0); add(x,ticks_ir(1.8,lambda f:hp(f,250,1)*lp(f,2600,2),'bmp'),0,.55); add(x,modes(n_(.1),(290,560),(.013,.01),(.3,.25),'reb'),n_(.052))
    m=n_(.11); t=np.arange(m)/SR; add(x,fade((np.tanh(2.2*np.sin(2*np.pi*np.cumsum(620-330*t/.11)/SR))*.085).astype(np.float32),.006,.04),n_(.085)); return x
def vacuum6(T):
    M=T['marks']; a=M['reveal']+.20; b=T['scenes']['s6'][1]; n=n_(b-a); tc=ctl(n)+a; ev=[(a,.0,0),(a+.02,.30,0)]
    for i in range(1,5):
        d,e=M[f'drive{i}']; ev+=[(d,.80+.06*i,0),(M[f'bump{i}'],.52,1.0),(M[f'bump{i}']+.42,.30,0)]
        if f'back{i}' in M: p,q=M[f'back{i}']; ev+=[(p,.62,.15),(q,.30,0)]
    W=[(144.55,144.95),(145.2,145.6),(148.75,149.1),(149.22,149.68),(149.74,150.0),(156.3,156.55),(156.55,156.8)]                    # little looks left and right (s6.js)
    ev.sort(key=lambda v:v[0]); sp=np.zeros(len(tc)); ld=np.zeros(len(tc))
    for t,s,l in ev: sp[tc>=t-1e-6]=s; ld[tc>=t-1e-6]=l
    for p,q in W: sp=sp+.13*np.sin(np.pi*np.clip((tc-p)/(q-p),0,1))
    x=vacmotor(n,lag(sp,.13,.10),lag(ld,.03,.12),'launch'); x=x/rms(x[n_(M['drive1'][0]+.8-a):n_(M['bump1']-a)])*.024; v=T['lines']['s6v1']; y=np.zeros(n,np.float32)
    for i in range(1,5): add(y,bump(i),n_(M[f'bump{i}']-a),.150)
    for i in (1,3): add(y,filt(bump(i),lambda f:lp(f,900,1)),n_(M[f'bump{i}']+.80-a),.034)                    # it checks, politely, whether the wall is still there
    for j,(p,q) in enumerate(W): k=n_(q-p); w=np.sin(np.pi*np.arange(k)/k)**1.2; add(y,(look(table([1,.3,.35,.1]),phase((430+60*(j%2))+240*np.sin(np.pi*ctl(k)/(q-p)),k))*w).astype(np.float32),n_(p-a),.0065)
    x=x+y; s=pan(x,.0); near=seg(tt:=np.arange(n)/SR+a,[(a,.78),(138.98,.78),(139.02,1.05),(151.93,1.0),(151.97,.55),(b,.50)])[:,None].astype(np.float32); return a,fade(s*near+.17*fconv(s,arena()),.03,.03),'vacuum at the launch'
def vacuum7(T):
    """perspective follows the cuts in s7.js: under the desk, past the low camera, then small in the locked wide"""
    M=T['marks']; a=M['vacEnter']; d=M['clockDead']; sl=M['slurp']; c1=162.5; c2=T['lines']['s7n1a']['start']-.1; e=d+1.0; n=n_(e-a); tc=ctl(n)+a; t=np.arange(n)/SR+a; sp=np.where(tc<sl-.15,.72,np.where(tc<d,.56,0.)); ld=np.where((tc>=sl-.15)&(tc<d),1.3,0.); r=rs('v7'); sp=sp*(1+.05*drift(r,len(tc),.8)); x=vacmotor(n,lag(sp,.2,.15),lag(ld,.08,.05),'evening')
    x*=seg(t,[(a,0),(a+.6,1),(e,1)]).astype(np.float32); x/=rms(x[n_(1):n_(4)]); far=filt(x,lambda f:hp(f,120,1)*lp(f,620,2)); far/=rms(far[n_(1):n_(4)]); h=.02; w=seg(t,[(a,.05),(c1-h,.18),(c1+h,.85),(c2-.6,1),(c2-h,1),(c2+h,.42),(sl,.60),(e,.60)]).astype(np.float32)
    g=seg(t,[(a,.0032),(c1-h,.0050),(c1+h,.0130),(c2-h,.0250),(c2+h,.0075),(sl-.2,.0085),(sl,.0125),(e,.0125)])*seg(t,[(a,1),(d,1),(d+.12,.70),(d+.46,0),(e,0)]); y=(far*(1-w)+x*w)*g.astype(np.float32); s=pan(y,seg(t,[(a,-.05),(c1-h,-.1),(c1+h,.45),(c2-h,-.10),(c2+h,-.02),(sl,-.32),(e,-.32)]))
    s+=.20*fconv(s,hall('parlour',1.3,.01,size=.8,bright=.85))*seg(t,[(a,1),(d+.15,1),(d+.60,0),(e,0)])[:,None].astype(np.float32); return a,fade(s,.02,.05),'vacuum in the evening'
def jhash(n):
    """same integer hash as src/core/util.js, so the crackle falls on the same frames as the flicker"""
    m=0xffffffff; x=((int(n)^0x9E3779B9)*0x85EBCA6B)&m; x^=x>>13; x=(x*0xC2B2AE35)&m; x^=x>>16; return x/4294967296
def cord(T):
    """slurp; the plug pops out as the clock starts to flicker (clockDead-.32); crackle on the dim frames of s7.js; the clock dies"""
    M=T['marks']; a=M['slurp']; d=M['clockDead']; D=d-a; n=n_(D+1.0); x=np.zeros((n,2),np.float32); k=n_(D-.06); P=D-.32; u=np.arange(k)/k; r=rs('cord')
    rate=34+190*u**1.7; ph=np.cumsum(rate)/SR; saw=(1-(ph%1))**6*2-.4; nz=noise(r,k,lambda f:hp(f,300,1)*lp(f,5200,1)); src=(saw*(.6+.5*nz)).astype(np.float32); y=np.zeros(k,np.float32); B=7                                           # ridged rubber pulled through a small mouth
    for i in range(B):
        c=430*2**(i*.42); band=filt(src,lambda f:np.exp(-(np.log2(np.maximum(f,1)/c)/.22)**2),4096); y+=band/rms(band)*np.exp(-((u*(B-1)-i)/.85)**2).astype(np.float32)
    zz=look(table([1,.5,.35,.2,.1]),phase(np.interp(np.arange(k//CB+2)*CB/k,[0,1],[0,1])**1.5*760+190,k)); y=(y*.055+zz*.020*(1+.0*u))*(np.minimum(np.arange(k)/n_(.012),1)*(.55+.45*u)); y=np.tanh(y*3)/3; add(x,pan(fade(y.astype(np.float32),.003,.012),-.28),0); add(x,pan(ticks_ir(2.6,lambda f:hp(f,350,1)*lp(f,3000,2),'grab'),-.28),0,.055)      # the brush catches the cord
    for q,g in ((.16,.5),(.33,.7),(.47,.9),(.58,1)): 
        if abs(q-P)>.05 and q<D-.03: add(x,pan(ticks_ir(2.4,lambda f:hp(f,250,1)*lp(f,2300,2),'whip'),-.3),n_(q),.05*g)                                                                                     # slack hitting the skirting board
    m=n_(.09); t=np.arange(m)/SR; pop=(np.sin(2*np.pi*(230*t+780*.012*(1-np.exp(-t/.012))))*np.exp(-t/.020)).astype(np.float32); i=n_(P); add(x,pan(pop,-.42),i,.30); pin=ticks_ir(1.2,lambda f:hp(f,700,1)*lp(f,7000,2),'pin'); add(x,pan(pin,-.42),i,.15)
    for fr in range(int(np.ceil((d-.32)*30-.01)),int(d*30)):                                                                                                                                     # the LEDs stutter: a spit of electricity on every dark frame
        fl=1+(fr/30-d)/.32
        if fl>0 and jhash(fr*31+7)<.42+.2*fl: q=n_(.034); w=np.arange(q)/SR; z=(noise(r,q,lambda f:hp(f,1400,2)*lp(f,7500,2))*np.abs(np.sin(2*np.pi*120*w))**2+.6*np.sign(np.sin(2*np.pi*120*w))*.35).astype(np.float32); add(x,pan(fade(z,.001,.008),-.32),n_(fr/30-a),.034); add(x,pan(pin,-.32),n_(fr/30-a),.040)
    i=n_(D); add(x,pan(pin,-.32),i,.19); add(x,pan(modes(n_(.12),(205,410,890),(.022,.015,.009),(1,.5,.25),'relay'),-.32),i,.19)
    m=n_(.42); t=np.arange(m)/SR; fz=noise(r,m,lambda f:hp(f,2200,2)*lp(f,8500,2))*(np.abs(np.sin(2*np.pi*60*t))**3)*np.exp(-t/.075)*(1+1.2*(white(r,m)>1.9)); dn=look(table([1,.4,.25]),phase(620*np.exp(-ctl(m)/.13)+48,m))*np.exp(-t/.14); add(x,pan(fade((fz*.030+dn*.030).astype(np.float32),.001,.1),-.32),i+n_(.004))
    x+=.22*fconv(x,small())*seg(np.arange(n)/SR,[(0,1),(D+.35,1),(D+.6,0),(n/SR,0)])[:,None].astype(np.float32); return a,fade(x,.0,.05),'cord and clock death'
JOBS=[server_hall,room2,room5,room7,clock_ticks,buzzers,resets,pages,mugs,deadair,projector,schoolroom,marker,night,spots,swing,fog,platform,vacuum6,vacuum7,cord]
