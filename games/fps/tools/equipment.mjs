import {imported} from './props/import.mjs'
import {qbz191} from './qbz191.mjs'
import {portrait} from './portrait.mjs'
import {Sculpt,PI,TAU,cos,sin,abs,sp,min,max,mix} from './mesh.mjs'
// Carrick FPS kit: all dimensions are in local sculpt units.
// Variants share styling, while silhouettes and camera apertures are distinct.
const pair=[-1,1]
function finish(g){
 for(const p of g.parts.values()){
  for(let j=0;j<p.v.length;j+=11)for(let i=0;i<3;i++)p.v[j+i]*=.001
  for(let j=0;j<p.pieces.length;j+=8)for(let i=0;i<4;i++)p.pieces[j+i]*=.001
 }
 g.radius=.052;return g
}
export function buildProp(id,l=2){return finish(id===13?qbz191(l):id===0||id===5?imported(id,l,()=>portrait(id,l)):portrait(id,l))}
export function hands(stance,l=2){
 const hi=l===2,small=stance===1,g=new Sculpt('hands'+stance+'_'+l,l)
 const hide=(m=1.35)=>g.use('soft',[m*1.08,m*1.06,m],null,.0055)
 const web=(m=1)=>g.use('cloth',[m,m*.99,m*.94],null,.0027)
 const seam=()=>g.use('rubber',0x857561);
 const pad=()=>g.use('metal',[.93,.97,.92],null,.0049);
 const pod=(x,y,z,a,b,c,e=.78)=>g.pod(x,y,z,a,b,c,hi?18:9,hi?10:5,e)
 const cord=(a,b,r=1.4)=>g.pin(a,b,r,hi?6:4);
 const seams=(p,r=1.4)=>g.tube(p,r,hi?8:4)
 function sleeve(w,e){
  const D=e.map((x,k)=>x-w[k]),len=Math.hypot(...D),pitch=Math.atan2(D[2],D[1]),roll=Math.atan2(-D[0],Math.hypot(D[1],D[2]));
  g.setPivot(...w,pitch,0,roll)
  hide(.99)
  g.loft([[-37,0,0,41,31],[-18,0,0,44,38],[7,0,0,49,43],[42,0,0,52,49],[54,0,0,45,44]],hi?30:13,.84)
  web(.91);
  const n=hi?45:17
  g.loft(Array.from({length:n+1},(_,i)=>{
   const t=i/n,y=37+t*(len-23),r=(57+39*t**.54)*(1+.042*sin(y*.19)+.061*sin(y*.108));
   return [y,1.4*cos(t*12),0,r,r*.92,.91]
  }),hi?32:12,1,(a,k,row)=>{
   let f=k/n,q=sin(2*a+row[0]*.172)+sin(3*a-row[0]*.077),d=sin(a*6+row[0]*.05);
   return [1+.046*q+.023*d,5.2*sin(a*3+f*8)+2*sin(a*2+f*27),1+.093*q+.069*d]
  });
  web(1.18);g.loft([[27,0,0,47,47],[30,0,0,61,58],[35,0,0,63,59],[49,0,0,66,64],[53,0,0,59,55]],hi?30:14,.86)
  hide(1.49);g.loft([[-2,0,0,44,40],[0,0,0,53,45],[4,0,0,54,48],[24,0,0,55,49],[26,0,0,51,43]],hi?30:14,.86)
  if(hi){
   for(const r of [4,22]){seam();seams(Array.from({length:42},(_,k)=>[55*sp(cos(TAU*k/41),.86),r,49*sp(sin(TAU*k/41),.86)]),.7)}
   web(1.22);g.box(-46,13,20,18,19,43,3.3,[0,.51,0])
   pad();g.box(-53,14,24,13,12,29,3,[0,.51,0])
  }
  g.restore()
 }
 g.joint('sleeveR')
 sleeve([55,-122,57],[231,-286,256])
 hide(1.47);pod(40,-100,7,32,65,56)
 for(let i=0;i<4;i++){
  g.joint('grip'+i)
  const h=-64-i*23;
  hide(1.54);g.tube([[47,h,-21],[29,h-3,-46+i*4],[3,h-2,-52+i*5],[-24,h,-36+i*5],[-32,h+1,-16+i*6]],[15,15,13,12,8],hi?12:7)
 }
 g.joint('sleeveR')
 hide(1.7);g.tube([[26,-81,38],[0,-55,14],[-29,-58,1],[-36,-51,-33]],[26,19,15,9],hi?14:7)
 g.joint('sleeveL')
 if(small){
  sleeve([-52,-136,37],[-255,-303,248])
  hide(1.65);pod(-59,-107,-12,27,57,59)
  for(let j=0;j<4;j++){
   g.joint('digit'+j)
   const y=-78-j*21;
   hide();g.tube([[-59,y,-38],[-42,y,-58],[3,y,-60],[38,y,-50],[48,y,-22]],[15,14,12,11,8],hi?12:7)
   pad();pod(-72,y,-36,13,10,24)
  }
 }else{
  sleeve([-100,-87,48],[-378,-261,442])
  hide(1.55);pod(-56,-61,6,45,41,71)
  hide(1.17);pod(-37,-71,-6,53,29,56)
  // Staggered fingers wrap underneath the housing, with flex zones and dorsal protection.
  for(let j=0;j<4;j++){
   g.joint('digit'+j)
   const z=-45+j*25,t=j*.33;
   hide(1.7);g.tube([[-60,-65,z],[-21,-74,z],[-3,-68,z-1],[28,-61,z-2],[46,-45,z-3],[46,-13-9*t,z-7],[39,-6-9*t,z-9]],[14,14,13,13,13,11,7],hi?14:8)
   hide(1.28);pod(-54,-67,z,25,22,13)
   if(hi){
    pad();pod(-41,-86,z,18,5,10,.67);
    seam();cord([-56,-84,z+11],[-26,-85,z+11],.66)
   }
  }
  g.joint('thumbL');hide(1.8);
  g.tube([[-80,-65,43],[-82,-50,19],[-77,-23,-3],[-68,-8,-34],[-60,5,-57],[-51,9,-84],[-47,5,-93]],[31,30,26,21,19,16,8],hi?24:9)
  pad();pod(-84,-16,-25,10,15,23,.65)
  g.joint('sleeveL');hide(1.9);g.setPivot(-75,-3,-44,.4,-.36,0);g.box(0,0,0,11,25,32,5)
  if(hi){
   pad();for(let j=0;j<4;j++)g.box(-6,1,-11+7*j,3,22,4,1)
   seam();cord([-7,12,-12],[-7,12,13],.7)
  }
  g.restore();
  if(hi){
   web(.86);g.setPivot(-92,-55,21,-.38,-.34,.2);g.box(0,0,0,13,47,64,5);
   hide(1.32);g.box(-6,0,0,7,40,57,3.2);
   for(let k=0;k<4;k++){pad();g.box(-10,-2,-20+k*13,9,28,10,4,[.14,0,0])}
   seam();for(const s of pair)for(let j=0;j<8;j++)cord([-10,18*s,-25+6*j],[-10,18*s,-22+6*j],.6)
   g.restore();seam();seams([[-109,-37,19],[-99,-25,7],[-93,-9,-20],[-81,10,-47],[-72,13,-63],[-60,14,-86]],.86)
  }
 }
 return finish(g)
}


