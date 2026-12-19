// Small worn inventory marks for the fictional dockyard, projected onto the
// finished exterior. The marks share the existing material and draw calls.
const glyphs=[
 [[0,0,0,7],[0,7,4,7],[4,7,4,0],[4,0,0,0]],
 [[1,5,3,7],[3,7,3,0],[1,0,4,0]],
 [[0,7,4,7],[4,7,4,4],[4,4,0,3],[0,3,0,0],[0,0,4,0]],
 [[0,0,4,0],[4,0,4,7],[4,7,0,7],[1,3.5,4,3.5]],
 [[0,7,0,3],[0,3,4,3],[3,7,3,0]],
 [[0,0,4,0],[4,0,4,3.5],[4,3.5,0,3.5],[0,3.5,0,7],[0,7,4,7]],
 [[0,0,0,7],[0,7,4,7],[0,3.5,4,3.5],[4,3.5,4,0],[4,0,0,0]],
 [[0,7,4,7],[4,7,1,0]],
 [[0,0,0,7],[0,7,4,7],[4,7,4,0],[4,0,0,0],[0,3.5,4,3.5]],
 [[0,3.5,0,7],[0,7,4,7],[4,7,4,0],[4,0,0,0],[0,3.5,4,3.5]]
]
const placements=[
 [-123,-6,1.11],[-142,34,1.15],[179,-31,1.52],[-114,4,.87],null,
 [-113,46,1.12],[-122,26,1.07],[-212,13,1.21],[-146,1,.94],[-154,36,1.07]
]
export function mark(g,id){
 const [z,y,s]=placements[id],glyphIndex=[41,28,37,53,0,18,22,78,35,91][id]
 const strokes=[[-16,1,-11,6],[-11,6,-6,1],[-14,0,-11,3],[-11,3,-8,0],[-3,0,-3,7]]
 for(let i=0;i<2;i++)for(const [a,b,c,d]of glyphs[+String(glyphIndex)[i]]){
  strokes.push([a+7*i+1,b,c+7*i+1,d])
 }
 const patch=[]
 for(const {j,v,idx} of g.parts.values())if(j==='body'){
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i]*11,b=idx[i+1]*11,c=idx[i+2]*11
   if(Math.min(v[a],v[b],v[c])>0)continue
   if(Math.min(v[a+2],v[b+2],v[c+2])>z+19*s||Math.max(v[a+2],v[b+2],v[c+2])<z-19*s)continue
   if(Math.min(v[a+1],v[b+1],v[c+1])>y+6*s||Math.max(v[a+1],v[b+1],v[c+1])<y-6*s)continue
   const z0=v[a+2],y0=v[a+1],u=v[b+2]-z0,w=v[c+2]-z0,p=v[b+1]-y0,q=v[c+1]-y0,D=u*q-w*p
   if(Math.abs(D)>.00001)patch.push((Z,Y)=>{
    const U=((Z-z0)*q-(Y-y0)*w)/D,V=((Y-y0)*u-(Z-z0)*p)/D
    return U<0||V<0||U+V>1?0:v[a]+U*(v[b]-v[a])+V*(v[c]-v[a])
   })
  }
 }
 const pts=[],tris=[],levels=[]
 for(const [a,b,c,d]of strokes){
  const length=Math.hypot(c-a,d-b)
  const dx=(c-a)/length,dy=(d-b)/length,n=Math.ceil(length/1.75)
  for(let i=0;i<n;i++){
   const quad=[]
   for(const [k,t] of [[0,-1],[1,-1],[1,1],[0,1]]){
    const along=(i+k)/n*length+(k-.5)*.23
    const Z=z+s*(a+along*dx-.46*t*dy),Y=y+s*(b-3.5+along*dy+.46*t*dx)
    let x=0
    for(const test of patch)x=Math.min(x,test(Z,Y))
    quad.push([x-.34,Y,Z])
   }
   const extents=quad.map(p=>p[0])
   if(Math.max(...extents)>-1||Math.max(...extents)-Math.min(...extents)>1.65)continue
   const h=pts.length
   pts.push(...quad);tris.push([h,h+1,h+2],[h,h+2,h+3])
   for(const [x,Y,Z]of quad)levels.push(.88+.15*Math.sin(.88*Y+2*Z)+.126*Math.sin(19*Z+x))
  }
 }
 if(pts.length){
  g.joint('body').use('edge',id===9?0x383534:id===2?0xc9b791:0x9f9d92,null,.002)
  g.poly(pts,tris,pts.map(()=>[-1,0,0]),levels)
 }
}
