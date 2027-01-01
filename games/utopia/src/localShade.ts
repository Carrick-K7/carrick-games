// One depth atlas per display. The left tile is cached scenery, the right
// tile is a fresh pass over mobile instances. They share a snapped light
// projection, so moving a pedestrian never leaves an imprint on the road.
import { drawFields } from './fieldView.ts'
import * as T from 'three'
import type { Display } from './renderer.ts'
import { smooth } from './math.ts'
import { TreeShade } from './treeShade.ts'

export class LocalShade {
  atlas = new T.WebGLRenderTarget(2,1,{
    depthTexture: new T.DepthTexture(2,1,T.UnsignedIntType),
    minFilter:T.NearestFilter, magFilter:T.NearestFilter,
  })
  camera = new T.OrthographicCamera(-1,1,1,-1,.02,384)
  params = new T.Vector4()
  projection = new T.Matrix4()
  private center = new T.Vector3()
  private point = new T.Vector3()
  private look = new T.Vector3()
  private direction = new T.Vector3()
  private right = new T.Vector3()
  private vertical = new T.Vector3()
  private indoor = false
  private valid = false
  private enclosed = false
  private half = 0
  private resolution = 0
  staticPasses = 0
  private readonly trees = new TreeShade()

  resize(level:number, limit:number) {
    const size=Math.min([768,1280,2048][level],Math.floor(limit/2))
    if (size===this.resolution)return
    this.resolution=size
    this.atlas.setSize(size*2,size)
    this.atlas.depthTexture!.minFilter=this.atlas.depthTexture!.magFilter=T.NearestFilter
    this.valid=false
  }
  // A room sees the footprint beneath its lights. In the street the
  // projection shares the sun vector and blends into the city shadow.
  aim(eye:T.Camera, sun:T.Vector3, frame:T.Vector4, room:T.Vector4, windows:T.Vector4,
    day:number, refresh:boolean, enclosed:boolean, diving=false) {
    const inside=room.x>0, h=eye.position.y
    const strength=inside?1:smooth((22-h)/9)*smooth((day-.035)/.19)
    if(!this.resolution || (!diving&&h< -1) || strength<=0) {
      this.params.w=0
      this.valid=false
      return false
    }
    const half=inside?Math.hypot(room.x,room.y)+.27:diving?11:14
    const l=this.camera
    if(inside){
      // Start below the pendant shade so it cannot throw a black disk
      // through its own pool of light. A dwelling has two separate slabs.
      const top=windows.x===1?1.398+(h>2.04?1.84:0):windows.x===2?room.z-.84:room.z-.304
      this.point.set(frame.x,top,frame.y)
    }else{
      eye.getWorldDirection(this.look)
      this.point.copy(eye.position).addScaledVector(this.look,6.85)
    }
    const rebuild=!this.valid || refresh || this.enclosed!==enclosed || this.indoor!==inside ||
      this.half!==half || this.center.distanceToSquared(this.point)>(inside?1e-8:6.25)
    this.params.w=inside?-1:strength
    if(!rebuild)return false
    this.center.copy(this.point)
    this.indoor=inside
    this.enclosed=enclosed
    this.half=half
    const texel=2*half/this.resolution
    l.up.set(0,0,-1)
    if(inside){
      l.position.copy(this.center)
      l.lookAt(this.look.copy(this.center).setY(0))
      l.far=2.97
    }else{
      // An integer number of texels on the light-space axes keeps the
      // projected pattern fixed when the cache follows the observer.
      this.direction.copy(sun).normalize()
      if(diving){
        // Refraction towards the surface normal, also used by lagoonLight.
        const v=this.direction.multiplyScalar(.75019)
        v.y=Math.sqrt(1-v.x*v.x-v.z*v.z)
      }
      this.right.crossVectors(l.up,this.direction).normalize()
      this.vertical.crossVectors(this.direction,this.right)
      this.point.set(0,0,0)
      for(const axis of [this.right,this.vertical,this.direction])
        this.point.addScaledVector(axis,Math.round(this.center.dot(axis)/texel)*texel)
      l.position.copy(this.point).addScaledVector(this.direction,336)
      l.lookAt(this.point)
      l.far=384
    }
    l.left=l.bottom=-half
    l.right=l.top=half
    l.updateProjectionMatrix()
    l.updateMatrixWorld()
    this.projection.multiplyMatrices(l.projectionMatrix,l.matrixWorldInverse)
    this.params.set(1/this.resolution,texel,l.far-l.near,inside?-1:strength)
    this.valid=true
    return true
  }
  render(d: Display, refresh:boolean, enclosed:boolean, diving=false) {
    const { r, cam, scene, u }=d, l=this.camera
    const review=this.aim(cam,u.sun.value,u.roomFrame.value,u.roomExtent.value,u.roomWindow.value,u.day.value,refresh,enclosed,diving)
    if(!this.params.w)return
    const outdoors=this.params.w>0 && !enclosed && !diving
    const tile=(index:number)=>{
      const s=this.resolution
      this.atlas.viewport.set(index*s,0,s,s)
      this.atlas.scissor.copy(this.atlas.viewport)
      this.atlas.scissorTest=true
      r.setRenderTarget(this.atlas)
    }
    const sky=d.sky.visible, water=d.water.visible, weather=d.weather.visible
    d.sky.visible=d.water.visible=d.weather.visible=false
    const override=scene.overrideMaterial
    scene.overrideMaterial=d.shadowMat
    try{
      if(review){
        tile(0)
        if(enclosed)r.clear()
        else{
          l.layers.set(4)
          for(const k of d.staticKits)k.clip(l,4)
          if(outdoors)this.trees.gather(d.staticKits,this.projection)
          r.render(scene,l)
          this.trees.restore()
        }
        this.staticPasses++
      }
      // Moving fins and their shadows use the same rest-space wave.
      if(diving)scene.overrideMaterial=d.seaShade
      tile(1)
      l.layers.set(0)
      if(outdoors){
        this.trees.update(cam.position,u.time.value)
        this.trees.castFields(d.mobile)
        scene.add(this.trees.root)
      }
      drawFields(r,scene,l,d.mobile)
    }catch(error){
      this.valid=false
      throw error
    }finally{
      this.trees.restore()
      this.trees.root.removeFromParent()
      scene.overrideMaterial=override
      d.sky.visible=sky
      d.water.visible=water
      d.weather.visible=weather
    }
  }
}

