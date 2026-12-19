"""Create a single seekable stereo master for the web player. Run in repository root.
Python, numpy, scipy and ffmpeg are used only during mastering.
"""
import numpy as np, scipy.signal as dsp
from scipy.io import wavfile
from pathlib import Path
import subprocess,sys,json,tempfile
from functools import lru_cache
R=48000
S=Path(sys.argv[1]) if len(sys.argv)>1 else Path('tools/stems')
random=np.random.default_rng(775)
data=[]
entries={}
used=set()
def norm(x,level=1):
    return x*(level/max(1.e-8,np.max(np.abs(x))))
def filt(a,lo=0,hi=0):
    if lo:a=dsp.sosfilt(dsp.butter(2,lo,fs=R,btype='highpass',output='sos'),a,axis=0)
    if hi:a=dsp.sosfilt(dsp.butter(2,hi,fs=R,output='sos'),a,axis=0)
    return a
def crop(x,d):
    size=min(len(x),round(R*d))
    x=x[:size].copy()
    n=min(size//3,max(18,min(4560,size//5)))
    x[-n:]*=np.linspace(1,0,n)**1.6
    return x
@lru_cache(maxsize=190)
def read(src):
    name=src if '.' in src else src+'.ogg'
    raw=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(S/name),'-ac','2','-ar',str(R),'-f','f32le','-'])
    x=np.frombuffer(raw,dtype='<f4').reshape(-1,2).astype('float64')
    used.add(name)
    return x
def take(src,rate=1,lo=36,hi=16000,d=.6,ch=None,cut=0):
    x=read(src)[int(cut*R):]
    x=x[:,ch] if ch is not None else x.mean(axis=1)
    first=np.argmax(abs(x)>.084*np.max(abs(x)))
    x=x[max(0,first-52):max(0,first-52)+int((d*rate+.06)*R)]
    x=dsp.resample_poly(x,100,round(rate*100))
    x=crop(filt(x,lo,hi),d)
    x[:18]*=np.linspace(0,1,18)
    return norm(x)
def space(t):return np.zeros((round(t*R),2))
def add(dst,x,at=0,vol=1,pan=0):
    i=int(R*at)
    if i>=len(dst):return
    x=x[:len(dst)-i]
    if x.ndim==1:x=x[:,None]
    dst[i:i+len(x)]+=x*vol*np.sqrt([1-pan,1+pan])
def air(d,lo,hi,tau):
    t=np.arange(round(d*R))/R
    return norm(filt(random.normal(size=len(t)),lo,hi)*np.exp(-t/tau)*np.minimum(1,t/.0008))
def room(dst,signal,strength,tau,delay,brightness):
    # Scattered early reflections and a decorrelated diffuse field.
    for ch in (0,1):
        t=np.arange(len(dst))/R
        env=np.maximum(0,t-delay)
        imp=random.normal(size=len(t))*(t>=delay)*np.exp(-env/tau)*np.minimum(1,env/.022)
        ir=filt(imp,92,brightness)
        x=dsp.fftconvolve(signal,ir)[:len(dst)]
        dst[:,ch]+=norm(x,strength)
def store(key,x,peak=.81,drive=1.55):
    if key.startswith('fire') and key!='fire5':
        x=dsp.lfilter(*dsp.iirpeak(287,1.11,fs=R),x,axis=0)*(-.29)+x
        x+=.16*filt(x,2820,12080)+.31*filt(x,49,175)
    x=norm(np.tanh(norm(filt(x,34,16900),drive)),peak)
    x[-int(R*.017):]*=np.linspace(1,0,int(R*.017))[:,None]
    data.append(space(.043))
    pos=sum(len(y)for y in data)
    data.append(x)
    entries.setdefault(key,[]).append([round(pos/R-.004,6),round(len(x)/R+.012,6)])
def burst(source,i,rate,d=.29,ch=0,lo=40,hi=15700):
    return take(source+'-report-'+str(i%(2 if source=='sg' else 3))+'.wav',rate,lo,hi,d,ch)
def punch(i,speed=.94):
    return take('impactPunch_heavy_00'+str(2*(i%2)),speed,49,1300,.16)
def part(key,i,rate=1,d=.29,lo=110,hi=14600):
    return take('impact'+key+'_00'+str(i%2*2),rate,lo,hi,d)
# Nine distinct multi-take mixes. Keep the main transient centered and carry
# most stereo width in the later sound. Related takes never share a time slice.
def tape(s,channel=0,d=1.5,rate=1,lo=45,hi=15600):
    return take('period/'+s+'.flac',rate,lo,hi,d,channel)
