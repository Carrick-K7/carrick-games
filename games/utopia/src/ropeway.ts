import { type Kit, ink, cream, gold, iron, paper, closeCastings, distantCanopies } from './kit.ts'
import { casting } from './casting.ts'
import { pi, sin, cos } from './math.ts'
import { passengerSeat } from './marineSeat.ts'
import { furnishing } from './houseSurface.ts'
import { paired, turn } from './aeroLoft.ts'
import { transitPane } from './transitGlass.ts'
import { cableLine, gauge, gondola, hanger, returnRope } from './places.ts'
import roller from './sheave.json' with { type: 'json' }
import reduced from './sheaveFar.json' with { type: 'json' }

const steel=0x516476,black=0x24303a,length=Math.hypot(49,34)
export const ropeRadius=.0305
function rollerFace(high:boolean){
  return casting(high?roller:reduced,464,168,'grooved-guide',add=>{
    add(0,0,35,-7,173,high?40:16)
    add(0,0,56,168,184,6)
    add(0,0,55,-16,0,6)
  })
}
export const rollerPart=rollerFace(true)
closeCastings.add(rollerPart)
distantCanopies.set(rollerPart,rollerFace(false))

// +X is downhill. At either terminal a level tangent becomes a
// horizontal return arc. Keep the clamp in the local cable plane.
export function gradient(u:number) {
  const a=Math.max(0,u-.0001),b=Math.min(1,u+.0001)
  return Math.atan2(cableLine(a,0).y-cableLine(b,0).y,(b-a)*length)
}
export function saddles(k:Kit,u:number,s:number){
  // The axle sits one groove radius plus one cable radius away from
  // the rope, along the normal at each contact. Steel cheeks stay
  // outside the tyre. The open underside leaves the hanger clear.
  const cs=cableLine(u,0)
  const high=(q:number)=>cableLine(q,0).y-cs.y
  for(const delta of [-.302,0,.302]){
    const v=u-delta/length,a=gradient(v)
    const x=delta-.123*sin(a),y=high(v)+.123*cos(a)
    k.add(rollerPart,x,y,s*gauge-.042,.232,.232,.084,0xdfa644,49)
    k.rod(x,y,s*gauge-.148,x,y,s*gauge+.148,.036,ink,49)
    for(const j of [-1,1]){
      const z=s*gauge+j*.111
      k.rod(x,y,z,delta,.405+high(v),z,.064,steel,49,'b')
      k.rod(delta,.405+high(v),z,0,.491,z,.073,steel,49,'b')
      k.add('c',x,y,z,.093,.047,.093,ink,49,0,pi/2)
      k.add('post',x,y,z+j*.024,.061,.019,.061,iron,49,0,pi/2)
    }
  }
  k.box(0,.498,s*gauge,.334,.101,.417,black)
}

