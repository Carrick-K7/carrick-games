"""Close props and cadence for the stereo master. No shared noise state."""
import numpy as np
import scipy.signal as dsp
import subprocess

def eagle(i,d,tape,burst,take,space,add,norm,filt,R,reflections=False):
    rng=np.random.default_rng(8121+i+int(reflections)*101)
    dst=space(d)
    t=np.arange(len(dst))/R
    # Keep the original pressure rise. Roll off the noisy cut at the end of
    # the source and let the space decay independently of it.
    lead=tape('ice0',i%2,.203,[1.03,.98,1,.965][i],85,11100)
    lead=norm(lead*np.exp(-np.maximum(0,t[:len(lead)]-.052)/.041))
    crack=burst('p226',i,[.86,.91,.88,.93][i],.104,1-i%2,180,10700)
    body=burst('sg',i,.85+.017*i,.188,i%2,46,3950)
    body=norm(body*np.exp(-t[:len(body)]/.056))
    front=space(.23)
    add(front,lead,.001,.74)
    add(front,crack,0,.65)
    add(front,body,.003,.71)
    impulse=front.mean(1)
    core=norm(filt(impulse,69,263))
    add(front,core,.002,.57)
    envelope=np.exp(-t/.036)*np.minimum(1,t/.004)
    add(front,norm(filt(rng.normal(size=len(t)),56,148)*envelope),0,.32)
    if not reflections:
        add(dst,front)
        add(dst,take('foley/t16.wav',.83+.02*i,860,5840,.05),.066+.002*i,.128,.12)
    for ch in range(2):
        lo,hi=(86,3050) if reflections else (121,4330)
        start=(.026 if reflections else .009)+.005*ch
        u=np.maximum(0,t-start)
        env=np.minimum(1,u/.024)*np.exp(-u/(.221 if reflections else .086))
        ir=filt(rng.normal(size=len(t)),lo,hi)*env
        dst[:,ch]+=norm(dsp.oaconvolve(front[:,ch],ir)[:len(dst)],.64 if reflections else .21)
    for n,pan in enumerate([-.69,.64,-.34]):
        offset=[.049,.089,.157] if reflections else [.012,.026,.043]
        echo=norm(filt(impulse,95,2950-640*n))
        add(dst,echo,offset[n]+.0009*i,(.23 if reflections else .114)*(.71**n),pan)
    return dst

def append(R,space,add,norm,filt,take,part,store):
    rng=np.random.default_rng(318)
    for i,rate in enumerate([1,.942,1.084]):
        # A moving band of air crosses the listener. No pitched oscillator or
        # metal scrape. The two hands have independent movement and grip cues.
        for passby,d in [(False,.338),(True,.208)]:
            x=space(d)
            t=np.arange(len(x))/R
            center=.091 if passby else .144
            u=(t-center)*rate/(.054 if passby else .071)
            air=rng.normal(size=len(t))
            for lo,hi,a,delay,pan in [(147,620,.88,.18,.05),(482,1970,.63,0,0),(1620,6920,.33,-.34,-.09)]:
                puff=filt(air,lo*rate,hi*rate)*np.exp(-((u-delay)**2))
                add(x,norm(puff),0,a,pan)
            store('bladePass' if passby else 'bladeAir',x,.68 if passby else .78,1.16)
        x=space(.172)
        add(x,take('cloth3' if i!=1 else 'cloth1',rate,570,5850,.124,cut=.055),.003,.46)
        add(x,part('Soft_heavy',i,1.37*rate,.07,120,1230),.015,.28)
        store('bladeGrip',x,.62,1.19)
        x=space(.111)
        add(x,take('metalClick',1.32*rate,1070,10360,.038),0,.56)
        add(x,take('foley/t17.wav',rate,540,8900,.084),.005,.31)
        store('bladeHinge',x,.72,1.36)
        x=space(.138)
        add(x,take('metalLatch',1.07*rate,483,8900,.061),0,.48)
        add(x,take('foley/t16.wav',rate,281,7110,.089),.009,.42)
        add(x,take('Click 1.wav',.84*rate,890,6400,.032),.019,.285)
        store('bladeCatch',x,.73,1.18)
        x=space(.225)
        add(x,part('Punch_medium',i,.92*rate,.156,78,2890),0,.78)
        add(x,part('Soft_heavy',i,.83*rate,.185,67,1281),.009,.61)
        add(x,take('cloth1',1.22*rate,990,6230,.06),.002,.24)
        store('bladeImpact',x,.79,1.38)

    # Re-score the last cadence of Breakwater. The final open fifth has room
    # to ring out here, unlike the battle loop which folds back on itself.
    def bar(index,n=1):
        raw=subprocess.check_output(['ffmpeg','-loglevel','error','-ss',str(index*2.4),
          '-i','dist/art/surge.mp3','-t',str(2.4*n),'-ac','2','-ar',str(R),'-f','f32le','-'])
        return np.frombuffer(raw,dtype='<f4').reshape(-1,2).astype('float64')
    def endcap(key,source,d,hit,strength,color,decay):
        x=space(d)
        t=np.arange(len(x))/R
        src=source.copy()
        src*=np.interp(t[:len(src)],[0,.024,len(src)/R-.57,len(src)/R],[0,1,1,0])[:,None]
        add(x,norm(filt(src,42,color)),0,.76)
        for pos,amp in [(0,.58),(hit,1)]:
            u=np.maximum(0,t-pos)
            freq=73.416 if pos or not hit else 55
            env=np.minimum(1,u/.007)*np.exp(-u/.255)
            boom=np.sin(2*np.pi*(u*freq+.94*(1-np.exp(-u/.041))))
            add(x,(boom+.22*np.sin(u*freq*np.pi))*env,0,amp*strength)
            add(x,norm(filt(rng.normal(size=len(t)),38,211)*env),0,amp*.27)
        if hit:
            for ch in range(2):
                air=filt(rng.normal(size=len(t)),1800,9800)
                lift=np.exp(-np.abs(t-hit)/np.where(t<hit,.33,.73))
                x[:,ch]+=norm(air*lift,.119)
        for ch in range(2):
            ir=filt(rng.normal(size=len(t)),82,3670)*np.exp(-t/decay)*np.minimum(1,t/.046)
            x[:,ch]+=norm(dsp.oaconvolve(ir,x[:,ch])[:len(x)],.30)
        x*=np.minimum(1,(d-t)/min(.86,d*.34))[:,None]**1.6
        store(key,x,.79,1.27)
    endcap('victory',bar(46,2),6.13,2.4,.51,14800,.58)
    endcap('standDown',bar(24),3.25,0,.29,2380,.48)
    endcap('roundUp',bar(32)[:int(R*.87)],1.31,0,.53,9400,.27)
    endcap('roundDown',bar(27)[:int(R*.85)],1.27,0,.27,2180,.26)
