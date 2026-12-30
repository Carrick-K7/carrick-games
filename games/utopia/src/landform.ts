import { PlaneGeometry } from 'three'
import { custom, horizonCanopies, mapCanopies } from './kit.ts'
import { terrain } from './terrainLOD.ts'

export type Ground = (x:number,z:number)=>number

// The same diagonal as Three's PlaneGeometry. A bilinear interpolation
// would float above the concave half of a quad and bury the other half.
export function triangularHeight(grid:PlaneGeometry,x:number,z:number):Ground{
  const {width,height,widthSegments:n,heightSegments:m}=grid.parameters
  const p=grid.attributes.position
  return (a,b)=>{
    const u=Math.max(0,Math.min(n,((a-x)/width+.5)*n))
    const v=Math.max(0,Math.min(m,((b-z)/height+.5)*m))
    const i=Math.min(n-1,Math.floor(u)),j=Math.min(m-1,Math.floor(v))
    const k=(n+1)*j+i,s=u-i,t=v-j
    const right=p.getY(k+1),below=p.getY(k+n+1)
    return s+t<=1?p.getY(k)*(1-s-t)+right*s+below*t
      :p.getY(k+n+2)*(s+t-1)+right*(1-t)+below*(1-s)
  }
}

export function reliefGrid(x:number,z:number,w:number,d:number,n:number,m:number,y:Ground){
  // Erosion grooves run across the narrow axis of each headland.
  // Give their cross sections more samples without stretching the grid.
  const rx=w<d*.65?5:w>d*1.8?3:2,rz=d<w*.65?5:d>w*1.8?3:2
  const detail=new PlaneGeometry(w,d,rx*n,rz*m).rotateX(-Math.PI/2)
  const p=detail.attributes.position
  // The tessellation stops at a level cut below the water. Carry the
  // measured datum and half-extents to all three LODs. The flat skirt
  // closes this patch but must not replace the bay floor in refraction.
  let cut=Infinity
  for(let i=0;i<p.count;i++){
    p.setY(i,y(x+p.getX(i),z+p.getZ(i)))
    cut=Math.min(cut,p.getY(i))
  }
  detail.computeVertexNormals()
  const mid=new PlaneGeometry(w,d,n,m).rotateX(-Math.PI/2)
  const rows=mid.attributes.position,normals=mid.attributes.normal,field=detail.attributes.normal
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const a=j*(n+1)+i,b=rz*j*(rx*n+1)+rx*i
    rows.setY(a,p.getY(b))
    // Coincident vertices share the fine slope. A change of view
    // therefore never flips the rock/soil blend at a ridge.
    normals.setXYZ(a,field.getX(b),field.getY(b),field.getZ(b))
  }
  const id=custom(detail),coarse=terrain(mid)
  horizonCanopies.set(id,coarse)
  mapCanopies.set(id,mapCanopies.get(coarse)!)
  return {id,rock:[17,cut,w/2,d/2],ground:triangularHeight(detail,x,z),detail,mid}
}