// The groove is open underneath. The travelling jaw passes below the
// pulley rim, while the inside of the rope runs on the land at 2.2695.
export const rim=paired('terminal-pulley',(g,h)=>{
  const section=[[2.137,.001],[2.2695,.001],[2.271,.012],[2.277,.024],
    [2.289,.042],[2.283,.089],[2.142,.089],[2.125,.068],[2.125,.019],[2.137,.001]]
  g.patch(h?144:64,section.length-1,(u,v)=>{
    const [r,y]=section[Math.round(v*(section.length-1))]
    return [r*cos(turn*u),y,r*sin(turn*u)]
  },true)
})
export function drive(k:Kit){
  k.add(rim,0,4.27,0,1,1,1,0xe29b39,49)
  for(let i=0;i<12;i++){
    const a=turn*i/12
    k.rod(.497*cos(a),4.408,.497*sin(a),2.175*cos(a),4.289,2.175*sin(a),.122,steel,49,'b')
    k.cyl(.899*cos(a),4.635,.899*sin(a),.062,.082,iron,49)
  }
  for(const s of [-1,1]){
    k.box(2.875,4.643,2.791*s,2.365,.214,.357,steel,49)
    for(const x of [1.962,2.346,2.732,3.118,3.504,3.89]){
      k.add('c',x,4.63,s*2.794,.276,.403,.276,black,50,0,pi/2)
      k.add('c',x,4.631,s*3.003,.139,.041,.139,iron,49,0,pi/2)
    }
    k.box(3.014,4.778,s*2.792,2.23,.174,.32,cream)
    k.box(1.42,.217,s*3.628,5.577,.022,.322,ink,50)
    for(let i=0;i<21;i++)k.box(-1.18+i*.26,.232,3.605*s,.087,.016,.16,0xf0b93e)
    k.rod(.291,4.55,s*4.239,1.845,4.694,s*2.849,.065,steel,49)
  }
}
// Keep the two exact platform breaks as knots. Uniform subdivision
// alone misses a change of slope near the lower return by centimetres.
function ropeSections(){
  const knots=[0,1.65/length,14.67/length,.25,.5,.75,1-14.67/length,1-6.24/length,1]
  const result=[0]
  function chord(a:number,b:number){
    const y=cableLine(a,0).y,h=cableLine(b,0).y
    const error=Math.max(...[.25,.5,.75].map(q=>Math.abs(cableLine(a+(b-a)*q,0).y-y-(h-y)*q)))
    const m=(a+b)*.5
    if(b-a>.025||error>.000374){chord(a,m);chord(m,b)}
    else result.push(b)
  }
  for(let i=1;i<knots.length;i++)chord(knots[i-1],knots[i])
  return result
}
export const ropeKnots=ropeSections()
export const curveCount=96
export function haul(k:Kit){
  k.at()
  for(const s of [-1,1])for(let i=1;i<ropeKnots.length;i++){
    const a=cableLine(ropeKnots[i-1],s),b=cableLine(ropeKnots[i],s)
    k.rod(a.x,a.y,a.z,b.x,b.y,b.z,2*ropeRadius,ink,49,'pole')
  }
  for(const u of [0,1])for(let i=0;i<curveCount;i++){
    const a=returnRope(u,pi*i/curveCount),b=returnRope(u,pi*(i+1)/curveCount)
    k.rod(a.x,a.y,a.z,b.x,b.y,b.z,2*ropeRadius,ink,49,'pole')
  }
}

// The two jaw shoes pivot independently across the break in grade.
export const jawSpan=.129
export const halfStep=38*jawSpan/(length+pi*gauge)

