// All photographs use the local frame of the unmodified receiver. Stored
// extents cover the compatible parts rather than following the trial mesh.
import {bounds} from './studio-bounds.js?v=2.22.43'

// Long wood stocks are kept in profile. Short receivers benefit from
// seeing the side and upper surfaces together. Knife edges face the key.
const poses={
 0:[.231,.142],1:[.228,.185],2:[.235,.147],3:[.348,.185],5:[.125,.108],
 6:[.179,.125],7:[.198,.173],8:[.236,.181],9:[.285,.174],
 10:[.156,.148],11:[.248,.191],13:[.212,.155],14:[.232,.18],15:[.245,.158],
 16:[.303,.184],17:[.296,.249],18:[.205,.139],19:[.204,.136],20:[.234,.177]
}
// Look into the barrel crown, below an underbarrel mount and towards
// the laser emitter. Maintain the same readable side on every portrait.
const angles={1:[.49,.217],2:[-.625,.241],4:[-.382,-.265],8:[-.44,.218],16:[.298,-.192],32:[.594,.243]}
export function bearing(id,bit=0,editing=false){
 return bit?angles[bit]:editing?[.102,.105]:poses[id]
}
const minimum={1:.115,2:.106,4:.122,8:.103,16:.165,32:.147}
export function framing(id,bit,editing,aspect,tight=false){
 const b=bounds[id][bit?Math.log2(bit)+2:editing?1:0]
 const x=(b[3]+b[0])*.0005,y=(b[4]+b[1])*.0005,z=(b[5]+b[2])*.0005
 const width=(b[3]-b[0])*.001,height=(b[4]-b[1])*.001,length=(b[5]-b[2])*.001
 const [yaw,pitch]=bearing(id,bit,editing)
 const ax=Math.abs(Math.sin(yaw)),az=Math.cos(yaw),up=Math.abs(Math.sin(pitch)),flat=Math.cos(pitch)
 const run=length*ax+width*az,side=width*ax+length*az
 const projected=height*flat+run*up,near=run*flat+height*up
 const knife=id===10||id===11
 const span=bit?Math.max(minimum[bit],projected*1.225,side*1.24/aspect):
  editing&&!tight?Math.max(projected*(aspect>1.6?1.66:1.46),side*(aspect>1.6?1.396:1.135)/aspect):
  Math.max(projected*(knife?1.14:1.11),side*1.108/aspect)
 // Half the axial depth is a conservative bound on perspective growth.
 return {x,y,z,span:span+near*Math.tan(19*Math.PI/360),length}
}
export function photograph(camera,frame,yaw,pitch,zoom=1){
 const d=frame.span/(2*Math.tan(camera.fov*Math.PI/360)*zoom)
 camera.position.set(frame.x-d*Math.cos(yaw)*Math.cos(pitch),frame.y+d*Math.sin(pitch),frame.z+d*Math.sin(yaw)*Math.cos(pitch))
 camera.lookAt(frame.x,frame.y,frame.z)
}

// The rail uses the actual loose part, with the same orientation for
// every entry. Leave enough room for the objective rim and raised sight.
export function partPhoto(camera,centre,size){
 const yaw=.42,pitch=.247,side=.408*size.x+.914*size.z,run=.914*size.x+.408*size.z
 const span=Math.max(.97*size.y+.245*run,side*.5,.021)*1.164+(.245*size.y+.97*run)*Math.tan(Math.PI/18)
 photograph(camera,{...centre,span},yaw,pitch)
}
