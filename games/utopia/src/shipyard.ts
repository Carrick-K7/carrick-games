import { type Kit, ink, paper, cream, iron } from './kit.ts'
import { pi, sin, cos } from './math.ts'
import { bridge, passengerSeat } from './marineSeat.ts'
import { paired, mix } from './aeroLoft.ts'
import { furnishing } from './houseSurface.ts'
import { transitPane } from './transitGlass.ts'
import { sea } from './water.ts'

type Hull={length:number,beam:number,draft:number,bulwark:number,bow:number,stern:number}
const passenger={length:5.21,beam:1.982,draft:.341,bulwark:.49,bow:.249,stern:.812}
const ferry={length:6.541,beam:.609,draft:.367,bulwark:.476,bow:.163,stern:.794}
const freighter={length:10.34,beam:3.584,draft:.586,bulwark:.724,bow:.168,stern:.891}
const barge={length:5.476,beam:2.136,draft:.325,bulwark:.421,bow:.121,stern:.936}
export const sections=[passenger,passenger,passenger,ferry,freighter,barge]
export function frame(h:Hull,t:number){
  const x=h.length*(t-.5)
  const edge=t
  const half=.5*h.beam*(1-(1-h.stern)*(1-t)**6)*(1-.974*edge**(h===barge?17:h===freighter?17:5.71))
  return {x,half,lift:h.bow*t**8+.037*(1-t)**6}
}
// One closed, flared profile per ship type, with a transom at the stern
// and a raked stem. Split paint bands repeat the same station function.
function loft(h:Hull,profile:number[][],name:string){
  const n=profile.length
  return paired(name,(g,hi)=>{
    const count=hi?64:24
    g.patch(count+2,n,(u,v)=>{
      const i=Math.round(u*(count+2)),t=Math.min(1,Math.max(0,(i-1)/count))
      const {x,half,lift}=frame(h,t)
      const cap=!i||i===count+2
      const [w,y]=cap?[0,(profile[0][1]+Math.max(...profile.map(p=>p[1])))*.5]:
        profile[Math.round(v*n)%n]
      const rake=t**4*Math.max(0,h.bulwark-y)*.411
      return [x-rake,y+lift,half*w]
    })
  })
}
function details(h:Hull){
  const D=h.draft,B=h.bulwark
  const starboard=[[0,-D],[.356,-D*.927],[.625,-D*.784],[.826,-D*.541],[.924,-D*.266],
    [.949,0],[.989,B*.56],[1,B-.056],[.988,B],[0,B]]
  const stripe=.949+( .989-.949)*.227
  return {
    hull:loft(h,[...starboard,...starboard.slice(1,-1).reverse().map(([x,y])=>[-x,y])],'hull'),
    stripe:loft(h,[[0,-.084],[.948,-.084],[stripe+.006,B*.128],[-stripe-.006,B*.128],[-.948,-.084]],'boot-line'),
    deck:loft(h,[[0,B-.006],[.987,B-.006],[.985,B+.026],[.937,B+.043],
      [-.937,B+.043],[-.985,B+.026],[-.987,B-.006]],'teak-deck'),
  }
}
export const yards=[passenger,ferry,freighter,barge].map(details)
const steel=0xc9d2d2,blue=0x236981,ochre=0xf5a947,red=0xe45836
export function lifeRing(k:Kit,x:number,y:number,z:number){
  for(let i=0;i<16;i++){
    const a=i*pi/8,b=a+pi/8
    k.rod(x+.222*cos(a),y+.222*sin(a),z,x+.222*cos(b),y+.222*sin(b),z,.084,i%4?red:cream,48,'pole')
  }
  k.box(x,y-.146,z,.243,.054,.048,ink)
}

