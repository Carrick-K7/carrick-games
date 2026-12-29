import * as T from './vendor/three.module.js'
import {Pack,texture,PI} from './geo.js?v=2.22.38'
import {frontage,doorHead} from './gallery.js?v=2.22.38'
import {halls} from './layout.js?v=2.22.38'
const ink=0x1b282e,beam=0x475153,safety=0xd08b27,rust=0x8c3920,ivory=0xc6c6b4,glass=0x324657,white=0xffffff
function plaques(m){
 for(const a of [...halls,{id:4,coat:0x1f3236,code:'B',sign:'EAST  QUAY'}]){
  const map=texture(1024,224,ctx=>{
   ctx.fillStyle='#14232c';ctx.fillRect(0,0,1024,224)
   ctx.fillStyle=a.id===4?'#c84b22':'#'+a.coat.toString(16);ctx.fillRect(0,0,242,224)
   ctx.fillStyle='#eae6ce';ctx.font='bold 170px Barlow, sans-serif';ctx.textAlign='center'
   ctx.fillText(a.code,120,171,210);ctx.textAlign='left';ctx.font='bold 93px Barlow, sans-serif'
   ctx.fillText(a.sign,273,117,720)
   ctx.font='bold 30px monospace';ctx.fillStyle='#94adad'
   ctx.fillText(a.id===4?'B W P   /   P I E R   0 1':'B R E A K W A T E R    /    D O C K S',276,177,602)
   for(let i=0;i<6;i++){ctx.fillStyle='#e9b656';ctx.fillRect(840+26*i,154,16,24)}
   ctx.strokeStyle='#d7dec195';ctx.lineWidth=4;ctx.strokeRect(7,7,1010,210)
   let n=329
   const rng=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)
   for(let i=0;i<3400;i++){ctx.fillStyle=rng()>.5?'#0000003a':'#8760434a';ctx.fillRect(rng()*1024,rng()*224,1+rng()*6,1+rng()*3)}
   for(let i=0;i<26;i++){ctx.fillStyle='#110a051a';ctx.fillRect(rng()*1024,0,1+rng()*10,rng()*175)}
  })
  m['tag'+a.id]=new T.MeshBasicMaterial({map,vertexColors:true})
  m['tag'+a.id].userData.long=true
 }
}
function arch(g){
 g.at(0,0,56.8)
 for(const s of [-1,1]){
  let x=s*6.85
  g.box(x,1,0,1.48,2,2.84,0xada597,'cement')
  for(const k of [-1,1]){
   g.box(x,4.75,k,1.17,6.72,.57,0xbd502c,'plate',0,0,0,1,4)
   g.box(x,2,k*1.34,1.41,1.19,.12,white,'traffic')
   g.box(x,4.47,k*1.28,.51,3.82,.11,0x732814)
   g.box(x,3.8,k*1.36,.114,1.38,.04,0xffcb7c,'light')
   g.beam([x,4.08,k],[3.9*s,5.94,k],.33,.41,rust,'plate')
  }
  for(let j=0;j<5;j++)g.box(x,2.42+j*1.18,0,.78,.21,2.31,0x85321b)
  for(const k of [-1,1])g.cyl(x+k*.35,5.65,1.51,.057,7.45,.057,ink)
  for(let i=0;i<19;i++)g.box(x,2.38+.37*i,1.51,.76,.052,.057,0x747b75)
  for(const k of [-1,1])g.box(x+k*.45,7.69,0,.082,2.48,2.35,ink)
  g.box(s*4.9,7.6,1.23,2.82,1.2,.12,0x85351f,'plate')
  g.add('plane',s*4.9,7.6,1.308,2.66,.91,1,0xeab487,'traffic')
  g.box(x,8.47,0,1.48,.28,2.84,ink)
  g.cyl(x,9.15,0,.089,1.42,.089,beam)
  g.cyl(x,9.89,0,.23,.21,.23,0xff3810,'light')
  for(let j=0;j<3;j++)g.box(x+(.4*j-.4),8.24,1.33,.27,.18,.09,0xfff3c0,'light')
 }
 g.box(0,6.11,0,14.6,.51,2.6,0x8c3720,'plate',0,0,0,7,1)
 for(const s of [-1,1]){
  for(let i=0;i<=10;i++){
   const x=-6.2+1.24*i
   g.box(x,7.58,s*1.14,.095,2.46,.115,ink)
   if(i<10)g.beam([x,6.33,s*1.15],[x+1.24,7.95,s*1.15],.11,.1,beam)
  }
  for(const y of [6,6.37,8.02,8.77])g.box(0,y,s*1.16,13.36,.111,.113,y>8?safety:ink)
  g.box(0,7.19,s*1.28,7.68,1.98,.17,ink)
  g.add('plane',0,7.19,s*1.39,7.53,1.82,1,white,'tag4',0,s<0?PI:0)
  for(const k of [-1,1]){
   g.box(k*2.1,5.864,.52*s,1.93,.097,.34,ink)
   g.box(k*2.1,5.794,.52*s,1.81,.056,.22,0xffebc3,'light')
  }
 }
 // Suspended utility loops follow the bend in the line.
 for(const side of [-1,1])for(const j of [0,1]){
  let last
  for(let i=0;i<=12;i++){
   let u=i/12,pt=[side*(6.9+19*u),8.19+u*2.88-2.14*(1+j*.18)*Math.sin(PI*u),1.1+u*(2.3+.4*j)]
   if(last)g.beam(last,pt,.036,.036,ink);last=pt
  }
 }
 for(const s of [-1,1])g.cyl(s*25.9,5.59,3.6,.17,11.18,.17,0x444846)
 g.reset()
}
// Above the room envelopes. Pipes meet wall sleeves and bracket plates,
// recessed cooling grilles leave the gallery openings completely clear.
function services(g,trim,{w,d,h,id}){
 if(id===1)return
 for(const s of [-1,1]){
  if(id===3){
   // Supply and return mains, with separate painted coupling bands.
   const y=6.36
   for(const k of [-1,1]){
    const x=s*(w*.5-1.07+.307*k),paint=k<0?0x547b7c:0x687985
    g.cyl(x,y,0,.424,d-.42,.424,paint,'flat',PI/2)
    for(const f of [-1,1]){
     const edge=f*(d/2-.269)
     g.cyl(x,y,edge,.591,.149,.591,ink,'flat',PI/2)
     g.cyl(x,y,edge-f*.102,.518,.064,.518,0x8e9894,'flat',PI/2)
    }
    for(const z of [-7.7,-2.4,2.91,8.23]){
     trim.cyl(x,y,z,.497,.206,.497,beam,'flat',PI/2)
     trim.cyl(x,y,z,.508,.079,.508,k<0?0x819d97:0x95734b,'flat',PI/2)
    }
   }
   for(const z of [-9,-4,1,6,10.5]){
    const x=s*(w*.5-1.03)
    g.box(x,y-.269,z,1.65,.131,.118,beam)
    g.beam([s*(w/2-.22),y-1.236,z],[x-s*.624,y-.29,z],.096,.116,beam)
    trim.box(s*(w/2-.286),y-.76,z,.15,1.45,.28,ink)
    for(const t of [-1,1])trim.box(x+t*.64,y+.04,z,.072,.64,.07,beam)
    trim.box(x,y+.335,z,1.363,.068,.092,0x687577)
   }
  }else if(id===2){
   const z=s*(d*.5-.31)
   const y=6.17
   for(const offset of [-6.6,6.6]){
    g.box(offset,y,z,5.17,1.184,.231,ink)
    g.box(offset,y,z-s*.112,5.119,1.037,.036,0x28363c)
    for(let i=-3;i<=3;i++){
     const row=y+i*.141
     g.box(offset,row,z-s*.158,5.077,.061,.104,0x69777a,'flat',-s*.379)
     trim.box(offset,row-.012,z-s*.209,5.06,.023,.015,0x899392)
    }
    for(let j=-2;j<=2;j++)g.box(offset+j*1.276,y,z-s*.227,.061,1.133,.062,beam)
   }
   g.box(0,5.247,z,w-.495,.173,.159,beam)
   trim.box(0,5.192,z-s*.086,w-.46,.042,.025,0x87928f)
   for(let j=-4;j<=4;j++)trim.box(j*2.48,5.247,z-s*.068,.069,.203,.109,ink)
  }else{
   // Rolled hose and a short retracted tail in the service bay.
   const x=s*(w*.5-.76),z=s*1.64,y=h-2.718
   g.box(x+s*.344,y,z,.448,.173,.289,ink)
   g.box(x+s*.451,y,z,.137,1.117,.442,beam)
   g.cyl(x,y,z,.811,.378,.811,ink,'flat',0,0,PI/2)
   for(const k of [-1,1])g.cyl(x+.205*k,y,z,.958,.054,.958,0xa96536,'flat',0,0,PI/2)
   trim.cyl(x-s*.244,y,z,.556,.057,.556,beam,'flat',0,0,PI/2)
   trim.cyl(x-s*.297,y,z,.216,.073,.216,0xadaca0,'flat',0,0,PI/2)
   g.cyl(x,y-.607,z+.36,.064,1.133,.064,ink)
   trim.cyl(x,y-1.122,z+.36,.118,.239,.118,0x9c7337)
   trim.cyl(x,y-1.244,z+.36,.077,.092,.077,ink)
  }
 }
}
// Four wire ropes end on a rigid spreader. The carriage stays aloft
// when the container releases. All dimensions below are local to the
// transfer hall. Pin centres follow the pockets on the moving load.
const lockX=1.262,lockZ=2.74
export function spreader(g,trim,x,z,y){
 const enamel=0xb27329,cap=0xc58a37,alloy=0x87867d
 for(const s of [-1,1]){
  // Two folded side channels with a dark web, two crossheads and
  // triangular braces under the hoist pick-up points.
  const px=x+s*1.25,pz=z+s*lockZ
  g.box(px,6.52,z,.171,.222,5.48,enamel,'plate',0,0,0,1,2.4)
  for(const h of [6.418,6.632])g.box(px,h,z,.249,.039,5.56,cap)
  g.box(x,6.521,pz,2.89,.206,.246,enamel,'plate',0,0,0,1.4,.28)
  for(const h of [6.413,6.629])g.box(x,h,pz,2.912,.038,.297,cap)
  trim.box(x,6.513,pz+s*.126,2.508,.116,.015,ink)
  for(let j=-4;j<=4;j++)trim.box(x+.256*j,6.513,pz+s*.138,.127,.117,.014,cap,'flat',0,0,.34)
  g.box(x,6.519,z+s*.6,2.39,.145,.171,beam)
  trim.box(x,6.601,z+s*.6,2.451,.027,.242,alloy)
  g.box(px,6.524,z,.205,.178,1.406,ink)
  trim.box(px+s*.108,6.526,z,.028,.12,1.092,cap)
  for(const k of [-1,1]){
   const p=z+k*2.42,lx=x+s*lockX,lz=z+k*lockZ
   g.beam([x+s*.417,6.55,lz],[px,6.55,z+k*1.985],.124,.126,beam)
   g.box(lx,6.361,lz,.264,.088,.286,ink)
   trim.cyl(lx,6.323,lz,.041,.064,.041,alloy)
   trim.cyl(lx,6.378,lz+k*.155,.08,.039,.08,alloy,'flat',PI/2)
   g.box(px,6.651,p,.248,.104,.294,ink)
   for(const side of [-1,1]){
    trim.box(px+side*.081,6.766,p,.043,.237,.182,cap)
    trim.cyl(px+side*.12,6.806,p,.092,.047,.092,alloy,'flat',0,0,PI/2)
   }
   g.cyl(px,6.803,p,.132,.199,.132,beam,'flat',0,0,PI/2)
   g.cyl(px,(y+6.808)*.5,p,.05,y-6.808,.05,ink)
   g.cyl(px,6.923,p,.084,.179,.084,alloy)
   for(let j=0;j<3;j++)trim.cyl(px,7.06+.048*j,p,.072,.026,.072,beam)
   trim.cyl(px,y-.422,p,.089,.143,.089,alloy)
  }
 }
}

