import { Matrix4, Vector3, type Camera, type Frustum, type PerspectiveCamera } from 'three'

// A shop has solid sides, a back, a raised floor and a ceiling. All
// outdoor views of its merchandise must cross the open front. Use the
// entire facade (including posts) so even a narrow gap admits the shop.
export class ShopOpening {
  readonly inverse:Matrix4
  readonly corners:Vector3[]
  private eye=new Vector3()
  visible=true

  constructor(frame:Matrix4,readonly x:number,readonly z:number,readonly height:number){
    this.inverse=frame.clone().invert()
    this.corners=[new Vector3(-x,0,z),new Vector3(x,0,z),
      new Vector3(x,height,z),new Vector3(-x,height,z)].map(p=>p.applyMatrix4(frame))
  }

  check(camera:Camera,f:Frustum){
    const c=camera as PerspectiveCamera
    if(!c.isPerspectiveCamera)return true
    this.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.inverse)
    const p=camera.projectionMatrix.elements
    // Stay conservative if the near plane can clip a wall. Allow
    // off-axis projections and the complete diagonal of the near plane.
    const range=.16+c.near*Math.hypot(1,(1+Math.abs(p[8]))/p[0],(1+Math.abs(p[9]))/p[5])
    const eye=this.eye
    if(Math.abs(eye.x)<=this.x+range && Math.abs(eye.z)<=this.z+range &&
       eye.y>=-range && eye.y<=this.height+range)return true
    if(eye.z<this.z-.01)return false
    for(const plane of f.planes){
      if(this.corners.every(v=>plane.distanceToPoint(v)<-.015))return false
    }
    return true
  }
}
