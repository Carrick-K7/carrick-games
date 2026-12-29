import * as T from 'three'
import { type Kit, cream, custom, glass, gold, ink, iron } from './kit.ts'
import { shell, stem, thin } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { tyre } from './runningGear.ts'
import { pi } from './math.ts'

const apron=.155
const sides=[-1,1]
const enamel=0x456778, rubber=0x24303a
// The roof boards cross at the ridge. A solid end wall behind the truss
// closes the gap on the quay side as well as at the loading doors.
const endWall=custom(new T.ExtrudeGeometry(new T.Shape([
  new T.Vector2(-2.161,5.89),new T.Vector2(2.161,5.89),new T.Vector2(0,6.675),
]),{depth:11.971,steps:1,bevelEnabled:false}).translate(0,0,-5.9855))

export function dock(k:Kit,x:number){
  k.add(endWall,x,0,-5.45,1,1,1,0xdfd4b8)
  for(const s of sides){
    k.add('b',x+1.0825*s,6.44,-5.45,2.289,.235,12.571,enamel,e.steel,0,0,-s*.33)
    k.box(x+s*2.011,3.022,.588,.137,5.735,.24,iron,e.dark)
  }
  k.box(x,6.819,-5.45,.159,.095,12.608,0x95b5b9,e.steel)
  k.box(x,2.018,.589,3.639,3.726,.152,rubber,e.dark)
  k.box(x,1.96,.659,3.363,3.606,.048,0x849a9e,e.steel)
  k.add(thin,x,3.948,.734,3.715,.297,.502,0xdaa54d,e.bronze)
  k.box(x,3.897,.984,2.52,.085,.028,0xfad794,9)
  k.box(x,.232,.709,3.332,.149,.077,ink,e.dark)
  const near=k.near
  k.near=true
  for(const z of [.602,-11.489]){
    k.box(x,5.915,z,4.32,.107,.19,iron,e.dark)
    k.rod(x,5.934,z,x,6.617,z,.092,cream,e.steel,'b')
    for(const s of sides){
      k.rod(x+2.105*s,5.932,z,x,6.665,z,.103,iron,e.dark,'b')
      k.rod(x+.052*s,5.938,z,x+1.048*s,6.286,z,.066,enamel,e.steel,'b')
      k.rod(x+1.062*s,5.943,z,x+1.062*s,6.286,z,.066,enamel,e.steel,'b')
    }
  }
  for(let n=0;n<16;n++)k.box(x,.338+n*.221,.706,3.343,.043,.058,0xa8b6b6,e.steel)
  for(let n=-1;n<=1;n++){
    k.add(thin,x+n*1.054,2.658,.732,.939,.408,.093,ink,e.dark)
    k.add(thin,x+n*1.054,2.658,.768,.847,.326,.043,glass,[31,1,1,n+63])
  }
  for(const s of sides){
    k.add(thin,x+s*1.773,1.981,.777,.166,3.649,.229,iron,e.steel)
    k.add(thin,x+s*1.773,.555,.887,.201,.796,.113,ink,e.dark)
    for(let n=0;n<3;n++)k.box(x+s*1.773,.321+n*.23,.948,.199,.085,.013,gold)
    k.add(stem,x+s*1.99,.512,1.226,.146,.714,.146,gold,e.bronze)
    k.add(stem,x+s*1.99,.751,1.226,.15,.092,.15,ink,e.dark)
    k.add(stem,x+s*1.99,.185,1.226,.23,.06,.23,iron,e.dark)
  }
  k.near=near
}

function wheel(k:Kit,x:number,z:number,s:number){
  const y=apron+.489,u=x+s*1.328
  k.add(tyre,u,y,z,.978,.394,.978,rubber,0,0,0,pi/2)
  k.add(stem,u,y,z,.587,.408,.587,iron,e.steel,0,0,pi/2)
  const near=k.near
  k.near=true
  k.add(stem,u+s*.209,y,z,.443,.027,.443,0xa9b5b6,e.steel,0,0,pi/2)
  k.add(stem,u+s*.237,y,z,.211,.066,.211,ink,e.dark,0,0,pi/2)
  for(let i=0;i<6;i++){
    const a=i*pi/3
    k.add(stem,u+s*.236,y+.162*Math.sin(a),z+.162*Math.cos(a),.057,.032,.057,iron,e.steel,0,0,pi/2)
  }
  k.near=near
}

