"""Two original cues for Carrick FPS. Call with VSCO 2 CE root and mist or surge."""
import numpy as np, sys, json, subprocess, warnings, tempfile
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, oaconvolve
from pathlib import Path
from functools import lru_cache

warnings.filterwarnings("ignore",category=wavfile.WavFileWarning)
samples=Path(sys.argv[1])
mapping=json.loads(Path(__file__).with_name("suite.json").read_text())
sr=44100
calm=sys.argv[2]=="mist"
beat=60/(72 if calm else 100)
length=round((40*3 if calm else 48*4)*beat*sr)
buf=np.zeros((length+sr*9,2),np.float32)
rng=np.random.default_rng(2501 if calm else 2502)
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
 s=filt(s,'highpass',39 if key.startswith(('hp','pf')) else 26)
 first=np.argmax(np.max(abs(s),axis=1)>abs(s).max()*.016)
 s=s[max(0,first-int(.009*rate)):]
 return rate,s
bank={}
for k in mapping:
 if '-' not in k:continue
 inst,n,d=k.split('-')
 midi=(12 if inst in ('pf','hp') else 24)+int(n[-1])*12+'C C# D D# E F F# G G# A A# B'.split().index(n[:-1])
 bank.setdefault(inst,[]).append((midi,int(d),k))
def lay(key,b,d,g,pan,ratio=1,stacc=False):
 fs,s=load(key)
 t=int((b*beat+.065+rng.normal(0,.010))*sr)
 plucked=key.startswith(('pf','hp'))
 delay=.46 if plucked else .083 if stacc else .26
 n=min(int((d*beat+delay)*sr),int((len(s)-2)*sr/(fs*ratio)),len(buf)-t)
 if n<=0:return
 r=np.arange(n)*fs*ratio/sr
 i=r.astype('i')
 val=(s[i]+(s[i+1]-s[i])*(r-i)[:,None]).astype('f')
 scale=(np.max(abs(val))*.13 if stacc else np.sqrt(np.mean(val[:int(.83*sr)]**2)))+1e-9
 val*=g/scale
 x=np.arange(n)/sr
 env=np.minimum(1,x/(.002 if stacc or plucked else min(.14,d*.086)))
 env*=np.minimum(1,(x[-1]-x)/min(n/sr*.35,delay))**1.42
 if not (stacc or plucked):env*=.83+.22*np.sin(np.pi*x/x[-1])+.045*np.sin(x*4.4+rng.random())
 buf[t:t+n]+=val*env[:,None]*np.array([np.sqrt(1-pan),np.sqrt(1+pan)])
def note(ins,b,n,d,g,force=False,pan=None):
 if not n:return
 p={'hn':-.16,'tb':.26,'ob':.08,'vc':.33,'vn':-.4,'va':-.04,'cb':.16,'cs':.26,'vs':-.29,'pf':-.13,'hp':.39,'tp':.13,'fl':-.28}[ins] if pan is None else pan
 layer=3 if force else 2 if ins=='hn' else 1
 pitch,level,k=min(bank[ins],key=lambda v:abs(v[0]-n)+abs(v[1]-layer)*2)
 rate=2**((n-pitch+rng.normal(0,.009 if ins in ('hp','pf') else .021))/12)
 lay(k,b,d,g*rng.uniform(.94,1.06),p,rate,ins in ('cs','vs'))
def drum(index,b,g,pan=0,ratio=1,d=4):
 lay('p'+str(index),b,d,g,pan,ratio*rng.uniform(.973,1.025),True)

def voice(ins,b,line,g,octave=0):
 for pitch,duration in line:
  if pitch:note(ins,b,pitch+octave,duration*.976,g*(.96 if duration<=.5 else 1))
  b+=duration

