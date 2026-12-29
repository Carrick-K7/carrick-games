import { type Kit, cream, iron, ink, paper } from './kit.ts'
import { transitPane } from './transitGlass.ts'
import { pi, cos, sin } from './math.ts'
import { mix, paired } from './aeroLoft.ts'

const teal=0x24576b,steel=0x92a8b0,amber=0xf7bb65
export const vault=(x:number)=>6.05+2.59*cos(x*pi/21)
const strips=[[-10.62,-4.72],[-4.72,-2.36],[-2.36,2.36],[2.36,4.72],[4.72,10.62]]
function panel(light:boolean){
  return paired(light?'rooflight':'terminal-vault',(g,h)=>{
    for(const [i,[a,b]] of strips.entries()){
      if(Boolean(i%2)!==light)continue
      const steps=h?40:12
      // Sweep the closed section in Z. Return the lower liner toward
      // the same eave so the fascia has thickness in a low-angle approach.
      for(const s of [-1,1]){
        const offset=s*.134
        g.patch(2,steps,(u,v)=>{
          const x=mix(a,b,v)
          return [x,vault(x)+offset,mix(-51.58,51.58,u)]
        },s<0)
        const x=s===1?b:a
        g.patch(1,2,(u,v)=>[x,vault(x)+mix(-.134,.134,u),mix(-51.58,51.58,v)],s<0)
        g.patch(steps,1,(u,v)=>{
          const X=mix(a,b,u)
          return [X,vault(X)+mix(-.134,.134,v),51.58*s]
        },s<0)
      }
    }
  })
}
const roof=panel(false),skylight=panel(true)
export function concourseRoof(k:Kit){
  k.add(roof,0,0,0,1,1,1,0xeeeade,48)
  k.add(skylight,0,0,0,1,1,1,0x5f8ea1,52)
  for(const x of [-10.62,-7.459,-4.72,-3.54,-2.36,0,2.36,3.54,4.72,7.459,10.62]){
    k.box(x,vault(x)+.146,0,.061,.076,103.216,steel,49)
  }
  for(let j=-51;j<=51;j+=3){
    const major=j%9===0
    for(let i=-10;i<10;i++){
      const a=i*1.062,b=a+1.062
      k.rod(a,vault(a)+.143,j,b,vault(b)+.143,j,major?.184:.074,paper,49,'pole')
      if(major) k.rod(a,vault(a)-.138,j,b,vault(b)-.138,j,.126,steel,49,'pole')
    }
  }
  for(const s of [-1,1]){
    for(let j=-9;j<9;j++){
      const x=(j+.5)*1.18,h=vault(x)-.102
      k.box(x,h*.5+.209,s*51.61,1.18,h-.418,.211,0x558396,[1,1,3,31])
      k.rod(x-.59,vault(x-.59),s*51.61,x+.59,vault(x+.59),s*51.61,.376,paper,48)
      k.box(x-.581,h*.5+.209,s*51.711,.064,h-.418,.092,steel,49)
    }
    for(let j=-20;j<=20;j++){
      const x=s*8.443,z=2.5*j,upper=vault(x)-.102
      const sill=Math.abs(z)>11?5.5:4.665
      k.box(x,(sill+upper)/2,z,.081,upper-sill,2.486,ink,49)
      k.add(transitPane,x+s*.059,(sill+upper)/2,z,2.437,upper-sill-.079,1,0x507994,0,s*pi/2)
      k.box(x+s*.093,(sill+upper)/2,z-1.238,.127,upper-sill,.076,paper,49)
      if(Math.abs(z)>12){
        k.box(x+s*.038,1.786,z,.106,2.348,.053,steel,49)
        k.box(x+s*.038,4.238,z,.106,2.518,.053,steel,49)
      }
    }
    for(const y of [1.03,2.85,4.13,5.487,6.209])
      k.box(8.514*s,y,0,.109,.062,101.806,steel,49)
    for(const z of [-47,-29,-8,8,29,47]){
      k.rod(s*10.603,6.103,z,s*8.587,5.288,z,.139,iron,49)
      k.cyl(s*8.588,2.71,z,.146,5.287,steel,49)
    }
  }
}


