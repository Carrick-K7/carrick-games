import { BufferGeometry, Float32BufferAttribute } from 'three'
import { closeCastings, custom, distantCanopies, type Kit } from './kit.ts'
import type { Edge, Node } from './map.ts'

// The regular foot lane is clear between a streetlight's shoe and the
// nearest tree grille. The heads meet the same bearing plane as the shoes.
export const guide = { axis:3.89, half:.147, edge:3.204, base:.225, top:.232, width:.288 }
const end=guide.axis-guide.half-.005
const depth=end-guide.edge
const amber=0xd7a34a

function panel(fine:boolean) {
  // The top is a connected grid. Each cell runs from its square boundary
  // into a circular shoulder. Shared outside edges have identical endpoints.
  const xyz:number[]=[], uv:number[]=[], idx:number[]=[]
  const n=fine?16:8, nx=4, nz=7
  const w=guide.width/nx, d=depth/nz, radius=Math.min(w,d)*.313
  const heights=fine?[[1,0],[.883,.003],[.769,.0045],[.686,.0048]]:[[1,0],[.686,.0048]]
  const add=(x:number,y:number,z:number)=>{
    xyz.push(x,y,z)
    uv.push(x/guide.width+.5,z/depth+.5)
    return xyz.length/3-1
  }
  const base=.0022
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const x=(i+.5-nx/2)*w,z=(j+.5-nz/2)*d
    const start=xyz.length/3
    for(let r=0;r<=heights.length;r++){
      for(let t=0;t<n;t++){
        const a=2*Math.PI*t/n, u=Math.sin(a),v=Math.cos(a)
        const boundary=1/Math.max(Math.abs(u),Math.abs(v))
        if(r===0) add(x+w*.5*boundary*u,base,z+d*.5*boundary*v)
        else{
          const [m,h]=heights[r-1]
          add(x+radius*m*u,base+h,z+radius*m*v)
          const A=start+(r-1)*n+t,B=start+(r-1)*n+(t+1)%n
          idx.push(A,B,A+n,A+n,B,B+n)
        }
      }
    }
    const c=add(x,base+heights.at(-1)![1],z),first=c-n
    for(let t=0;t<n;t++)idx.push(first+t,first+(t+1)%n,c)
  }
  // Chamfer to the pavement along all four edges. No overlay over the
  // adjacent road marking or the lowered curb.
  const u=guide.width/2,v=depth/2, corners=[[-u,-v],[-u,v],[u,v],[u,-v]]
  for(let i=0;i<4;i++){
    const [x,z]=corners[i], [X,Z]=corners[(i+1)%4]
    const a=add(x,base,z),b=add(X,base,Z)
    const c=add(x*1.012,0,z*1.008),d=add(X*1.012,0,Z*1.008)
    idx.push(a,c,b,b,c,d)
  }
  const g=new BufferGeometry()
    .setAttribute('position',new Float32BufferAttribute(xyz,3))
    .setAttribute('uv',new Float32BufferAttribute(uv,2))
    .setIndex(idx)
  g.computeVertexNormals()
  return custom(g)
}
export const alertTile=panel(true)
closeCastings.add(alertTile)
distantCanopies.set(alertTile,panel(false))

export function setback(n:Node,e:Edge) {
  // The expressway uses the elevated crossing. Match only the existing,
  // level striped approaches and retain the original spans at rotaries.
  if(n.footbridge || e.rapid || e.walkOnly || e.raised || e.bridge) return
  return n.rotary || n.fillet ? 6.83 : guide.axis
}

export function warningPads(k:Kit,d:number) {
  const restore=k.near
  k.near=true
  for(const s of [-1,1]){
    k.add(alertTile,d,guide.base,s*(guide.edge+end)/2,1,1,1,amber,[58,0,0,2])
  }
  k.near=restore
}

// The straight and filleted ribbons and the editable boxes use the same
// across-street coordinate. Pitch, highlights and edge width are evaluated
// in city units, independent of the actual length of a street.
export const tactileShader=`
vec3 tactileTile(vec3 stone,vec2 line,inout vec3 n,float panel){
  if(panel==2.)return stone;
  float r=abs(line.y)-${guide.axis};
  float dist=distance(P,cameraPosition);
  if(abs(r)>.183 || n.y<.92 || dist>49.)return stone;
  vec2 pixels=min(fwidth(line),vec2(.049))+.00025;
  float row=fract(line.x/.295);
  float outer=1.-smoothstep(${guide.half}-pixels.y,${guide.half}+pixels.y,abs(r));
  float edge=min(row,1.-row)*.295;
  float joint=1.-smoothstep(.001-pixels.x,.003+pixels.x,edge);
  float crosswise=(fract((r+${guide.half})*(4./.294))-.5)*.0735;
  float lineEnd=max(.016-edge,0.);
  float v=length(vec2(crosswise,lineEnd));
  float scale=1.-smoothstep(.008,.034,max(pixels.x,pixels.y));
  float rise=1.-smoothstep(.011-pixels.y,.018+pixels.y,v);
  float bevel=smoothstep(.004,.014,v)*(1.-smoothstep(.014,.022,v));
  vec2 slope=vec2(sign(row-.5)*lineEnd,crosswise*sign(line.y));
  vec2 gradient=-.32*scale*outer*bevel*slope/max(.006,v);
  n=fibreNormal(P,line,n,gradient);
  vec3 tile=vec3(.847,.641,.294)*(.934+.095*hash(vec2(floor(line.x/.295),4.)));
  tile*=1.+scale*(.068*rise-.127*bevel-.13*joint);
  return mix(stone,tile,outer*(1.-smoothstep(17.,49.,dist)));
}
`