def group(a,b):
    return [a+'0',b+'0',a+'1',b+'1']
def series(s):
    return [s+str(i) for i in range(4)]

def mosin(i,d):
    # Always use the M_21P close mic for the initial crack. M_26P has a
    # much later second swell, so keep only its early body, at natural pitch.
    dry=tape('amber'+str([0,2,1,3,2,0][i]),0,d,1,53,16800)
    wide=tape('umber'+str(i%2),1,.138,1,59,12400)
    local=np.random.default_rng(561+i)
    dst=space(d)
    add(dst,dry,0,.92)
    add(dst,norm(filt(dry,1840,12500)),.00008,.47)
    add(dst,norm(filt(dry,68,335)),.002,.38)
    add(dst,wide,.001+i*.00032,.49)
    # Short chest resonance with a defined stop. Keep the fast end of
    # the transient intact instead of adding delayed full-band duplicates.
    t=np.arange(round(R*.255))/R
    shell=filt(local.normal(size=len(t)),65,195)*np.exp(-t/.048)*np.minimum(1,t/.005)
    add(dst,norm(shell),.002,.40)
    for offset,pan in [(.026,-.67),(.049,.64)]:
        add(dst,filt(wide,178,5100),offset+i*.0008,.154,pan)
    for ch in range(2):
        u=np.arange(len(dst))/R
        ir=filt(local.normal(size=len(dst)),151,4300)
        ir*=np.exp(-u/.139)*np.clip((u-.023)/.044,0,1)
        dst[:,ch]+=norm(dsp.fftconvolve(dry,ir)[:len(dst)],.128)
    return dst
import encore
eagle_args=(tape,burst,take,space,add,norm,filt,R)
# Primary, companion, direct/early reflection length, air decay, bass,
# hard edge, companion weight and final peak. Film sound is a texture only.
palette={
  0:(group('copper','cedar')+['copper2','copper3'],None,.495,.172,.38,.24,.33,.828),
  1:(group('elm','ash'),None,.301,.128,.22,.15,.26,.768),
  2:(group('tide','wind'),None,.824,.273,.69,.41,.43,.874),
  3:(group('bay','salt'),['ambergris0']*4,.338,.103,.22,.21,.52,.762),
  5:(group('amber','umber')+['amber2','amber3'],None,.892,.312,.53,.34,.38,.873),
  6:(series('stone'),group('wake','surf'),.558,.184,.48,.28,.6,.844),
  7:(series('slate'),group('surf','wake')[::-1],.369,.126,.34,.36,.49,.79),
  8:(group('coal','ore'),series('reel'),.393,.112,.28,.17,.52,.771),
  9:(['ice0']*4,group('rock','sand'),.592,.181,.56,.28,.86,.864)
}
for k,(main,accent,d,decay,bass,edge,weight,peak) in palette.items():
    for i,name in enumerate(main):
        dst=space(d)
        # Independent microphone positions have different arrival offsets.
        lead=tape(name,0,d,1.,53 if k in (7,9) else 41)
        other=tape((accent or main)[i],1,d,1.,78 if k==8 else 45,14100)
        # Keep room between individual attacks even in the longest continuous event.
        if k in (7,9):
            lead=crop(lead,.056 if k==7 else .164)
        if k in (3,8):
            other=crop(other,.139 if k==3 else .082)
        add(dst,lead,0,.92 if k==9 else 1)
        add(dst,other,.0008 if k in (3,6,7,9) else .0027+i*.00042,weight)
        core=norm(filt(other if k in (6,7,9) else lead,50,405))
        add(dst,core,.0036+i*.00047,bass*.76)
        add(dst,air(.217,54 if k!=2 else 42,173 if k not in (1,3,8) else 234,decay*.246),.002,bass*.87)
        add(dst,norm(filt(lead,2540,12710)),.00018,edge)
        if k==2:
            add(dst,tape('wind'+str(1-i%2),1,.34,.79,44,1430),.012,.365)
        if k==5:
            add(dst,tape('amber'+str(1-i%2),1,.193,.89,63,956),.011,.259)
        if k in (1,3,8):
            add(dst,part('Wood_heavy',i,1.29,.081,227,3200),.018,.084,-.3)
        if k==0:
            add(dst,part('Plank_medium',i,1.12,.132,154,3400),.029,.087,.32)
        if k==9:
            add(dst,norm(filt(other,705,11020)),0,.38)
        # Preserve the tone of this take in the lateral returns.
        for j in (0,1):
            src=(lead,other)[j]
            echo=norm(filt(src,124,4850 if j else 3390))
            add(dst,echo,[.027,.048][j]+.0015*(k%4)+i*.00071,[.134,.091][j],[-.78,.79][j])
        room(dst,lead,.115 if k in (2,5,6,9) else .082,decay*.79,.014,3650)
        # Match early perceived loudness across different recording setups.
        rms=np.sqrt(np.mean(dst[:3888]**2))
        crest=np.max(abs(dst))/max(1e-6,rms)
        drive=np.clip(crest*.231,.86,2.84)
        if k==5:
            # Preserve the shared stream position for the other weapons.
            dst=mosin(i,d)
            drive=np.clip(np.max(abs(dst))*.157/np.sqrt(np.mean(dst[:2600]**2)),1.22,2.24)
        if k==9:
            dst=encore.eagle(i,d,*eagle_args)
            drive=1.58
        store('fire'+str(k),dst,peak,drive)
    # A bespoke, diffuse perspective per voice. Outdoor and distant versions
    # retain the original recording's tonal profile but no second hard attack.
    for j in [0,1]:
        name=main[j+2]
        x=tape(name,1,1.16)
        companion=tape((accent or main)[j],0,1.23)
        if k in (7,9):x=crop(x,.052 if k==7 else .164)
        tail=space(.69+3.23*decay)
        room(tail,x,.57,decay*1.19,.018,3270)
        room(tail,companion,.34,decay*1.41,.053,1510)
        for s in (-1,1):
            echo=norm(filt(companion if s<0 else x,68,1880 if s<0 else 3050))
            add(tail,echo,.069+.029*s+.003*j,.177,s*.81)
            add(tail,air(.92,69,640,.139+decay*.38),.094+.022*s,.172,s*.75)
        if k==5:
            # Let reflections recede before the lift/withdrawal beats.
            u=np.arange(len(tail))/R
            tail=filt(tail,94,3690)*np.exp(-np.maximum(0,u-.075)[:,None]/.28)
        if k==9:tail=encore.eagle(j,len(tail)/R,*eagle_args,reflections=True)
        store('trail'+str(k),tail,.69,1.2)
