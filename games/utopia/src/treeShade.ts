// Gather static foliage when the local light cache moves. Crops keep
// their live per-instance growth parameters. Both follow the visible wind.
import * as T from 'three'
import { shapes, distantCanopies, horizonCanopies, mapCanopies, type Kit } from './kit.ts'
import { plantMotion } from './plantMotion.ts'

const depthVertex=(field:boolean)=>`
uniform float time;
${field?'attribute vec4 fx;':'uniform vec4 species;'}
uniform vec3 observer;
${plantMotion}
void main(){
 vec4 p=instanceMatrix*vec4(position,1.);
 movePlant(p,${field?'fx':'species'},observer);
 gl_Position=projectionMatrix*viewMatrix*p;
}`
export const boughVert=depthVertex(false)
export const fieldVert=depthVertex(true)
export const boughFrag = 'void main(){gl_FragColor=vec4(0.);}'

type Caster = {
  matrix: number[]
  mesh?: T.InstancedMesh
  shader: T.ShaderMaterial
}

export class TreeShade {
  readonly root = new T.Group()
  private readonly batches = new Map<string,Caster>()
  private readonly hidden: T.InstancedMesh[] = []
  private readonly world = new T.Matrix4()
  private readonly sphere = new T.Sphere()
  private readonly frustum = new T.Frustum()
  private readonly time = {value:0}
  private readonly eye = {value:new T.Vector3()}

  // Only the camera collecting the moving half of the atlas sees the group.
  update(viewer:T.Vector3, now:number) {
    this.time.value=now
    this.eye.value.copy(viewer)
  }

  gather(kits:Kit[],projection:T.Matrix4) {
    for(const b of this.batches.values())b.matrix.length=0
    this.frustum.setFromProjectionMatrix(projection)
    for(const k of kits){
      if(!k.root.visible)continue
      for(const b of k.swaying){
        const m=b.mesh!
        if(!m.visible || !m.layers.isEnabled(4))continue
        // Omit these exact instances from the cached half. Restore their
        // layer before returning, even when the renderer encounters an error.
        this.hidden.push(m)
        m.layers.disable(4)
        const kind=(m.geometry===b.full?b.kind:m.geometry===b.reduced?distantCanopies.get(b.kind):
          m.geometry===b.skyline?horizonCanopies.get(b.kind):mapCanopies.get(b.kind))!
        const shape=shapes[kind]
        if(!shape.boundingSphere)shape.computeBoundingSphere()
        let batch=this.batches.get(kind)
        for(let i=0;i<m.count;i++){
          m.getMatrixAt(i,this.world)
          const s=this.sphere.copy(shape.boundingSphere!).applyMatrix4(this.world)
          s.radius+=.14
          if(!this.frustum.intersectsSphere(s))continue
          if(!batch){
            const shader=new T.ShaderMaterial({
              uniforms:{time:this.time,observer:this.eye,species:{value:new T.Vector4().fromArray(b.fx)}},
              vertexShader:boughVert, fragmentShader:boughFrag, colorWrite:false,
            })
            shader.allowOverride=false
            batch={matrix:[],shader}
            this.batches.set(kind,batch)
          }
          this.world.toArray(batch.matrix,batch.matrix.length)
        }
      }
    }
    for(const [kind,b] of this.batches){
      const count=b.matrix.length/16
      if(count && (!b.mesh || count>b.mesh.instanceMatrix.count)){
        if(b.mesh){
          this.root.remove(b.mesh)
          b.mesh.dispose()
        }
        const capacity=T.MathUtils.ceilPowerOfTwo(count)
        b.mesh=new T.InstancedMesh(shapes[kind],b.shader,capacity)
        b.mesh.frustumCulled=false
        this.root.add(b.mesh)
      }
      const m=b.mesh!
      m.count=count
      m.visible=count>0
      if(count){
        m.instanceMatrix.array.set(b.matrix)
        m.instanceMatrix.needsUpdate=true
      }
    }
  }

  // These meshes are rebuilt every frame. Keep the Kit's live instance
  // attributes so different growth phases in the same draw move separately.
  private readonly changed=new Map<T.InstancedMesh,T.InstancedMesh['material']>()
  private readonly field=new T.ShaderMaterial({
    vertexShader:fieldVert, fragmentShader:boughFrag, colorWrite:false, side:T.DoubleSide,
    uniforms:{time:this.time,observer:this.eye},
  })
  constructor() { this.field.allowOverride=false }

  castFields(kits:Kit[]){
    for(const kit of kits){
      if(!kit.root.visible)continue
      for(const b of kit.swaying){
        const mesh=b.mesh!
        if(!mesh.visible || !mesh.layers.isEnabled(0))continue
        this.changed.set(mesh,mesh.material)
        mesh.material=this.field
      }
    }
  }

  restore() {
    if(this.changed.size){
      for(const [mesh,material] of this.changed)mesh.material=material
      this.changed.clear()
    }
    for(const m of this.hidden)m.layers.enable(4)
    this.hidden.length=0
  }
}
