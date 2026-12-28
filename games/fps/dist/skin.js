// Shared linear blend skinning for WebGL, the CPU renderer and the model exporter.
import * as T from './vendor/three.core.js'
import {bind,boneNames,hierarchy} from './motion.js?v=2.22.12'
const V=(...a)=>new T.Vector3(...a),M=()=>new T.Matrix4(),ids=Object.fromEntries(boneNames.map((k,i)=>[k,i]))
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const templates=new WeakMap()
const p=V(),axis=V(),temp=V()
function along(a,b){
 axis.subVectors(b,a)
 return temp.subVectors(p,a).dot(axis)/axis.lengthSq()
}
function weight(part,mat){
 const y=p.y
 const side=part.includes('-1')?-1:1
 const blend=(a,b,t)=>t<.001?[a,1]:t>.999?[b,1]:[a,1-t,b,t]
 if(part.startsWith('upper')){
  const s=side,A=bind[part],B=bind['elbow'+s],C=bind['hand'+s]
  const x=along(A,B),z=along(B,C),r=p.distanceTo(A)
  if(mat!=='cloth')return [part,1]
  if(r<.128||x<.32&&z<.14)return blend('chest',part,smooth(-.22,.25,x)*.72+.28)
  if(z>.68&&p.distanceTo(C)<.16)return blend('elbow'+s,'hand'+s,smooth(.68,1,z))
  const h=axis.subVectors(B,A).normalize().add(temp.subVectors(C,B).normalize()).normalize()
  const u=temp.subVectors(p,B).dot(h)
  return blend(part,'elbow'+s,smooth(-.096,.087,u))
 }
 if(part.startsWith('elbow'))return blend(part,'hand'+side,smooth(.74,1,along(bind[part],bind['hand'+side])))
 if(part.startsWith('thigh')||part.startsWith('shin')){
  if(y>.72)return blend('thigh'+side,'pelvis',smooth(.873,1.008,y))
  if(y<.307)return blend('foot'+side,'shin'+side,smooth(.142,.249,y))
  return blend('shin'+side,'thigh'+side,smooth(.415,.641,y))
 }
 if(part.startsWith('foot'))return blend(part,'shin'+side,smooth(.155,.243,y))
 if(part==='chest'&&mat==='uniform'){
  if(y>1.434&&Math.abs(p.x)<.128)return blend('chest','neck',smooth(1.46,1.585,y)*.73)
  if(y<1.111)return blend('pelvis','spine',smooth(.98,1.11,y))
  return blend('spine','chest',smooth(1.11,1.32,y))
 }
 if(part==='pelvis'&&p.y<.956&&Math.abs(p.x)>.047&&mat==='uniform'){
  const t=smooth(.955,.812,p.y)*smooth(.044,.1,Math.abs(p.x))
  return blend(part,'thigh'+Math.sign(p.x),t*.74)
 }
 if(part==='head'&&mat==='uniform'&&y<1.59)return blend('neck','head',smooth(1.485,1.58,y))
 if(part.startsWith('strap'))return blend('pack',part,smooth(1.209,1.07,y))
 return [part,1]
}
export function weighted(records){
 if(templates.has(records))return templates.get(records)
 const byMat=new Map()
 for(const r of records){
  if(!byMat.has(r.material))byMat.set(r.material,[])
  byMat.get(r.material).push(r)
 }
 const groups=[]
 for(const [material,list] of byMat){
  const g=new T.BufferGeometry(),steps=[]
  let count=0,length=0
  for(const a of list){count+=a.g.attributes.position.count;length+=a.g.index.count}
  const index=new Uint32Array(length),bones=new Uint16Array(count*4),weights=new Float32Array(count*4)
  if(list[0].g.attributes.uv1)g.setAttribute('uv1',new T.BufferAttribute(new Float32Array(count*2),2))
  for(const [key,size] of [['position',3],['normal',3],['color',3],['uv',2]])g.setAttribute(key,new T.BufferAttribute(new Float32Array(count*size),size))
  let start=0,cursor=0;
  for(const {g:src,part} of list){
   const n=src.attributes.position.count
   for(const key of Object.keys(src.attributes)){
    const attr=src.attributes[key];g.attributes[key].array.set(attr.array,start*attr.itemSize)
   }
   const ch=src.userData.chunks
   for(let i=0;i<ch.length;i+=8)steps.push(ch[i],ch[i+1],ch[i+2],ch[i+3]+.085,ch[i+4]+start,ch[i+5],ch[i+6]+cursor,ch[i+7])
   for(let j=0;j<src.index.count;j++)index[cursor++]=src.index.array[j]+start
   const pp=src.attributes.position.array
   for(let j=0;j<n;j++){
    p.fromArray(pp,j*3);const w=weight(part,material)
    for(let i=0;i<w.length;i+=2){
     const k=ids[w[i]]
     if(k===undefined)throw new Error('Missing joint '+w[i])
     bones[(start+j)*4+i/2]=k;weights[(start+j)*4+i/2]=w[i+1]
    }
   }
   start+=n
  }
  g.setIndex(new T.BufferAttribute(index,1));g.setAttribute('skinIndex',new T.BufferAttribute(bones,4));g.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
  g.userData.chunks=new Float32Array(steps);g.userData.forge=true
  groups.push({material,g})
 }
 templates.set(records,groups);return groups
}
function dynamicCopy(source){
 const out=new T.BufferGeometry()
 for(const [k,attr] of Object.entries(source.attributes))out.setAttribute(k,k==='position'||k==='normal'?attr.clone():attr)
 out.setIndex(source.index);out.userData.chunks=source.userData.chunks.slice();out.userData.forge=true
 return out
}
// Transform a weighted vertex and its normal in one pass. Geometry, UVs and colors are reused.
function deform(src,dst,mat){
 const at=src.attributes,si=at.skinIndex.array,sw=at.skinWeight.array,x=at.position.array,n=at.normal.array
 const y=dst.attributes.position.array,t=dst.attributes.normal.array
 for(let i=0,k=0;i<x.length;i+=3,k+=4){
  const a=x[i],b=x[i+1],c=x[i+2],d=n[i],e=n[i+1],f=n[i+2],m=mat[si[k]]
  let X=m[0]*a+m[4]*b+m[8]*c+m[12],Y=m[1]*a+m[5]*b+m[9]*c+m[13],Z=m[2]*a+m[6]*b+m[10]*c+m[14]
  let U=m[0]*d+m[4]*e+m[8]*f,W=m[1]*d+m[5]*e+m[9]*f,V=m[2]*d+m[6]*e+m[10]*f
  const w=sw[k+1]
  if(w){
   const q=mat[si[k+1]]
   X+=w*(q[0]*a+q[4]*b+q[8]*c+q[12]-X);Y+=w*(q[1]*a+q[5]*b+q[9]*c+q[13]-Y);Z+=w*(q[2]*a+q[6]*b+q[10]*c+q[14]-Z)
   U+=w*(q[0]*d+q[4]*e+q[8]*f-U);W+=w*(q[1]*d+q[5]*e+q[9]*f-W);V+=w*(q[2]*d+q[6]*e+q[10]*f-V)
   const r=1/(Math.sqrt(U*U+W*W+V*V)||1);U*=r;W*=r;V*=r
  }
  y[i]=X;y[i+1]=Y;y[i+2]=Z;t[i]=U;t[i+1]=W;t[i+2]=V
 }
 const a=src.userData.chunks,b=dst.userData.chunks
 for(let i=0;i<a.length;i+=8){
  const m=mat[si[a[i+4]*4]],x=a[i],y=a[i+1],z=a[i+2]
  b[i]=m[0]*x+m[4]*y+m[8]*z+m[12];b[i+1]=m[1]*x+m[5]*y+m[9]*z+m[13];b[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
 }
}
export function mannequin(materials,key='recon2',software=true){
 const root=new T.Group(),groups=weighted(materials.assets[key]),identity=M()
 root.name='Recon'
 if(software){
  const models=groups.map(({material,g})=>{
   const copy=dynamicCopy(g),mesh=new T.Mesh(copy,materials[material])
   mesh.frustumCulled=false;mesh.name=material;root.add(mesh)
   return {original:g,copy}
  })
  const mat=[]
  root.updatePose=j=>{
   for(let i=0;i<boneNames.length;i++)mat[i]=j[boneNames[i]].elements
   for(const {original,copy} of models)deform(original,copy,mat)
  }
 }else{
  const lookup={},bones=[],inverses=[],parents=[],world=[],inverse=[]
  for(const [name,parent,p] of hierarchy){
   const joint=new T.Bone();joint.name=name;joint.matrixAutoUpdate=false
   lookup[name]=joint;parents.push(parent?ids[parent]:-1);world.push(M());inverse.push(M())
   const holder=parent?lookup[parent]:root
   holder.add(joint);bones.push(joint);inverses.push(M().makeTranslation(-p.x,-p.y,-p.z))
  }
  const skeleton=new T.Skeleton(bones,inverses)
  for(const {material,g} of groups){
   const mesh=new T.SkinnedMesh(g,materials[material]);mesh.name=material;mesh.bind(skeleton,identity);mesh.frustumCulled=false
   mesh.receiveShadow=mesh.castShadow=true;root.add(mesh)
  }
  root.updatePose=j=>{
   for(let i=0;i<bones.length;i++){
    const key=boneNames[i],v=bind[key],parent=parents[i],bone=bones[i]
    world[i].multiplyMatrices(j[key],pivot.makeTranslation(v.x,v.y,v.z))
    inverse[i].copy(world[i]).invert()
    if(parent===-1)bone.matrix.copy(world[i]);else bone.matrix.multiplyMatrices(inverse[parent],world[i])
    bone.matrixWorldNeedsUpdate=true
   }
  }
 }
 return root
}
const pivot=M()
