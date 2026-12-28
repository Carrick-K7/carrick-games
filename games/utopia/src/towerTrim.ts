import * as T from 'three'
import { custom, land, type Kit, iron } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'

const pin=custom(new T.CylinderGeometry(.5,.5,1,10))
const folded=custom(new T.CylinderGeometry(.5,.5,1,112,1,true))
const sides=[-1,1]
const gable=land([[-.482,0],[0,.117],[.482,0]])
const brass=0xc38e43, dark=0x2c495e, steel=0xc7d8e1

export function glazingBead(k:Kit,y:number,width:number,depth:number,angle:number) {
  const near=k.near
  k.near=true
  // Pencil lines on the outer wall of the floor plate. Both edges
  // terminate inside the projecting lip, independent of its yaw.
  k.add(folded,0,y-.031,0,width,.034,depth,dark,e.dark,angle)
  k.add(folded,0,y+.021,0,width,.016,depth,steel,e.steel,angle)
  k.near=near
}

// Sloped roof light sitting on a curb above the original structural deck.
// Each aluminium glazing bar follows both slopes all the way to the ridge.
function spanRoof(k:Kit,y:number){
  const deck=y+.855, curb=deck+.036, width=.482, rise=.117
  const pitch=Math.atan2(rise,width), chord=Math.hypot(width,rise)
  k.box(0,deck+.012,0,2.191,.024,4.204,0x8399a7,e.steel)
  k.add('chamfer',0,curb+.033,0,1.008,.101,3.294,dark,e.dark)
  const sill=curb+.081
  const peak=sill+rise
  for(const a of sides){
    k.add('chamfer',a*.496,sill-.015,0,.051,.059,3.25,steel,e.steel)
    k.add('chamfer',a*.895,deck+.037,0,.029,.033,4.163,steel,e.steel)
    k.add('chamfer',a*.684,deck+.037,0,.029,.033,4.163,steel,e.steel)
    for(const s of sides){
      k.add('chamfer',a*.223,deck+.037,s*1.863,.029,.034,.464,steel,e.steel)
      k.rod(0,peak,s*1.599,a*width,sill,s*1.599,.047,steel,e.steel,'b')
    }
    k.box(0,deck+.016,a*2.096,2.19,.069,.043,steel,e.steel)
    k.add(gable,0,sill,a*1.589,1,.034,1,0x335065,e.dark,0,-Math.PI/2)
    k.add('b',a*width*.5,sill+rise*.5,0,chord,.037,3.193,0x467784,e.balustrade(chord,3.193),0,0,-a*pitch)
    for(let j=-2;j<=2;j++)k.rod(0,peak,.533*j,a*width,sill,.533*j,.037,steel,e.steel,'b')
  }
  k.add('chamfer',0,peak+.006,0,.061,.049,3.251,steel,e.steel)
}

export function spanMounts(k:Kit,y:number){
  const before=k.near
  k.near=true
  spanRoof(k,y)
  for (const s of sides){
    for(let i=-2;i<=2;i++){
      const x=i*.5,v=y+(i%2?.726:-.726)
      k.add('chamfer',x,v,s*2.122,.178,.212,.078,dark,e.dark)
      for(const h of sides)k.rod(x,v+.052*h,s*2.159,x,v+.052*h,s*2.188,.044,steel,e.steel,pin)
    }
    for (const a of sides){
      k.box(0,y+.62*a,s*2.022,2.044,.028,.058,steel,e.steel)
      k.add('chamfer',.958*a,y,s*2.046,.044,1.39,.09,iron,e.dark)
    }
  }
  k.near=before
}

export function cornice(k:Kit,y:number,width:number,depth:number){
  const before=k.near
  k.near=true
  for(const s of sides){
    k.box(0,y+.078,s*(depth/2+.143),width+.295,.039,.051,brass,e.bronze)
    k.box(s*(width/2+.143),y+.078,0,.051,.039,depth+.295,brass,e.bronze)
    for(const a of sides){
      const x=s*(width/2+.133), z=a*(depth/2+.126)
      k.add('chamfer',x,y-.134,z,.166,.464,.203,brass,e.bronze)
      for(const h of sides)k.rod(x,y-.139+h*.152,z+.094*a,x,y-.139+h*.152,z+.113*a,.051,steel,e.steel,pin)
    }
  }
  k.near=before
}

// The light is an edge strip underneath the coping. Hardware and sealed
// glass occupy the top plane, within the old mechanical-room profile.
export function twinCap(k:Kit,x:number,h:number,z:number,c:number){
  const before=k.near
  k.box(x,h+.98,z,1.987,.07,4.098,c,16)
  k.box(x,h+1.018,z,2.02,.032,4.13,dark,e.dark)
  k.near=true
  for(const side of sides){
    for(let i=-2;i<=2;i++){
      k.add('chamfer',x+side*.482,h+1.043,z+i*.784,.925,.018,.751,0x356983,e.balustrade(.925,.751))
    }
    k.add('chamfer',x+side*.981,h+1.034,z,.055,.041,4.126,steel,e.steel)
    k.add('chamfer',x,h+1.034,z+side*2.035,1.997,.041,.059,steel,e.steel)
  }
  k.add('chamfer',x,h+1.044,z,.027,.021,4.024,steel,e.steel)
  k.near=before
}

// Separate stepping stones make the route from the access enclosure
// visible even if the foliage is hiding the rear of a terrace.
export function roofPath(k:Kit,level:number,terrace:boolean){
  const near=k.near
  k.near=true
  if(terrace){
    for(const a of sides){
      for(let i=-2;i<=2;i++){
        const z=.537*i
        k.add('chamfer',a*1.733,level+.017,z,.451,.034,.496,0xd0c3a9,e.stone(.451,.034,.496))
      }
    }
    for(let i=-3;i<=3;i++){
      k.add('chamfer',i*.487,level+.017,1.641,.462,.034,.482,0xe1d9bd,e.stone(.462,.034,.482))
    }
  }else{
    for(let j=-2;j<=2;j++){
      k.add('chamfer',0,level+.018,j*.469,.755,.036,.439,0xc6baa9,e.stone(.755,.036,.439))
    }
  }
  k.near=near
}
