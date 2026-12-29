import { type Kit, cream, gold, ink, iron, paper } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'
import { finish } from './finishes.ts'
import { ring, shell, stem, thin } from './civicObjects.ts'
import { sampleCup, visitorChair } from './workplaces.ts'

export const tiers=Array.from({length:3},(_,i)=>({
  start:-1.032+i*1.43, z:-.593+i*1.43, top:.218+.152*(i+1),
}))

const cedar=0xb67243, trim=0x754939, jade=0x215852, metal=0x52616a

// One sawtooth profile for the two banks of seats, the centre aisle,
// and the outside return rails. Each tread should land at the next desk.
export function lecture(k:Kit,back:boolean) {
  for(const {start,z,top} of tiers){
    for(const s of [-1,1]){
      const x=s*2.011
      k.box(x,(.218+top-.041)*.5,start+.715,3.152,top-.259,1.43,trim,m.upright)
      k.box(x,top-.0205,start+.715,3.152,.041,1.43,cedar,m.oak)
      k.box(x,top-.036,start-.008,3.15,.029,.016,0xd6a25d,e.bronze)
      // Wall-side rail. Joints bolt through the stringer, not the seats.
      const side=s*3.535
      k.add(stem,side,top+.243,z,.038,.486,.038,metal,e.dark)
      k.add(stem,side,top+.013,z,.101,.026,.101,iron,e.steel)
      for(const a of [-1,1]){
        k.add(thin,x+a*1.293,top+.26,z,.066,.52,.439,metal,e.dark)
        k.add(thin,x+a*1.293,top+.019,z,.117,.038,.508,ink,e.steel)
      }
      k.add(thin,x,top+.548,z,2.971,.061,.604,0xce915a,m.oak)
      k.add(thin,x,top+.368,z-.219,2.733,.276,.052,0x965735,m.upright)
      k.box(x,top+.583,z-.264,2.864,.016,.028,trim,finish.rail)
      for(let j=-1;j<=1;j++){
        const u=x+j*.891
        visitorChair(k,u,z+.604,1,s>0?0x25706c:0x2d6363,top)
        if(j===s){
          k.add(thin,u,top+.606,z,.412,.055,.278,j>0?jade:0xca5d42,m.oak)
          k.box(u,top+.604,z+.14,.397,.037,.006,cream,m.page)
          k.box(u,top+.634,z-.039,.284,.003,.043,cream)
          sampleCup(k,u+.298,top+.5785,z-.044)
        } else {
          for(const a of [-1,1]){
            const v=u+.116*a
            k.add(thin,v,top+.589,z,.231,.021,.308,paper,m.page)
            for(let row=0;row<5;row++)
              k.box(v-.009,top+.601,z+row*.046-.103,row===4?.084:.16,.003,.008,row?iron:jade)
          }
          k.rod(u+.27,top+.591,z-.108,u+.331,top+.591,z+.097,.019,ink,e.dark,'pole')
        }
      }
    }
    for(const j of [0,1]){
      const y=top-(1-j)*.076, f=start+.715*j
      k.box(0,(.218+y)*.5,f+.3575,.87,y-.218,.715,0xad774e,m.oak)
      k.box(0,y-.017,f-.009,.864,.026,.018,gold,e.bronze)
      for(const s of [-1,1])k.box(s*.343,y-.018,f-.019,.092,.019,.006,cream,3)
    }
  }
  for(const s of [-1,1]){
    const x=s*3.535
    k.rod(x,tiers[0].top+.488,tiers[0].z, x,tiers[2].top+.488,tiers[2].z,.053,cedar,m.oak,stem)
    for(const i of [0,2]) k.ball(x,tiers[i].top+.488,tiers[i].z,.062,.062,.062,cedar,m.oak)
  }
  const x=-1.552,z=-2.106
  k.add(thin,x,.497,z,1.791,.558,.617,trim,m.oak)
  k.add(thin,x,.79,z,2.025,.071,.801,0xd99c63,m.oak)
  for(let i=-6;i<=6;i++) k.box(x+i*.128,.51,z+.32,.062,.442,.033,cedar,m.upright)
  k.add(thin,x,.52,z+.344,.63,.283,.034,jade,e.steel)
  k.add(ring,x,.52,z+.369,.187,.187,.101,gold,e.bronze)
  k.add(thin,x-.383,.84,z,.417,.029,.267,cream,m.page)
  k.add(stem,x+.52,.844,z,.162,.037,.162,ink,e.dark)
  k.rod(x+.52,.857,z,x+.473,1.147,z+.123,.019,iron,e.steel,'pole')
  k.add(shell,x+.472,1.159,z+.134,.055,.081,.057,ink,e.dark,0,.48)
  if(!back)return
  // A drafting lesson. The tangent and the two radii meet the same circle.
  k.add(thin,0,1.702,-3.588,6.419,1.611,.177,trim,m.oak)
  k.box(0,1.702,-3.494,6.259,1.462,.034,jade,finish.plaster)
  k.box(0,.974,-3.443,6.294,.059,.172,cedar,finish.rail)
  for(const i of [-1,1])k.box(i*2.22,1.04,-3.432,.211,.073,.105,0x765444,m.oak)
  for(const i of [0,1,2])k.rod(-.521+i*.162,1.016,-3.423,-.397+i*.162,1.016,-3.423,.025,i?paper:gold)
  const line=(x:number,y:number,u:number,v:number,c=cream)=>k.rod(x,y,-3.464,u,v,-3.464,.016,c,0,'pole')
  k.add(ring,1.399,1.714,-3.463,.861,.861,.084,cream)
  line(.688,1.318,2.126,1.318)
  line(1.399,1.714,1.399,1.318,gold)
  line(1.399,1.714,1.712,1.957,gold)
  line(1.712,1.957,2.208,1.318)
  for(let j=0;j<5;j++){
    const y=2.193-j*.187
    for(let i=0;i<(j%2?3:4);i++){
      const x=-2.359+.548*i
      line(x,y,x+.372+.061*Math.cos(i+j),y,j?paper:gold)
      if(i===1)line(x+.193,y-.049,x+.193,y+.051)
    }
  }
}
