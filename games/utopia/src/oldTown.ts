import { Matrix4 } from 'three'
import { type Kit, sign, labels, cream, ink, gold } from './kit.ts'
import { tea } from './teaService.ts'
import { pastry, produce } from './bakery.ts'
import { goods } from './goodsSurface.ts'
import { stem, thin, turned } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'
import { westTiles, eastTiles, hipTiles } from './roofTiles.ts'
import { finish } from './finishes.ts'
import { masonry } from './brick.ts'
import { pi } from './math.ts'

const signs=['春和茶楼','山谷陶坊','枫糖饼铺','杉谷山货']
const sides=[-1,1],wood=0x9d5030,beam=0x643627
const vase=turned([[0,0],[.122,0],[.122,.017],[.098,.024],[.126,.071],
 [.163,.158],[.158,.227],[.128,.276],[.074,.329],[.062,.382],[.082,.406],
 [.083,.424],[.065,.424],[.05,.387],[.05,.337],[.067,.312],[.105,.265],
 [.138,.222],[.143,.158],[.07,.042],[0,.042]])
const lantern=turned([[0,0],[.123,0],[.128,.027],[.201,.061],[.259,.155],
 [.28,.244],[.284,.371],[.278,.464],[.251,.536],[.201,.594],[.127,.637],[0,.637]])
const cap=turned([[0,0],[.123,0],[.155,.021],[.154,.043],[.126,.066],[.109,.074],[0,.074]])
const tassel=turned([[0,0],[.056,0],[.057,.022],[.031,.193],[.036,.216],[.021,.228],[0,.228]])
const bead=turned([[0,0],[.132,0],[.14,.01],[.132,.024],[0,.024]])
const band=turned([[.936,0],[1,0],[1,.012],[.936,.012],[.936,0]])

function lamp(k:Kit,x:number,z:number){
  k.rod(x,2.486,z,x,2.665,z,.028,ink,e.dark,stem)
  k.add(cap,x,2.43,z,1,1,1,gold,e.bronze)
  k.add(lantern,x,1.809,z,1,1,1,0xcc3821,9)
  for(const [h,r] of [[.061,.205],[.155,.262],[.244,.283],[.371,.287],[.464,.28],[.536,.254],[.594,.205]]){
    k.add(band,x,1.804+h,z,r,1,r,0xb23a23,goods.cloth)
  }
  k.add(cap,x,1.774,z,1,1,1,gold,e.bronze)
  k.add(bead,x,1.751,z,.512,1,.512,beam,e.bronze)
  k.rod(x,1.673,z,x,1.762,z,.034,wood,e.bronze,stem)
  k.add(tassel,x,1.472,z,1,1,1,0xd68b20,goods.cloth)
}

export function streetWare(k:Kit,j:number,r:()=>number){
  // Three trays on the counter share its true support plane.
  k.add(thin,0,.209,.989,3.473,.052,.987,beam,m.oak)
  k.add(thin,0,.583,.989,3.438,.701,.989,wood,m.upright)
  k.add(thin,0,.968,.989,3.587,.084,1.157,0xcc8d53,m.oak)
  for(let i=-1;i<=1;i++){
    const x=i*1.102,z=1.032
    k.add(thin,x,.596,1.494,.995,.557,.047,beam,m.upright)
    k.add(thin,x,.596,1.52,.87,.447,.034,0xb26a3b,m.upright)
    k.add(thin,x,1.033,z,1.029,.046,.854,ink,goods.tray(j))
    k.add(thin,x,1.061,z,.971,.01,.792,0xd39159,m.oak)
    if(j===0)tea(k,x,1.066,z,i+1)
    if(j===1){
      for(const s of sides){
        const c=[cream,0x1f6b65,0x447e9b,0x977146,0xe5bf90,0x1f4e72][2*(i+1)+(s+1)/2]
        const a=x+s*.202,h=s<0?1.096:.827
        k.add(vase,a,1.066,z,1,h,1,c,goods.celadon)
        k.add(band,a,1.066+.15*h,z,.165,1,.165,gold,e.bronze)
        k.add(band,a,1.066+.418*h,z,.085,.5,.085,gold,e.bronze)
      }
    }
    if(j===2)for(const side of sides)pastry(k,x,1.066,z+side*.173,i+(side+3))
    if(j===3)for(const side of sides)produce(k,x,1.066,z+side*.189,i+side+4)
  }
  // Keep the street's seeded tree sequence. The sixteen old fruit samples
  // become individually tinted, pegged ends of the arcade joists.
  for(let a=0;a<16;a++){
    const tint=(0x96+Math.floor(23*r()))*65536+(63+Math.floor(18*r()))*256+33+Math.floor(14*r())
    k.add(thin,(a-7.5)*.337,2.702,1.959,.161,.168,.186,tint,m.oak)
  }
}