export const deck=4.6645
export const lanes=[-10.5,-8,-5.5,-3,3,5.5,8,10.5]
const blue=0x275670,lens=0x307280
export function checkIn(k:Kit,a:number){
  // Leave a channel through the full depth of the cabinet. The rollers
  // sit on the two metal sill rails, never inside a solid counter block.
  const z=a-.356
  k.box(-2.49,deck+.053,z,.997,.106,1.199,ink,50)
  k.add('round',-2.49,5.073,z,1.07,.619,1.269,blue,48)
  k.add('round',-2.49,5.425,z,1.195,.099,1.315,cream,48)
  k.box(-2.789,4.891,a+.622,1.344,.453,.568,steel,49)
  k.box(-2.789,5.117,a+.622,1.342,.046,.547,ink,50)
  k.box(-2.878,5.671,z+.206,.097,.381,.671,ink,50)
  k.box(-2.929,5.671,z+.206,.013,.322,.607,lens,11)
  k.cyl(-2.791,5.641,z+.206,.057,.375,iron,49)
  k.add('round',-2.809,5.489,z+.206,.263,.034,.53,steel,49)
  k.box(-2.827,5.674,z+.206,.061,.089,.126,iron,49)
  const near=k.near
  k.near=true
  k.box(-3.028,5.061,z,.019,.459,1.212,0x356a7a,48)
  k.box(-3.047,5.276,z,.026,.012,1.178,0xffcf81,11)
  k.box(-3.047,4.839,z,.027,.026,1.178,steel,49)
  for(let i=-6;i<=6;i++)
    k.box(-3.044,5.052,z+.087*i,.021,.394,.012,teal,48)
  for(const side of [-1,1]){
    k.add('round',-2.789,5.153,a+.622+side*.273,1.36,.127,.036,iron,49)
    k.box(-2.789,5.219,a+.622+side*.274,1.336,.012,.027,amber,48)
  }
  for(let i=0;i<14;i++)k.add('c',-3.408+.095*i,5.181,a+.622,.08,.522,.08,
    i===1?0xe4ad6c:i%2?0x728895:steel,49,0,pi/2)
  k.box(-3.465,4.973,a+.622,.014,.174,.415,ink,50)
  k.box(-3.474,4.973,a+.622,.009,.137,.358,0x233f4c,52)
  for(let i=-1;i<=1;i++)
    k.box(-3.481,4.974,a+.622+.076*i,.009,.019,.051,0xa6ebcd,11)
  // Passenger-facing screen, baggage pictogram and receipt slot.
  k.add('round',-2.941,5.651,z+.033,.014,.123,.135,0xe3f5e4,11)
  for(const side of [-1,1])k.box(-2.944,5.722,z+.033+.032*side,.012,.042,.012,cream,11)
  k.box(-2.944,5.739,z+.033,.012,.01,.076,cream,11)
  for(let j=0;j<3;j++)k.box(-2.94,5.728-.056*j,z+.326,.012,.018,j?.168:.221,0xc8eee2,11)
  k.add('round',-2.86,5.526,z-.383,.231,.112,.261,iron,49)
  k.box(-2.981,5.553,z-.383,.019,.029,.198,ink,50)
  k.box(-3.014,5.561,z-.382,.085,.004,.147,paper)
  k.box(-3.033,5.564,z-.387,.016,.003,.092,teal)
  k.box(-2.116,5.551,z,.265,.153,.313,ink)
  k.cyl(-2.337,5.601,z,.054,.296,iron,49)
  k.box(-2.338,5.782,z,.047,.266,.393,0x2f4756)
  k.box(-2.303,5.782,z,.024,.215,.359,0x65c2bd,11)
  k.near=near
}

