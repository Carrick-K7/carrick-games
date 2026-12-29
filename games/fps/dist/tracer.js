import * as T from './vendor/three.core.js'

// Cross sections follow a short hot leading tip and a long cooling wake.
// Keep one instanced draw for both tracers and blast fragments.
export function tracerPool(){
 const profile=[
  [-.5,0,0x301306],[-.402,.21,0x863106],[-.145,.44,0xff7e2b],
  [.22,.73,0xffbe54],[.383,1,0xffefbe],[.461,.8,0xffd579],[.5,0,0xac460e]
 ]
 const p=[],uv=[],idx=[],colors=[],c=new T.Color(),n=8
 for(let j=0;j<profile.length;j++){
  const [z,r,tint]=profile[j];c.setHex(tint)
  for(let i=0;i<n;i++){
   const a=i*Math.PI*2/n
   p.push(r*Math.cos(a),r*Math.sin(a),z);colors.push(c.r,c.g,c.b)
   uv.push(i/n,z+.5)
   if(!j)continue
   const k=(j-1)*n+i,m=(j-1)*n+(i+1)%n
   if(profile[j-1][1])idx.push(k,m,k+n)
   if(r)idx.push(m,m+n,k+n)
  }
 }
 const g=new T.BufferGeometry()
 for(const [name,data,w] of [['position',p,3],['uv',uv,2],['color',colors,3]])
  g.setAttribute(name,new T.Float32BufferAttribute(data,w))
 g.setIndex(idx);g.computeVertexNormals()
 const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.85,
  depthWrite:false,blending:T.AdditiveBlending})
 const pool=new T.InstancedMesh(g,mat,96)
 pool.frustumCulled=false;pool.count=0
 return pool
}
const up=new T.Vector3(0,0,1),axis=new T.Vector3(),point=new T.Vector3()
const scale=new T.Vector3(),rotation=new T.Quaternion(),matrix=new T.Matrix4()
export function streak(pool,o,t){
 const length=o.length
 const u=(t-o.t)/(o.fragment?.39:Math.max(.085,length/214))
 if(u>=1||length<.001)return false
 if(u<0||pool.count>=96)return true
 const factor=Math.min(1,u*29,(1-u)*7)
 if(factor<.009)return true
 const lead=u*length
 const span=Math.min(lead,o.fragment?.39:Math.min(3,length*.25))
 const width=(o.fragment?.014:.013)*Math.sqrt(factor)
 point.copy(o.p).addScaledVector(o.dir,lead)
 axis.copy(o.dir).multiplyScalar(span)
 if(o.fragment){
  point.y-=u*u*1.9
  axis.y-=1.9*(u*u-(u-span/length)**2)
 }
 point.addScaledVector(axis,-.5)
 const extent=axis.length()
 if(extent<.00001)return true
 rotation.setFromUnitVectors(up,axis.normalize())
 matrix.compose(point,rotation,scale.set(width,width,extent))
 pool.setMatrixAt(pool.count++,matrix)
 return true
}
