// Offline seamless painted surface fields. No external textures or runtime noise loop.
import {spawnSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
const W=1024,H=512
let state=92756
const rnd=()=>((state=Math.imul(state,1103515245)+12345>>>0)/4294967296)
const mix=(a,b,t)=>a+(b-a)*t, smooth=t=>t*t*(3-2*t)
const noise=(w,h)=>{
 const data=Array.from({length:w*h},()=>rnd()*2-1)
 return (u,v)=>{
  u*=w;v*=h
  const a=Math.floor(u),b=Math.floor(v)
  const x=smooth(u-a),y=smooth(v-b),lo=a&(w-1),hi=a+1&(w-1),j=(b&(h-1))*w,k=(b+1&(h-1))*w
  return mix(mix(data[j+lo],data[j+hi],x),mix(data[k+lo],data[k+hi],x),y)
 }
}
const knots=noise(4,4),bow=noise(8,4),swirl=noise(16,8),wave=noise(8,64)
const fig=noise(4,16),ring=noise(8,128),fiber=noise(32,512),pores=noise(128,512)
const blot=noise(32,16),rubs=noise(64,32),grain=noise(256,128),brush=noise(16,512)
const fleck=noise(128,256),stain=noise(16,8),streak=noise(32,256)
const tone=new Uint8ClampedArray(W*H*3),iron=new Uint8ClampedArray(tone.length)
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const u=x/W,v=y/H,t=(x+y*W)*3
 const d=knots(u,v),f=v+.085*d+.039*bow(u,v)+.012*swirl(u,v)+.0018*wave(u,v)
 const pore=pores(u,f),wood=fig(u,f),r=ring(u,f),w=wave(u,f),dust=rnd()-.5
 const curl=Math.sin(6.283185*28*f+.93*w+4.67*wood+1.5*r)
 const ray=fiber(u,f),crown=.58*wood+.42*d
 const oil=.986+.107*w+.202*wood+.133*d-.154*Math.max(0,curl)**6+.062*r+.084*ray-.31*Math.max(0,-pore)**5+.064*dust
 const amber=18*crown+8*ray+7*stain(u,f)
 tone[t]=177*oil+amber*.27;tone[t+1]=164*oil+6*r-amber*.37;tone[t+2]=145*oil+8*d-amber*.72
 const a=blot(u,v),b=grain(u,v),patina=stain(u,v),pits=Math.max(0,-fleck(u,v))**9
 const m=195+7*a+9*rubs(u,v)+13*patina+6*b+9*dust+10*brush(u,v)+6*streak(u,v)-26*Math.max(0,-b)**6-41*pits
 iron[t]=m+7*a+9*patina;iron[t+1]=m+3+3*patina;iron[t+2]=m+7-3*a-7*patina
}
for(let i=0;i<660;i++){
 const l=3+rnd()**4*117,x=rnd()*W,y=rnd()*H,p=(rnd()-.5)*(rnd()<.92?.26:1.7)
 for(let k=0;k<l;k++){
  const a=(x+k)&1023,b=(y+k*p)&511,t=(a+b*W)*3,s=Math.sin(k*Math.PI/l)*(19+rnd()*67)
  for(let c=t;c<t+3;c++){iron[c]+=s;iron[(c+W*3)%iron.length]-=s*.57}
 }
}
for(const [key,buf] of Object.entries({grain:tone,patina:iron})){
 const out=spawnSync('ffmpeg',['-loglevel','error','-f','rawvideo','-vcodec','rawvideo','-s',W+'x'+H,'-pix_fmt','rgb24','-i','-','-frames:v','1','-quality','93','-f','webp','-'],{input:buf})
 if(out.status!==0)throw Error(String(out.stderr))
 writeFileSync('dist/art/'+key+'.webp',out.stdout)
}
