import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { type Kit, custom, distantCanopies, tiledRoofs } from './kit.ts'

// X runs along a course and T points towards the eave. Clip each course
// at the actual hip line instead of stretching a texture to the apex.
type Corner = [number, number, number]
function cut(points: Corner[], side: number) {
  const out: Corner[] = []
  for (let i=0; i<points.length; i++) {
    const a=points[i], b=points[(i+1)%points.length]
    const u=a[1]*.5-side*a[0], v=b[1]*.5-side*b[0]
    if (u>=0) out.push(a)
    if (u*v<0) {
      const f=u/(u-v)
      out.push([a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f, a[2]+(b[2]-a[2])*f])
    }
  }
  return out
}

// Each run starts under the return of the preceding course. The lower
// edge has a turned nose, then falls back into the bedding. Even the
// reduced version retains the overlapping profile viewed from the street.
const mould = [[0,1],[.054,.936],[.117,.598],[.181,.269],[.282,.074],
  [.5,0],[.718,.074],[.819,.269],[.883,.598],[.946,.936],[1,1]]
const profile = [[0,.002],[.939,.016],[.991,.014],[1,.01],[1,.001]]
const root = .706*Math.SQRT1_2

function covering(gable: number, fine: boolean) {
  const rows=gable?8:17, bars=gable?26:30
  const positions: number[]=[], tex: number[]=[], indices: number[]=[]
  const pan = fine?mould:[[0,.36],[1,.36]]
  const lap = fine?profile:[[0,.002],[1,.012],[1,.001]]
  const across = fine?bars:1
  const p=new Vector3(), a=new Vector3(), b=new Vector3(), c=new Vector3()
  function strip(points: Corner[], face: number) {
    if (!gable) points=cut(cut(points,1),-1)
    if (points.length<3) return
    const start=positions.length/3
    for (const [x,t,h] of points) {
      if (gable) p.set(gable*(t-.5),.0595+h,-gable*x)
      else {
        const lateral=2*root*x, down=t*root, y=.5-t+h/1.67
        if (face===0) p.set(lateral,y,down)
        if (face===1) p.set(down,y,-lateral)
        if (face===2) p.set(-lateral,y,-down)
        if (face===3) p.set(-down,y,lateral)
      }
      positions.push(p.x,p.y,p.z)
      tex.push((x+.5)*bars,t*rows)
    }
    a.fromArray(positions,3*start)
    for(let i=2;i<points.length;i++){
      b.fromArray(positions,3*(start+i-1)).sub(a)
      c.fromArray(positions,3*(start+i)).sub(a)
      if(b.cross(c).lengthSq()>1.e-19) indices.push(start,start+i-1,start+i)
    }
  }
  for(let face=0;face<(gable?1:4);face++) for(let row=0;row<rows;row++){
    for(let i=0;i<across;i++){
      if(!gable && Math.abs((i+.5)/across-.5)>(row+1)/rows*.5+.5/across) continue
      const point=(u:number,v:number):Corner=>[
        (i+pan[u][0])/across-.5,(row+lap[v][0])/rows,
        lap[v][1]+pan[u][1]*.016,
      ]
      for(let j=1;j<pan.length;j++) for(let k=1;k<lap.length;k++)
        strip([point(j-1,k-1),point(j-1,k),point(j,k),point(j,k-1)],face)
    }
  }
  // Hip cuts at a corner can leave a polygon touching the roof at just
  // one point. Do not upload an unused vertex with a zero-length normal.
  const owned = new Int32Array(positions.length/3).fill(-1)
  let count = 0
  for (const id of indices) owned[id] = 1
  for (let i=0;i<owned.length;i++) if(owned[i]>=0) {
    owned[i]=count
    for(let j=0;j<3;j++) positions[count*3+j]=positions[i*3+j]
    for(let j=0;j<2;j++) tex[count*2+j]=tex[i*2+j]
    count++
  }
  positions.length=count*3
  tex.length=count*2
  for(let i=0;i<indices.length;i++) indices[i]=owned[indices[i]]
  const mesh=new BufferGeometry()
  mesh.setAttribute('position',new Float32BufferAttribute(positions,3))
  mesh.setAttribute('uv',new Float32BufferAttribute(tex,2))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return custom(mesh)
}

function pair(gable:number) {
  const detailed=covering(gable,true)
  distantCanopies.set(detailed,covering(gable,false))
  tiledRoofs.add(detailed)
  return detailed
}
export const hipTiles=pair(0), westTiles=pair(-1), eastTiles=pair(1)

export function gableTiles(k:Kit,x:number,y:number,z:number,side:number,run:number,rise:number,tile:number){
  k.add(side<0?westTiles:eastTiles,x+side*run*.5,y+.53,z,
    Math.hypot(run,rise)+.077,1,5.78,tile,[93,0,side,x],0,0,-side*Math.atan2(rise,run))
}
