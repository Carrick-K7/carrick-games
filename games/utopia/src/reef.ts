import * as T from 'three'
import { custom, Kit, shapes, distantCanopies, forestGroups, groundCover } from './kit.ts'
import { rand, sin, cos, TAU } from './math.ts'
import { sandY } from './bathymetry.ts'
import { polypMesh, species, type ReefForm } from './polyps.ts'

// Position and scale of every patch in the old lagoon, to 0.02 mm. Layout
// is no longer tied to the random draws used for a branch or a sea star.
export const patches=[
  [67.96197,227.54404,1.67753],
  [72.98446,232.90483,1.57289],
  [81.43354,227.90012,1.36083],
  [91.48309,221.47281,1.22925],
  [97.26918,227.56678,0.87785],
  [107.09314,233.13493,1.45174],
  [114.80101,229.61196,1.52032],
  [124.45794,221.83859,0.93915],
  [67.88779,235.55076,1.6245],
  [74.01165,242.45829,1.53131],
  [81.00021,239.09495,1.13651],
  [90.71522,231.52006,1.26982],
  [100.20483,235.47909,1.01934],
  [106.08872,242.18669,1.38514],
  [116.29704,239.35133,1.35566],
  [125.00041,232.36244,1.26182],
  [65.13669,242.93292,1.19727],
  [74.42216,251.85587,1.34856],
  [83.35299,248.53021,1.13087],
  [90.3247,241.68488,1.42821],
  [98.58066,242.45482,1.56773],
  [106.59168,251.46477,1.32441],
  [115.14539,250.44417,1.55057],
  [124.47898,241.87308,1.70702],
  [65.9165,251.15332,1.21497],
  [75.44165,259.52095,1.36257],
  [83.93775,259.02207,1.19086],
  [90.59796,251.60315,1.40246],
  [98.958,251.40876,1.13711],
  [105.31399,259.53226,1.43321],
  [113.70011,259.55818,1.41155],
  [122.17422,252.39672,1.11488],
  [66.95456,259.54041,1.16389],
  [73.33091,267.72472,1.25371],
  [81.57927,269.31742,0.95599],
  [92.12223,261.66737,1.49949],
  [100.04273,260.33483,1.01316],
  [108.12779,267.02673,1.0295],
  [114.81917,270.07695,1.35457],
  [124.29249,262.71826,1.43381],
  [66.74777,267.81548,1.18623],
] as const

// Use 25 cm intervals throughout the swimming area. The outside bands get
// coarser in the direction perpendicular to the edge. An index on either
// side of a seam still names the very same world point, without T joints.
const cols=[15,48,64,80,96,112,128,144,183]
const rows=[187,208,224,240,256,272,288,323]
export function sandTile(col:number,row:number){
  const x=cols[col],z=rows[row],w=cols[col+1]-x,d=rows[row+1]-z
  const nx=w===16?128:Math.ceil(w*1.5),nz=d===16?128:Math.ceil(d*1.5)
  const stride=nx+1,count=stride*(nz+1)
  const pos=new Float32Array(3*count),uv=new Float32Array(2*count)
  const normals=new Float32Array(3*count)
  const index=new Uint16Array(nx*nz*6)
  const dir=new T.Vector3(),eps=.046
  let k=0
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    // Sample the height and the normal at the exact horizontal position
    // sent to the GPU. Coarse outer tiles do not have a binary grid step.
    const a=i+stride*j,u=Math.fround(x+i*w/nx),v=Math.fround(z+j*d/nz),y=sandY(u,v)
    pos[3*a]=u;pos[3*a+1]=y;pos[3*a+2]=v
    uv[2*a]=u;uv[2*a+1]=v
    dir.set(sandY(u-eps,v)-sandY(u+eps,v),eps*2,sandY(u,v-eps)-sandY(u,v+eps)).normalize()
    dir.toArray(normals,3*a)
    if(i<nx&&j<nz){
      const b=a+stride
      index[k++]=a;index[k++]=b;index[k++]=a+1
      index[k++]=a+1;index[k++]=b;index[k++]=b+1
    }
  }
  return new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(pos,3))
    .setAttribute('normal',new T.BufferAttribute(normals,3))
    .setAttribute('uv',new T.BufferAttribute(uv,2))
    .setIndex(new T.BufferAttribute(index,1))
}

// Height in the actual triangle, in the regular core of the lagoon. Use
// the surface for tilted shells and the foot of every grass cluster.
export function floorAt(x:number,z:number){
  const a=Math.floor(x*8)*.125,b=Math.floor(z*8)*.125
  const u=(x-a)*8,v=(z-b)*8
  const ne=sandY(a+.125,b),sw=sandY(a,b+.125)
  return u+v<=1?(1-u-v)*sandY(a,b)+u*ne+v*sw:
    (u+v-1)*sandY(a+.125,b+.125)+(1-v)*ne+(1-u)*sw
}