if calm:
 # 雾港 — E minor, 3/4. A solo upright answers a low string line in the
 # first eight measures. Reprise in G major with a high flute descant.
 chord={'e':(40,47,55,59),'c':(36,43,52,59),'g':(35,43,50,55),'d':(38,45,54,57),
        'a':(33,45,52,60),'b':(35,42,51,57),'G':(31,43,50,59),'D':(42,45,50,57),
        's':(35,42,52,59),'m':(36,43,55,60),'l':(38,47,55,59)}
 seq='ecgd aeds ecGD acsb GDle cgas acGe mdsb ecgd acse'.replace(' ','')
 A=[[(71,1),(67,.75),(66,.25),(64,1)],[(64,1.75),(0,.25),(59,.5),(62,.5)],
    [(67,1.5),(69,.5),(71,.5),(74,.5)],[(69,2.25),(66,.75)],
    [(64,.5),(69,.5),(72,1.5),(71,.5)],[(67,1),(66,.5),(64,.5),(59,1)],
    [(62,1.5),(66,.5),(69,1)],[(64,2.25),(0,.75)]]
 B=[[(74,1.5),(71,.5),(69,.5),(67,.5)],[(69,1),(66,1),(62,1)],
    [(59,.5),(62,.5),(67,1),(71,1)],[(76,1.75),(74,.75),(71,.5)],
    [(72,1.5),(71,.5),(67,1)],[(62,.75),(67,.25),(71,1),(69,1)],
    [(64,.5),(67,.5),(69,1),(72,1)],[(71,2.5),(0,.5)]]
 C=[[(64,1),(69,1),(72,1)],[(76,1.5),(74,.5),(72,.5),(71,.5)],
    [(74,1),(71,.75),(69,.25),(67,1)],[(71,2),(67,.5),(66,.5)],
    [(64,1),(67,.5),(72,1),(74,.5)],[(78,1.5),(76,.5),(74,1)],
    [(71,1.5),(66,.5),(64,1)],[(63,2),(0,1)]]
 for i,ch in enumerate(seq):
  group,j=divmod(i,8);b=i*3;lo,root,third,top=chord[ch]
  g=[.86,.94,1.05,1.15,.76][group]*(1+.094*np.sin(j*1.27))
  lead=[A,A,B,C,A][group][j]
  if i==14:lead=[(64,2),(66,1)]
  if i==15:lead=[(63,2.4),(0,.6)]
  if i==37:lead=[(67,1),(64,1),(60,1)]
  if i==38:lead=[(64,1.5),(66,.5),(71,1)]
  if i==39:lead=[(64,2.78),(0,.22)]
  voice(['pf','vc','fl','vn','pf'][group],b,lead,g*[.48,.40,.33,.37,.39][group],-12 if group==1 else 0)
  note('pf',b,lo,2.95,.24*g)
  if group==0 or group==4:
   for t,n in [(1,third),(1.54,top),(2.08,root)]:
    if j%4!=3 or t==1:note('pf',b+t,n,1.37,.134*g)
   if i in [2,3,4,5,6,7,32,33,34,35,36,37]:
    note('vc',b+.02,root,2.92,.154*g)
  else:
   for a,n in enumerate([root,third,top,third+12,top,third]):
    if not (j%4==3 and a>3):note('hp' if group!=1 else 'pf',b+.5*a,n,1.55,g*[.136,.111,.107,.14,.119,.073][a])
   note('va',b+.025,third,2.87,.138*g)
   if group>=2:note('vc',b,root,2.99,.204*g)
   if group==3:
    note('cb',b,lo,2.87,.153*g)
    note('hn',b+.06,top,2.72,.106*g)
    if j%2:note('pf',b+1.5,top+12,1.25,.15*g)
  if i in [6,10,14,18,22,30,34,36]:
   voice('hp',b+1,[(third,.5),(top,.5),(third+12,.5),(top+12,.5)],.115*g)
  if i in [12,13,14,15,32,33,34,35]:
   note('vn',b+.04,top+12,2.92,.113*g)
  if i in [15,23]:drum(7,b,.023,.19,1.29,4)
