"""Optional re-cut of the audio excerpts for the 8.2 mix.
Ordinary rebuilds use the checked-in FLAC stems directly (tools/soundbank.py).
Pass the directory with the source audio. See dist/art/AUDIO-CREDITS.txt.
The offsets are edit decisions for these exact recordings, in seconds.
"""
from pathlib import Path
import subprocess,sys
import numpy as np
root=Path(sys.argv[1])
out=Path('tools/stems/period')
out.mkdir(parents=True,exist_ok=True)
def cut(src,name,positions,duration,mono=False):
    ch=1 if mono else 2
    raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(root/src),'-ar','48000','-ac',str(ch),'-f','f32le','-'])
    y=np.frombuffer(raw,'<f4').reshape(-1,ch)
    for i,at in enumerate(positions):
        d=duration[i] if isinstance(duration,list) else duration
        x=y[round(at*48000):round((at+d)*48000)].copy()
        assert len(x)>d*48000*.93,(src,at)
        x[:54]*=np.linspace(0,1,54)[:,None]
        fade=min(len(x)//6,1900)
        x[-fade:]*=np.linspace(1,0,fade)[:,None]**1.45
        pcm=np.rint(x*(31650/abs(x).max())).astype('<i2')
        subprocess.run(['ffmpeg','-y','-v','error','-ar','48000','-ac',str(ch),'-f','s16le','-i','-','-compression_level','8',str(out/(name+str(i)+'.flac'))],input=pcm.tobytes(),check=True)
for wav,name,pos,d in [
    ('C_28P','copper',[.548,3.197,5.95,9.096],.93),('C_31P','cedar',[.291,4.355],.94),
    ('M_21P','amber',[.96,4.952,9.09,14.07],1.52),('M_26P','umber',[1.081,6.05],1.5),
    ('P_30P','elm',[.91,4.32],.77),('P_16P','ash',[.368,5.18],.76),
    ('T_17P','tide',[.797,4.19],1.43),('W_24P','wind',[.704,5.334],1.41),
    ('A_34P','bay',[1.477,6.594],.52),('F_41P','salt',[.375,4.74],.54),
    ('U_19P','wake',[2.56,7.96],.79),('E_18P','surf',[.318,4.442],.91),
    ('G_20P','ore',[.283,2.191],.53),('G_31P','coal',[.245,3.441],.55),
    ('B_16P','sand',[.569,5.946],.64),('V_22P','rock',[.611,5.443],.63)
]:
    cut('audio/'+wav+'.wav',name,pos,d)
cut('460851_4986614.wav','stone',[.174,.918,1.532,2.141],.368,True)
cut('460855_4986614.wav','clack',[1.56,2.12],.227,True)
cut('151071.wav','ice',[.028],.311,True)
cut('709930.wav','ambergris',[.093],.594,True)
cut('338242.wav','slate',[.229,2.881,3.223,5.298],[.079,.195,.214,.086],True)
cut('MP40.wav','reel',[123.049,124.165,125.446,127.532],.092,True)