export function gunwale(k:Kit,h:Hull,from:number,to:number,y:number,n:number){
  for(const s of [-1,1]){
    let p=frame(h,from)
    for(let i=0;i<=n;i++){
      const q=frame(h,mix(from,to,i/n))
      const foot=h.bulwark+q.lift+.026,z=q.half*.916*s
      k.cyl(q.x,foot+y*.5,z,.032,y+.022,steel,49)
      if(i)for(const v of [.51,1])k.rod(p.x,h.bulwark+.026+p.lift+v*y,.916*p.half*s,q.x,foot+v*y,z,
        v===1?.035:.023,steel,49,'pole')
      p=q
    }
  }
}
export function cabin(k:Kit,x:number,floor:number,length:number,width:number,height:number,n:number,cap:number){
  const mid=floor+.666*height,l=length*.5,w=width*.5
  // Hollow coaming. The raised gunwale should not fill the saloon.
  const fine=k.nearOrigin(30),y=floor+.042
  k.add('round',x,floor+.011,0,length,.052,width,paper,48)
  k.box(x,floor+.037,0,length-.068,.01,width-.071,0x886240,furnishing.oak)
  for(const side of [-1,1]){
    k.box(x,floor+.19*height,side*(w-.031),length,.38*height,.062,paper,48)
    k.box(x+side*(l-.031),floor+.19*height,0,.062,.38*height,width-.124,paper,48)
    k.box(x,mid-.265*height,side*(w-.017),length+.032,.081*height,.078,blue,48)
    k.box(x+side*(l-.027),mid-.265*height,0,.086,.081*height,width-.112,blue,48)
    if(fine){
      k.box(x,floor+.064,side*(w-.072),length-.117,.062,.033,iron,49)
      k.box(x,floor+.44*height,side*(w-.026),length,.019,.094,steel,49)
      k.box(x,floor+.903*height,side*(w-.026),length,.024,.083,steel,49)
    }
  }
  bridge(k,x+l-.074,y,Math.min(1.35,(height-.183)/.809),fine)
  k.add('round',x,floor+height,0,length+.181,.131,width+.137,cap,48)
  k.box(x,floor+height-.083,0,length-.193,.034,width-.167,cream,3)
  for(const s of [-1,1]){
    k.add(transitPane,x,mid,s*(w-.017),length-.079,.592*height,1,0x447891,0,s<0?pi:0)
    k.add(transitPane,x+s*(l-.023),mid,0,width-.067,.592*height,1,0x386689,0,s*pi/2)
    for(let j=0;j<=n;j++){
      const q=x+(length-.076)*(j/n-.5)
      k.box(q,mid,s*(w-.031),.062,height*.639,.083,cream,49)
    }
    k.box(x+s*(l-.028),mid,0,.069,height*.631,.061,steel,49)
    if(fine){
      for(let j=0;j<n;j++){
        const q=x+(length-.076)*((j+.5)/n-.5)
        k.add('round',q,floor+height-.102,(w-.143)*s,.384,.024,.044,cream,16)
      }
      const s0=floor+height*.448
      k.rod(x+l+.009,s0,s*.113,x+l+.006,s0+.348*height,s*.359,.019,iron,49)
      k.rod(x+l+.011,s0+.18*height,s*.359,x+l+.011,s0+.423*height,s*.359,.023,ink,50)
    }
  }
}
function cushions(k:Kit,n:number,x:number,y:number,z:number){
  const fine=k.nearOrigin(24)
  for(const s of [-1,1])for(let j=0;j<n;j++)
    passengerSeat(k,x+j*.491,y+.042,z*s,!!(j%2),fine)
}
function masthead(k:Kit,x:number,y:number){
  k.cyl(x,y+.511,0,.064,1.067,steel,49)
  k.box(x,y+.66,0,.099,.087,.699,iron,49)
  k.cyl(x,y+1.055,0,.133,.097,0xffcf71,9)
  k.add('round',x,y+.774,0,.316,.097,.422,paper,48)
}
function catamaran(k:Kit){
  k.add('round',0,.549,0,6.21,.152,2.507,cream,48)
  k.add('round',0,.64,0,6.199,.055,2.457,0xc08956,furnishing.oak)
  cabin(k,-.031,.659,4.441,2.119,1.345,6,paper)
  cushions(k,6,-1.896,.659,.712)
  for(const s of [-1,1]){
    k.box(-.031,1.051,1.063*s,4.333,.131,.061,blue,48)
    lifeRing(k,-1.321,1.081,s*1.151)
    for(const x of [-2.967,-2.455,2.361,2.967])k.cyl(x,.927,s*1.144,.049,.557,steel,49)
    for(const x of [-2.697,2.676]){
      k.box(x,1.208,1.149*s,.679,.042,.046,steel,49)
      k.box(x,.936,1.149*s,.679,.027,.032,steel,49)
    }
    for(const x of [-2.357,2.225]){
      k.cyl(x,.718,.879*s,.064,.16,iron,49)
      k.box(x,.806,.879*s,.169,.047,.061,iron,49)
    }
    k.add('round',1.944,2.091,1.03*s,.249,.094,.17,ink)
    k.ball(1.997,2.167,1.031*s,.123,.121,.111,s<0?red:0x36cd8f,9)
    k.add('round',-.831,2.174,s*.489,1.281,.235,.671,red,48)
    k.box(-.845,2.303,.489*s,.149,.033,.642,paper)
  }
  for(const x of [-2.97,2.967])for(const y of [.936,1.208])k.box(x,y,0,.041,.043,2.307,steel,49)
  masthead(k,.492,2.063)
}
export function carrier(k:Kit,h:Hull,style:number){
  const y=h.bulwark+.039
  const small=style===5
  const x=small?-1.771:-3.57
  cabin(k,x,y,small?1.36:2.269,small?1.611:2.926,small?1.159:2.157,small?3:4,small?ochre:paper)
  masthead(k,x,y+(small?1.221:2.215))
  gunwale(k,h,.013,.243,.391,5)
  gunwale(k,h,.882,.988,.375,5)
  if(small){
    for(let i=0;i<3;i++){
      const X=-.447+i*1.108,c=[0x4475a0,0xd98943,0x579868][i]
      k.add('round',X,y+.375,0,1.041,.749,1.695,c,48)
      k.add('round',X,y+.792,0,1.055,.096,1.714,0xb9c8c4,49)
      for(const s of [-1,1]){
        k.box(X,y+.352,s*.851,.895,.549,.021,c,48)
        for(const d of [-1,1])k.box(X+.446*d,y+.351,s*.85,.049,.697,.044,steel,49)
        k.box(X,y+.842,s*.619,.215,.041,.069,ink)
      }
    }
  }else{
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      const X=-1.275+2.113*i,Z=(j-1)*.992
      for(let v=0;v<(i===2?1:2);v++){
        const H=y+.472+v*.934
        const c=[0xcf613d,0xcf9634,0x4f968e,0xa84433][(i+2*j)%4]
        k.box(X,H,Z,2.067,.929,.951,c,48)
        for(const s of [-1,1]){
          if(j===1||Math.sign(j-1)!==s)continue
          for(let m=-6;m<=6;m++)
            k.box(X+m*.151,H,Z+s*.481,.076,.822,.019,c,49)
          for(const a of [-1,1]){
            k.box(X+a*1.002,H,Z+s*.481,.054,.924,.037,c,49)
            k.box(X,H+a*.433,Z+s*.481,2.058,.055,.038,c,49)
          }
        }
        if(i===2||i===1&&v===1)for(const s of [-1,1]){
          k.cyl(X+1.047,H,Z+s*.26,.036,.816,steel,49)
          k.box(X+1.066,H-.192,Z+s*.222,.023,.049,.104,ink)
        }
      }
    }
    // A folded knuckle boom clears the forward row of containers.
    k.cyl(4.324,y+.357,0,.59,.74,ink,49)
    k.cyl(4.324,y+.886,0,.381,.367,ochre,48)
    k.rod(4.324,y+1.006,0,4.059,y+1.916,0,.23,ochre,48)
    k.rod(4.193,y+.913,0,3.973,y+1.644,0,.084,iron,49)
    k.rod(4.065,y+1.914,0,2.841,y+1.676,0,.169,ochre,48)
    k.rod(2.841,y+1.676,0,2.841,y+1.284,0,.026,ink)
    k.add('lowring',2.841,y+1.226,0,.138,.138,.424,iron,49)
  }
  for(const s of [-1,1]){
    lifeRing(k,x,y+.486,(small?.878:1.537)*s)
    k.add('round',x,y+.151,(small?.854:1.501)*s,.608,.066,.067,steel,49)
  }
}
export const waterLine=(t:number,x:number)=>sea+.02+sin(t*1.43+x)*.046
export function floating(k:Kit,x:number,z:number,a:number,t:number,style:number){
  k.at(x,waterLine(t,x),z,a)
  const kit=yards[Math.max(0,style-2)],h=sections[style]
  for(const offset of style===3?[-.94,.94]:[0]){
    const col=style===3?0x154b63:style===5?0x156d70:style===4?0x194959:style?paper:0x195577
    k.add(kit.hull,0,0,offset,1,1,1,col,48)
    k.add(kit.stripe,0,0,offset,1,1,1,style===3?ochre:red,48)
    k.add(kit.deck,0,0,offset,1,1,1,0xac7545,furnishing.oak)
  }
  if(style===3)catamaran(k)
  else if(style===4||style===5)carrier(k,h,style)
  else {
    cabin(k,-.439,.532,2.804,1.51,.915,4,style===1?red:paper)
    cushions(k,3,-1.525,.532,.409)
    gunwale(k,h,.035,.976,.398,13)
    for(const s of [-1,1]){
      for(const x of [-1.168,-.121,.76]){
        k.add('disc',x,.718,s*.784,.179,.054,.179,iron,49,0,pi/2)
        k.add('c',x,.718,s*.821,.138,.045,.138,ink,52,0,pi/2)
      }
      k.rod(-1.821,.698,s*.842,-2.044,.173,s*.979,.124,paper,50)
      k.rod(.708,.667,s*.871,.601,.227,s*.909,.119,paper,50)
    }
    if(style===2)rig(k)
    else masthead(k,-.776,1.511)
  }
}

