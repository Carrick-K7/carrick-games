import { lathe } from './pottery.ts'
import { type Kit, ink, iron, cream } from './kit.ts'
import { zinc } from './porchSurface.ts'

const dark=0x2b4248
const zincDeck=[95,1]

// Fold standing seams round the raised vent instead of running them through
// it. The fascia of the deck stays visible from across the street.
export function standingSeams(k:Kit,x:number,y:number,z:number,w:number,d:number,
  ductX:number,ductZ:number,ductW:number,ductD:number,paint:number){
  const bays=Math.round(w/.365)
  const z0=z-d/2,z1=z+d/2
  const run=(u:number,a:number,b:number)=>{
    if(b-a<.01) return
    k.box(u,y+.011,(a+b)*.5,.019,.03,b-a,paint,zincDeck)
    k.box(u-.014,y+.002,(a+b)*.5,.009,.006,b-a,dark,zinc)
  }
  for(let j=1;j<bays;j++){
    const u=x+w*(j/bays-.5)
    if(Math.abs(u-ductX)<ductW/2+.039){
      run(u,z0,ductZ-ductD/2)
      run(u,ductZ+ductD/2,z1)
    }else run(u,z0,z1)
  }
  for(const s of [-1,1]){
    k.box(x,y+.007,z+s*(d/2-.014),w,.023,.032,ink,zinc)
    k.box(x+s*(w/2-.014),y+.007,z,.032,.024,d-.056,ink,zinc)
  }
  k.box(ductX,y+.016,ductZ,ductW+.084,.041,ductD+.084,dark,zinc)
  k.box(ductX,y+.034,ductZ,ductW+.026,.036,ductD+.026,iron,zinc)
}

const fired=lathe([
  [0,0],[.109,0],[.116,.004],[.116,.021],[.11,.029],[.106,.044],[.105,.114],
  [.108,.119],[.121,.122],[.125,.13],[.125,.153],[.122,.162],[.116,.165],[.096,.165],
  [.091,.16],[.089,.154],[.089,.018],[0,.018],
],40)

// Fired double-wall pot. The inner throat is dark, recessed below the lip.
export function flue(k:Kit,x:number,y:number,z:number,width:number,paint:number){
  const count=width>.6?2:1
  for(let j=0;j<count;j++){
    const u=x+(j-(count-1)/2)*.307
    k.add('disc',u,y+.013,z,.279,.04,.279,0x544e45)
    k.add(fired,u,y,z,1,1,1,paint,[95,0])
    k.add('disc',u,y+.053,z,.18,.04,.18,0x272529)
    k.add('lowring',u,y+.118,z,.209,.209,.319,0x893e26,0,0,Math.PI/2)
  }
}

// The upper canopy overhangs an open throat on four sides. The front and
// rear banks overlap vertically and have a fixed outward fall.
export function roofDuct(k:Kit,x:number,z:number) {
  k.box(x,5.241,z,.868,.202,.779,dark,zincDeck)
  for(const s of [-1,1]){
    for(let i=0;i<5;i++)
      k.add('b',x,5.168+i*.039,z+s*.398,.761,.017,.07,iron,zinc,0,s*.46)
    for(const t of [-1,1])k.box(x+s*.407,5.244,z+.396*t,.049,.218,.049,cream)
    k.box(x+s*.438,5.232,z,.018,.166,.667,ink,zinc)
    for(let i=0;i<4;i++)
      k.add('b',x+s*.455,5.183+i*.041,z,.052,.016,.621,iron,zinc,0,0,-s*.5)
  }
  k.add('round',x,5.455,z,.876,.03,.792,0x90a4ac,zincDeck)
  for(const s of [-1,1])for(const t of [-1,1])
    k.cyl(x+s*.366,5.476,z+t*.306,.036,.016,dark,zinc)
}

export function ridge(k:Kit,x:number,y:number,z:number,X:number,Y:number,Z:number,d:number,c:number){
  k.rod(x,y,z,X,Y,Z,d,c,[95,0])
  const len=Math.hypot(X-x,Y-y,Z-z)
  const count=Math.round(len/.354)
  for(let i=1;i<count;i++){
    const a=i/count-.016/len,b=i/count+.016/len
    k.rod(x+(X-x)*a,y+(Y-y)*a,z+(Z-z)*a,x+(X-x)*b,y+(Y-y)*b,z+(Z-z)*b,
      d+.014,c,[95,0],'pole')
  }
}