export function jawPath(t:number,i:number,d:number){
  const p=gondola(t,i),q=gondola(t+halfStep*d,i)
  for(const u of [1.65/length,1-6.24/length]){
    if((p.u-u)*(q.u-u)<0){
      const mid=cableLine(u,p.side)
      return [p,{...mid,y:mid.y-hanger},q]
    }
  }
  return [p,q]
}
function clamp(k:Kit,t:number,i:number,d:number){
  const path=jawPath(t,i,d)
  for(let j=1;j<path.length;j++){
    const p=path[j-1],b=path[j]
    const run=Math.hypot(b.x-p.x,b.z-p.z)
    if(run<.00001)continue
    const al=Math.atan2(b.y-p.y,run)
    const yaw=Math.atan2(p.z-b.z,b.x-p.x)
    const c=cos(al),l=sin(al),h=run/c
    k.at(p.x,p.y+hanger,p.z,yaw).grade(al)
    k.box(.5*h,-.061,0,h+.012,.059,.104,iron,49)
    for(const s of [-1,1])k.box(.5*h,-.033,s*.041,h+.006,.034,.026,black,49)
    if(h>.06)k.add('c',h*.696,-.061,0,.042,.137,.042,0xc5c6af,49,0,pi/2)
    if(j===1)k.rod(0,-.077,0,-.101*l,-.101*c,0,.049,steel,49)
    else k.add('c',0,-.063,0,.063,.122,.063,iron,49,0,pi/2)
  }
}
export function cableCars(k:Kit,t:number){
  for(let i=0;i<8;i++){
    const p=gondola(t,i),paint=i%2?0xebac3c:0xd94a35
    k.at(p.x,p.y,p.z,p.yaw)
    // Retain the surveyed 2.31 x 1.846 x 1.75 cabin envelope. The
    // lower bumper and roof have separate soft-edged profiles.
    k.add('round',0,-.815,0,2.162,.216,1.569,ink,50)
    const fine=k.nearOrigin(21)
    k.add('round',0,-.685,0,2.198,.146,1.586,paint,48)
    k.box(0,-.61,0,2.113,.018,1.501,0x745337,furnishing.oak)
    for(const s of [-1,1]){
      k.box(0,-.545,.767*s,2.223,.432,.072,paint,48)
      k.box(s*1.071,-.545,0,.081,.432,1.464,paint,48)
      k.box(0,-.309,s*.756,2.209,.082,.099,cream,48)
      k.box(s*1.052,-.309,0,.105,.082,1.413,cream,48)
      if(fine){
        k.box(0,-.315,s*.812,.741,.075,.032,iron,49)
        k.box(0,-.347,s*.82,.77,.017,.039,gold,49)
        for(const d of [-1,1]){
          k.box(d*.372,-.524,s*.809,.022,.366,.027,steel,49)
          k.box(d*.355,-.364,s*.823,.047,.038,.026,iron,49)
          k.box(d*.897,-.556,s*.808,.274,.062,.025,steel,49)
          k.add('c',d*.963,-.555,s*.826,.044,.033,.044,cream,49,0,pi/2)
        }
        k.box(0,-.535,s*.808,.012,.374,.022,black,50)
      }
    }
    k.add('round',0,.742,0,2.283,.128,1.709,paper,48)
    k.add('round',0,.832,0,1.913,.099,1.249,steel,49)
    k.add('round',0,.659,0,2.017,.058,1.428,0xe9dcac,3)
    for(const s of [-1,1]){
      k.add(transitPane,0,.202,.764*s,2.071,.962,1,0x295376,0,s<0?pi:0)
      k.add(transitPane,1.041*s,.202,0,1.514,.961,1,0x275978,0,s*pi/2)
      k.box(.071*s,.207,.779,.031,.943,.022,black)
      for(const j of [-1,1]){
        k.add('round',s*1.014,.193,j*.738,.102,1.043,.109,black,49)
        k.box(j*.41,.214,.768*s,.043,.948,.043,steel,49)
        k.cyl(j*.336,.138,s*.644,.033,.988,steel,49)
        k.rod(j*.336,-.348,s*.635,j*.336,-.348,s*.748,.055,steel,49)
        k.rod(j*.336,.608,s*.635,j*.336,.608,s*.768,.055,steel,49)
        k.box(s*.633,.208,j*.798,.337,.031,.041,cream,49)
      }
      k.box(1.056*s,.204,0,.042,.973,.047,black)
      k.box(.979*s,-.301,0,.056,.051,1.371,iron,49)
      if(fine){
        for(let j=-1;j<=1;j++)passengerSeat(k,s*.737,-.601,j*.464,j===0,true,-s,j)
        for(const v of [-1,1]){
          k.box(s*.922,-.34,v*.572,.096,.254,.049,steel,49)
          k.box(s*.748,-.369,v*.572,.522,.044,.059,iron,49)
        }
        k.box(s*.746,-.356,0,.144,.061,1.337,steel,49)
      }else{
        k.add('round',s*.733,-.29,0,.422,.125,1.391,0x23425a,50)
        k.add('round',s*.906,-.078,0,.118,.455,1.38,0x254c64,50,0,0,-s*.139)
        k.box(.879*s,.075,0,.137,.11,1.244,cream,50)
      }
      k.box(0,.585,s*.771,2.021,.085,.056,paint,48)
      k.box(0,-.742,s*.794,1.978,.044,.056,black,50)
      k.box(1.102*s,-.558,0,.051,.081,.754,black,50)
      k.box(1.126*s,-.558,0,.037,.044,.361,gold,9)
      k.rod(s*.661,.822,0,s*.078,1.121,0,.081,steel,49,'b')
      k.cyl(s*.618,.859,0,.112,.066,iron,49)
    }
    k.add('c',0,1.072,0,.211,.243,.211,ink,49,0,pi/2)
    k.rod(0,1.078,0,0,hanger-.09,0,.093,steel,49)
    k.cyl(0,1.391,0,.123,.293,iron,49)
    k.cyl(0,hanger-.199,0,.119,.249,steel,49)
    k.add('c',0,hanger-.096,0,.101,.145,.101,ink,49,0,pi/2)
    for(const d of [-1,1])clamp(k,t,i,d)
  }
  k.at()
}
