// Keep the Kit tiles, their LOD and clipping tests, but send matching
// crowns, palms and shrubs to the GPU together for each camera.
import * as T from 'three'

type Row = {kind:string, mesh?:T.InstancedMesh, full?:T.BufferGeometry}
type Draw = {
  mesh:T.InstancedMesh
  order:T.InstancedMesh[]
  next:number
  dirty:boolean
}
type View = {rows:Row[], groups:Map<string,Draw>, detail:number}

function makeDraw(src:T.InstancedMesh, capacity:number, layer:number):Draw {
  const geom=new T.BufferGeometry()
  for(const attribute of ['position','normal','uv'])
    geom.setAttribute(attribute,src.geometry.getAttribute(attribute).clone())
  geom.setIndex(src.geometry.index?.clone()??null)
  for(const [key,n] of [['tint',3],['fx',4]] as const)
    geom.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(n*capacity),n).setUsage(T.DynamicDrawUsage))
  const mesh=new T.InstancedMesh(geom,src.material,capacity)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.layers.set(layer)
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false
  return {mesh,order:[],next:0,dirty:false}
}

function submit(draw:Draw) {
  const {mesh,order,next}=draw
  if(!draw.dirty && next===order.length)return
  order.length=next
  draw.dirty=false
  mesh.count=0
  mesh.visible=next>0
  for(const tile of order){
    const offset=mesh.count
    mesh.instanceMatrix.array.set(tile.instanceMatrix.array.subarray(0,16*tile.count),16*offset)
    for(const key of ['tint','fx']){
      const src=tile.geometry.getAttribute(key)
      const size=src.itemSize
      mesh.geometry.getAttribute(key).array.set(src.array.subarray(0,size*tile.count),size*offset)
    }
    mesh.count+=tile.count
  }
  mesh.instanceMatrix.needsUpdate=true
  mesh.geometry.getAttribute('tint').needsUpdate=true
  mesh.geometry.getAttribute('fx').needsUpdate=true
}

export class HedgeBatch {
  private readonly views=new Map<number,View>()
  private detail=0
  private readonly capacity=new Map<string,number>()

  constructor(private root:T.Group, private rows:Row[]) {
    for(const row of this.rows)
      this.capacity.set(row.kind,(this.capacity.get(row.kind)??0)+row.mesh!.count)
  }

  invalidate() { this.detail++ }

  // Layer four belongs to the local light. It needs individual trees,
  // including their original world transforms and live wind attributes.
  project(layer:number, recull:boolean) {
    if(!this.rows.length || layer<1 || layer>3)return
    let view=this.views.get(layer)
    if(!view){
      view={rows:[],groups:new Map(),detail:-1}
      this.views.set(layer,view)
    }
    if(!recull && view.detail===this.detail)return
    view.detail=this.detail
    if(recull){
      view.rows.length=0
      for(const row of this.rows){
        const mask=row.mesh!.layers
        if(!mask.isEnabled(layer))continue
        view.rows.push(row)
        mask.disable(layer)
      }
    }
    for(const draw of view.groups.values())draw.next=0
    // Same camera, different detail. The mirror can select a simpler
    // silhouette without invalidating the clip matrix.
    for(const row of view.rows){
      const mesh=row.mesh!
      if(!mesh.visible)continue
      const id=mesh.geometry===row.full?row.kind:row.kind+'/'+mesh.geometry.name
      let draw=view.groups.get(id)
      if(!draw){
        draw=makeDraw(mesh,this.capacity.get(row.kind)!,layer)
        view.groups.set(id,draw)
        this.root.add(draw.mesh)
      }
      if(draw.order[draw.next]!==mesh){
        draw.dirty=true
        draw.order[draw.next]=mesh
      }
      draw.next++
    }
    for(const draw of view.groups.values())submit(draw)
  }

  dispose(){
    for(const view of this.views.values())
      for(const {mesh} of view.groups.values()){
        this.root.remove(mesh)
        mesh.geometry.dispose()
        mesh.dispose()
      }
    this.views.clear()
  }
}