# Foley for recorded contact. Independent of the UI confirmation bus.
for i in (0,1):
    dst=space(.23);add(dst,tape('clack'+str(i),d=.206,lo=103,hi=10200),0,1,.09)
    store('contact'+str(i),dst,.68,1.17)
# Preserve the vehicle cue separately from all nine handheld props.
for i in range(3):
    dst=space(.57)
    m=burst('sg',i,.58+.012*i,.57,i%2)
    add(dst,m,0,1.08)
    add(dst,burst('mp5',i+1,.51+.012*i,.57,1-i%2,45,3910),.004,.72)
    add(dst,punch(i,.84),.0036,.37)
    add(dst,air(.125,63,212,.042),.002,.31)
    room(dst,m,.108,.149,.016,4400)
    store('fire4',dst,.84,1.13)
# Natural background microphone returns, with independent transient and tail buses.
for key,stem,rate,d in [('short','mp5',1.08,1.05),('open','p226',.94,1.46),('long','sg',.83,2.34)]:
    for i in [0,1]:
        dst=space(d)
        src=stem+'-tail-'+str(i)+'.mp3'
        for j in [0,1]:
            add(dst,take(src,rate+.019*i,66,8800,d,j),.005*j,.63,[-.82,.82][j])
        room(dst,burst(stem,i,rate,.141),.35,d*.21,.012,1920)
        store(key,dst,.72,1.5)
for i in range(3):
    dst=space(.81)
    src=burst(['mp5','sg','p226'][i],i,.84,.21,0,146,2830)
    add(dst,src,0,.79);room(dst,src,.29,.165,.021,1980)
    add(dst,air(.34,85,440,.098),.012,.144)
    store('field',dst,.7,1.64)
# Short hits stay dry. The kill has its own close transient, bass and
# damped latch and fabric tail, separate from scene reverb.
def shape(sig,points):
    t=np.arange(len(sig))/R
    return sig*np.interp(t,*zip(*points))

for i in range(5):
    s=.947+i*.028
    dst=space(.156)
    add(dst,part('Punch_medium',i,1.40*s,.107,190,3990),.001,.83)
    add(dst,part('Soft_heavy',i+1,1.68*s,.128,87,1470),.006,.68)
    add(dst,take('cloth3',1.69*s,850,7030,.078),0,.43,-.08)
    add(dst,air(.046,2140,8570,.008),.0004,.24)
    store('hit',dst,.802,1.12)
    dst=space(.132)
    add(dst,take('cloth1',1.77*s,1240,7620,.082),0,.58,.24)
    add(dst,part('Punch_medium',i+1,1.89*s,.079,1020,5940),.005,.44,-.21)
    add(dst,air(.064,3000,8770,.009),.004,.36)
    store('precision',dst,.66,1.05)

