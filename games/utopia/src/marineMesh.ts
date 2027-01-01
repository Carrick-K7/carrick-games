import * as T from 'three'
import { custom, type Kit } from './kit.ts'
import { sin,cos,pi,TAU } from './math.ts'

export type Point=[number,number,number]
export type Ring=(u:number,a:number)=>Point

// Sweep from one closed end to another in the swimmer's own coordinates.
// The upper, lower and paired parts never have a second local pose. This
// lets an animated fin keep the same attachment as the animated body.
export class Skin {
  private p:number[]=[]
  private uv:number[]=[]
  private faces:number[]=[]
  private point(x:Point,u:number,v:number) {
    this.p.push(...x)
    this.uv.push(u,v)
  }
  section(n:number,m:number,ring:Ring,start:Point,end:Point) {
    const first=this.faces.length,base=this.p.length/3
    for(let i=0;i<=n;i++){
      const u=i/n
      for(let j=0;j<m;j++){
        const a=j*TAU/m
        this.point(ring(u,a),u,.5+.5*cos(a))
        if(i===0)continue
        const b=base+(i-1)*m+j,c=base+(i-1)*m+(j+1)%m
        this.faces.push(b,c,b+m,c,c+m,b+m)
      }
    }
    const last=base+(n+1)*m
    this.point(start,0,.5)
    this.point(end,1,.5)
    for(let i=0;i<m;i++){
      const b=base+i,c=base+(i+1)%m
      this.faces.push(last,c,b,last+1,b+n*m,c+n*m)
    }
    // A mirrored pair has opposite winding but the same positive volume.
    let volume=0
    const p=this.p
    for(let i=first;i<this.faces.length;i+=3){
      const a=3*this.faces[i],b=3*this.faces[i+1],c=3*this.faces[i+2]
      volume+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+
        p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c])
    }
    if(volume<0)for(let i=first;i<this.faces.length;i+=3){
      const a=this.faces[i]
      this.faces[i]=this.faces[i+1];this.faces[i+1]=a
    }
    return this
  }
  oval(centre:Point,radii:Point,n=12,m=20,turn=0){
    const point=(x:number,y:number,z:number):Point=>[
      centre[0]+x*radii[0]*cos(turn)+z*radii[2]*sin(turn),
      centre[1]+y*radii[1],
      centre[2]+z*radii[2]*cos(turn)-x*radii[0]*sin(turn),
    ]
    return this.section(n,m,(u,a)=>{
      const t=(u-.5)*(pi-pi/(n+1))
      return point(sin(t),cos(t)*cos(a),cos(t)*sin(a))
    },point(-1,0,0),point(1,0,0))
  }
  end(){
    const g=new T.BufferGeometry().setIndex(this.faces)
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.computeVertexNormals()
    return custom(g)
  }
}

export type Coat=[string,number,number]
export type Tailor=(fine:boolean)=>Coat[]
const library=new Map<Tailor,Coat[][]>()
export function swim(k:Kit,make:Tailor,kind:number,t:number,size=1,fine=true){
  let pair=library.get(make)
  if(!pair){
    pair=[make(true),make(false)]
    library.set(make,pair)
  }
  for(const [key,part,colour] of pair[fine?0:1])
    k.add(key,0,0,0,size,size,size,colour,[kind,part,t,size])
}