export function boardingScan(k:Kit,s:number){
  const z=s*.951
  k.box(6.35,4.702,z,.78,.075,.296,ink)
  k.add('round',6.35,5.146,z,.832,.827,.354,blue,48)
  k.add('round',6.35,5.573,z,.866,.073,.377,steel,49)
  k.add('round',6.218,5.612,z,.386,.045,.296,ink,50)
  k.box(6.218,5.637,z,.302,.012,.223,0x377888,52)
  k.box(6.203,5.644,z,.013,.004,.197,0x94f8d5,10)
  k.box(5.923,5.298,z,.037,.277,.253,ink,50)
  for(const side of [-1,1])
    k.rod(5.898,5.349,z,5.898,5.273,z+side*.063,.029,0x8af4c1,10)
  for(let j=0;j<4;j++)k.box(5.93,4.897+.042*j,z,.012,.015,.176,ink,50)
  k.box(6.51,5.188,z-s*.179,.119,.61,.035,iron,49)
  k.cyl(6.516,5.188,z-s*.218,.044,.588,steel,49)
}

// Curved upholstery on the same shared beam as the original waiting
// benches. The seat rolls down at the front, the back cups the shoulder
// blades and the head pad overlaps the backrest centreline.
function convex(q:number,n:number){
  return Math.abs(q)<1e-7?0:Math.sign(q)*Math.abs(q)**n
}
export const cushions=['seat pan','back pad','head pillow'].map((name,i)=>
  paired(name,(g,hi)=>{
    const [a,b,c]=[[.258,.055,.312],[.048,.234,.304],[.032,.061,.223]][i]
    g.patch(hi?40:20,hi?18:10,(u,v)=>{
      const t=pi*2*u,l=pi*(v-.5)
      const taper=convex(cos(l),.419)
      const z=convex(sin(t),.414)*taper
      const x=convex(cos(t),.414)*taper
      const y=convex(sin(l),.419)
      if(i===0){
        const front=Math.max(0,(x-.593)/.407)
        return [a*x,b*y+.019*z*z-.028*front*front-.004*x,c*z]
      }
      const wing=.033*z*z+.027*y*y-.026*y
      return [x*a+wing*(i===1?1:.56),b*y,z*c*(1-.063*Math.max(0,y))]
    },true)
  })
)
export function seat(k:Kit,x:number,z:number,index:number){
  const trim=index%4?0x386073:0xd58c4e
  k.add(cushions[0],x,4.975,z,1,1,1,trim,50)
  k.add(cushions[1],x-.231,5.216,z,1,1,1,trim,50)
  k.add(cushions[2],x-.177,5.356,z,1,1,1,index%4?0x93b3b6:0xffcc91,50)
  // A fork bears the pan from the crossbeam. Keep the feet at the
  // ends of each group of three and clear legroom between the seats.
  for(const side of [-1,1]){
    k.rod(x,4.849,z+.164*side,x+.163,4.923,z+.164*side,.051,steel,49)
    k.rod(x,4.849,z+.164*side,x-.199,4.941,z+.164*side,.051,steel,49)
    k.rod(x-.188,4.916,z+.164*side,x-.253,5.157,z+.164*side,.031,iron,49)
  }
}

