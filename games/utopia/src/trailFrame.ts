import { dist, type Point } from './math.ts'

interface Stop extends Point { y:number; d:number }
export interface Frame extends Stop {
  nx:number; nz:number; minus:number; plus:number; run:number
}
export function edge(p:Frame,s:number) {
  const width=s<0?p.minus:p.plus
  return {x:p.x+s*width*p.nx,z:p.z+s*width*p.nz,y:p.y}
}

// Join neighbouring plank ends on the same bisector. A tight inside turn
// needs a shorter edge or its risers intersect one another at the apex.
export function fitTrail(stops:Stop[],land:(x:number,z:number)=>number) {
  let run=0
  const frame=stops.map((p,i):Frame=>{
    const a=stops[Math.max(i-1,0)],b=stops[Math.min(i+1,stops.length-1)]
    const l=dist(a,p),r=dist(p,b)
    const ux=l?(p.x-a.x)/l:(b.x-p.x)/r,uz=l?(p.z-a.z)/l:(b.z-p.z)/r
    const vx=r?(b.x-p.x)/r:ux,vz=r?(b.z-p.z)/r:uz
    const length=Math.hypot(ux+vx,uz+vz)
    const turn=(ux*vz-uz*vx)/(1+ux*vx+uz*vz)
    const inner=turn===0?1.07:Math.min(1.07,.389*Math.min(l,r)/Math.abs(turn))
    run+=l
    return {...p,nx:-(uz+vz)/length,nz:(ux+vx)/length,run,
      minus:turn<0?inner:1.07,plus:turn>0?inner:1.07}
  })
  const sill=frame.find(p=>p.x===-186 && p.z===-119)
  if(sill){
    // Turn the transverse planks gradually into the straight platform
    // edge. Snapping just the final section would fold the inner half.
    for(const p of frame){
      const t=Math.min(1,Math.max(0,1-(sill.run-p.run)/3.75))
      if(!t)continue
      const nx=(1-t)*p.nx,nz=(1-t)*p.nz-t
      const length=Math.hypot(nx,nz)
      p.nx=nx/length
      p.nz=nz/length
    }
  }
  for(const side of ['plus','minus'] as const){
    for(let i=1;i<frame.length;i++)frame[i][side]=Math.min(frame[i][side],frame[i-1][side]+.368*dist(frame[i-1],frame[i]))
    for(let i=frame.length-2;i>=0;i--)frame[i][side]=Math.min(frame[i][side],frame[i+1][side]+.368*dist(frame[i+1],frame[i]))
  }
  // Keep the whole width clear of the uphill side of the ridge.
  const low=frame.map(p=>{
    let floor=p.y
    for(let i=-5;i<=5;i++){
      const {x,z}=edge(p,i/5)
      floor=Math.max(floor,land(x,z)+.144)
    }
    return floor
  })
  // The old terminal deck started at 39.6 in a single step. A rounded
  // grade envelope rises to the deck before the last switchback.
  let distance=0
  for(const [i,p] of frame.entries()){
    for(let j=0;j<frame.length;j++){
      if(low[j]<=p.y)continue
      const d=frame[j].run-p.run
      p.y=Math.max(p.y,low[j]-.55*(Math.sqrt(d*d+.36)-.6))
    }
    if(i)distance+=Math.hypot(p.run-frame[i-1].run,p.y-frame[i-1].y)
    p.d=distance
  }
  // Keep the existing route meter, end points and round-trip duration.
  const length=stops.at(-1)!.d
  for(const p of frame)p.d*=length/distance
  frame.at(-1)!.d=length
  return frame
}

export function treadAt(p:Point,frames:Frame[],i:number){
  const a=frames[i]
  let height=a.y, best=Infinity
  for(const j of [i-1,i+1]){
    const b=frames[j]
    if(!b)continue
    const dx=b.x-a.x,dz=b.z-a.z
    const t=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)))
    const d=(p.x-a.x-dx*t)**2+(p.z-a.z-dz*t)**2
    if(d<best){
      best=d
      height=a.y+t*(b.y-a.y)
    }
  }
  return height
}

// Project the actual triangles beneath the sole. Index in metre-scale
// squares so each vertex tests only the neighbouring plank span.
export function walkingSurface(frames:Frame[]) {
  type Vertex=Point&{y:number}
  type Face={a:Vertex; b:Vertex; c:Vertex; den:number}
  const cells=new Map<number,Face[]>()
  const insert=(a:Vertex,b:Vertex,c:Vertex)=>{
    const den=(b.x-a.x)*(c.z-a.z)-(c.x-a.x)*(b.z-a.z)
    const tri={a,b,c,den}
    const x0=Math.floor(Math.min(a.x,b.x,c.x)), x1=Math.floor(Math.max(a.x,b.x,c.x))
    const z0=Math.floor(Math.min(a.z,b.z,c.z)), z1=Math.floor(Math.max(a.z,b.z,c.z))
    for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
      const key=i*4096+j
      const list=cells.get(key)
      if(list)list.push(tri)
      else cells.set(key,[tri])
    }
  }
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1], b=frames[i]
    const l=edge(a,-.987),r=edge(a,.987), L=edge(b,-.987),R=edge(b,.987)
    insert(l,a,L); insert(L,a,b)
    insert(a,r,b); insert(b,r,R)
  }
  const first=frames[0]
  return (x:number,z:number)=>{
    if(x>=-193.35 && x<=-186 && z>=-121.455 && z<=-116.625)return frames.at(-1)!.y
    const dx=x-first.x,dz=z-first.z
    const run=dx*first.nz-dz*first.nx
    if(run<=0 && run>=-1.08 && Math.abs(dx*first.nx+dz*first.nz)<=1.07)return first.y
    const list=cells.get(4096*Math.floor(x)+Math.floor(z))
    if(!list)return
    for(const {a,b,c,den} of list){
      const s=((x-a.x)*(c.z-a.z)-(c.x-a.x)*(z-a.z))/den
      if(s<-.000001||s>1.000001)continue
      const t=((b.x-a.x)*(z-a.z)-(x-a.x)*(b.z-a.z))/den
      if(t>=-.000001 && s+t<=1.000001)return a.y+(b.y-a.y)*s+(c.y-a.y)*t
    }
  }
}
