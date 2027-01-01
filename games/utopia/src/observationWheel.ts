import * as T from 'three'
import { type Kit, cream, paper, gold, rigidShape, distantCanopies, horizonCanopies } from './kit.ts'
import { cos, sin, pi, TAU } from './math.ts'
import { finish } from './finishes.ts'
import { capsule } from './capsule.ts'
import { bearing } from './eyeBearing.ts'

const sides=[-1,1]
const teal=0x187e86, navy=0x224664, flame=0xe87136
const bright=0xffd59c
export const bayTurn=(t:number)=>t*TAU/88-pi*.5

// The running rim, inner truss and light diffuser have different round
// sections. All three levels share their centrelines and the same radius.
function channel(kind:string,r:number){
  function pipe(longs:number,ribs:number){
    const g=new T.TorusGeometry(.5,r,ribs,longs)
    g.name=kind
    return rigidShape(g,'z')
  }
  const k=pipe(288,16)
  distantCanopies.set(k,pipe(144,10))
  horizonCanopies.set(k,pipe(96,6))
  return k
}
export const rim=channel('rim-rail',.00367)
const stave=channel('rim-tie',.00274)
const pipeLight=channel('rim-light',.00144)

export function frame(k:Kit,bay:boolean){
  bearing(k,bay)
  const deck=bay?2.006:.945, z=bay?1.127:.568, depth=bay?3.548:2.831
  const width=bay?10:4.581, color=bay?teal:flame
  const ground=bay?.2815:.54
  const height=deck-ground
  const mid=z+depth*.5
  k.add('round',0,ground+height*.5-.059,mid,width-.228,height-.118,depth-.118,color,48)
  k.add('round',0,deck-.059,mid,width,.118,depth,cream,34)
  // Staggered planks meet the nosing behind the original safety strip.
  const rows=bay?17:14
  const run=(depth-.293)/rows
  for(let row=0;row<rows;row++) {
    const v=z+.244+run*(row+.5)
    const left=-width*.5+.068, right=-left
    const cut=(row%3-1)*width*.192
    for(const [a,b] of [[left,cut],[cut,right]]){
      const shade=[0xb87b48,0xc38e58,0xca945d,0xc08a59][(row+(a===left?0:1))%4]
      k.box(.5*(a+b),deck+.003,v,b-a-.006,.012,run-.005,shade,finish.top)
      const old=k.near;k.near=true
      for(const u of [a+.052,b-.052])k.add('pole',u,deck+.01,v,.014,.005,.014,navy,49)
      k.near=old
    }
  }
  k.box(0,deck+.003,z+.153,width-.31,.009,.122,0xffb536,47)
  for(const u of sides) {
    k.box(u*(width*.5-.058),deck+.005,mid,.039,.022,depth-.103,navy,49)
    for(let i=0;i<6;i++){
      k.box(u*(width*.5-.121),deck-.401-i*.124,mid,.043,.034,depth-.313,cream,48)
      if(!bay)break
    }
  }
  const n=bay?18:3, step=height/(n+1), tread=bay?.185:.205
  const wide=bay?3.86:2.58
  for(let i=0;i<n;i++){
    const span=depth+z+(i+.5)*tread,y=deck-(i+1)*step
    k.box(0,(y+ground-.036)*.5,span,wide,y-ground-.036,tread,color,48)
    k.box(0,y-.018,span,wide+.016,.036,tread+.008,0xd29e6e,finish.top)
    k.box(0,y+.001,span+.076,wide-.144,.0025,.024,navy)
  }
  for(const j of sides){
    const x=(wide*.5-.08)*j
    const high=bay?.57:.46
    const end=(width*.5-(bay?.312:.165))*j
    const back=z+depth-.112
    for(let i=0;i<=n;i+=3){
      const top=deck+high-i*step
      k.cyl(x,top-.036-high*.5,z+depth+i*tread,.036,high+.09,navy,49)
    }
    k.rod(x,deck+high,z+depth,x,deck+high-n*step,z+depth+n*tread,.051,color,48)
    for(const y of [.203,high]){
      k.rod(x,deck+y,back,end,deck+y,back,.034,navy,49)
      k.rod(end,deck+y,back,end,deck+y,z+.23,.034,navy,49)
    }
    for(let l=0;l<=7;l++)
      k.cyl(end,deck+high*.5,z+.23+(depth-.342)*l/7,.041,high+.026,navy,49)
    k.cyl(x,deck+high*.5,back,.037,high+.027,navy,49)
    k.rod(x,deck+high,back,x,deck+high,z+depth,.052,color,48)
  }
}