for i in range(6):
    s=[1,1.043,.966,1.022,.979,1.058][i]
    dst=space(.371)
    add(dst,take('cloth3',1.57*s,740,7040,.075),0,.49,-.11)
    add(dst,part('Punch_medium',i,1.41*s,.105,401,4450),.001,.79)
    add(dst,air(.06,2350,8300,.009),0,.305)
    # Two closely spaced padded contacts, center kept intact on mono playback.
    add(dst,part('Punch_heavy',i+1,.91*s,.207,53,1310),.005,.87)
    add(dst,part('Soft_heavy',i,.94*s,.23,70,649),.021,.84)
    add(dst,air(.235,51,150,.068),.015,.31)
    add(dst,air(.176,180,584,.043),.02,.22)
    # Stereo brush. Short high-frequency contour retreats into the mids.
    for ch in [0,1]:
        src=take('cloth'+str([1,3][ch]),(.85+.12*ch)*s,266,3720,.21)
        sh=shape(src,[(0,0),(.022,.82),(.035,1),(.07,.47),(.138,.12),(.2,0)])
        add(dst,norm(sh),.026+.008*ch,.34,[-.76,.76][ch])
        breath=shape(air(.18,318,2440,.072),[(0,0),(.02,.9),(.087,.38),(.168,0)])
        add(dst,norm(breath),.047+.004*ch,.186,[-.54,.54][ch])
    dst*=np.exp(-np.maximum(0,np.arange(len(dst))/R-.103)/.074)[:,None]
    # One soft body and an almost immediate mechanical catch. Preserve
    # transient detail on a small speaker without a pitched reward cue.
    base=dst
    dst=space(.312)
    add(dst,norm(base),0,.69)
    add(dst,part('Plate_light',i,.94*s,.065,640,5200),.004,.22,.04)
    add(dst,take('metalLatch',.89*s,427,5740,.091),.029,.38,-.04)
    add(dst,part('Soft_heavy',i+1,.83*s,.16,64,920),.031,.39,.06)
    t=np.arange(len(dst))/R
    for ch,pan in enumerate([-.52,.52]):
        # Short, spatially diffuse release, with the high end falling away first.
        noise=np.random.default_rng(1850+7*i+ch).standard_normal(len(t))
        tail=filt(noise,680,3880)*np.exp(-t/.033)+.61*filt(noise,190,1120)*np.exp(-t/.062)
        add(dst,norm(tail*(1-np.exp(-t/.009))),.018,.083,pan)
    dst*=np.exp(-np.maximum(0,t-.105)/.063)[:,None]
    store('down',dst,.84,1.13)

# Low, continuous motion foley. Only the scene itself uses hard surface hits.
for i in range(3):
    dst=space(.76)
    add(dst,part('Soft_heavy',i,.93,.184,55,1150),.004,.48)
    for j in range(5):
        side=(-1)**j
        add(dst,take('cloth'+str(1+2*(j%2)),.67+.041*i+.079*(j%3),132,6300,.288),.034+j*.115,.58-j*.081,side*.37)
    for ch in [0,1]:
        grit=shape(air(.69,190,3940,.377),[(0,0),(.054,1),(.224,.86),(.56,.32),(.67,0)])
        add(dst,grit,.011,.26,(-1)**ch*.64)
    store('slide',dst,.716,1.2)
    dst=space(.398)
    add(dst,take('cloth3',.77+.081*i,112,5220,.359),.002,.75,.33)
    add(dst,part('Soft_heavy',i,1.26,.212,53,977),.025,.53)
    add(dst,take('cloth1',1.18+.064*i,350,4100,.18),.115,.46,-.36)
    store('crawl',dst,.704,1.155)