function cornerPockets(g){
 for(const s of [-1,1])for(const k of [-1,1]){
  const x=s*lockX,z=k*lockZ
  g.box(x,2.545,z,.242,.062,.236,ink)
  for(const f of [-1,1]){
   g.box(x+f*.102,2.596,z,.038,.048,.236,beam)
   g.box(x,2.596,z+f*.097,.166,.048,.042,beam)
  }
  g.box(x,2.465,k*2.932,.225,.195,.019,beam)
  g.box(x,2.469,k*2.944,.107,.071,.012,ink)
  // A corner casting is also visible when the container lands.
  g.box(x,.114,k*2.929,.222,.184,.017,beam)
  g.box(x,.106,k*2.94,.118,.078,.017,ink)
 }
}

// Crane runway and trolley. Fixtures in the repair bay and pump house
// are parked over the clear centre. The cargo hall keeps its four existing
// suspension points. Nothing is added below the old hoist clearance.
const hook=new T.TorusGeometry(.37,.098,7,18,Math.PI*1.43)
function overhead(g,trim,a){
 const {w,d,h,id}=a
 if(id===2)return
 const live=id===1,cx=live?-3.65:id===0?1.31:-1
 const top=h-(id===0?1.71:2.09),paint=id===3?0x587477:0xb9782b
 for(const s of [-1,1]){
  const x=s*(w/2-.46)
  g.box(x,top+.348,0,.482,.199,d-.42,ink)
  g.box(x,top+.477,0,.205,.081,d-.42,beam)
  for(let z=-d/2+1.71;z<d/2;z+=4.05){
   g.beam([x,top+.27,z],[s*(w/2-.18),top+.84,z],.147,.131,beam)
   trim.box(x,top+.591,z,.289,.471,.171,ink)
  }
 }
 if(live)spreader(g,trim,cx,.35,top-.55)
 for(const z of live?[.35-2.42,.35+2.42]:[-2]){
  g.box(0,top,z,w-.624,.525,.431,paint,'plate',0,0,0,w/3,.29)
  for(const s of [-1,1]){
   g.box(0,top+s*.266,z,w-.38,.073,.656,paint)
   g.box(0,top-.226,z+s*.234,w-.425,.052,.061,ink)
   g.box(s*(w/2-.611),top+.13,z,.743,.416,1.38,beam)
   trim.box(0,top+.194,z+s*.222,w-.88,.028,.029,0xb5aaa0)
   for(let i=1;i<Math.floor(w/1.5);i++)
    trim.box(-w/2+1.5*i,top,z+s*.233,.053,.514,.038,0x956633)
  }
  // A drum bed with folded cheek plates instead of a single solid box.
  const y=top-.55
  g.box(cx,y+.184,z,2.74,.201,1.22,ink)
  g.cyl(cx,y-.118,z,.695,1.85,.695,beam,'flat',0,0,PI/2)
  for(const s of [-1,1]){
   g.box(cx+s*1.19,y-.03,z,.42,.832,1.14,paint)
   g.cyl(cx+s*.902,y-.118,z,.746,.113,.746,ink,'flat',0,0,PI/2)
   trim.cyl(cx+s*1.412,y-.082,z,.448,.067,.448,beam,'flat',0,0,PI/2)
   trim.cyl(cx+s*1.454,y-.082,z,.214,.032,.214,ivory,'flat',0,0,PI/2)
   trim.box(cx,y+.066,z+s*.61,2.882,.089,.069,beam)
   for(const k of [-1,1]){
    g.box(cx+s*.846,top+.003,z+k*.406,.451,.635,.206,ink)
    trim.cyl(cx+s*.846,top+.003,z+k*.538,.26,.077,.26,0x778081,'flat',PI/2)
   }
  }
  for(let i=-6;i<=6;i++)trim.cyl(cx+.126*i,y-.118,z,.711,.026,.711,ink,'flat',0,0,PI/2)
  if(!live){
   for(const s of [-1,1]){
    g.beam([cx+s*.435,y-.343,z],[cx+s*.19,y-1.047,z],.047,.047,ink,'flat','cyl')
    trim.cyl(cx,y-1.061,z+s*.146,.273,.071,.273,beam,'flat',PI/2)
   }
   g.box(cx,y-1.037,z,.531,.356,.262,0xd28c30)
   g.cyl(cx,y-1.291,z,.102,.177,.102,ink)
   g.add(hook,cx,y-1.515,z,.538,.538,.538,beam,'flat',0,0,PI*.463)
  }
 }
}
// Open bay parts live outside the clear aperture. The same drawing is
// rotated onto the two shorter openings, using their actual lintel height.
function portals(g,trim,a){
 for(const side of [false,true])for(const s of [-1,1]){
  const x=side?a.x+s*a.w/2:a.x,z=side?a.z:a.z+s*a.d/2
  const yaw=side?s*PI/2:s<0?PI:0
  const width=side?5:a.gap,h=doorHead(a,side),depth=side?.244:.166
  g.at(x,0,z,yaw);trim.at(x,0,z,yaw)
  if(a.id===2&&!side){
   // The gallery starts just behind this side of the two thresholds.
   // Paint the actual blind corner and leave the clear approach unmarked.
   for(let i=0;i<4;i++){
    const x=3.091+.209*i
    g.beam([x-.189,.017,-.151],[x+.189,.017,.918],.09,.005,0xb68f4b)
   }
   g.box(2.862,.017,.398,.052,.005,1.13,0xbb9859)
  }
  const runner=width/2+.109
  for(const k of [-1,1]){
   const u=runner*k
   g.box(u,h*.5,0,.197,h,.57,ink)
   g.box(u,h*.5,.288,.127,h,.066,0x849195,'plate',0,0,0,.09,h*.55)
   g.box(u,h*.5,-.282,.123,h,.049,beam)
   trim.box(u-.069*k,h*.5,.321,.026,h,.022,0xa7adab)
   for(const y of [.26,1.34,2.49,h-.26]){
    trim.box(u,y,.329,.163,.086,.03,beam)
    trim.cyl(u,y,.358,.038,.046,.038,ivory,'flat',PI/2)
   }
   // A backed rubber bumper and a worn high-visibility sleeve on the jamb.
   const pad=k*(width*.5+.342)
   g.box(pad,.62,depth+.048,.253,1.23,.139,ink)
   g.box(pad,.654,depth+.127,.184,1.112,.067,0x313c40,'plate')
   for(const y of [.841,.997])trim.box(pad,y,depth+.161,.193,.083,.028,0xda9e40)
   for(const y of [.223,.43,.646,1.144])trim.box(pad,y,depth+.171,.131,.044,.022,0x5c6562)
   trim.box(u,h+.188,.393,.27,.342,.306,a.coat)
   trim.box(u,h+.261,.556,.208,.023,.032,0x88989b)
  }
  // Recess the raised shutter into a folded hood and keep the lamp
  // above the door line. Its end plates sit on the rails at both sides.
  const lip=side?.569:1.054,span=width+.558
  g.box(0,h+.222,lip-.122,span,.318,.263,beam,'plate',0,0,0,span*.38,.12)
  g.box(0,h+.39,lip-.109,span+.102,.062,.355,a.coat)
  g.box(0,h+.064,lip+.006,span+.035,.064,.085,ink)
  trim.box(0,h+.117,lip+.021,span-.249,.022,.036,0x9ca5a4)
  for(let i=-1;i<=1;i++)trim.box(0,h+.231+i*.044,lip+.013,span-.423,.019,.021,0x515d60)
  for(const k of [-1,1]){
   g.box(runner*k,h+.199,lip+.021,.084,.316,.062,ink)
   if(!side)g.beam([k*runner,h+.348,.19],[k*runner,h+.354,lip],.097,.071,beam)
  }
  const lamp=side?.37:.744,bar=side?2.36:3
  g.box(0,h+.088,lamp,bar+.12,.049,.276,ink)
  for(const k of [-1,1]){
   trim.box(0,h+.041,lamp+.106*k,bar+.07,.065,.034,beam)
   trim.box(k*(bar/2+.018),h+.042,lamp,.054,.061,.209,beam)
   trim.box(k*bar*.25,h+.019,lamp,.024,.026,.214,ink)
  }
  if(!side){
   // The printed board has a real backing, perimeter reveal and hangers.
   g.box(0,6.42,.237,7.82,1.924,.067,ink)
   for(const k of [-1,1]){
    trim.box(0,6.42+k*.933,.286,7.88,.046,.102,0x75878b)
    trim.box(k*3.89,6.42,.282,.048,1.878,.092,beam)
    for(const j of [-1,1])trim.cyl(k*3.751,6.42+j*.806,.298,.039,.033,.039,ink,'flat',PI/2)
   }
  }
 }
 g.reset();trim.reset()
}
function shed(g,a,trim){
 const {x,z,w,d,h,id,coat,gap}=a
 g.at(x,0,z)
 const W=w/2,D=d/2
 for(const s of [-1,1]){
  const F=D*s
  frontage(a,s,(u,width,lo,hi)=>{
   g.box(u,(hi+lo)/2,F,width,hi-lo,.45,id===2?0x687783:0xa5a69d,'hangar',0,0,0,Math.max(.5,2*width/w),1)
   if(lo<5){
    g.box(u,4.85,F+.26*s,width,.51,.37,coat)
    g.box(u,5.07,F-.36*s,width,.15,.18,ink)
   }
  })
  const head=doorHead(a,false),sideHead=doorHead(a,true)
  if(head<4.6){
   // The bottom of the infill seats inside the painted lintel.
   // Keeping both undersides at head height causes flickering stripes.
   const seat=head+.268
   g.box(0,(seat+4.6)/2,F,gap,4.6-seat,.45,beam,'plate')
   g.box(0,head+.15,F,gap+.6,.3,.58,coat)
  }
  g.box(0,head+.171,F+s*.318,gap+.77,.178,1.251,ink)
  g.box(0,head+.043,F+s*.744,3,.072,.16,id===1?0xb3ffff:0xffd69b,'light')
  g.add('plane',0,6.42,F+s*.28,7.66,1.77,1,white,'tag'+id,0,s<0?PI:0)
  for(const k of [-1,1]){
   let l=(w-gap)*.5-Math.min(3,(w-gap)*.5-1.12)
   let p=k*(W-l/2)
   g.box(p,2.3,F,l,4.6,.53,0x8d9696,'cement')
   g.box(p,1.28,F+s*.279,l,.37,.054,coat)
   g.box(k*(W-.16),h*.5,F,.43,h,.72,coat,'plate',0,0,0,1,4)
   const ix=k*(W-3.2),iz=s*(D-3)
   g.box(ix,h*.5,iz,.56,h,.56,beam,'plate',0,0,0,1,4)
   g.box(ix,.69,iz,.62,1.38,.62,safety)
   g.box(ix,.84,iz,.63,.159,.63,ink)
   g.beam([ix,h-2.48,iz],[ix-k*2.5,h-.34,iz],.22,.27,beam)
   const len=(d-5)*.5
   g.box(s*W,1.975,k*(D-len*.5),.46,3.95,len,0x839098,'cement')
   g.box(s*W,1.16,k*(D-len*.5),.51,.41,len,coat)
  }
  g.box(s*W,(h+3.95)*.5,0,.42,h-3.95,d,0x99a4a6,'hangar',0,0,0,2,1)
  g.box(s*W,4.196,0,.74,.31,d,coat)
  if(sideHead<3.95)g.box(s*W,(sideHead+3.95)/2,0,.47,3.95-sideHead,5,beam,'plate')
  g.box(s*W,sideHead+.149,0,.72,.14,5.42,ink)
  g.box(s*(W+.37),sideHead+.042,0,.152,.078,2.36,0xffe2ae,'light')
  // Clerestories, deep mullions and mechanical roof trim.
  for(let i=-D+1.5;i<D-.42;i+=2.6){
   for(const k of [-1,1])g.box(s*W+.228*k,h-1.47,i,.06,1.44,2.42,(Math.floor(i*2)+id)%4===0?0xa39273:glass)
   g.box(s*W,h-1.47,i,.57,.069,2.51,ink)
  }
  for(let j=0;j<3;j++)g.box(0,h-.9+j*.19,(D+.33)*s,w,.095,.12,ink)
  g.box(0,h+.1,s*D,w+.85,.24,.57,coat)
  if(id===2){
   for(let i=-4;i<=4;i++){
    g.box(i*2.6,h+1.63,s*(D-1),2.53,2.72,.16,i%3===1?0x8e827a:0x243342)
    g.box(i*2.6,h+1.73,s*(D-1),2.55,.08,.26,beam)
   }
   g.box(s*(W-.3),h+1.61,0,.41,3.12,d-2,glass)
   g.box(0,h+3.08,s*(D-1),w+.4,.28,2.3,ivory)
   g.cyl(s*7,h+5.34,1,.12,6.44,.12,ink)
   g.cyl(s*7,h+8.56,1,.22,.21,.22,0xff591e,'light')
  }
 }
 g.box(0,h+.14,0,w+.51,.28,d+.67,0x40494a,'plate',0,0,0,5,6)
 // Overhead steel bays, lamps and an enclosed overhead hoist.
 for(let i=-D+3;i<D;i+=5){
  g.box(0,h-.54,i,w,.64,.34,beam)
  g.box(0,h-.84,i,w,.11,.59,ink)
  for(const k of [-1,1]){
   g.box(k*W*.46,h-.99,i,2.6,.21,.6,ink)
   g.box(k*W*.46,h-1.12,i,2.43,.08,.44,id===1?0x92edfa:0xffdbab,'light')
  }
 }
 trim.at(x,0,z)
 overhead(g,trim,a)
 services(g,trim,a)
 if(id===2)g.box(0,h+3.05,0,w,.16,d,0x393f45)
 for(let i=-1;i<=1;i+=2)g.box(i*2.2,.031,0,.105,.012,d,0xcca249)
 g.reset()
 portals(g,trim,a)
}
export function district(world,m,details){
 plaques(m)
 const g=new Pack()
 arch(g)
 for(const a of halls)shed(g,a,details?details.add(a,.022):g)
 world.add(g.build(m,true))
}
export function screenPanel(g,b,variant){
 const w=b.w,h=b.h
 g.box(0,h/2,0,w,h,b.d,variant?0x98998d:0x869392,'hangar')
 for(let s of [-1,1]){
  g.box(0,1.2,s*(b.d*.5+.012),w,.165,.025,0xe7aa49)
  g.box(0,.26,s*(b.d*.5+.012),w,.45,.038,0x374143,'plate')
  g.box(s*(w*.5-.054),h*.5,0,.094,h,.32,0x434a49)
  const z=s*(b.d*.5+.017)
  for(const k of [-1,1]){
   const x=k*(w*.5-.26)
   g.box(x,h*.5,z,.078,h-.1,.037,0x4b5856)
   for(const y of [.211,h-.228])g.box(x,y,z+s*.02,.179,.132,.015,0x788383)
  }
  if(variant){
   g.box(0,h-.12,z,w,.084,.04,0x4f5a5c)
   g.box(.68*s,.82,z,.39,.09,.012,0x716352,'flat',0,0,s*.18)
   g.box(.762*s,.73,z,.241,.043,.013,0x6f584e,'flat',0,0,s*.27)
  }
 }
}

