import * as T from './vendor/three.core.js'

// An empty cosmetic prop. Z follows the other staged cases in the rig.
// Each contour is shared by all four animation slots and all loadouts.
// The slightly warmer face of the head sits inside a dull extractor rim.
const contours=new Map()
const shade=new T.Color()
export function spunCase(style='field'){
 if(contours.has(style))return contours.get(style)
 const small=style==='short',far=style==='field',count=far?18:36
 const neck=small?5.08:4.34
 const profile=[
  [0,-9,0x271a11],[neck-.71,-11,0x392316],[neck-.54,-19.42,0x573a23],
  [neck-.52,-19.88,0x825b37],[neck-.407,-20.03,0xc2965e],
  [neck-.15,-20.04,0xe6c791],[neck,-19.83,0xd0a46f],
  [neck,small?-4:-15.67,0x98673a],
  [small?5.174:4.49,small?0:-15.23,0xb18352],
  [small?5.248:5.364,small?4.6:-12.63,0xc99b5a],
  [small?5.34:5.493,small?9.6:-11.76,0xd6ac71],
  [5.628,14.61,0xcb9f5e],[5.59,15.12,0xe5bb76],
  [4.97,15.81,0x865533],[4.937,16.847,0x75502f],
  [5.82,17.34,0xb88e50],[5.928,17.56,0xddba82],
  [5.928,19.626,0xbd8a4c],[5.624,19.98,0xe2b573],
  [3.216,20,0xb07b48],[2.761,19.934,0x8d6138],
  [2.59,19.681,0x503322],[2.44,19.692,0x503f33],
  [2.279,19.96,0xc6ab85],[.84,19.99,0xc9ae89],
  [.539,19.714,0x997c58],[.287,19.505,0x55402b],[0,19.432,0x402d1c]
 ]
 if(far)for(const j of [26,25,24,22,19,16,14,10,8,5,3,1])profile.splice(j,1)
 const points=[],uv=[],indices=[],colors=[],normals=[]
 const angle=i=>i*Math.PI*2/count
 function slope(i,j){
  const dr=profile[j][0]-profile[i][0],dz=profile[j][1]-profile[i][1]
  const n=Math.hypot(dr,dz)
  return [dz/n,-dr/n]
 }
 for(let j=0;j<profile.length;j++){
  const [radius,z,color]=profile[j]
  const a=j?slope(j-1,j):[0,-1],b=j+1<profile.length?slope(j,j+1):[0,1]
  const x=b[0]+a[0],y=b[1]+a[1],h=Math.hypot(x,y)
  shade.setHex(color)
  for(let i=0;i<count;i++){
   const u=Math.cos(angle(i)),v=Math.sin(angle(i))
   points.push(radius*u*.001,radius*v*.001,z*.001);normals.push(x*u/h,x*v/h,y/h)
   const value=1+.029*Math.sin(angle(i)*3+j*.26)+.042*Math.sin(angle(i)*7-j*.051)
   colors.push(shade.r*value,shade.g*value,shade.b*value)
   // Planar coordinates for the head and the open end, no texture seam.
   uv.push(.5+u*radius/12,.5+v*radius/12)
   if(j){
    const k=(j-1)*count+i,n=(j-1)*count+(i+1)%count
    if(profile[j-1][0])indices.push(k,n,k+count)
    if(radius)indices.push(n,n+count,k+count)
   }
  }
 }
 const g=new T.BufferGeometry()
 for(const [name,data,n] of [['position',points,3],['normal',normals,3],['uv',uv,2],['color',colors,3]])
  g.setAttribute(name,new T.Float32BufferAttribute(data,n))
 g.setIndex(indices)
 g.userData.forge=true
 g.userData.chunks=new Float32Array([0,0,0,.022,0,points.length/3,0,indices.length])
 g.computeBoundingSphere()
 contours.set(style,g)
 return g
}

export function spentFinish(){
 return new T.MeshStandardMaterial({name:'brass',vertexColors:true,metalness:.68,roughness:.338})
}