const bottom:string[]=[]
const crown=new Map<string,number>()
const library=new Map<ReefForm,string>()
export function reefShape(form:ReefForm){
  let key=library.get(form)
  if(!key){
    key=custom(polypMesh(form,true))
    const far=custom(polypMesh(form,false))
    const top=(id:string)=>{
      shapes[id].computeBoundingBox()
      return shapes[id].boundingBox!.max.y
    }
    crown.set(key,Math.max(top(key),top(far)))
    distantCanopies.set(key,far)
    forestGroups.add(key)
    groundCover.add(key)
    library.set(form,key)
  }
  return key
}

const colours=[
  [0xff7453,0xfd9d6f,0xf99299,0xffd49b],[0xab65bf,0xce89de,0x8860ab,0xd98488],
  [0xf48c54,0xe79e32,0xffbb7d,0xff9b8a],[0x76bf86,0xdbb64c,0x94c971,0xd1c34c],
  [0xe65049,0xfca53f,0xf26778,0xf37542],[0x85d7a6,0x8882bc,0xbaa1e1,0xc6df8e],
]
const ledges=['ledge','spur','head'] as const
const stone=[0xc3b286,0xa89082,0x70907a,0xb69270,0x85aa82]
const grasses=[0x79af4a,0x368867,0x9dcc5f,0x65baa1,0x428f49]

export function reefArt(k:Kit) {
  if(bottom.length===0)for(let j=0;j<rows.length-1;j++)for(let i=0;i<cols.length-1;i++)
    bottom.push(custom(sandTile(i,j)))
  k.at()
  for(const key of bottom)k.add(key,0,0,0,1,1,1,0xffe1ad,11)
  const r=rand(814035)
  const put=(key:ReefForm,x:number,z:number,a:number,size:number,height:number,tint:number,style:number)=>{
    const y=floorAt(x,z),d=.08
    const dx=(floorAt(x+d,z)-floorAt(x-d,z))/(2*d)
    const dz=(floorAt(x,z+d)-floorAt(x,z-d))/(2*d)
    const pitch=-Math.atan(dx*sin(a)+dz*cos(a)),roll=Math.atan(dx*cos(a)-dz*sin(a))
    k.at(x,y,z,a)
    k.add(reefShape(key),0,0,0,size,height,size,tint,[style,r()*TAU],0,pitch,roll)
  }
  for(const [i,[x,z,s]] of patches.entries()){
    for(let j=0;j<6;j++){
      const a=j*2.4,X=x+(j?cos(a)*1.11*s:0),Z=z+(j?sin(a)*1.16*s:0)
      const y=floorAt(X,Z),kind=(i+j*5)%6
      const rail=ledges[(i+2*j)%3]
      const spread=s*(j?.42+.192*r():.92)
      const h=j?.375+.548*spread:.839+.29*s
      const speciesScale=Math.min(.963*spread+.08,1.143)
      const angle=(r()-.5)*TAU
      k.at(X,y,Z,r()*TAU)
      k.add(reefShape(rail),0,0,0,spread,h,spread,stone[(i+j)%5],[12,i*.7+j])
      // Restrict the tallest polyps below the original animal routes. The
      // shelf, root plane and growth axis are identical in both meshes.
      const shape=reefShape(species[kind])
      // The lowest camera centre is -4.6, with a 0.16 near plane.
      const scaleY=Math.min(speciesScale,(-4.815-y-.417*h)/crown.get(shape)!)
      k.at(X,y+.417*h,Z,angle)
      k.add(shape,0,0,0,speciesScale,scaleY,speciesScale,
        colours[kind][(i+2*j)%4],[13+kind,r()*TAU,speciesScale,scaleY])
      for(let b=0;b<2;b++){
        const ang=a+.26+b*.53,rad=(j?1.63:1.241)*s+r()*.49
        const gx=x+cos(ang)*rad,gz=z+sin(ang)*rad
        const scale=.33+.493*r()
        put((b+j)%2?'grass':'ribbon',gx,gz,ang,scale,scale*(.909+.293*r()),
          grasses[(i+j+2*b)%5],19)
      }
    }
    for(let j=0;j<10;j++){
      const a=j*2.398,R=2.34*s+r()*1.64,w=.087+.243*r()
      put(ledges[(i+j)%3],x+cos(a)*R,z+sin(a)*R,r()*TAU,w,w*.672,stone[j%5],12)
    }
    for(let j=0;j<3;j++){
      const a=i*17+j*4
      const X=x+sin(a)*3.17,Z=z+cos(a)*3.62
      put(j?'shell':'star',X,Z,r()*TAU,j?.121:.269,j?.131:.269,
        j?j===1?0xffcf9e:0xffe4bd:0xf46328,j?21:20)
    }
  }
  k.at()
}
