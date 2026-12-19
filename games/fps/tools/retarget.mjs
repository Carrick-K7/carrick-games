// Converts the joint motion from DeepMimic into local foot trajectories and
// torso orientations. The original 30 Hz clips and MIT notice ship with the project.
import {readFileSync,writeFileSync} from 'node:fs'
import {Vector3 as V,Quaternion as Q,Euler} from '../dist/vendor/three.module.js'
const forward=new Q().setFromAxisAngle(new V(0,1,0),Math.PI/2),inverse=forward.clone().invert()
const angles=q=>{
 const r=new Euler().setFromQuaternion(forward.clone().multiply(q).multiply(inverse),'YXZ')
 return [r.x,r.y,r.z]
}
function convert(type,plant){
 const data=JSON.parse(readFileSync('tools/mocap/humanoid3d_'+type+'.txt','utf8')).Frames
 const count=data.length-1,run=type==='run',stride=data[count][1],bottom=Math.min(...data.map(f=>f[2]))
 const rows=[]
 for(let i=0;i<count;i++){
  const k=(i+plant)%count,f=data[k]
  const quat=j=>new Q(f[j+1],f[j+2],f[j+3],f[j]).normalize()
  const root=quat(4),hip=root.clone().multiply(quat(16)),knee=hip.clone().multiply(new Q().setFromAxisAngle(new V(0,0,1),f[20]))
  const ankle=new V(0,-.421546,0).applyQuaternion(hip).add(new V(0,-.40987,0).applyQuaternion(knee)).add(new V(0,0,.084887).applyQuaternion(root))
  const foot=knee.clone().multiply(quat(21))
  const heel=new V(-.04,-.08,0).applyQuaternion(foot),toe=new V(.10,-.08,0).applyQuaternion(foot)
  const pitch=Math.atan2(toe.y-heel.y,toe.x-heel.x)
  const minY=Math.min(heel.y,toe.y)+f[2]+ankle.y
  const chest=root.clone().multiply(quat(8))
  rows.push([f[2]-bottom,f[3],f[1]-stride*k/count,...angles(root),...angles(chest),ankle.x,ankle.z,Math.max(0,minY+(run?.014:.011)),pitch,angles(foot)[1]])
 }
 const filtered=rows.map((row,i)=>row.map((x,j)=>{
  const last=rows[(i+count-1)%count][j],next=rows[(i+1)%count][j]
  return +(.2*last+.6*x+.2*next).toFixed(5)
 }))
 return filtered
}
writeFileSync('dist/gaits.js','// Retargeted DeepMimic capture. See art/DeepMimic-LICENSE.txt.\nexport const walk='+JSON.stringify(convert('walk',36))+',run='+JSON.stringify(convert('run',22))+';\n')
