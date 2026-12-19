"""Score for Carrick FPS, 40 bars in 4/4. Requires the VSCO 2 CE master sample tree."""
import numpy as np, sys, json, subprocess, warnings
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, oaconvolve
from pathlib import Path
from functools import lru_cache

warnings.filterwarnings("ignore",category=wavfile.WavFileWarning)
samples=Path(sys.argv[1])
mapping=json.loads(Path(__file__).with_name("tide.json").read_text())
sr=44100
beat=.75
length=120*sr
buf=np.zeros((length+sr*9,2),np.float32)
rng=np.random.default_rng(2869)
def filt(x,kind,cut,order=2):
 return sosfilt(butter(order,cut,btype=kind,output='sos',fs=sr),x,axis=0).astype('f')
@lru_cache(None)
def load(key):
 path=samples/mapping[key]
 if not path.exists():path=samples/(key+'.wav')
 rate,s=wavfile.read(path)
 if s.ndim<2:s=np.column_stack([s,s])
 s=s.astype('f')
 s-=s.mean(0)
 first=np.argmax(np.max(abs(s),axis=1)>abs(s).max()*.016)
 s=s[max(0,first-int(.009*rate)):]
 return rate,s
bank={}
for k in mapping:
 if '-' not in k:continue
 inst,n,d=k.split('-')
 midi=24+int(n[-1])*12+'C C# D D# E F F# G G# A A# B'.split().index(n[:-1])
 bank.setdefault(inst,[]).append((midi,int(d),k))
def lay(key,b,d,g,pan,ratio=1,stacc=False):
 fs,s=load(key)
 t=int((b*beat+.065+rng.normal(0,.010))*sr)
 delay=.04 if stacc else .21
 n=min(int((d*beat+delay)*sr),int((len(s)-2)*sr/(fs*ratio)),len(buf)-t)
 if n<=0:return
 r=np.arange(n)*fs*ratio/sr
 i=r.astype('i')
 val=(s[i]+(s[i+1]-s[i])*(r-i)[:,None]).astype('f')
 scale=(np.max(abs(val))*.13 if stacc else np.sqrt(np.mean(val**2)))+1e-9
 val*=g/scale
 x=np.arange(n)/sr
 env=np.minimum(1,x/(.002 if stacc else min(.14,d*.086)))
 env*=np.minimum(1,(x[-1]-x)/min(n/sr*.35,delay))**1.42
 if not stacc:env*=.83+.22*np.sin(np.pi*x/x[-1])+.045*np.sin(x*4.4+rng.random())
 buf[t:t+n]+=val*env[:,None]*np.array([np.sqrt(1-pan),np.sqrt(1+pan)])
def note(ins,b,n,d,g,force=False,pan=None):
 if not n:return
 p={'hn':-.16,'tb':.26,'ob':.08,'vc':.33,'vn':-.4,'va':-.04,'cb':.16,'cs':.26,'vs':-.29}[ins] if pan is None else pan
 layer=3 if force else 2 if ins=='hn' else 1
 pitch,level,k=min(bank[ins],key=lambda v:abs(v[0]-n)+abs(v[1]-layer)*2)
 rate=2**((n-pitch+rng.normal(0,.026))/12)
 lay(k,b,d,g*rng.uniform(.94,1.06),p,rate,ins in ('cs','vs'))
def drum(index,b,g,pan=0,ratio=1,d=4):
 lay('p'+str(index),b,d,g,pan,ratio*rng.uniform(.973,1.025),True)

# Chord voicings from the basses upward. Suspensions resolve in the upper line.
voicings={
 'd': (38,45,53,62), 'b':(34,41,50,57),'g':(31,43,50,58),'a':(33,45,52,61),
 'c':(36,43,52,60),'f':(29,41,48,57),'e':(36,40,55,58),'s':(33,45,52,62),
 'r':(34,46,53,62),'m':(38,43,50,58),'x':(31,43,52,60),'l':(33,41,48,60),
 'v':(31,43,53,58),'o':(38,45,50,57)
}
changes='dbgs dbca dbfc grsa dcfb glba dbfc grsa bcfg dbso'.replace(' ','')
assert len(changes)==40
# Horn call, echoed in cello and oboe and later lifted into the first violins.
main=[
 [(50,2.5),(53,.5),(57,1)],[(58,1.5),(57,.5),(53,1),(50,1)],
 [(55,2),(53,1),(50,.5),(48,.5)],[(52,2.5),(0,.5),(45,1)],
 [(50,1.5),(53,.5),(57,1.5),(60,.5)],[(62,2),(60,1),(58,1)],
 [(55,1.5),(52,.5),(48,1),(50,1)],[(49,2.75),(0,.75),(45,.5)]
]
rise=[
 [(57,1.5),(62,.5),(64,1),(65,1)],[(65,1.5),(62,.5),(58,1),(57,1)],
 [(60,2.5),(57,.5),(53,1)],[(55,1.5),(52,.5),(48,1),(52,1)],
 [(50,1),(55,1),(58,1),(62,1)],[(65,2),(62,1.5),(58,.5)],
 [(57,1.5),(62,.5),(64,1),(62,1)],[(61,3),(57,.5),(55,.5)]
]
bridge=[
 [(53,3),(52,.5),(50,.5)],[(48,1.5),(52,.5),(55,2)],
 [(57,3),(55,.5),(53,.5)],[(50,2.5),(53,.5),(57,1)],
 [(58,2),(55,1),(50,1)],[(53,2),(57,1),(60,1)],
 [(62,1.5),(65,.5),(62,1),(58,1)],[(57,2),(61,1.5),(64,.5)]]
