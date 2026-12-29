import { cream, gold, ink, iron, type Kit } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'

const blue=0x22566a, yellow=0xffbc45, zinc=0xbbc7c8
function bearing(k:Kit,z:number,underside:number,slope:number){
  // Sloped sole plate, level masonry plate and a laminated black bearing.
  // The compressed pack extends into both plates, including on the ramps.
  k.add('b',0,underside-.019,z,.612,.058,.492,blue,e.steel,0,0,slope)
  k.add('round',0,underside-.091,z,.394,.126,.391,ink,e.dark)
  k.box(0,underside-.159,z,.612,.052,.52,iron,e.steel)
  for(const y of [.073,.11])k.box(0,underside-y,z,.409,.013,.401,zinc,e.steel)
  const near=k.near
  k.near=true
  for(const x of [-.246,.246])for(const a of [-.174,.174])
    k.cyl(x,underside-.121,z+a,.045,.033,ink,e.dark)
  k.near=near
}

// Origin at the road profile, +X following traffic. Supports retain the
// old foundation outline. Every vertical drain sits behind the impact band.
export function pierHardware(k:Kit,h:number,depth:number,slope:number,editable=false){
  const width=editable?5.71:5.64, halfHeight=.168
  const top=-depth-.181, x=editable?.656:.67
  k.box(0,top-halfHeight,0,editable?1.36:1.72,halfHeight*2,width,0xa2b5b7,e.stone(1.72,.336,width))
  for(const side of [-1,1]){
    const z=side*2.294
    bearing(k,z,-depth,slope)
    k.box(0,top-.154,side*(width/2+.009),1.291,.208,.052,blue,e.steel)
    k.box(0,top-.144,side*(width/2+.038),.475,.075,.016,gold,3)
    // Twin rub strips, with three inset reflectors facing both traffic flows.
    k.box(side*x,.487-h,0,.124,.191,editable?1.36:1.782,ink,e.dark)
    for(const off of [-.471,0,.471]){
      k.box(side*(x+.067),.497-h,off,.021,.126,.202,yellow,3)
      k.box(side*(x+.079),.497-h,off,.012,.106,.033,cream,3)
    }
    const dx=side*(x-.032),dz=side*(editable?.736:.892)
    k.rod(dx,.351-h,dz,dx,top-.147,dz,.091,iron,e.steel,'pole')
    for(let y=.519-h;y<top-.203;y+=.814){
      k.rod(dx,y,dz,dx,y+.074,dz,.123,blue,e.dark,'pole')
      k.box(dx-side*.053,y+.037,dz,.116,.048,.21,zinc,e.steel)
    }
    const out=side*3.084
    k.rod(dx,top-.238,dz,dx,top-.106,out,.094,zinc,e.steel,'pole')
    k.rod(dx,top-.106,out,dx,-depth+.138,out,.112,iron,e.steel,'pole')
    k.box(dx,top-.078,out,.147,.076,.146,blue,e.dark)
  }
}

export function seam(k:Kit,y:number,slope:number) {
  // A recessed elastomer joint with two continuous nosings. Stay inside
  // the vehicle lanes and interrupt the centre stripe before the curb.
  for(const side of [-1,1]){
    const z=side*1.412
    k.add('b',0,y+.006,z,.115,.011,2.324,ink,e.dark,0,0,slope)
    for (const s of [-1,1])k.add('b',s*.047,y+.013+s*.047*Math.tan(slope),z,.019,.009,2.324,iron,e.steel,0,0,slope)
  }
}

export function rampShoe(k:Kit,height:number,slope:number){
  k.cyl(0,-height+.069,0,1.047,.163,ink,e.dark)
  k.cyl(0,-height+.175,0,1.012,.068,0x859ea2,e.steel)
  k.cyl(0,-height+.237,0,.944,.066,gold,3)
  if(height<=1.283){
    k.box(0,-.51,0,1.08,.34,2.48,iron,e.steel)
    return
  }
  k.box(0,-.821,0,1.08,.27,2.48,0x93aaab,e.steel)
  k.cyl(0,-.964,0,.967,.137,blue,e.dark)
  for(const s of [-1,1]){
    bearing(k,.883*s,-.51,slope)
    k.box(0,-.841,s*1.241,.694,.088,.047,cream,3)
  }
}
