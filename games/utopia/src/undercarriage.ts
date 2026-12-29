import { type Kit, iron, ink, paper } from './kit.ts'
import { type Flight } from './flights.ts'
import { cos, sin, pi, smooth } from './math.ts'
import { mix, paired, turn } from './aeroLoft.ts'

export const pavement=.078
export const shoe=paired('aviation-tyre',(g,h)=>{
  const p=[[.5,-.372],[.761,-.372],[.901,-.343],[.967,-.264],[.993,-.171],[1,-.121],
    [1,-.067],[.982,-.05],[.982,-.036],[1,-.025],[1,.025],[.982,.036],[.982,.05],
    [1,.067],[1,.121],[.993,.171],[.967,.264],[.901,.343],[.761,.372],[.5,.372],[.5,-.372]]
  g.patch(h?56:28,p.length-1,(u,v)=>{
    const [r,z]=p[Math.round(v*(p.length-1))]
    return [r*cos(turn*u),r*sin(turn*u),z]
  })
})
// A split aviation rim, viewed from outside each tyre. All dimensions
// below are in wheel radii relative to the axle, with +Z outboard.
const drill=8
export const rim=paired('landing rim',(g,hi)=>{
  const turnProfile=(points:number[][],segments:number,x=0,y=0)=>{
    g.patch(segments,points.length-1,(u,v)=>{
      const [r,z]=points[Math.round(v*(points.length-1))]
      return [x+r*cos(turn*u),y+r*sin(turn*u),z]
    })
  }
  const cuts=hi?48:24
  turnProfile([
    [.405,.273],[.493,.273],[.529,.293],[.531,.971],[.54,.986],
    [.54,1.003],[.526,1.016],[.463,1.016],[.436,.996],[.413,.945],[.405,.273]
  ],cuts)
  turnProfile([
    [0,.265],[.177,.265],[.217,.314],[.239,.787],[.243,.965],
    [.227,.976],[.138,.976],[.134,1.007],[.117,1.031],[.093,1.044],[0,1.044]
  ],cuts)
  // Eight lobes leave real openings down to the recessed brake plate.
  for(let j=0;j<drill;j++){
    const a=turn*j/drill
    const smoothCorner=(v:number)=>Math.sign(v)*Math.abs(v)**.527
    g.patch(hi?16:10,hi?12:6,(u,v)=>{
      // Fillets meet the centre boss and outer rim. Flatten the broad
      // front of each web and round the transverse edges.
      const r=.213+.229*v
      const join=Math.min(1,Math.min(v,1-v)*10)
      const half=.169+.112*(2*v-1)**2
      const b=a+half*join*smoothCorner(sin(turn*u))
      const z=.875+.022*(1-v)+.075*join*smoothCorner(cos(turn*u))
      return [r*cos(b),r*sin(b),z]
    },true)
  }
})

export const brake=paired('recessed brake and lug nuts',(g,hi)=>{
  function disc(points:number[][],sides:number,x=0,y=0){
    g.patch(sides,points.length-1,(u,v)=>{
      const [r,z]=points[Math.round(v*(points.length-1))]
      return [x+r*cos(turn*u),y+r*sin(turn*u),z]
    })
  }
  disc([[.194,.382],[.443,.382],[.443,.788],[.194,.788],[.194,.382]],hi?40:18)
  for(let j=0;j<drill;j++){
    const a=turn*(j+.5)/drill
    disc([[0,.969],[.033,.969],[.033,1.009],[.027,1.019],[0,1.019]],6,.182*cos(a),.182*sin(a))
  }
})

export function gearAxis(f:Flight,nose:boolean){
  const r=nose?.226:.311
  const tuck=1-f.gear
  // The flight datum is still .126 above zero at the gate. Its pitch
  // already rotates around x=-1.24. Compensate the radius, not the track.
  const foot=(r+pavement-.126)/cos(f.pitch)
  return {r,x:nose?6.17-.643*tuck:-1.24,y:mix(foot,nose?1.162:1.299,tuck),
    z:nose?0:1.24-.899*smooth(tuck)}
}
export function gear(k:Kit,f:Flight){
  const e=f.gear
  const door=smooth(e*2)
  for(const s of [-1,1]){
    // Outer gear doors pivot from the lower skin. Nose and main recesses
    // have separate hinge axes. The wheel sets disappear inside the fairing.
    const a=1.347*door
    k.add('round',5.907,.745-.109*sin(a),s*(.346-.154*cos(a)),1.183,.045,.334,paper,48,0,-s*a)
    k.add('round',-1.237,1.154-.188*sin(a),s*(1.622-.236*cos(a)),.881,.038,.484,paper,48,0,-s*a)
  }
  if(e<=0)return
  for(const nose of [false,true]){
    const {r,x,y,z}=gearAxis(f,nose)
    for(const s of nose?[1]:[-1,1]){
      const c=s*z,post=nose?6.17:-1.24,p=nose?0:s*1.24
      k.rod(post,1.184,p,x,y,c,.089,0xcad4d8,49)
      k.rod(post,1.21,p,mix(x,post,.33),mix(y,1.21,.33),mix(c,p,.33),.141,iron,49)
      k.rod(post-.361,nose?.924:1.351,p,x,y+.215,c,.059,ink,49)
      k.rod(x,y+.048,c,x+.125,y+.189,c,.038,0xa1b2bf,49)
      k.rod(x+.125,y+.189,c,x,y+.32,c,.038,0xa1b2bf,49)
      k.rod(x,y,c-.69*r,x,y,c+.69*r,.086,iron,49)
      for(const face of [-1,1]){
        const d=r*face
        k.add(shoe,x,y,c+.633*d,r,r,r,0x202832,[50,0,-1])
        const toward=face<0?pi:0
        k.add(rim,x,y,c,r,r,r,0xbac7cc,49,toward)
        k.add(brake,x,y,c,r,r,r,0x324353,49,toward)
      }
    }
  }
}