// A fictional enamelled game prop. One silhouette for both camera layers.
export function tossedProp(l){
 const hi=l===2,n=hi?32:12,g=new Sculpt('tideBall'+l,l)
 const band=(y,r,h,color)=>{
  g.use('painted',color)
  g.loft([[y-h,0,0,r,r],[y+h,0,0,r,r]],n)
 }
 g.use('metal',[1.42,1.62,1.09],null,.011)
 g.loft([[-52,0,0,13,13],[-47,0,0,26,26],[-36,0,0,36,36],[-20,0,0,41,41],[5,0,0,42,42],[22,0,0,39,39],[36,0,0,30,30],[43,0,0,17,17]],n)
 band(-2,42.6,2,0x363f2f)
 band(16,40.84,3.35,0xc39842)
 band(-31,38.46,1.2,0x77745a)
 band(43,19,4.6,0x43473d);band(49,15,2,0x787758)
 // An enamel cap, folded tab and a separate animated pull ring.
 g.use('painted',0x565945)
 g.box(0,55,0,32,14,24,3)
 g.use('painted',0x90917b)
 g.box(8,64,0,48,5,16,1)
 g.tube([[29,64,0],[39,49,0],[47,28,0],[46,-12,0]],3.8,hi?10:6)
 g.use('painted',0x323b33)
 g.pin([3,56,-14],[3,56,14],5,hi?16:8)
 g.use('painted',0xc59b53)
 g.pin([3,56,-15],[3,56,15],2.4,hi?12:7)
 for(let row=0;row<3;row++){
  const y=-26+row*18,r=[39.7,42.5,42][row],count=hi?16:10
  for(let j=0;j<count;j++){
   const a=TAU*j/count
   g.use('painted',(j+row)%3?0x535d42:0x62694d)
   g.box(r*sin(a),y,r*cos(a),r*TAU/count-2,15,4,hi?1.25:0,[0,a,0])
  }
 }
 if(hi){
  for(const s of [-1,1])for(let j=-1;j<=1;j++){
   g.use('painted',0xdcc688);g.box(j*5,-8,45*s,2.35,8,1.4,.4,[0,0,-.48])
  }
 }
 g.joint('ring')
 g.use('painted',0xd3c49e)
 const steps=hi?32:14
 g.tube(Array.from({length:steps+1},(_,i)=>[-33+16*cos(TAU*i/steps),56+16*sin(TAU*i/steps),12]),2.1,hi?8:5)
 g.pin([-17,56,12],[0,56,12],1.8,6)
 return finish(g)
}