for i in [0,1]:
    # Different surfaces have different attack envelopes and decay.
    for name,kind,res,rate in [('metal','Plate_heavy','Metal_heavy',1.12),('stone','Mining','Soft_heavy',1.16),('timber','Plank_medium','Wood_heavy',.92),('dirt','Soft_heavy','Mining',1.38)]:
        dst=space(.488)
        add(dst,part(kind,i,rate,.445,115),0,.85)
        add(dst,part(res,i,rate*1.17,.26,195),.009,.47)
        add(dst,air(.08,1670,9250,.018),0,.31)
        if name=='metal':
            add(dst,take('metal_hit_03',1.31,560,12000,.33),0,.63)
            add(dst,take('metal_sheet_03',1.59,620,5120,.28),.022,.22)
        if name=='stone':
            for n in range(4):add(dst,part('Plank_medium',n,1.62+.11*n,.074,1940),.028+.018*n*n,.17-.038*n,(-1)**n*.46)
        if name=='timber':add(dst,take('Good Thunk.wav',1.13,149,5700,.19),.002,.78)
        if name=='dirt':add(dst,take('cloth1',1.43,300,5000,.212),.016,.61)
        store(name,dst,.766,1.47)
# A sequence of separate props. The game drives all timing, cancellation and animation.
for i in [0,1]:
    for name,source,rate,kind in [('lift','lock_open_01',1.25,'Plate_light'),('brush','metal_open_01',1.26,'Metal_heavy'),('clasp','metal_close_01',1.14,'Plate_heavy'),('seat','metalLatch',.92,'Punch_medium')]:
        dst=space(.30)
        add(dst,take(source,rate+i*.047,188,12800,.22),0,.69)
        add(dst,part(kind,i,.98+i*.057,.161,88),.009,.545)
        if name=='brush':add(dst,take('Big Metal Brush 1.wav',1.14,561,9891,.178,cut=.422),0,.49)
        if name=='seat':add(dst,take('Good Thunk.wav',1.25,55,7100,.23),.012,.72)
        if name=='clasp':add(dst,take('cloth1',1.61,600,5000,.169),.012,.37)
        store(name,dst,.74,1.56)
for i in range(4):
    dst=space(.295)
    add(dst,take('step-hard-'+str(i)+'.wav',1,44,8800,.27),0,.86)
    add(dst,take('cloth3',1.46,641,8400,.19),.025,.09,(-1)**i*.49)
    store('foot',dst,.688,1.34)
    dst=space(.23)
    add(dst,take('cloth'+str([1,3][i%2]),.91+.045*i,158,8300,.224),0,.82,(-1)**i*.34)
    add(dst,take('step-hard-'+str(i)+'.wav',1.29,1790,4980,.134),.044,.14,(-1)**i*.18)
    store('cloth',dst,.57,1.1)
dst=space(1.96)
src=burst('sg',0,.47,.395,0,34,3300)
add(dst,src,0,.91);add(dst,air(1.07,37,190,.21),.008,.58);add(dst,air(1.3,210,2150,.29),.015,.31)
add(dst,take('sg-tail-0.mp3',.72,42,2570,1.84,1),.092,.46)
room(dst,src,.415,.43,.063,2480);store('boom',dst,.845,2.21)
from foley import append_performances
append_performances(data,entries,R,read,space,add,norm,filt,take)
# Foot placements on the quay, the ballast and the steel walkways.
# Preserve timing, natural take-to-take level and the two alternating banks.
for clip in sorted((S/'walking').glob('*.wav')):
    name,num=clip.stem.split('-')
    side=['L','R'][int(num)%2]
    signal=read('walking/'+clip.name)
    data.append(space(.033))
    start=sum(map(len,data))
    data.append(signal)
    entries.setdefault(f'footstep-{name}-{side}',[]).append([round(start/R,6),round(len(signal)/R,6)])
assert sum(len(v) for k,v in entries.items() if k.startswith('footstep-'))==24
encore.append(R,space,add,norm,filt,take,part,store)
data.append(space(.065))
bank=np.concatenate(data)
with tempfile.TemporaryDirectory() as working:
    master=Path(working)/'master.wav'
    wavfile.write(master,R,bank.astype('float32'))
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',str(master),'-map_metadata','-1','-codec:a','libmp3lame','-b:a','224k','dist/art/harbor.mp3'],check=True)

meta={'seconds':round(len(bank)/R,6),'entries':entries}
Path('dist/cues.js').write_text('// Generated by tools/soundbank.py\nexport const cues='+json.dumps(meta,separators=(',',':'))+'\n')
print('Stereo master',len(bank)/R,'seconds',sum(map(len,entries.values())),'cues')
if len(sys.argv)>1:
    import shutil
    Path('tools/stems').mkdir(exist_ok=True)
    for f in sorted(used):
        target=Path('tools/stems')/f
        target.parent.mkdir(exist_ok=True,parents=True)
        if target.resolve()!=(S/f).resolve():shutil.copy(S/f,target)
