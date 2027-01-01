import * as T from 'three'
import { pi } from './math.ts'
import { type Kit, rigidShape, distantCanopies, cream, paper, gold } from './kit.ts'
import { cushion, insert } from './driverPadding.ts'
import { transitPane } from './transitGlass.ts'

// Travel +Z faces the sea. Keep an uninterrupted pane ahead of the eye.
// The apothem at each of the eight posts is shared by the sill and roof.
const edge=Math.SQRT2-1
const outline=[
  [-edge,1],[edge,1],[1,edge],[1,-edge],
  [edge,-1],[-edge,-1],[-1,-edge],[-1,edge]
]
const panels=outline.map(([x,z],i)=>{
  const [X,Z]=outline[(i+1)%8]
  return {x,z,dx:(x+X)*.5,dz:(z+Z)*.5}
})

// Closed turned skirt with a smooth return. A second loft is used for
// the roof, and a third open-centred profile for the continuous window sill.
function rolled(name:string,profile:number[][],count:number){
  const shape=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),count)
  shape.name=name
  const p=shape.getAttribute('position'), n=shape.getAttribute('normal')
  // Weld the longitude seam for specular highlights, leaving UVs separate.
  for(let i=0;i<profile.length;i++){
    const j=i+profile.length*count
    p.setXYZ(j,p.getX(i),p.getY(i),p.getZ(i))
    n.setXYZ(j,n.getX(i),n.getY(i),n.getZ(i))
  }
  // LatheGeometry emits a zero-area triangle on the axis of every closed
  // end. Retain its UV seam but use just one fan triangle per sector.
  const index=shape.index!, triangles:number[]=[]
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  for(let i=0;i<index.count;i+=3){
    const x=index.getX(i),y=index.getX(i+1),z=index.getX(i+2)
    a.fromBufferAttribute(p,x)
    b.fromBufferAttribute(p,y).sub(a)
    c.fromBufferAttribute(p,z).sub(a)
    if(b.cross(c).lengthSq()>1e-20)triangles.push(x,y,z)
  }
  shape.setIndex(triangles)
  return rigidShape(shape,'y')
}
function shell(name:string,profile:number[][]){
  const full=rolled(name,profile,64)
  distantCanopies.set(full,rolled(name+'-mid',profile,20))
  return full
}

export const skirt=shell('capsule-skirt',[[0,-2.43],[.603,-2.43],[.766,-2.398],
  [.919,-2.33],[1.023,-2.244],[1.068,-2.16],[1.074,-2.116],[1.05,-2.087],[0,-2.087]])
export const canopy=shell('capsule-canopy',[[0,-.697],[1.055,-.697],[1.092,-.662],
  [1.075,-.614],[1.003,-.553],[.855,-.483],[.678,-.433],[.42,-.405],[0,-.405]])
export const sill=shell('capsule-sill',[[.991,-2.103],[1.061,-2.103],[1.074,-2.035],
  [1.069,-1.967],[1.031,-1.892],[.987,-1.86],[.946,-1.86],[.925,-1.891],
  [.927,-2.104],[.991,-2.103]])
const latch=0x31516a, liner=0xf3e2c4
const bayColors=[0xc94b3a,0x24819b,0xf4a332,0x429487,0xde7350,0x4666aa]
const townColors=[0xf39642,0xe2663e,0xc94134,0xffbe46,0xe47333]

