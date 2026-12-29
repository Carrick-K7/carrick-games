import { BufferGeometry, Float32BufferAttribute } from 'three'
import { custom, distantCanopies } from './kit.ts'

export type XYZ = [number,number,number]
export const mix = (x:number,y:number,t:number)=>x+(y-x)*t
export const turn = Math.PI * 2

// Multiple patches may share the same rivet line or polar seam. Weld within
// each patch, retaining splits between adjoining sheets with different normals.
export class Sheet {
  points:number[]=[]
  tri:number[]=[]
  patch(cols:number,rows:number,at:(u:number,v:number)=>XYZ,reverse=false) {
    const unique=new Map<string,number>()
    const face=(a:number,b:number,c:number)=>{
      if(a!==b && b!==c && c!==a)this.tri.push(a,reverse?c:b,reverse?b:c)
    }
    let last:number[]=[]
    for(let j=0;j<=rows;j++){
      const next:number[]=[]
      for(let i=0;i<=cols;i++){
        const p=at(i/cols,j/rows)
        const key=p.map(t=>Math.round(t*1e6)).join(',')
        let n=unique.get(key)
        if(n===undefined){ n=this.points.length/3; unique.set(key,n);this.points.push(...p) }
        next.push(n)
        if(i && j){
          face(last[i-1],last[i],n)
          face(last[i-1],n,next[i-1])
        }
      }
      last=next
    }
  }
  bake(name:string) {
    const g=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(this.points,3)).setIndex(this.tri)
    g.computeVertexNormals()
    g.name=name
    return custom(g)
  }
}

export function paired(name:string, draw:(s:Sheet,high:boolean)=>void){
  const render=(fine:boolean)=>{
    const s=new Sheet();draw(s,fine)
    return s.bake(name+(fine?'':'-far'))
  }
  const near=render(true)
  distantCanopies.set(near,render(false))
  return near
}

export const H=1.72
// x, radius, centre height relative to the cabin datum. Each interval has
// a shape-preserving Hermite curve so the fairing never bulges past the barrel.
const stations=[
  [-9.035,0,.482],[-9,.082,.48],[-8.55,.26,.41],[-7,.59,.24],[-5,.94,.03],[-3.8,1,0],
  [5.72,1,0],[6.44,.958,-.025],[6.95,.896,-.074],[7.51,.708,-.196],
  [8.05,.546,-.274],[8.48,.326,-.313],[8.67,.144,-.31],[8.72,0,-.31],
]
function section(x:number,i:number) {
  let j=1
  while(j<stations.length-1 && x>stations[j][0])j++
  const slope=(a:number)=>(stations[a+1][i]-stations[a][i])/(stations[a+1][0]-stations[a][0])
  function m(a:number) {
    if(!a || a===stations.length-1)return slope(j-1)*1.5
    const l=slope(a-1),r=slope(a)
    return l*r<=0 ? 0 : 2*l*r/(l+r)
  }
  const a=stations[j-1],b=stations[j],dx=b[0]-a[0],t=(x-a[0])/dx
  return mix(a[i],b[i],t*t*(3-2*t))+dx*t*(1-t)*((1-t)*m(j-1)-t*m(j))
}
export function skin(x:number,a:number,side:number,offset=0):XYZ{
  const r=section(x,1)+offset
  return [x,H+section(x,2)+r*Math.sin(a),side*r*Math.cos(a)]
}
export const fuselage=paired('pressure-shell',(g,high)=>{
  const n=high?7:3
  g.patch((stations.length-1)*n,high?72:36,(u,v)=>{
    const t=u*(stations.length-1),i=Math.min(Math.floor(t),stations.length-2)
    return skin(mix(stations[i][0],stations[i+1][0],t-i),turn*v,1)
  })
})

// Leading edge, trailing edge, height and semi-thickness along each span.
// A bent station lifts the wing tip without a separate plank at the join.
const wing=[
  [.32,2.46,-2.41,1.3,.254],[.96,1.91,-2.18,1.318,.212],
  [1.34,1.722,-1.916,1.343,.183],[3.12,.792,-1.879,1.46,.148],
  [5.5,-.476,-2.447,1.612,.108],[8,-1.831,-3.054,1.786,.064],
  [8.31,-2.02,-3.135,1.841,.059],[8.46,-2.122,-3.171,1.953,.052],
  [8.56,-2.27,-3.203,2.154,.047],[8.714,-2.6,-3.321,2.726,.037],
  [8.729,-2.652,-3.336,2.769,.027],[8.735,-2.993,-2.993,2.78,0],
]
const tail=[
  [.03,-5.68,-7.61,2.164,.107],[.61,-5.89,-7.78,2.241,.091],
  [3.24,-7.92,-8.577,2.565,.039],[3.32,-7.998,-8.542,2.58,.028],[3.337,-8.31,-8.31,2.584,0],
]
const fin=[
  [2.05,-4.9,-8.227,0,.174],[2.62,-5.55,-8.36,0,.152],[2.819,-5.865,-8.439,0,.124],
  [3.27,-6.163,-8.483,0,.118],[5.716,-7.96,-8.914,0,.059],
  [5.843,-8.087,-8.94,0,.049],[5.885,-8.163,-8.87,0,.027],[5.899,-8.6,-8.6,0,0],
]

function aerofoil(data:number[][],g:Sheet,side:number,n:number){
  const count=data.length-1
  g.patch(n,count+1,(u,v)=>{
    const j=Math.round((count+1)*v)-1
    const [d,x,b,h,r]=data[Math.max(j,0)]
    const a=turn*u,c=Math.cos(a),s=Math.sin(a),q=j<0?0:r*s*(1+.395*c)
    const X=mix(b,x,j<0?.5:(1+c)*.5)
    if(!side)return [X,d,q]
    const k=data===wing?Math.min(1,Math.max(0,(d-8.31)/.25)):0
    return [X,h+q*Math.cos(1.285*k),side*(d-q*Math.sin(1.285*k))]
  },side<=0)
}
export const wings=paired('swept-foil',(g,hi)=>{
  for(const s of [-1,1]){
    aerofoil(wing,g,s,hi?56:24)
    aerofoil(tail,g,s,hi?42:18)
  }
})
export const rudder=paired('fin',(g,hi)=>aerofoil(fin,g,0,hi?48:22))
export const markings=paired('rudder-bands',(g,hi)=>{
  // Frieze follows the camber at the middle station of the tail.
  for(const s of [-1,1]){
    g.patch(hi?28:12,4,(u,v)=>{
      const y=3.276+u*1.109+v*.402
      const t=(y-3.27)/(5.716-3.27),f=mix(.935,.046,u)
      const c=2*f-1,a=mix(-6.163,-7.96,t),b=mix(-8.483,-8.914,t)
      return [mix(b,a,f),y,s*(mix(.118,.059,t)*Math.sqrt(1-c*c)*(1+.395*c)+.005)]
    },s>0)
  }
})