// Use the same joinery on the lane ends and the canal side. The deep
// surround carries a sill and projecting rain hood. The two moving leaves
// sit behind the latch, and both meet a fixed transom.
function lattice(k:Kit,x:number,y:number,seed:number,hue:number,shutters:boolean){
  k.add(thin,x,y,.027,1.524,1.336,.098,beam,m.upright)
  k.box(x,y,.077,1.366,1.166,.042,0x33596a,[31,2,1,seed])
  k.box(x,y+.283,.116,1.401,.061,.053,wood,m.oak)
  k.add(thin,x,y-.71,.076,1.805,.101,.265,beam,m.oak)
  k.add(thin,x,y+.698,.107,1.861,.087,.33,beam,m.oak)
  k.add(thin,x,y+.739,.193,1.894,.057,.233,0x485762,e.dark,0,.178)
  k.box(x,y,.125,.073,1.191,.072,wood,m.upright)
  for(const d of sides){
    k.box(x+d*.362,y,.121,.036,1.177,.055,hue,m.upright)
    k.box(x+d*.194,y+.431,.113,.034,.287,.053,hue,m.upright)
    k.box(x+d*.489,y+.431,.113,.034,.287,.053,hue,m.upright)
    k.add(thin,x+d*.104,y-.147,.128,.066,.132,.069,gold,e.bronze)
    k.add(thin,x+d*.657,y+.599,.09,.085,.193,.243,beam,m.upright)
    if(shutters){
      k.add(thin,x+d*.872,y-.017,.044,.219,1.216,.101,hue,m.upright)
      for(let n=-4;n<=4;n++)k.add(thin,x+d*.872,y-.017+n*.119,.097,
        .193,.103,.046,wood,m.oak,0,-.315)
      for(const i of sides)k.box(x+d*.872,y-.017+i*.559,.115,.213,.037,.043,gold,e.bronze)
    }
  }
}

function endWall(k:Kit,x:number,z:number,h:number,j:number){
  const base=k.base.clone(),prev=k.near,d=j===0?-1:1
  k.base.multiply(new Matrix4().makeRotationY(d===1?0:pi).setPosition(x,0,z+2.615*d))
  const hue=j===0?0x985238:0x276360
  for(const u of [-3.491,-1.146,1.146,3.491])
    k.add(thin,u,h*.5+.143,.046,.184,h,.166,beam,m.upright)
  for(const y of [.369,h*.5+.133,h-.064]){
    k.add(thin,0,y,.032,7.228,.187,.153,wood,m.oak)
    k.box(0,y-.055,.116,7.23,.029,.022,0xbb824a,m.oak)
  }
  k.near=true
  for(const i of [-1,0,1])for(let n=0;n<2;n++)
    lattice(k,i*2.301,h*(.269+.488*n)+.126,347+5*i+j+n,hue,n===0)
  k.base.copy(base)
  k.near=prev
}