// A bent main and a smaller forward jib. Sewn foot, luff and leech share
// the same parametric surface so each batten ends on the outer seam.
export function clothPoint(main:boolean,u:number,t:number):[number,number,number]{
  const dx=main?-1:1
  const span=main?2.041:1.738
  return [.23+dx*(.054+u*mix(span,.042,t)),mix(main?1.772:1.624,main?5.889:5.677,t),
    (main?.277:.189)*sin(pi*u)*sin(pi*(.94*t))*(1-t)]
}
function canvas(main:boolean,stripe:boolean){
  return paired('wind-filled-sail',(g,h)=>{
    const lo=stripe?.364:0,hi=stripe?.451:1
    for(const s of [-1,1])g.patch(h?32:10,stripe?(h?6:2):(h?43:12),(u,v)=>{
      const [x,y,z]=clothPoint(main,u,mix(lo,hi,v))
      return [x,y,z+(stripe?.018:.011)*s]
    },main?s>0:s<0)
  })
}
const sails=[true,false].map(q=>[canvas(q,false),canvas(q,true)])
function rig(k:Kit){
  k.cyl(.23,3.761,0,.086,4.682,cream,49)
  k.rod(.23,1.746,0,-1.946,1.746,0,.067,iron,49)
  k.rod(.23,1.612,0,2.041,1.612,0,.059,iron,49)
  k.box(.23,4.187,0,.049,.048,1.175,steel,49)
  for(const s of [-1,1]){
    k.rod(.23,6.04,0,.23,4.18,s*.563,.019,ink,50,'pole')
    k.rod(.23,4.18,s*.563,.19,.566,s*.762,.022,steel,49,'pole')
    k.add('round',.191,.549,s*.762,.161,.067,.149,ink)
  }
  for(const [i,[sheet,band]]of sails.entries()){
    const main=!i
    k.add(sheet,0,0,0,1,1,1,main?cream:paper,[99,16,1])
    k.add(band,0,0,0,1,1,1,main?ochre:blue,48)
    for(const v of [0,1]){
      const lo=clothPoint(main,v,0),hi=clothPoint(main,v,1)
      k.rod(...lo,...hi,.026,steel,49,'pole')
      k.rod(...hi,.23,6.027,0,.02,ink,50,'pole')
      if(v)k.rod(...lo,main?-2.258:2.189,main?.544:.602,0,.021,ink,50,'pole')
    }
    for(const t of [.341,.57,.802])for(let j=0;j<8;j++)
      k.rod(...clothPoint(main,j/8,t),...clothPoint(main,(j+1)/8,t),.029,0xdbc7ae,48,'pole')
  }
}
