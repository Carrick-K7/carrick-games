// End plates for the two faces of the sloping tower. The back of the
// casting seats on the shoe, the copper bearing fits inside the large
// recess and the four bolt heads fit inside separate counterbores.
import * as T from 'three'
import { type Kit, closeCastings, distantCanopies, custom } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'
import fine from './webPlate.json' with { type: 'json' }
import coarse from './webPlateFar.json' with { type: 'json' }

function casting(data:typeof fine){
  return custom(new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(data.position,3))
    .setAttribute('normal',new T.Int16BufferAttribute(data.normal,3,true))
    .setIndex(data.index))
}
export const webPlate=casting(fine)
distantCanopies.set(webPlate,casting(coarse))
closeCastings.add(webPlate)
const hex=custom(new T.CylinderGeometry(.5,.5,1,6))
const lip=custom(new T.CylinderGeometry(.472,.5,1,34))
const steel=0x859cab, dark=0x354965, bronze=0xb87c44
export function socket(k:Kit,x:number,y:number,s:number){
  const previous=k.near
  k.near=true
  k.add('chamfer',x,y,s*3.193,.328,.437,.078,dark,e.dark)
  k.add(webPlate,x,y,s*3.232,.34,.46,.052,steel,e.steel,s<0?Math.PI:0)
  k.rod(x,y,s*3.232,x,y,s*3.265,.131,dark,e.dark,lip)
  k.rod(x,y,s*3.265,x,y,s*3.285,.178,bronze,e.bronze,lip)
  k.rod(x,y,s*3.285,x,y,s*3.298,.113,dark,e.dark,lip)
  k.rod(x,y,s*3.298,x,y,s*3.309,.079,steel,e.steel,hex)
  for(const a of [-1,1])for(const b of [-1,1]){
    const u=x+a*.111,v=y+b*.1665
    k.rod(u,v,s*3.232,u,v,s*3.261,.03,dark,e.dark,hex)
    k.rod(u,v,s*3.261,u,v,s*3.267,.055,dark,e.dark,lip)
    k.rod(u,v,s*3.267,u,v,s*3.293,.046,0xdde0d7,e.steel,hex)
  }
  k.near=previous
}