outro=[
 [(65,2),(62,1),(58,1)],[(60,3),(55,1)],[(57,2),(53,1.5),(52,.5)],[(50,3),(0,1)],
 [(50,1.5),(53,.5),(57,2)],[(58,1.5),(57,.5),(53,2)],[(52,2),(50,1),(45,1)],[(50,3.75)]
]
for bar,c in enumerate(changes):
 b=bar*4
 bass,root,inner,high=voicings[c]
 st=bar//8
 j=bar%8
 dyn=[.68+.042*j,.94+j*.055,1.02+j*.056,1.55+.20*np.sin(j*.53),1.34-.10*j][st]
 if j==7:dyn*=.87
 forte=st==3 or st in (1,2) and j>=5
 note('cb',b,bass,3.89,.34*dyn)
 note('vc',b,root,3.86,.29*dyn,forte)
 note('va',b,inner,3.98,.26*dyn,forte)
 if bar>1:note('vn',b,high,3.91,.175*dyn,False,-.21)
 if st in (1,2,3) or bar in (6,7,32,33,34):
  note('hn',b,inner,3.54,.20*dyn,forte,.03)
 if forte or bar in (8,16,32,34):
  note('tb',b,root,3.25,.23*dyn)
  note('tb',b+.05,bass,2.37,.14*dyn,False,.07)
 if bar in (0,4,8,12,16,20,22,24,26,28,30,32,36):
  drum(0 if forte else 1,b,.56*dyn,.02,1.1)
  drum(10,b,.23*dyn,-.127,.91)
 if bar in (8,16,24,28,32):drum(6,b,.09*dyn,.14,.94,7)
 if bar in (7,23,31):drum(6,b+3.5,.065,.14,.7,5)
 if 5<=bar<35:
  # Broken bow strokes at alternating desks, away from a rigid march.
  for n in range(8):
   if n in (1,5) and not forte:continue
   if st==2 and j<4 and n%2:continue
   k=[bass,root,root,inner,root,inner,bass,root][n]
   note('cs',b+n*.5,k,.46 if n%2 else .6,[.48,.16,.27,.39,.22,.18,.43,.19][n]*dyn)
   if forte or st==1:note('vs',b+n*.5,inner+12 if n in (1,4,7) else high,.49,[.18,.135,.19,.23,.14,.12,.22,.12][n]*dyn)
  if bar>=8:
   for off,g in [(0,.37),(1.5,.16),(2.5,.29),(3.5,.11)]:
    drum(10,b+off,g*dyn,.13,.815 if off==0 else 1.05,2)
   for i in [1,3]:
    drum(5 if forte else 3,b+i,.115*dyn,-.15)
    if forte:drum(4,b+i-.125,.036*dyn,-.2)
   if j in [3,6,7]:
    for n in range(8):drum([2,4,2,3][n%4],b+3+n/8,(.035+.007*n)*dyn,-.24)
 if bar in (7,15,23,31):
  for n in range(5):drum(1,b+2.5+n*.28,.08*(n+1),.04,1+.06*n,2)
 # Main statement. The second horn shades the attack without doubling every note.
 t=b
 for midi,dur in [main,rise,bridge,rise,outro][st][j]:
  if midi:
   if st==0:
    note('hn' if j<4 else 'vc',t,midi,dur,.61,False,-.11 if j<4 else .2)
    if j>=4:note('ob',t,midi+12,dur*.95,.177)
   elif st==2:
    note('ob',t,midi+12,dur,.48)
    note('vc',t,midi,dur,.50,True)
   elif st==4 and j>=4:
    note('hn',t,midi,dur,.40)
    note('vc',t+.05,midi,dur,.31)
   else:
    note('vn',t,midi+12,dur,.50*dyn,forte)
    note('hn',t+.014,midi,dur,.44*dyn,forte)
    if st==3:
     note('vn',t+.022,midi+12,dur,.29*dyn,False,.36)
     note('va',t,midi,dur,.33*dyn,True)
     note('tb',t,midi-12,dur*.86,.16*dyn)
  t+=dur
 if bar in (2,6,12,16,18,23,28,32,34):
  for n,offset in enumerate((0,1.5,2.5)):
   note('vn',b+offset,[high+12,inner+12,high+12][n],[1.45,1,1.4][n],.187,False,.17)

dry=filt(buf,'highpass',29)
out=dry.copy()
for ch in range(2):
 t=np.arange(int(sr*4))/sr
 ir=filt(rng.normal(size=len(t))*np.exp(-t*1.93)*np.clip((t-.031)*32,0,1),'lowpass',4300)
 ir=filt(ir,'highpass',128)
 ir*=.66/np.linalg.norm(ir)
 for sec,val in ((.024,.21),(.041,-.17),(.067,.16),(.091,-.094),(.132,.11)):
  ir[int((sec+ch*.0056)*sr)]+=val
 out[:,ch]+=oaconvolve(dry[:,ch]*.76+dry[:,1-ch]*.24,ir)[:len(buf)]
# Fold the natural hall tail back onto the downbeat. Preserve the dynamic arc.
out[:len(out)-length]+=out[length:]
out=out[:length]
avg=np.sqrt(np.maximum(0,filt((out**2).mean(1),'lowpass',.48,1))+.12)
out/=np.maximum(.8,avg[:,None])**.46
out=np.tanh(out/(np.std(out)*3.94))*.91
wavfile.write('/tmp/harbor-score.wav',sr,out.astype('f'))
subprocess.run(['ffmpeg','-loglevel','error','-y','-i','/tmp/harbor-score.wav','-c:a','libmp3lame','-b:a','176k','-metadata','title=潮痕 / After the Tide','dist/art/tide.mp3'],check=True)