export function lorry(k:Kit,x:number,paint:number){
  k.box(x,.799,5.377,2.143,.417,8.926,ink,e.dark)
  k.add(thin,x,2.112,4.255,2.909,1.937,6.61,paint,e.steel)
  k.add(shell,x,1.88,8.937,2.839,1.472,2.177,cream,e.steel)
  k.add(thin,x,2.143,9.146,2.82,.892,1.82,0x31485b,e.dark)
  k.add(thin,x,2.119,10.056,2.64,.757,.069,glass,[31,2,1,102])
  k.add(shell,x,2.657,8.941,2.906,.218,2.251,cream,e.steel)
  k.add(thin,x,.859,9.877,2.871,.412,.492,paint,e.steel)
  for(const s of sides)for(const z of [2.2,6.34,8.89])wheel(k,x,z,s)
  const near=k.near
  k.near=true
  k.add(thin,x,1.362,10.041,1.652,.671,.141,ink,e.dark)
  for(let j=0;j<4;j++)k.box(x,1.173+j*.131,10.119,1.578,.043,.039,0x91a6a9,e.steel)
  k.box(x,2.128,10.092,.051,.774,.041,ink,e.dark)
  k.add(thin,x,.863,10.124,.535,.202,.061,gold,e.bronze)
  for(const s of sides){
    k.add(thin,x+s*1.121,1.306,10.069,.498,.32,.159,iron,e.steel)
    k.add(thin,x+s*1.121,1.347,10.139,.435,.153,.057,0xffefbc,9)
    k.add(thin,x+s*1.223,1.217,10.14,.201,.076,.056,0xd97628)
    k.add(thin,x+s*1.429,2.132,9.006,.044,.729,1.687,glass,[31,1,1,196])
    k.add(thin,x+s*1.457,1.591,8.551,.095,.061,.251,iron,e.steel)
    k.rod(x+s*1.388,2.429,9.734,x+s*1.631,2.429,9.791,.042,ink,e.dark,stem)
    k.add(shell,x+s*1.631,2.221,9.81,.193,.455,.119,ink,e.dark)
    k.add(thin,x+s*1.631,2.218,9.748,.157,.368,.027,0x9ab4c2,e.steel)
    for(const y of [1.221,3.018])k.box(x+s*1.445,y,4.255,.092,.131,6.591,0xc5c9c3,e.steel)
    for(let j=-8;j<=8;j++)k.box(x+s*1.458,2.125,4.255+j*.379,.073,1.693,.081,paint,e.steel)
    k.add(thin,x+s*1.287,.805,4.226,.421,.557,2.254,iron,e.steel)
    for(const t of sides)k.box(x+s*1.499,.805,4.226+t*.763,.035,.493,.092,ink,e.dark)
    for(const z of [2.2,6.34,8.89]){
      k.add(thin,x+s*1.368,1.186,z,.429,.104,1.179,rubber,e.dark)
      k.box(x+s*1.355,.724,z-.574,.382,.858,.076,rubber,e.dark)
    }
  }
  k.near=near
}

export function shippingBox(k:Kit,x:number,j:number){
  const y=apron+.905+1.81*j,z=5.3
  const paint=[0xd99b40,0xcc5937,0x549393][j]
  k.box(x,y,z,2.314,1.691,6.461,paint,e.steel)
  for(const s of sides){
    k.box(x,y+s*.862,z,2.445,.086,6.611,paint,e.steel)
    k.box(x+s*.569,y,8.561,1.076,1.563,.079,paint,e.steel)
  }
  const near=k.near
  k.near=true
  for(const s of sides){
    for(let n=-10;n<=10;n++)k.box(x+s*1.167,y,z+n*.302,.093,1.639,.129,paint,e.steel)
    for(const t of sides){
      k.box(x+s*1.151,y,z+t*3.221,.137,1.677,.154,paint,e.steel)
      for(const a of sides)k.box(x+s*1.145,y+a*.831,z+t*3.218,.159,.148,.185,iron,e.steel)
      const u=x+s*.569+t*.309
      k.add(stem,u,y,8.649,.047,1.603,.047,0xc4c8bf,e.steel)
      for(const h of [-.694,-.154,.695])k.box(u,y+h,8.622,.099,.074,.117,iron,e.dark)
      k.add(thin,u-.095,y-.153,8.689,.264,.041,.048,cream,e.steel)
    }
  }
  k.near=near
}