export function hoist(world,m){
 const g=new Pack()
 g.box(0,1.31,0,2.8,2.5,5.72,0xc4712b,'plate',0,0,0,2,1)
 for(const s of [-1,1]){
  g.add('plane',s*1.411,1.31,0,5.72,2.51,1,0xf9a83e,'bayWall',0,s*PI/2)
  g.add('plane',0,1.31,s*2.876,2.85,2.57,1,0xe29539,'bayEnd',0,s>0?0:PI)
  for(let i=-2.65;i<2.75;i+=.289)g.box(s*1.428,1.31,i,.044,2.58,.031,0x713319)
  for(const y of [.07,2.55]){
   g.box(s*1.43,y,0,.087,.14,5.85,0x683b24)
   g.box(0,y,2.892*s,2.94,.14,.065,0x904224)
  }
  for(const k of [-1,1]){
   g.box(1.39*k,1.31,s*2.86,.12,2.61,.13,0x462713)
   g.cyl(.51*k,1.31,2.904*s,.064,2.41,.064,beam)
   g.box(k*.5,.76,s*2.944,.31,.07,.045,ivory)
  }
  g.add('plane',0,1.31,s*2.969,2.89,.37,1,white,'traffic',0,s>0?0:PI)
  g.add('plane',.91*s,2.12,2.925*s,.67,.17,1,white,'serial',0,s>0?0:PI)
  g.add('plane',1.45*s,1.54,0,3.42,.73,1,ivory,'brand1',0,s*PI/2)
 }
 cornerPockets(g)
 const cargo=g.build(m,true)
 const beacon=new T.Mesh(new T.SphereGeometry(.127,8,6),new T.MeshBasicMaterial({color:0xff5120}))
 beacon.position.set(5.35,8.12,-3.95)
 world.add(cargo,beacon)
 return {cargo,beacon}
}
