import * as T from 'three'
import type { Display } from './renderer.ts'
import { bedGap as gap, seaLevel } from './bathymetry.ts'
import { bedLayer } from './kit.ts'
import { smooth } from './math.ts'

// An oblique orthographic chart of submerged geometry. Camera Z measures
// vertical depth. Shearing XY along the central refracted ray preserves
// the silhouettes of piles at grazing angles. Neither texture is attached
// to the framebuffer sampled by the ocean.
export const span=72
const extent=13.065,near=.01
export function bedCamera(){
  const c=new T.OrthographicCamera(-span/2,span/2,span/2,-span/2,near,near+extent)
  c.up.set(0,0,-1)
  c.layers.set(bedLayer)
  return c
}
export function bedView(eye:T.PerspectiveCamera,c:T.OrthographicCamera,field:T.Vector4,params:T.Vector4,resolution:number){
  const dir=eye.getWorldDirection(new T.Vector3()),p=eye.position
  const rx=.751*dir.x,rz=.751*dir.z
  const dy=Math.sqrt(1-rx*rx-rz*rz)
  const sx=rx/dy,sz=rz/dy
  // Keep the bed's sample lattice anchored in the world. Translating a
  // whole city unit is a fractional number of texels on a 72-unit chart.
  const pitch=span/resolution
  const x=Math.round((p.x+dir.x*11)/pitch)*pitch,z=Math.round((p.z+dir.z*11)/pitch)*pitch
  field.set(x,z,sx,sz)
  params.set(1/span,gap,extent,1-smooth((p.y-17)/26))
  c.position.set(x-sx*(near+gap),seaLevel+near+gap,z-sz*(near+gap))
  c.lookAt(c.position.x,seaLevel-1,c.position.z)
  c.projectionMatrix.elements[8]=sx*2/span
  c.projectionMatrix.elements[9]=-sz*2/span
  c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
  c.updateMatrixWorld()
}
export class Refraction {
  target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
  camera=bedCamera()
  // Borrow the uploaded world-space meshes. Their parent, material and
  // render order remain under the original kit's control.
  private readonly pass=new T.Scene()
  constructor(){this.pass.matrixWorldAutoUpdate=false}
  field=new T.Vector4()
  params=new T.Vector4()
  resize(level:number,maximum:number){
    const size=Math.min(maximum,[1,1024,2048][level])
    this.target.setSize(size,size)
  }
  render(d:Display,hidden:boolean){
    if(hidden||!d.level||d.cam.position.y>=43||d.cam.position.y<seaLevel-.12){
      this.params.w=0
      return
    }
    bedView(d.cam,this.camera,this.field,this.params,this.target.width)
    const capture=d.u.capture
    capture.value=-1
    try{
      const meshes=this.pass.children
      for(const k of d.staticKits)if(k.root.visible && k.bedBuckets.length){
        k.clip(this.camera,bedLayer)
        for(const b of k.bedBuckets){
          const m=b.mesh!
          if(m.visible && m.layers.isEnabled(bedLayer))meshes.push(m)
        }
      }
      for(const k of d.mobile)if(k.root.visible)
        for(const b of k.bedBuckets)if(b.mesh!.visible)meshes.push(b.mesh!)
      d.r.setRenderTarget(this.target)
      d.r.render(this.pass,this.camera)
    }finally{
      this.pass.children.length=0
      capture.value=0
    }
  }
}
