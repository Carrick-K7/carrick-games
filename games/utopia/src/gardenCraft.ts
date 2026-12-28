import * as T from 'three'
import { custom, shapes } from './kit.ts'
import { lathe } from './pottery.ts'

// Closed fabric with a stitched front and back. Horizontal stations sample
// the same contour on the two sides so the sleeve edges meet at the fold.
type Section = [number, number, number, number?]
function hanging(rows:Section[], shirt:boolean){
  const segments=40
  const positions:number[]=[],tex:number[]=[],indices:number[]=[]
  const height=rows.at(-1)![0]
  for(let row=0;row<rows.length;row++){
    const [h,r,d,offset=0]=rows[row]
    for(let i=0;i<segments;i++){
      const a=i/segments*Math.PI*2
      const f=Math.sign(Math.cos(a))*Math.pow(Math.abs(Math.cos(a)),.73)
      const x=r*f
      const hem=shirt&&row>=9&&row<=11
        ?(.222+.003*(row-9)-h)*Math.max(0,1-Math.pow(Math.abs(f),5)):0
      const y=h+hem+(shirt?(row===rows.length-1?-.029*Math.exp(-((x/.036)**2)):
        Math.sin(39*x+1.3)*(.003*(1-h/height))):0)
      const w=Math.sin(a)
      const fold=Math.sin(78*x+h*5.4)*.0055+Math.sin(31*x-h*13.2)*.0048
      const z=Math.sign(w)*Math.pow(Math.abs(w),.33)*d+
        fold*(1.03-.59*h/height)+.009*(1-h/height)
      positions.push(x+offset,y,z)
      tex.push(f*.5+.5,h/height)
      if(row){
        const u=(row-1)*segments+i,v=(row-1)*segments+(i+1)%segments
        indices.push(u,u+segments,v,v,u+segments,v+segments)
      }
    }
  }
  const last=(rows.length-1)*segments
  // Walk each cap as pairs across the fold. A fan would cut straight
  // across the throat of the shirt, breaking the collar's concavity.
  for(let i=0;i<segments/2;i++) {
    const a=i,b=i+1,c=(segments-i)%segments,d=segments-i-1
    if(a!==c)indices.push(a,b,c,last+a,last+c,last+b)
    if(b!==d)indices.push(b,d,c,last+b,last+c,last+d)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return custom(g)
}
export const jersey=hanging([
  [0,.116,.014],[.003,.119,.015],[.011,.119,.015],[.014,.116,.014],
  [.041,.114,.013],[.093,.112,.012],[.151,.111,.012],[.198,.111,.012],
  [.22,.114,.014],[.205,.158,.016],[.205,.166,.016],[.212,.17,.016],
  [.271,.196,.012],[.28,.196,.012],[.291,.182,.012],[.328,.128,.012],
  [.34,.108,.011],[.343,.102,.011],
],true)
export const shorts=[-1,1].map(s=>hanging([
  [0,.058,.017,s*.01],[.005,.06,.018,s*.01],[.017,.06,.018,s*.009],
  [.021,.057,.016,s*.009],[.105,.056,.015,s*.003],[.163,.061,.015,-s*.007],
  [.187,.062,.013,-s*.009],
],false))

export const tyre=custom(new T.TorusGeometry(.112,.016,12,48))
export const hoop=custom(new T.TorusGeometry(.097,.0046,8,48))
export const cog=custom(new T.TorusGeometry(.032,.005,8,36))
export const dip=lathe([[0,0],[.084,0],[.09,.003],[.092,.012],[.094,.12],[.09,.139],
  [.091,.144],[.096,.148],[.096,.152],[.094,.155],[.081,.156],[.078,.153],[.078,.026],[0,.026]],36)

export const blade=(()=>{
  const g=new T.SphereGeometry(.5,20,16)
  const p=g.getAttribute('position')
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    p.setXYZ(i,x*(1+y*.57),y,z*.47+x*x*.93)
  }
  g.computeVertexNormals()
  return custom(g)
})()
export const leaf=(()=>{
  const g=new T.SphereGeometry(.5,16,12)
  const p=g.getAttribute('position')
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    p.setXYZ(i,x,.68*y+.51*Math.abs(z)-x*x*1.36,z*(1-.65*x))
  }
  g.computeVertexNormals()
  return custom(g)
})()
export const lens=lathe([
  [0,0],[.407,0],[.442,.021],[.465,.101],[.494,.383],[.436,.576],[.317,.81],
  [.209,.926],[.102,.987],[0,1],
],48)
// Bake the trowel's pitch before measuring the toe. The oriented
// rectangle of an upright blade would extend below the turf when tilted.
export const trowel=(()=>{
  const g=shapes[blade].clone().scale(.082,.137,.044).rotateZ(-.208)
  g.computeBoundingBox()
  g.translate(0,-g.boundingBox!.min.y,0)
  return custom(g)
})()
