import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { custom, type Kit } from './kit.ts'
import { hoe } from './islanders.ts'
import { finish } from './finishes.ts'
import { elevation } from './facadeSurface.ts'

export const shank=custom(new CylinderGeometry(.494,.5,1,20))

// Cross sections along the forged blade. The ferrule meets a narrow
// throat. The steel flares, cups across the cheeks and thins at the edge.
function blade(){
  const points:number[]=[],idx:number[]=[]
  const profile=[
    [-.007,.011,.008,0],[.017,.013,.006,.001],[.034,.019,.004,.002],
    [.049,.042,.003,.004],[.067,.054,.0027,.006],[.103,.061,.002,.007],
    [.121,.061,.0018,.006],[.126,.057,.00053,.005],
  ]
  const n=12,stride=(n+1)*2
  const quad=(a:number,b:number,c:number,d:number)=>idx.push(a,b,c,a,c,d)
  for(const [j,[x,w,t,lift]] of profile.entries()){
    for(let i=0;i<=n;i++){
      const v=i*2/n-1,o=points.length/3
      const y=lift*v*v-.0027*Math.sin(x*21)
      for(const s of [-1,1])points.push(-x+.002*v*v,y+t*s,w*v)
      if(i){
        if(j){
          quad(o-2-stride,o-2,o,o-stride)
          quad(o-1-stride,o+1-stride,o+1,o-1)
        }
        if(!j)quad(o-2,o,o+1,o-1)
        if(j===profile.length-1)quad(o-2,o-1,o+1,o)
      }
      if(j&&i===0)quad(o-stride,o+1-stride,o+1,o)
      if(j&&i===n)quad(o-stride,o,o+1,o+1-stride)
    }
  }
  const g=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(points,3))
  // The first pass follows each section from heel to toe on its lower face.
  g.setIndex(idx.reverse())
  g.computeVertexNormals()
  return custom(g)
}
export const edge=blade()

// Local character space, +X forward. The two palms share a rigid shaft.
// Ignore bob at the cutting edge, the elbows absorb it instead.
export function hoePose(t:number,id:number,speed:number){
  const p=hoe(t,id)
  const angle=Math.atan2(p.x-.18,.55-p.y)+.226*Math.min(1,speed/.76)
  const run=Math.sqrt(1-.36*.36)
  const axis=new Vector3(run*Math.sin(angle),-run*Math.cos(angle),.36)
  const rear=new Vector3(.192,.546,-.056)
  const place=(d:number)=>rear.clone().addScaledVector(axis,d)
  return {rear,front:place(.138),tail:place(-.061),heel:place(.56),axis,angle}
}
type Pose=ReturnType<typeof hoePose>

export function farmArm(tool:Pose,side:number,bob:number){
  const palm=side<0?tool.rear:tool.front
  const shoulder=new Vector3(0,.601+bob,side*.149)
  const along=palm.clone().sub(shoulder)
  const d=along.length()
  along.normalize()
  const upper=.181,forearm=.192
  const radius=(d*d+upper*upper-forearm*forearm)/(2*d)
  const pole=new Vector3(-.21,-.939,.697*side)
  pole.addScaledVector(along,-pole.dot(along)).normalize()
  const joint=shoulder.addScaledVector(along,radius)
    .addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-radius*radius)))
  return {palm,joint}
}

export function drawHoe(k:Kit,tool:Pose,detail:boolean){
  const {heel:h,tail:a,angle,axis}=tool
  k.rod(a.x,a.y,a.z,h.x,h.y,h.z,.0198,0xa47343,finish.stile,shank)
  const b=h.clone().addScaledVector(axis,-.044)
  const c=h.clone().addScaledVector(axis,.011)
  k.rod(b.x,b.y,b.z,c.x,c.y,c.z,.031,0x555a5b,elevation.dark,shank)
  k.add(edge,h.x,h.y,h.z,1,1,1,0x747c7d,elevation.steel,0,0,angle+.054)
  if(!detail)return
  const rim=b.clone().addScaledVector(axis,.008)
  k.rod(b.x,b.y,b.z,rim.x,rim.y,rim.z,.035,0xa98d59,elevation.bronze,shank)
  const cap=a.clone().addScaledVector(axis,.009)
  k.rod(a.x,a.y,a.z,cap.x,cap.y,cap.z,.023,0x674232,finish.stile,shank)
}
