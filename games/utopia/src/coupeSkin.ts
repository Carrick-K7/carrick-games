import * as T from 'three'
import { custom } from './kit.ts'
import { pi, smooth } from './math.ts'

// Sweep the *lower* skin over each tyre instead of covering a solid
// sill with a decorative half-hoop. All longitudinal sections have
// the same orientation. The upper control line keeps the roof seal dry.
const axle=.531, hub=.169, cavity=.198, inner=.189
function body(){
  const loops:number[][]=[]
  function rib(x:number,y:number){
    const v=Math.abs(x)
    const bumper=smooth((v-.656)/.173)
    const bonnet=smooth((x-.347)/.489)
    const shoulder=Math.exp(-(((v-axle)/.148)**2))
    const w=.426+.012*shoulder-.078*bumper
    const peak=.411+.002*shoulder-.046*bumper-.019*bonnet
    const rise=peak-y
    const points:number[]=[]
    const edge=[
      [y,.895*w],[y+.011,.955*w],[y+Math.min(.024,.41*rise),.991*w],
      [peak-Math.min(.065,.42*rise),w],[peak-Math.min(.036,.29*rise),.995*w],
      [peak-Math.min(.018,.18*rise),.961*w],[peak-.006,.873*w],
      [peak,.736*w],[peak+.002,.41*w],
    ]
    for(const [h,z] of edge)points.push(x,h,-z)
    points.push(x,peak+.004,0)
    for(const [h,z] of edge.reverse())points.push(x,h,z)
    loops.push(points)
  }
  for(const x of [-.831,-.824,-.804,-.781,-.753])rib(x,.156+.032*smooth((-x-.771)/.06))
  for(const sign of [-1,1]){
    if(sign===1)for(const x of [-.279,-.129,0,.134,.273])rib(x,.142)
    const c=sign*axle
    rib(c-cavity-.012,.142)
    for(let j=0;j<=36;j++){
      const a=j*pi/36
      rib(c-cavity*Math.cos(a),hub+cavity*Math.sin(a))
    }
    rib(c+cavity+.012,.142)
  }
  for(const x of [.751,.769,.791,.807,.822,.831])rib(x,.151+.028*smooth((x-.754)/.077))
  const pos=loops.flat(),idx:number[]=[],width=loops[0].length/3
  for(let i=1;i<loops.length;i++)for(let j=0;j<width;j++){
    const u=(i-1)*width+j,v=(i-1)*width+(j+1)%width
    idx.push(u,v,u+width,v,v+width,u+width)
  }
  for(const end of [0,loops.length-1]){
    const center=pos.length/3
    pos.push(loops[end][0],.263,0)
    for(let j=0;j<width;j++){
      const u=end*width+j,v=end*width+(j+1)%width
      if(end)idx.push(center,u,v)
      else idx.push(center,v,u)
    }
  }
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3)).setIndex(idx)
  g.computeVertexNormals()
  g.name='coupe-sill'
  return custom(g)
}
function liner(){
  const outline=new T.Shape()
  outline.moveTo(-.206,-.061)
  outline.lineTo(-.206,0)
  outline.absarc(0,0,.206,pi,0,true)
  outline.lineTo(.206,-.061)
  outline.lineTo(inner,-.061)
  outline.lineTo(inner,0)
  outline.absarc(0,0,inner,0,pi,false)
  outline.lineTo(-inner,-.061)
  outline.closePath()
  const g=new T.ExtrudeGeometry(outline,{depth:.236,curveSegments:24,bevelEnabled:true,
    bevelSegments:3,bevelSize:.002,bevelThickness:.002}).translate(0,0,-.118)
  g.name='coupe-liner'
  return custom(g)
}
export const panels=body(),arch=liner()

// The inner wall joins both lateral liners. Without it a grazing view
// past a steered tyre sees the painted underside of the opposite sill.
function wheelTub() {
  const profile=new T.Shape()
  profile.moveTo(-.197,-.067)
  profile.lineTo(-.197,0)
  profile.absarc(0,0,.197,pi,0,true)
  profile.lineTo(.197,-.067)
  profile.closePath()
  const g=new T.ExtrudeGeometry(profile,{depth:.418,curveSegments:24,bevelEnabled:false})
    .translate(0,0,-.209)
  g.name='wheel-tub'
  return custom(g)
}
export const tub=wheelTub()