else:
 # 破浪 — D minor, 4/4. Asymmetrical bow accents and bass drum,
 # a brief half-time interlude, then overlapping horn and trumpet calls.
 chord={'d':(38,45,53,62),'b':(34,41,50,58),'c':(36,43,52,60),
        'g':(31,43,50,58),'a':(33,45,52,61),'f':(29,41,48,57),
        's':(33,45,52,62),'e':(36,43,52,58),'D':(38,45,50,57)}
 seq='DdDbdgcs dbfc gbsa bfcD gbca dgdb fcsa dbfc bgsa bfcd gcaD'.replace(' ','')
 call=[[(50,.75),(57,.25),(62,2),(60,.5),(57,.5)],[(58,2.5),(53,.5),(50,1)],
       [(53,.5),(57,.5),(60,1),(65,1.5),(60,.5)],[(64,1.5),(60,.5),(55,2)],
       [(55,1),(58,.5),(62,.5),(67,1.5),(65,.5)],[(62,2),(58,1),(53,1)],
       [(52,.5),(57,.5),(62,2),(64,1)],[(61,2),(0,1),(57,.5),(52,.5)]]
 answer=[[(62,2),(65,1),(70,1)],[(69,2.5),(65,.5),(60,1)],
         [(64,1),(67,1),(72,1),(67,1)],[(69,3),(65,.5),(64,.5)],
         [(62,1.5),(58,.5),(55,2)],[(58,1),(62,1),(65,2)],
         [(67,1),(64,.5),(60,.5),(55,2)],[(57,2.5),(61,1),(64,.5)]]
 for i,ch in enumerate(seq):
  group,j=divmod(i,8);b=i*4;lo,root,third,top=chord[ch]
  quiet=group==3
  g=[.85,1,1.08,.68,1.23,.94][group]*(1+.09*np.sin(j*.79))
  if i>=46:g*=.76
  note('cb',b,lo,3.9,.32*g)
  note('va',b+.03,third,3.85,.171*g)
  if i not in [23,24,25,26,27,28,47]:
   notes=[lo,root,third,root,root,third,lo,root] if j%2==0 else [lo,root,lo,root,third,root,lo,third]
   for n,p in enumerate(notes):
    if (group==0 and i<4 and n in (1,4,7)) or (quiet and n%2):continue
    gain=[.49,.154,.214,.394,.178,.212,.431,.145][n]
    note('cs',b+.5*n,p,.44,gain*g)
    if group in (2,4,5) or i==7:note('vs',b+.5*n,top+(12 if n in (2,5) else 0),.388,gain*.64*g)
   for n in ([0,1.5,3] if j%2==0 else [0,2,2.5]):
    drum(10,b+n,.335*g,.17,.9 if n==0 else 1.03,1.65)
   if (not quiet and i>=4):
    for n in [1,3]:
     drum(5 if group==4 else 3,b+n,.128*g,-.2,.94)
     if j in (3,7) or group==4:drum(4,b+n-.17,.043*g,-.27,1.11)
  if i%2==0 and not quiet:drum(0 if i%4==0 else 1,b,.55*g,-.09,.94)
  if i in [0,8,16,32,40,46]:drum(6,b,.095,.22,1,7)
  if i in [6,14,30,38]:drum(7,b,.078,.23,.97,8)
  if j in [3,7] and i not in [23,27,47]:
   for n in range(5):drum(8+n%2,b+2.5+.294*n,(.118+.026*n)*g,-.15,.93,1.35)
  if group in (1,4):
   line=call[j] if i!=36 and i!=37 else ([(62,2),(58,2)] if i==36 else [(55,2),(58,1),(62,1)])
   voice('hn',b,line,.423*g)
   voice('tb',b+.035,line,.19*g,-12)
   if group==4:
    voice('vn',b+.027,line,.203*g,12)
    if j%2==0:voice('tp',b+.021,line,.129*g,12)
  elif group in (2,5):
   line=answer[j] if i!=47 else [(62,3.94)]
   if i==45:line=[(60,1),(64,1),(67,2)]
   if i==46:line=[(64,1),(61,1),(57,2)]
   voice('vn',b,line,.353*g)
   voice('hn',b+.026,line,.278*g,-12)
   if j in (0,1,3,7):note('tp',b+.11,top+12,2.1,.115*g)
  elif quiet:
   voice('vc',b,[(root,1.63),(third,.37),(top,2)],.33*g)
   for x,n in enumerate([lo,third,root,third,top,third,root,third]):note('pf',b+x*.5,n,1.55,.195*g)
   if j>=4:note('vn',b,top+12,3.9,.174*g)
  else:
   note('vc',b,root,3.68,.243*g)
   if j in (0,2,4,6):note('hn',b+.08,third,2.24,.312*g)
   if j>=4:note('vn',b+.2,top+12,3.73,.15*g)
dry=filt(buf,'highpass',29)
out=dry.copy()
for ch in range(2):
 t=np.arange(int(sr*4))/sr
 ir=filt(rng.normal(size=len(t))*np.exp(-t*1.93)*np.clip((t-.031)*32,0,1),'lowpass',4300)
 ir=filt(ir,'highpass',128)
 ir*=(.60 if calm else .51)/np.linalg.norm(ir)
 for sec,val in ((.024,.21),(.041,-.17),(.067,.16),(.091,-.094),(.132,.11)):
  ir[int((sec+ch*.0056)*sr)]+=val
 out[:,ch]+=oaconvolve(dry[:,ch]*.76+dry[:,1-ch]*.24,ir)[:len(buf)]
# Fold the natural hall tail back onto the downbeat. Preserve the dynamic arc.
out[:len(out)-length]+=out[length:]
out=out[:length]
avg=np.sqrt(np.maximum(0,filt((out**2).mean(1),'lowpass',.48,1))+.12)
out/=np.maximum(.8,avg[:,None])**.46
out=np.tanh(out/(np.std(out)*4.65))*.91

name='mist' if calm else 'surge'
title='雾港 / Still Water' if calm else '破浪 / Breakwater'
with tempfile.TemporaryDirectory() as tmp:
 wav=Path(tmp)/(name+'.wav')
 wavfile.write(wav,sr,out.astype('f'))
 subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(wav),'-c:a','libmp3lame','-b:a','160k','-metadata','title='+title,'dist/art/'+name+'.mp3'],check=True)
print(name,len(seq),'bars',len(out)/sr,'s',np.std(out),np.max(abs(out)))
