import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {Raster} from '../dist/raster.js?v=2.22.43'

// Render the same surface by baking its transform into the mesh, and
// by changing the display node. Test uniform and asymmetric mount sizes.
const output=new Raster(createCanvas(1,1),null)
output.setSize(288,288)
const camera=new T.PerspectiveCamera(60,1,.01,10)
camera.position.z=2
const colour=new T.MeshStandardMaterial({color:0x828a8d,metalness:.54,roughness:.64,vertexColors:true})
colour.name='blued'
const geometry=new T.SphereGeometry(.61,32,21)
geometry.userData.forge=true
geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*3).fill(.23),3))
function draw(matrix,scale){
 const scene=new T.Scene()
 const shape=geometry.clone().applyMatrix4(matrix)
 const mesh=new T.Mesh(shape,colour)
 mesh.rotation.set(.19,.27,.08)
 mesh.scale.copy(scale)
 scene.add(mesh)
 output.buf.fill(0)
 output.clearDepth()
 output.render(scene,camera)
 return output.buf.slice()
}
let peak=0,samples=0,edge=0
for(const [x,y,z] of [[.42,.42,.42],[1.33,1.33,1.33],[.58,1,.77],[1.23,.67,1.33],[.86,1.16,.75]]){
 const scaled=draw(new T.Matrix4(),new T.Vector3(x,y,z))
 const baked=draw(new T.Matrix4().makeScale(x,y,z),new T.Vector3(1,1,1))
 for(let i=0;i<baked.length;i++){
  if(Boolean(baked[i])!==Boolean(scaled[i]))edge++
  if(!baked[i]||!scaled[i])continue
  for(const shift of [0,8,16]){
   const a=(baked[i]>>>shift)&255,b=(scaled[i]>>>shift)&255
   peak=Math.max(peak,Math.abs(a-b))
  }
  samples++
 }
}
assert(samples>60000&&edge<8,'coverage '+samples+' '+edge)
assert(peak<=1,'brightness depends on display scale '+peak)
console.log(samples,'scaled surface samples, largest channel difference',peak)
