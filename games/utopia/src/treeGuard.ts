import * as T from 'three'
import { type Kit, custom, iron } from './kit.ts'
import { civicPair, thin } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { sin, cos, TAU } from './math.ts'
import close from './treeGrate.json' with {type:'json'}
import block from './treeGrateFar.json' with {type:'json'}

const segment=(m:typeof close)=>custom(new T.BufferGeometry()
  .setAttribute('position',new T.Float32BufferAttribute(m.position,3))
  .setAttribute('normal',new T.Int16BufferAttribute(m.normal,3,true))
  .setIndex(m.index))
export const ironArc=civicPair(segment(close),segment(block))
export const earth=civicPair(custom(new T.CylinderGeometry(.5,.5,1,112)),
                              custom(new T.CylinderGeometry(.5,.5,1,64)))
export const pin=custom(new T.CylinderGeometry(.5,.5,1,12))
export const head=custom(new T.CylinderGeometry(.5,.5,1,6))

// Each straight promenade has five cherries, four units apart. The pale
// quay is higher than the inland path. Cut through the full slab so that
// all the slots, the central root opening and the expansion gap stay open.
function pavingBay(steps:number) {
  const slab=new T.Shape([[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([x,y])=>new T.Vector2(x,y)))
  const pit=new T.Path()
  pit.absellipse(0,-.72/2.48,.466/4,.466/2.48,0,TAU,true,0)
  slab.holes.push(pit)
  return custom(new T.ExtrudeGeometry(slab,{bevelEnabled:false,depth:1,curveSegments:steps})
    .translate(0,0,-.5).rotateX(-Math.PI/2))
}
export const socket=civicPair(pavingBay(72),pavingBay(36))
export function cherryPromenade(k:Kit,length:number,paving:number){
  // Local +X follows decreasing world Z, local +Z inland. Both runs start two units
  // before the first tree. The northern run has a two-unit end panel.
  for(let i=0;i<5;i++){
    k.add(socket,2+4*i-length/2,.1,.63,4,.15,2.48,paving,e.stone(4,.15,2.48))
  }
  if(length>20)k.box(10,.1,.63,length-20,.15,2.48,paving)
}

// At a return the diagonal pavement can overlap the first tree hole.
// Work in (along, inland) coordinates looking away from the corner.
// z=0 and x=1.87 are the two edges of the adjoining straight pavement.
const corners=new Map<string,string>()
export function cherryCorner(k:Kit,dx:number,width:number,length:number,side:number,
  along:number,across:number,paving:number){
  const start=length/2+side*dx, end=start+width/2
  if(start-width/2>=1.87*along) return false
  const key=[side,start,width,along,across].join('/')
  let kind=corners.get(key)
  if(!kind){
    type Point=[number,number]
    function clip(poly:Point[],plane:(s:number,v:number)=>number){
      const out:Point[]=[]
      for(const [i,b] of poly.entries()){
        const a=poly[(i+poly.length-1)%poly.length]
        const u=plane(...a),w=plane(...b)
        if(u*w<0)out.push([a[0]+(b[0]-a[0])*u/(u-w),a[1]+(b[1]-a[1])*u/(u-w)])
        if(w>=0)out.push(b)
      }
      return out
    }
    const lo=Math.max(0,start-width/2)
    const slab:Point[]=[[lo,-.61],[end,-.61],[end,1.87],[lo,1.87]]
    const z=(s:number,v:number)=>s*across-v*along
    const x=(s:number,v:number)=>s*along+v*across-1.87
    const pieces=[clip(slab,z),clip(clip(slab,(s,v)=>-z(s,v)),x)]
    const parts=pieces.filter(p=>p.length>2).map(p=>new T.Shape(
      p.map(([s,v])=>new T.Vector2(side*(s-start),.63-v))))
    kind=custom(new T.ExtrudeGeometry(parts,{bevelEnabled:false,depth:1})
      .translate(0,0,-.5).rotateX(-Math.PI/2))
    corners.set(key,kind)
  }
  k.add(kind,dx,.1,.63,1,.15,1,paving)
  return true
}

// Grate top .178, quay .175, inland path .114. The collar is embedded
// in soil .147 high, beneath all twelve iron sections.
export function cherryGrate(k:Kit,x:number,z:number){
  k.add(earth,x,.1175,z,.936,.059,.936,0x50575a,[62,1])
  const prev=k.near
  k.near=true
  for(let j=0;j<12;j++){
    const a=j*TAU/12
    k.add(ironArc,x,.147,z,.93,.031,.93,j%2?0x4d5b61:0x546168,[45,2],a)
    const u=x+.3305*cos(a),v=z-.3305*sin(a)
    k.add(pin,u,.152,v,.0095,.038,.0095,iron,e.dark)
    k.add(head,u,.17375,v,.0205,.0055,.0205,0x929886,e.steel,a+.13)
  }
  k.near=prev
}

// Six separate capstones. Keep the outside and inside dimensions within
// the existing stone lip of the planter, leaving all planting undisturbed.
export function stoneLip(k:Kit,z:number){
  const prev=k.near
  k.near=true
  for(const s of [-1,1]){
    for(const end of [-1,1]){
      k.add(thin,end*.334,.385,z+s*.468,.662,.027,.066,end===s?0xc6c3a7:0xbebfa4,
        e.stone(.662,.027,.066))
    }
    k.add(thin,s*.633,.385,z,.066,.027,.861,0xbbbda2,e.stone(.066,.027,.861))
  }
  k.near=prev
}