export function teaHouse(k:Kit,s:number,j:number,r:()=>number){
  const saved=k.base.clone(),near=k.near
  const z=-9+j*5.54,h=j%2===0?5.23:4.52,x=s*7.65
  const color=[0xf2d8b2,0xb86945,0xffe8c1,0xeaa368][j]
  k.box(x,h*.5+.14,z,7.27,h,5.23,color,j===1?masonry(7.27,h,5.23):finish.plaster)
  if(j===0 || j===3)endWall(k,x,z,h,j)
  k.base.multiply(new Matrix4().makeRotationY(-s*pi/2).setPosition(4.015*s,0,z))
  // The pitch starts at the ridge. Support and covering rotate around
  // the same centre. Ridge tiles bridge both courses without a gap.
  const run=2.743,rise=1.478,L=Math.hypot(run,rise),angle=Math.atan2(rise,run)
  for(const a of sides){
    k.add('b',a*run/2,h+.864,-3.635,L,.112,8.246,0x405460,e.dark,0,0,-a*angle)
    k.near=true
    k.add(a<0?westTiles:eastTiles,a*run/2,h+.864,-3.635,L+.015,1,8.256,0x476274,[93,0,a,x],0,0,-a*angle)
    k.near=near
    k.rod(a*run,h+.123,.507,0,h+1.605,.507,.164,beam,m.oak,stem)
    k.rod(a*run,h+.123,.576,0,h+1.605,.576,.051,0xd49558,m.oak,stem)
    for(let i=0;i<2;i++)
      k.rod(a*(.798+.817*i),h+.132,.239,a*(.798+.817*i),h+1.603-(.798+.817*i)*rise/run,.239,.126,wood,m.upright,stem)
  }
  for(let row=0;row<17;row++){
    const y=row*.088
    k.box(0,h+.135+y,-3.635,Math.max(.164,2*run*(1-y/rise)),.103,7.928,wood,m.oak)
  }
  k.rod(0,h+1.625,-7.81,0,h+1.625,.59,.22,ink,e.dark,stem)
  k.add(thin,0,h+.066,-3.635,5.532,.218,8.229,beam,m.oak)
  k.add(thin,0,1.42,.04,4.921,2.482,.148,beam,m.upright)
  k.add(thin,0,1.482,.129,4.731,2.201,.052,0x365659,[31,4,1,12+j])
  k.box(0,2.717,.811,5.485,.166,2.384,wood,m.oak)
  k.near=true
  for(const a of sides){
    k.add(thin,a*2.46,1.422,1.635,.221,2.478,.222,wood,m.upright)
    k.add(thin,a*2.46,.291,1.635,.315,.216,.311,cream,e.stone(.315,.216,.311))
    for(let i=0;i<3;i++)
      k.add(thin,a*2.46,2.414+.077*i,1.635,.315+.145*i,.081,.327+.134*i,beam,m.oak)
    k.rod(a*2.46,2.064,1.635,a*1.863,2.651,1.635,.118,wood,m.upright,stem)
    lamp(k,a*1.37,1.705)
    // The rear-facing joinery is also visible from outside the block.
    const front=k.base.clone()
    k.base.multiply(new Matrix4().makeRotationY(pi).setPosition(0,0,-7.27))
    for(let n=0;n<2;n++)lattice(k,a*1.327,h*(.269+.488*n)+.126,21+j+n,wood,false)
    k.base.copy(front)
  }
  for(let i=-5;i<=5;i++)k.box(i*.427,1.472,.177,.056,2.172,.06,wood,m.upright)
  const c=j%2?0x1c655e:0x983b26
  k.add(thin,0,3.294,.072,4.394,.991,.174,beam,m.oak)
  k.add(thin,0,3.294,.162,4.237,.91,.039,gold,e.bronze)
  sign(k,0,3.294,.184,4.165,.827,c,labels.indexOf(signs[j]))
  const height=h-3.902,y=3.821+height*.5
  k.add(thin,0,y,.024,4.719,height,.141,beam,m.upright)
  for(let i=-2;i<=2;i++){
    const u=i*.919
    k.box(u,y,.102,.862,height-.094,.091,0x3a5460,[31,2,1,317+j-i])
    k.box(u,y,.158,.027,height-.093,.027,0xc18b54,m.upright)
    for(const a of sides){
      k.box(u+a*.439,y,.137,.049,height-.043,.065,wood,m.upright)
      k.box(u,y+a*height*.285,.158,.858,.032,.029,0xb27442,m.oak)
    }
  }
  k.add(thin,0,3.829,.171,4.883,.069,.235,wood,m.oak)
  for(const d of sides){
    k.rod(2.192*d,h+.108,.434,2.469*d,3.596,.135,.105,beam,m.upright,stem)
    for(let a=0;a<4;a++)k.add(thin,2.389*d,3.975+.073*a,.115,.139,.051,.103,0xbe7843,m.oak)
  }
  streetWare(k,j,r)
  k.base.copy(saved)
  k.near=near
}

const plinth=turned([[0,0],[.375,0],[.375,.093],[.334,.139],[.344,.177],
  [.277,.224],[.246,.511],[.295,.544],[.295,.618],[.257,.657],[0,.657]])

export function streetGate(k:Kit){
  const near=k.near,base=k.base.clone()
  const z=11.37
  k.add(thin,0,4.42,z,7.45,.31,.72,wood,m.oak)
  k.add('wedge',0,5.09,z,8.13,1.21,1.96,ink)
  k.box(0,4.491,z,8.125,.113,1.965,beam,m.oak)
  k.near=true
  k.add(hipTiles,0,5.097,z,8.13,1.21,1.96,0x475b65,[93,0,2,29])
  for(const s of sides){
    const x=s*2.86
    k.add(plinth,x,.183,z,1,1,1,0xe1d4bb,e.stone(.76,.657,.76))
    k.add(stem,x,.836,z,.448,.098,.448,gold,e.bronze)
    for(let j=0;j<4;j++){
      k.add(thin,x,3.845+j*.128,z,.464+j*.373,.139,.459+j*.303,
        j%2?beam:wood,m.oak)
    }
    k.rod(x,3.164,z,x-.927*s,4.288,z,.146,wood,m.upright,stem)
    k.add(thin,2.274*s,3.911,11.747,.068,1.076,.158,beam,m.upright)
    k.add(thin,0,3.91+s*.496,11.763,4.584,.061,.16,gold,e.bronze)
    k.base.multiply(new Matrix4().makeTranslation(0,1.621,0))
    lamp(k,3.516*s,z)
    k.base.copy(base)
  }
  k.near=near
}
