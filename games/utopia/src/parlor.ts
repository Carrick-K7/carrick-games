import * as T from 'three'
import { type Kit, custom, cream, gold } from './kit.ts'
import { pi, TAU, sin, cos } from './math.ts'
import { cafeFinish as enamel } from './cafeSurface.ts'
import { goods as coat } from './goodsSurface.ts'
import { lathe } from './pottery.ts'
import { pair, rack, turned, egg, thin, blade } from './marketGeometry.ts'

// Match the actual tessellation of the three round bores. The lip
// rests on the 4 mm fillet in both meshes. Its angular origin is +X.
const wafer=[
  [0,.026],[.003,.026],[.0075,.039],[.0238,.0825],[.03955,.125],
  [.05235,.159],[.06981,.206],[.076,.219],[.080,.223],[.08,.229],
  [.077,.232],[.072,.232],[.068,.225],[.045,.172],[0,.169],
]
export const cone=pair(lathe(wafer,82),lathe(wafer,23))
const scoopMesh=(segments:number)=>{
  const g=new T.SphereGeometry(.5,segments*2,segments)
  const p=g.attributes.position, n=g.attributes.normal
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const r=Math.atan2(z,x)
    const skirt=Math.exp(-((y+.254)**2)*96)
    const curl=.112+.057*sin(11*r)+.029*cos(19*r)
    const grain=.013*sin(x*23+y*13)*cos(z*26-y*18)+.014*sin(y*29+z*13+x*7)
    const bulge=1+grain+skirt*curl
    p.setXYZ(i,x*bulge,y*(1+grain)+.013*skirt*cos(11*r),z*bulge)
  }
  g.computeVertexNormals()
  for(let j=0;j<=segments;j++){
    const a=j*(segments*2+1),b=a+2*segments
    const face=new T.Vector3().fromBufferAttribute(n,a).add(new T.Vector3().fromBufferAttribute(n,b)).normalize()
    if(j===0||j===segments)face.set(0,j===0?1:-1,0)
    for(const i of [a,b])n.setXYZ(i,face.x,face.y,face.z)
    if(j===0||j===segments)for(let i=a+1;i<b;i++)n.setXYZ(i,face.x,face.y,face.z)
  }
  return custom(g)
}
export const scoop=pair(scoopMesh(22),scoopMesh(7))
const washer=turned([[0,0],[.019,0],[.021,.002],[.021,.007],[.017,.012],[0,.012]],26)
const flavours=[0x96c896,0xf5b6af,0xffe8ba]
export function iceCream(k:Kit,x:number,y:number,z:number,order:number) {
  const metal=enamel.brass
  k.add(rack,x,y+.143,z,.72,.018,.24,0xd6b26f,metal)
  for(const a of [-1,1])for(const j of [-1,1]){
    const u=x+a*.315,v=z+j*.069
    k.add(washer,u,y,v,1,1,1,0x436573,enamel.paint)
    k.cyl(u,y+.077,v,.027,.132,0x749eaa,enamel.paint)
    k.cyl(u,y+.139,v,.034,.008,gold,metal)
    k.cyl(u,y+.15,v,.012,.0145,gold,metal)
    k.cyl(u,y+.159,v,.0205,.004,cream,enamel.nickel)
    k.box(u,y+.1611,v,.012,.00045,.002,0x684131,0,pi/4)
  }
  for(let j=-1;j<=1;j++){
    const u=x+j*.222, i=(j+1+order)%3
    k.add(cone,u,y,z,1,1,1,0xe6a051,coat.waffle,pi/2)
    k.add(thin,u,y+.227,z,.157,.157,.136,0xb65c33,coat.crust,0,pi/2)
    k.add(scoop,u,y+.275,z,.167,.162,.168,flavours[i],coat.scoop,i*.97)
    for(let a=0;a<11;a++){
      const t=a*TAU/11
      k.add('orb',u+.065*cos(t),y+.241+.004*sin(3*t),z+.065*sin(t),.033,.038,.036,flavours[i],coat.scoop)
    }
    for(let n=0;n<9;n++){
      const t=n*2.4+i,r=.022+.043*(n/9)
      const h=.275+.082*Math.sqrt(1-(r/.083)**2)
      k.add('orb',u+cos(t)*r,y+h,z+sin(t)*r,.015,.005,.005,[0xb74f43,0x753b2c,0xf8e9cf][(i+n)%3],coat.stripe,t,0,-r*13)
    }
    if(i===1){
      k.add(egg,u+.021,y+.366,z,.052,.051,.052,0xd24741,coat.rind)
      k.rod(u+.021,y+.384,z,u+.041,y+.417,z,.0038,0x6a8146)
      k.add(blade,u+.018,y+.382,z,.036,.021,.066,0x4b8946,coat.blade,-1.9,-.31)
    }
  }
}