export function capsule(k:Kit,x:number,y:number,bay:boolean,i:number,near:boolean,fine:boolean) {
  const size=bay?1:.493, color=bay?bayColors[i%6]:townColors[i%5]
  const side=bay?1.062:1
  const band=bay?cream:0xffd482
  const metal=bay?0xf3eee5:0x972e24
  k.add(skirt,x,y,0,side*size,size,size,color,48)
  k.add(canopy,x,y,0,side*size,size,size,bay?color:0xffe8ac,48)
  // Pivot tube held by a fork. The strut tops turn on the horizontal pin.
  k.add('c',x,y,0,.322*size,.671*size,.322*size,latch,49,0,pi*.5)
  for(const sign of [-1,1])
    k.rod(x,y,sign*.276*size,x+sign*.178*size,y-.48*size,sign*.428*size,.109*size,metal,49,'pole')
  // Keep real glass at all three distances. Replacing it with a dark
  // solid at a distance would pop on both the return trip and the skyline.
  k.add(sill,x,y,0,side*size,size,size,bay?band:color,48)
  k.add('disc',x,y-.722*size,0,2.127*side*size,.073*size,2.127*size,band,9)
  // At arm's length the frame gains a second metal lip and window hardware.
  const base=.933
  for(const {x:u,z:v,dx,dz} of panels){
    const j=(Math.abs(u)>.99 && Math.abs(v)<.5)
    const r=j?.041:.034
    k.add(fine?'c':near?'post':'b',x+u*base*side*size,y-1.308*size,v*base*size,
      r*size,1.253*size,r*size,metal,49)
    const a=Math.atan2(dx,dz*side)
    const w=2*edge*base*Math.hypot(side*dz,dx)/Math.hypot(dx,dz)
    k.add(transitPane,x+base*dx*side*size,y-1.323*size,base*dz*size,
      (w-.017)*size,1.168*size,.004*size,0x5e9caa,[0,0],a)
    if(!near)continue
    k.box(x+dx*base*side*size,y-1.865*size,dz*base*size,w*size,.055*size,.049*size,band,49,a)
    k.box(x+dx*base*side*size,y-.79*size,dz*base*size,w*size,.048*size,.054*size,latch,49,a)
  }
  for(const s of [-1,1]){
    const xx=x+s*.688*side*size
    k.add(near?'round':'b',xx,y-1.938*size,0,.244*size,.308*size,.661*size,latch,49)
    const a=s===1?pi:0
    const outer=x+s*.844*side*size
    const pad=fine?cushion:'round'
    k.add(pad,xx,y-1.749*size,0,.11*size,.396*size,.838*size,liner,[50,0,4],a,0,pi*.5)
    k.add(pad,outer,y-1.576*size,0,.066*size,.329*size,.741*size,liner,[50,0,4],a,0,.108)
    if(!fine)continue
    const fabric=bay?0x408e93:0xc9552b
    k.add(insert,xx,y-1.695*size,0,.034*size,.31*size,.724*size,fabric,[50,0,3],a,0,pi*.5)
    k.add(insert,outer-s*.032*size,y-1.571*size,0,.032*size,.258*size,.636*size,fabric,[50,0,3],a,0,.108)
    k.add('round',xx-s*.123*size,y-1.901*size,0,.019*size,.047*size,.597*size,fabric,48)
    for(const h of [-1,1]){
      const rail=h*.386*size
      k.rod(xx+s*.084*size,y-1.763*size,rail,xx+s*.106*size,y-1.563*size,rail,.019*size,latch,49,'c')
      k.rod(xx+s*.106*size,y-1.563*size,rail,xx-s*.126*size,y-1.563*size,rail,.021*size,gold,49,'c')
      k.rod(xx-s*.126*size,y-1.563*size,rail,xx-s*.166*size,y-1.753*size,rail,.018*size,latch,49,'c')
    }
    k.box(x+s*.398*size,y-1.519*size,.903*size,.023*size,.26*size,.021*size,latch,49)
    for(const h of [-1.421,-1.609])
      k.rod(x+s*.398*size,y+h*size,.903*size,x+s*.398*size,y+h*size,.964*size,.019*size,gold,49)
    k.add('c',x,y, s*.331*size,.195*size,.054*size,.195*size,gold,49,0,pi*.5)
  }
  k.add('disc',x,y-.765*size,0,.448*size,.027*size,.448*size,paper,9)
}
