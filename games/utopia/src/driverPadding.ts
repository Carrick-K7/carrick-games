import { BoxGeometry, Vector3 } from 'three'
import { custom, rigidShape } from './kit.ts'

// Sculpt one family of cushions in a common rest frame. +X is the exposed
// face, Y the spine and Z the lateral direction. Use an analytic normal
// on the rounded base and differentiate the moulding along its tangents.
// This keeps the lighting continuous across all six UV charts.
function form(type:'insert'|'pad'|'roll'|'head'|'pull'){
  const pan=type==='insert',roll=type==='roll',head=type==='head'
  const g=new BoxGeometry(1,1,1,14,pan?42:26,pan?42:24)
  const p=g.getAttribute('position'),n=g.getAttribute('normal')
  const inner=new Vector3(.174,roll?.29:.319,pan?.411:roll?.158:.275)
  if(type==='pull')inner.set(.122,.276,.123)
  const l=inner.clone().negate()
  const point=new Vector3(),axis=new Vector3(),core=new Vector3()
  const tangent=new Vector3(),bitangent=new Vector3()
  const mould=({x,y,z}:Vector3)=>{
    const front=Math.max(0,x)*2
    const taper=roll?1-.38*(.5+y)**2:head?.94-.368*y*y:1-.22*(y+.097)**2
    const bowl=(.25-z*z)*(.25-y*y)
    const contour=pan?-.126+.464*z*z+.029*Math.cos((y+.19)*7):
      roll?.082*Math.cos((y+.053)*4.9):.072+.116*bowl
    return new Vector3(x+front*contour,y+.021*(.25-y*y)*Math.cos(6.28*z),z*taper)
  }
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i)
    core.copy(point).clamp(l,inner)
    axis.copy(point).sub(core).normalize()
    point.copy(core).add(axis.clone().multiplyScalar(.5).addScaledVector(
      axis.clone().multiply(inner),-1))
    // Anisotropic quarter ellipses have inverse-radius normals.
    axis.divide(new Vector3(.5,.5,.5).sub(inner)).normalize()
    tangent.set(Math.abs(axis.x)<.7?1:0,Math.abs(axis.x)<.7?0:1,0).cross(axis).normalize()
    bitangent.crossVectors(axis,tangent)
    const at=mould(point)
    const diff=(dir:Vector3)=>mould(point.clone().addScaledVector(dir,.0001))
      .sub(mould(point.clone().addScaledVector(dir,-.0001)))
    const dir=diff(tangent).cross(diff(bitangent)).normalize()
    p.setXYZ(i,at.x,at.y,at.z)
    n.setXYZ(i,dir.x,dir.y,dir.z)
  }
  g.name='trim-'+type
  return type==='pad'||type==='insert' ? rigidShape(g,'box') : custom(g)
}
export const cushion=form('pad'), headrest=form('head'), bolster=form('roll')
export const insert=form('insert'), grab=form('pull')
