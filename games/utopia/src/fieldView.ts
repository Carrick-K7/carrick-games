// Each moving pass has a different frustum. A camera behind the farmer,
// the reflection camera and the local sun can see different ends of a row.
// Compact into the existing instance buffers without changing the planting.
import { Frustum, Matrix4, Sphere, type Camera, type Scene, type WebGLRenderer } from 'three'
import type { Kit } from './kit.ts'

type Batch=Kit['swaying'][number]
const clip=new Frustum(), matrix=new Matrix4(), ball=new Sphere()

// World-space XZ displacement in plantMotion.ts. The tallest possible
// vertex is below 1.64 local units in every cut. Include both gust axes,
// the fastest crop and float32 error at the far end of the island.
export const fieldMargin=.002+Math.SQRT2*.062*(.812+.074+.179)*.896*1.061*1.64

function select(b:Batch){
  const mesh=b.mesh!, shape=mesh.geometry
  if(!shape.boundingSphere)shape.computeBoundingSphere()
  const src=shape.boundingSphere!
  const {fx,tint}=shape.attributes
  let used=0
  for(let j=0;j<b.mat.length;j+=16){
    matrix.fromArray(b.mat,j)
    ball.copy(src).applyMatrix4(matrix)
    ball.radius+=fieldMargin
    if(!clip.intersectsSphere(ball))continue
    if(j!==used*16){
      for(let n=0;n<16;n++)mesh.instanceMatrix.array[used*16+n]=b.mat[j+n]
      const i=j/16
      fx.setXYZW(used,b.fx[i*4],b.fx[i*4+1],b.fx[i*4+2],b.fx[i*4+3])
      tint.setXYZ(used,b.col[i*3],b.col[i*3+1],b.col[i*3+2])
    }
    used++
  }
  if(used===mesh.count)return
  mesh.count=used
  if(used)mesh.instanceMatrix.needsUpdate=fx.needsUpdate=tint.needsUpdate=true
}

function restore(b:Batch){
  const m=b.mesh!
  if(m.count*16===b.mat.length)return
  m.count=b.mat.length/16
  const {fx,tint}=m.geometry.attributes
  m.instanceMatrix.array.set(b.mat)
  fx.array.set(b.fx)
  tint.array.set(b.col)
  m.instanceMatrix.needsUpdate=fx.needsUpdate=tint.needsUpdate=true
}

export function drawFields(r:WebGLRenderer,scene:Scene,camera:Camera,mobile:Kit[]){
  if(!mobile.some(k=>k.root.visible&&k.swaying.length))return r.render(scene,camera)
  clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  try{
    for(const k of mobile)if(k.root.visible)for(const b of k.swaying)select(b)
    r.render(scene,camera)
  }finally{
    for(const k of mobile)for(const b of k.swaying)restore(b)
  }
}
