import { Box3, Matrix4, Vector3 } from 'three'
import { type Kit, shapes } from './kit.ts'
import type { Point } from './math.ts'

// A delivery can visit a moved café or a newly drawn road. Clip just the
// horizontal support faces under the route. Build from the CPU-side instance
// matrices once per stop. No readback, scene mutation or game-state changes.
interface Floor {
  ax:number; az:number; bx:number; bz:number; cx:number; cz:number
  height:number
}
export class CourierGround {
  private tiles=new Map<number,Floor[]>()
  private limits=new Box3()
  constructor(private layers:Kit[]){}
  prepare(path:Point[]){
    if(path.length&&path.every(p=>p.x>=this.limits.min.x+.51 && p.x<=this.limits.max.x-.51 &&
        p.z>=this.limits.min.z+.51 && p.z<=this.limits.max.z-.51))return
    this.tiles.clear()
    const limits=this.limits.makeEmpty()
    for(const p of path)limits.expandByPoint(new Vector3(p.x,0,p.z))
    limits.expandByScalar(.63)
    limits.min.y=-.08
    limits.max.y=.29
    const box=new Box3(),m=new Matrix4(),a=new Vector3(),b=new Vector3(),c=new Vector3()
    for(const k of this.layers)for(const batch of k.buckets.values()){
      const {kind,mat,fx}=batch,geo=shapes[kind]
      if(!mat.length||batch.near||kind.startsWith('quarry')||['orb','tuft','leaf','c','pole','ring','boulder'].includes(kind))continue
      const pos=geo.getAttribute('position'),ii=geo.index
      for(let n=0;n<mat.length;n+=16) {
        const effect=fx[n/4]
        // Asphalt, markings, continuous footways, lawn and property plinths.
        if(effect!==0&&effect!==7&&effect!==8&&effect!==44&&effect!==58&&effect!==59)continue
        if((kind==='b'||kind==='round')&&(mat[n+13]>.3||Math.abs(mat[n+5])<.004))continue
        if(!geo.boundingBox)geo.computeBoundingBox()
        m.fromArray(mat,n)
        box.copy(geo.boundingBox!).applyMatrix4(m)
        if(!box.intersectsBox(limits)||box.max.x-box.min.x<.046||box.max.z-box.min.z<.046)continue
        for(let j=0;j<(ii?.count??pos.count);j+=3){
          a.fromBufferAttribute(pos,ii?ii.getX(j):j).applyMatrix4(m)
          if(a.y<-.08||a.y>.29)continue
          b.fromBufferAttribute(pos,ii?ii.getX(j+1):j+1).applyMatrix4(m)
          if(Math.abs(b.y-a.y)>.00001)continue
          c.fromBufferAttribute(pos,ii?ii.getX(j+2):j+2).applyMatrix4(m)
          if(Math.abs(c.y-a.y)>.00001)continue
          if((b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z)<.000001)continue
          const x1=Math.max(limits.min.x,Math.min(a.x,b.x,c.x)),x2=Math.min(limits.max.x,Math.max(a.x,b.x,c.x))
          const z1=Math.max(limits.min.z,Math.min(a.z,b.z,c.z)),z2=Math.min(limits.max.z,Math.max(a.z,b.z,c.z))
          if(x1>x2||z1>z2)continue
          const face={ax:a.x,az:a.z,bx:b.x,bz:b.z,cx:c.x,cz:c.z,height:a.y}
          for(let x=Math.floor(x1);x<=Math.floor(x2);x++)for(let z=Math.floor(z1);z<=Math.floor(z2);z++){
            const key=x+z*4096
            let group=this.tiles.get(key)
            if(!group)this.tiles.set(key,group=[])
            group.push(face)
          }
        }
      }
    }
  }
  height(x:number,z:number){
    const group=this.tiles.get(Math.floor(x)+Math.floor(z)*4096)
    let y=0
    if(group)for(const f of group){
      if(f.height<=y)continue
      if((f.bz-f.az)*(x-f.ax)<(f.bx-f.ax)*(z-f.az)-1e-8)continue
      if((f.cz-f.bz)*(x-f.bx)<(f.cx-f.bx)*(z-f.bz)-1e-8)continue
      if((f.az-f.cz)*(x-f.cx)<(f.ax-f.cx)*(z-f.cz)-1e-8)continue
      y=f.height
    }
    return y
  }
  sole(p:Point,yaw:number,step:number,side:number){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const x=p.x+step*c+side*.085*s,z=p.z-step*s+side*.085*c
    let h=this.height(x,z)
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8,u=.032+Math.cos(a)*.076,v=.043*Math.sin(a)*(1+.09*Math.cos(a))
      h=Math.max(h,this.height(x+c*u+s*v,z+c*v-s*u))
    }
    return h
  }
}