// The city wheel retains its original ticket booth site and footprint.
// The curved counter is supported by two brackets below each serving hatch.
export function ticketKiosk(k:Kit){
  const x=-3.43,z=4.81
  k.add('round',x,.497,z,3.57,.255,2.632,0xb5aa98,34)
  k.add('round',x,1.505,z,3.49,1.813,2.449,0xfff0ca,48)
  k.add('round',x,2.429,z,3.786,.146,2.946,flame,48)
  k.add('round',x,2.518,z,3.734,.039,2.914,bright,9)
  k.add('round',x,2.643,z,3.633,.211,2.873,0xe34d2a,48)
  k.add('round',x,2.755,z,3.454,.034,2.717,cream,34)
  for(const sign of sides){
    k.box(x+sign*1.735,1.514,z,.052,1.214,1.686,navy)
    k.box(x+sign*1.767,1.514,z,.024,1.092,1.54,0x76939c,52)
    k.box(x+sign*1.781,1.514,z,.024,1.111,.065,flame,48)
    k.box(x+sign*1.782,1.514,z,.024,.054,1.539,cream)
  }
  k.add('round',x, .819,6.046,3.219,.371,.071,flame,48)
  k.box(x-1.097,1.328,6.084,.691,1.46,.064,navy)
  k.box(x-1.097,1.355,6.118,.607,1.382,.029,0xf9ae55,48)
  k.box(x-1.097,1.618,6.146,.499,.697,.034,0x648597,52)
  k.cyl(x-.862,1.242,6.183,.037,.184,cream,49)
  for(const h of [1.172,1.312])k.rod(x-.862,h,6.117,x-.862,h,6.183,.022,navy,49)
  k.box(x-1.097,.582,6.175,.733,.081,.31,cream,34)
  for(let i=0;i<2;i++){
    const u=x-.125+i*1.079
    k.box(u,1.588,6.051,1.012,1.042,.076,navy)
    k.box(u,1.614,6.093,.919,.854,.029,0x598394,52)
    k.box(u,1.321,6.121,.933,.027,.033,gold,49)
    k.add('round',u,1.12,6.18,1.051,.055,.313,cream,49)
    for(const s of sides){
      k.rod(u+s*.388,.873,6.079,u+s*.388,1.099,6.277,.038,navy,49)
      k.rod(u+s*.389,2.181,6.128,u+s*.389,2.39,6.069,.025,navy,49)
    }
    k.box(u,2.191,6.129,.785,.131,.054,flame,48)
    for(let j=0;j<=i;j++)k.box(u+.113*(j-i/2),2.191,6.158,.047,.077,.009,cream,9)
  }
}

export function rotateWheel(k:Kit,t:number,bay:boolean,distance:number,eye?:{x:number,y:number,z:number}){
  const count=bay?24:20, h=bay?20.1:10.18
  const scale=bay?1:.5125, R=16*scale, z=bay?1.371:.689
  const color=bay?teal:flame, accent=bay?0x7cdbd9:bright
  const near=distance<(bay?129:90), fine=distance<(bay?52:35)
  const start=bay?bayTurn(t):t*.071
  for(const s of sides){
    const add=(kind:string,r:number,dz:number,c:number,e:number)=>
      k.add(kind,0,h,s*(z+dz*scale),r*scale,r*scale,r*scale,c,e,0,0,start)
    add(rim,32,0,bay?paper:flame,48)
    add(stave,bay?28:29,0,color,48)
    add(pipeLight,32,.124,accent,9)
    if(near){
      add(pipeLight,bay?28:29,.071,bright,9)
      add(rim,31.338,.034,color,48)
      if(bay)add(stave,12,0,0xeeb153,49)
    }
  }
  for(let i=0;i<count;i++){
    const a=start+TAU*i/count
    const x=cos(a)*R,y=h+sin(a)*R
    const j=a+pi/count,rad=(bay?14:14.5)*scale
    const leg=bay?1.747:.832
    for(const s of sides){
      const end=s*z
      const lead=a+(i%2?1:-1)*(bay?.027:.046)
      const b=s*(bay?1.009:.519)
      k.rod(cos(lead)*.47*scale,h+sin(lead)*.47*scale,b,x,y,end,
        .098*scale,bay?paper:0xffad47,48,near?'pole':'b')
      if(near){
        // Paired diagonals follow the chords, keeping the cabin envelope free.
        for(const dir of sides){
          const link=a+dir*pi/count
          k.rod(x,y,end,rad*cos(link),h+rad*sin(link),end,
            .088*scale,bay?teal:cream,48,'pole')
        }
        if(bay)k.rod(.492*cos(j),h+.492*sin(j),s*1.418,rad*cos(j),h+rad*sin(j),end,
          .048,0xb1ccd1,49,'pole')
        k.add('c',x,y,end,.421*scale,.38*scale,.421*scale,color,49,0,pi*.5)
        k.add('c',x,y,s*leg,.281*scale,.068*scale,.281*scale,gold,49,0,pi*.5)
        if(fine)k.add('disc',x,y,s*(leg+scale*.04),.199*scale,.038*scale,.199*scale,accent,9,0,pi*.5)
      }
    }
    k.rod(x,y,-leg,x,y,leg,.146*scale,navy,49,'pole')
    const m=k.base.elements
    const inReach=fine&&(!eye||Math.hypot(m[0]*x+m[12]-eye.x,y-1.44*scale+m[13]-eye.y,
      m[2]*x+m[14]-eye.z)<(bay?14:8))
    capsule(k,x,y,bay,i,near,inReach)
  }
}
