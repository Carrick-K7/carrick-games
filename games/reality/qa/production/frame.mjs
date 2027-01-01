// From Reality's non-indexed x,y,z,u,v,r,g,b in sRGB to a metre-space
// glTF stream. Compute normals on the final *float32* positions. Retain
// every hard edge, per-corner tint and mirrored UV island.
export const layout=Object.freeze({POSITION:0,TEXCOORD_0:3,COLOR_0:5,NORMAL:8,TANGENT:11})
export const stride=15
const linear=c=>c<=.04045?Math.max(0,c)/12.92:Math.pow((Math.min(1,c)+.055)/1.055,2.4)
const {abs,hypot,fround}=Math
export function frame(batch,origin=[0,0,0]){
 if(batch.length%24||origin.length!==3||!origin.every(Number.isFinite))throw Error('Malformed mesh batch')
 const result=new Float32Array(batch.length/8*stride)
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
 let count=0,skipped=0,constant=0,mirrored=0
 for(let first=0;first<batch.length;first+=24){
  for(let i=first;i<first+24;i++)if(!Number.isFinite(batch[i]))throw Error('Non-finite vertex')
  const d=count*stride
  for(let i=0;i<3;i++){
   const b=first+i*8,k=d+i*stride
   for(let j=0;j<3;j++){
    result[k+j]=fround(batch[b+j]-origin[j])
    result[k+5+j]=linear(batch[b+5+j])
   }
   result[k+3]=batch[b+3]
   result[k+4]=batch[b+4]
  }
  const a=d+stride,b=a+stride
  const x=result[a]-result[d],y=result[a+1]-result[d+1],z=result[a+2]-result[d+2]
  const X=result[b]-result[d],Y=result[b+1]-result[d+1],Z=result[b+2]-result[d+2]
  let nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X
  const area=hypot(nx,ny,nz)
  // patch(a,b,c,c) is the engine's three-point texture patch.
  if(area===0){skipped++;continue}
  if(!Number.isFinite(area))throw Error('Float32 mesh overflow')
  nx/=area;ny/=area;nz/=area
  const u=result[a+3]-result[d+3],v=result[a+4]-result[d+4]
  const U=result[b+3]-result[d+3],V=result[b+4]-result[d+4]
  const determinant=u*V-U*v,hand=determinant<0?-1:1
  let tx=hand*(x*V-X*v),ty=hand*(y*V-Y*v),tz=hand*(z*V-Z*v)
  // No normal map can be evaluated on a collapsed UV. Use the longer
  // real edge to give downstream tooling an orthogonal finite basis.
  if(determinant===0){
   constant++
   if(x*x+y*y+z*z>X*X+Y*Y+Z*Z){tx=x;ty=y;tz=z}else{tx=X;ty=Y;tz=Z}
  }else if(hand<0)mirrored++
  const projection=nx*tx+ny*ty+nz*tz
  tx-=nx*projection;ty-=ny*projection;tz-=nz*projection
  const length=hypot(tx,ty,tz)
  if(!(length>0&&Number.isFinite(length)))throw Error('Invalid UV frame')
  tx/=length;ty/=length;tz/=length
  for(let i=0;i<3;i++){
   const k=d+i*stride
   for(let j=0;j<3;j++){
    min[j]=Math.min(result[k+j],min[j])
    max[j]=Math.max(result[k+j],max[j])
   }
   result[k+8]=nx;result[k+9]=ny;result[k+10]=nz
   result[k+11]=tx;result[k+12]=ty;result[k+13]=tz;result[k+14]=hand
  }
  count+=3
 }
 return {buffer:result.subarray(0,count*stride),count,min,max,skipped,constant,mirrored}
}

// Explicit reconstruction hints. The original baked colour at a corner
// cannot resolve body paint, dark trim and metal within a mixed batch.
export function finish(id,{flags=0},part,mats,facades){
 if(flags&2)return ['instrument',0,.54,true]
 if(flags&4)return ['transparent',0,.16]
 if(flags&8||facades.slice(0,5).includes(id))return ['cladding',.12,.27]
 if(id===mats.road)return ['asphalt',0,.91]
 if(id===mats.pave)return ['pavement',0,.79]
 if(id===mats.fins)return ['fins',.54,.39]
 if([mats.leaves,mats.turf,mats.lawn,mats.flowers].includes(id))return ['vegetation',0,.86]
 if(part==='caliper')return ['brake',.59,.37]
 if(part==='wheel')return id===0?['wheel-trim',.42,.36]:['wheel-atlas',.08,.69]
 if(part==='interior')return ['interior',.04,.61]
 if(part==='body')return ['body-atlas',.19,.31]
 return ['surface',0,.78]
}
