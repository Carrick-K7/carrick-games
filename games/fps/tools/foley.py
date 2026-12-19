"""Edit the V62 location recordings. All times below are source audio in ms.
Retain the natural pitch, noise and timing inside each excerpt. The two
variations swap quiet supporting takes only. No synthesized strike or chime.
"""
import numpy as np
from functools import lru_cache

# Selected at waveform boundaries. Leave the short lead-in before hard transients.
slices = {
 'a':(9,28,204), 'b':(10,22,269), 'c':(11,22,191),
 'd':(12,7,160), 'e':(12,123,338), 'f':(12,408,608),
 'g':(13,21,202), 'h':(14,10,193), 'i':(15,16,251), 'j':(15,389,597),
 'k':(16,23,184), 'l':(16,180,322), 'm':(16,408,566),
 'n':(17,28,178), 'o':(18,29,182), 'p':(19,15,166), 'q':(19,184,354),
 'r':(20,25,194), 's':(20,483,671), 't':(21,12,190), 'u':(22,25,322),
 'v':(23,13,186), 'w':(24,258,443), 'x':(25,6,209), 'y':(25,246,430),
 'z':(24,11,216)
}
# Four distinct beats per performance. Weight and bandwidth control the
# balance of the softer secondary recording, room detail and sleeve movement.
performances = {
 0: ('adbc',.74,11000), 1:('nhfc',.63,9650), 2:('kaoq',.78,10600),
 3: ('nkls',.46,12400), 5:('ghmj',.88,9300), 6:('rtst',.72,11100),
 7: ('geyb',1.,8900), 8:('pncf',.57,11600), 9:('apoq',.83,10200)
}
cycles={5:'ghij',2:'deft'}

def append_performances(data,entries,R,read,space,add,norm,filt,take):
    @lru_cache(None)
    def raw(letter):
        index,begin,end=slices[letter]
        buf=read(f'foley/t{index:02}.wav')
        a=buf[begin*48:end*48].mean(axis=1).copy()
        a[:38]*=np.linspace(0,1,38)
        n=min(1490,len(a)//5)
        a[-n:]*=np.cos(np.linspace(0,np.pi/2,n))**2
        return a
    def emit(name,signal,target):
        # Leave headroom for overlaps. A short silence on both sides keeps
        # MP3 pre-echo out of neighboring regions and prevents hard edges.
        signal[:38]*=np.linspace(0,1,38)[:,None]
        signal[-720:]*=np.linspace(1,0,720)[:,None]**2
        data.append(space(.029))
        pos=sum(map(len,data))
        data.append(norm(signal,target))
        entries.setdefault(name,[]).append([round(pos/R,6),round(len(signal)/R,6)])
    def cloth_gesture(sample):
        # De-emphasize a hard bump on the raw sleeve recording. Keep the
        # continuous swishing portion, without the original low-frequency hit.
        env=np.sqrt(np.convolve(sample*sample,np.ones(720)/720,'same'))
        return norm(sample/np.maximum(np.max(env)*.076,env)**.74)
    body=take('Good Thunk.wav',1,68,665,.119)
    fabric=[cloth_gesture(take('cloth1',1,374,7160,.318)),cloth_gesture(take('cloth3',1,339,6170,.284))]
    drag=[cloth_gesture(filt(raw(key),364,7650)) for key in 'dvxz']
    for cycle,rows in ((False,performances),(True,cycles)):
        names=('lift','brush','clasp','seat') if cycle else ('catch','free','loaded','recover')
        for ident,row in rows.items():
            notes,weight,hi=performances[ident]
            if cycle:notes=row
            for n,(letter,key) in enumerate(zip(notes,names)):
                src=raw(letter)
                for variant in range(2):
                    flip=(variant+n+ident)%2
                    side=2*flip-1
                    prominence=(.85,.64,.83,1.)[n] if cycle else (.62,.79,1.,.51)[n]
                    x=space(max(len(src)/R+.059,.203))
                    top=filt(src,79,hi+315*side)
                    mid=filt(src,133,1850+125*side)
                    main=norm(top+norm(mid,np.abs(top).max())*(.42+.55*weight))
                    add(x,main,.002,.91,side*.022)
                    attack=np.argmax(abs(main))/R
                    if attack>.135:attack=.027
                    warm=(.052+(weight*.29))*prominence
                    if cycle and ident==5:
                        # Keep these four takes free of the unrelated latch
                        # and pump-rack overlays. The original slide is audible.
                        warm*=.37
                    add(x,body,max(.002,attack-.001),warm,-.04)
                    # Low-level rattles and clothing have their own timings.
                    alt=('kn','vx','co','mr')[n][flip] if not cycle else ('nr','zx','yw','lk')[n][flip]
                    texture=norm(filt(raw(alt),220,3180+flip*1450))
                    if not (cycle and ident==5):
                        add(x,texture,.008+variant*.012,.109+.06*weight,side*.23)
                    add(x,fabric[flip],.005,.052 if cycle else .093,side*.23)
                    for j,delay in enumerate((.0071,.0138,.0241)):
                        add(x,main,delay+variant*.0006,(.099,-.071,.049)[j],(.75,-.64,.44)[j])
                    # Gentle level control reveals the quiet drag before the hit.
                    if cycle and n in (1,2) and ident!=5:
                        add(x,drag[flip+n],.001,.169,-.09)
                    peak=np.max(np.abs(x))
                    x=peak*np.tanh(x/peak*(1.87 if cycle else 2.01))
                    emit(('cycle' if cycle else 'load')+str(ident)+'-'+key,x,.85)
    # The brief ring belongs to just one empty-state animation. Its tail
    # is damped separately and does not feed the hit confirmation mix.
    t=raw('u')
    x=space(.295)
    add(x,norm(filt(t,230,7400)),.001,.83,.11)
    x*=np.exp(-np.arange(len(x))[:,None]/(R*.127))
    emit('empty6',x,.66)
    # Cloth swishes sit under the quieter travel between two contacts.
    for i in range(4):
        x=space(.338)
        add(x,fabric[i%2],.002,.58,-.17)
        add(x,fabric[1-i%2],.034+i*.018,.27,.34)
        add(x,drag[i],.029+i*.008,.188,.11)
        x*=np.sin(np.linspace(.015,np.pi,len(x)))[:,None]**1.6
        emit('sleeve',x,.58)