export function lobby(k:Kit){
  // Two banks of sliding leaves sit just beyond the original wall.
  for(let z=-27;z<=27;z+=6){
    for(const s of [-1,1]){
      const mid=z+s*.694
      k.box(-8.781,1.35,mid,.054,1.977,1.313,0x528598,52)
      k.box(-8.842,1.212,mid,.051,.098,1.303,amber)
      k.box(-8.862,.961,z+s*.134,.051,.536,.052,cream,49)
      k.box(-8.803,1.37,z+s*1.412,.12,2.17,.095,steel,49)
    }
    k.box(-8.849,.246,z,.37,.144,3.023,steel,49)
    k.box(-9.132,.191,z,.295,.058,3.133,iron,49)
    k.box(-8.882,2.326,z,.088,.129,2.755,ink)
    k.box(-9.411,.181,z,.711,.026,2.888,0x53626a,50)
  }
  for(const s of [-1,1]){
    for(let z=3;z<11;z+=2.5){
      const a=s*z
      for(const t of [-.821,.819]){
        k.cyl(-4.367,4.944,a+t,.044,.56,iron,49)
        k.cyl(-4.367,4.688,a+t,.202,.043,ink)
        k.cyl(-4.367,5.18,a+t,.067,.093,teal)
      }
    }
    for(const x of [1.92,4.975]){
      for(let j=0;j<=10;j++){
        const z=s*(3.197+j*.726)
        k.rod(x-.019,4.851,z,x-.128,5.091,z,.038,steel,49)
        k.rod(x+.014,4.851,z,x+.123,5.083,z,.034,steel,49)
        k.add('round',x+.009,5.087,z,.364,.025,.052,steel,49)
        k.add('round',x+.009,5.106,z,.382,.037,.069,0x374855,50)
        if(j%3===0){
          k.add('round',x,deck+.032,z,.443,.064,.092,steel,49)
          k.cyl(x,4.792,z,.082,.144,iron,49)
          for(const d of [-1,1])k.cyl(x+.152*d,deck+.065,z,.044,.017,ink,49)
        }
      }
    }
  }
  for(const x of [-7.46,-3.87,-.28,3.31])for(const z of [-8,-3,3,8]){
    const y=x< -7?6.198:Math.abs(z)===8?7.45:7.27
    for(const a of [x-1.19,x+1.19]){
      const h=vault(a)-.119
      if(h>y)k.cyl(a,(h+y)*.5,z,.019,h-y,iron,49)
    }
  }
}
export function watchRoom(k:Kit){
  k.at(191,0,54)
  k.cyl(0,18.748,0,1.732,1.607,navy)
  k.cyl(0,19.515,0,4.793,.102,teal)
  for(let j=0;j<16;j++){
    const a=j*pi/8,b=a+pi/8,t=(a+b)*.5,u=cos(t),v=sin(t),yaw=pi/2-t
    const bottom=2.584,top=3.014
    k.rod(bottom*cos(a),17.884,bottom*sin(a),top*cos(a),19.74,top*sin(a),.095,navy,49)
    k.add(transitPane,2.799*u*cos(pi/16),18.812,2.799*v*cos(pi/16),1.103,1.889,1,0x376287,0,yaw,.223)
    k.box(1.958*u,18.22,1.958*v,.756,.464,.473,ink,49,yaw)
    k.box(1.974*u,18.479,1.974*v,.793,.073,.563,steel,49,yaw)
    k.add('b',1.971*u,18.625,1.971*v,.449,.29,.055,teal,0,yaw,.313)
    k.add('b',1.928*u,18.61,1.928*v,.379,.211,.034,0x9ce9e2,3,yaw,.313)
    k.cyl(3.121*cos(a),18.047,3.121*sin(a),.041,.754,iron,49)
    for(const y of [17.933,18.391])k.rod(3.121*cos(a),y,3.121*sin(a),3.121*cos(b),y,3.121*sin(b),.042,cream,49)
    if(j%4===0){
      k.cyl(1.891*u,20.691,1.891*v,.062,1.126,iron,49)
      k.cyl(1.891*u,21.231,1.891*v,.086,.137,0xff774a,10)
      k.rod(1.327*u,20.932,1.327*v,.027*u,22.88,.027*v,.038,steel,49)
    }
  }
  k.cyl(0,21.121,0,.652,.337,steel,49)
  k.box(0,21.367,0,2.073,.135,.207,paper,49)
  k.at()
}
const navy=0x1b425b
