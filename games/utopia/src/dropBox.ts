import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three'
import { custom } from './kit.ts'
import { civicPair } from './civicObjects.ts'
import { pi, TAU, cos, sin } from './math.ts'

// Follow each rim all the way to a recessed, inclined back plate. XYZ are
// physical offsets until the last step; the Kit still uses the exact original
// box centre, dimensions and rotation on both sides of the avenue.
function cabinet(high:boolean,reverse:boolean){
  const p:number[]=[],u:number[]=[]
  type P=[number,number,number,number]
  const tri=(a:P,b:P,c:P)=>{
    for(const [x,y,z,t] of [a,b,c]){
      p.push(x/.44,y/.62,z/.42)
      u.push(t,0)
    }
  }
  const quad=(a:P,b:P,c:P,d:P)=>{tri(a,b,c);tri(a,c,d)}
  const arc=(x:number,y:number,w:number,h:number,r:number,n:number)=>{
    const points:Vector2[]=[]
    for(let j=0;j<4;j++){
      const a=(j-1)*pi/2
      const ox=x+(j<2?1:-1)*(w-r),oy=y+(j===1||j===2?1:-1)*(h-r)
      for(let i=0;i<=n;i++){
        const angle=a+i*pi/(2*n)
        points.push(new Vector2(ox+r*cos(angle),oy+r*sin(angle)))
      }
    }
    return points
  }
  const line=arc(0,0,.22,.21,.019,high?9:1)
  const ring=(i:number,h:number):P=>[line[i].x,h,line[i].y,0]
  for(let i=0;i<line.length;i++){
    const j=(i+1)%line.length
    if(j)quad(ring(i,-.31),ring(i,.31),ring(j,.31),ring(j,-.31))
    if(i>0&&j){
      tri(ring(0,.31),ring(j,.31),ring(i,.31))
      tri(ring(0,-.31),ring(i,-.31),ring(j,-.31))
    }
  }
  const edge=[[-.201,-.31],[.201,-.31],[.201,.31],[-.201,.31]].map(([x,y])=>new Vector2(x,y))
  const circle=(r:number,n:number)=>Array.from({length:n},(_,i)=>
    new Vector2(-.099+r*cos(i*TAU/n),.183+r*sin(i*TAU/n)))
  const holes=[circle(.052,high?60:14),arc(.099,.183,.081,.042,.014,high?8:1)]
  const front=(v:Vector2):P=>[v.x,v.y,-.21,0]
  const faces=ShapeUtils.triangulateShape(edge,holes)
  const points=[...edge,...holes.flat()].map(front)
  for(const [a,b,c]of faces)tri(points[a],points[c],points[b])
  for(const [i,outline] of holes.entries()){
    const x=i?.099:-.099
    let lip=outline.map(front)
    const slice=(scale:number,z:number,t:number,back=false)=>{
      const inner=outline.map(({x:u,y:v}):P=>[x+scale*(u-x),.183+scale*(v-.183),
        z+(back?(v-.183)*.374:0),t])
      for(let j=0;j<lip.length;j++){
        const k=(j+1)%lip.length
        quad(lip[j],inner[j],inner[k],lip[k])
      }
      lip=inner
    }
    if(high){
      slice(.959,-.209,.042)
      slice(.909,-.207,.096)
      slice(.886,-.202,.431)
      slice(.882,-.193,.721)
    }
    slice(.845,-.064,1,true)
    for(let j=1;j+1<lip.length;j++)tri(lip[0],lip[j+1],lip[j])
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.setAttribute('uv',new Float32BufferAttribute(u,2))
  g.computeVertexNormals()
  if(reverse)g.rotateY(pi)
  return custom(g)
}
const right=civicPair(cabinet(true,false),cabinet(false,false))
const left=civicPair(cabinet(true,true),cabinet(false,true))
export const dropBox=(side:number)=>side>0?right:left
export const recyclingCases=new Set([right,left])