export const localShadeShader = `
uniform highp sampler2D contactDepth;
uniform mat4 contactPV;
uniform vec4 contactParams;
float blocker(vec2 st){
 vec2 uv=vec2(.5*st.x,st.y);
 return min(texture2D(contactDepth,uv).r,texture2D(contactDepth,uv+vec2(.5,0.)).r);
}
// A slope correction follows the actual receiver plane through the
// kernel. Return direct-light visibility and a milder proximity term.
vec2 localVisibility(vec3 p,vec3 n,vec3 sunDir,float city){
 bool room=contactParams.w<0.;
 vec3 q=(contactPV*vec4(p,1.)).xyz*.5+.5;
 float edge=max(abs(q.x-.5),abs(q.y-.5));
 if(edge>.49||q.z<=0.||q.z>=1.)return vec2(city,1.);
 float cosine=room?n.y:dot(n,sunDir);
 if(cosine<=.035)return vec2(city,1.);
 float texel=contactParams.y;
 float radius=room?.019:texel*1.47;
 float span=contactParams.z;
 float bias=texel*(.839+.62*(1.-cosine));
 float gap=(q.z-blocker(q.xy))*span;
 if(room)radius+=min(.064,max(0.,gap)*.096);
 else radius+=min(.061,max(0.,gap)*.009);
 vec2 plane=(mat3(contactPV)*n).xy*(.5*texel/contactParams.x)/max(.219,cosine);
 float shade=0., close=0.;
 vec2 axis=vec2(.857,.515);
 for(int i=0;i<13;i++){
   vec2 v=axis*sqrt((float(i)+.32)/13.)*radius;
   float depth=blocker(q.xy+v*(contactParams.x/texel));
   float d=(q.z-depth)*span+dot(plane,v);
   float hit=smoothstep(bias,bias*1.98,d);
   shade+=hit;
   close+=hit*(1.-smoothstep(.012,room?.369:.296,d));
   axis=mat2(-.737,.6755,-.6755,-.737)*axis;
 }
 shade/=13.;close/=13.;
 float coverage=(1.-smoothstep(.321,.489,edge))*smoothstep(.036,.257,cosine);
 if(room){
   // Do not replace sunlight with an overhead occlusion estimate.
   return vec2(city,1.-coverage*(.137*shade+.266*close));
 }
 coverage*=contactParams.w;
 return vec2(mix(city,1.-shade,coverage),1.-.197*coverage*close);
}
`
