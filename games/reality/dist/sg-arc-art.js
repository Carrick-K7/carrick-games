// The Arc / Learning Hub North · Nanyang Technological University.
// OSM outline, six storeys and interpreted perforated solar screen.
// See DATA.md for the NTU walking guide and DCA project photographs.
import {base,arcPath,arcUV,arcXZ} from './sg-arc.js'
import {cell,db} from './sg-net.js'
import {levelPlot} from './sg-hills.js'
import {local,plane,pole,box,face,wall,blob,PI,WHITE,T,S,C} from './geo.js'
import {surface,LIT} from './render.js'
import {rect,txt} from './paint.js'
let outline,walls,glass,screen,stone,arc,turn,straight,back,returnTo,plaque
const grey=0x737e81,al=0xb2bdbf,shade=0x3e4d51,china=0xf2f1eb,black=0x1b2632,orange=0xeb6f25
function sign(a,b,bg='#152943',color='#ffffff'){
 return surface(512,128,g=>{
  rect(g,bg,0,0,512,128);rect(g,'#c82e39',0,0,11,128)
  txt(g,a,260,41,57,color,473,800)
  txt(g,b,260,99,30,color,467,500)
 },2)
}
export function prepareArc(){
 const b=db.blocks.find(b=>b.sg?.name==='The Arc - Learning Hub North')
 if(!b)throw Error('LHN footprint missing')
 outline=[]
 for(let j=0;j<b[3].length;j+=2)outline.push(arcUV(b[3][j],b[3][j+1]))
 walls=b[4]
 arc=sign('THE  ARC','LEARNING  HUB  NORTH','#f0efec','#172d52')
 straight=sign('The Arc    ↑','LHN   •   North Spine')
 turn=sign('The Arc    →','Learning Hub North')
 back=sign('←    Bus stop','27211    Lee Wee Nam Lib')
 returnTo=sign('Bus stop   ↑','27211   •   Nanyang Drive')
 plaque=sign('NTU','SINGAPORE','#152446')
 glass=surface(256,128,g=>{
  const grad=g.createLinearGradient(0,0,32,128)
  for(const [r,col]of [[0,'#405865'],[.35,'#829fa9'],[.61,'#5a777e'],[.9,'#243e45'],[1,'#1c333c']])grad.addColorStop(r,col)
  g.fillStyle=grad;g.fillRect(0,0,256,128)
  for(let x=0;x<256;x+=64){
   rect(g,'#192f37',x,0,4,128);rect(g,'#9aafb6',x+4,0,1,128)
   rect(g,'#fef5d87f',x+8,26,49,3)
  }
  rect(g,'#152d31',0,40,256,3);rect(g,'#192d37',0,117,256,11)
 })
 screen=surface(256,256,g=>{
  const grad=g.createLinearGradient(0,0,0,256)
  for(let [t,c]of [[0,'#a6aaa6'],[.15,'#dedfda'],[.5,'#c5cbcb'],[.91,'#a1acae'],[1,'#7e898e']])grad.addColorStop(t,c)
  g.fillStyle=grad;g.fillRect(0,0,256,256)
  for(let i=0;i<48;i++)for(let j=0;j<32;j++){
   const r=.7+.78*(1+C(j*.33+i*.12))
   g.fillStyle=i<11?'#566669':'#2e4a52'
   g.beginPath();g.arc(j*8+2+4*(i%2),2+i*5.33,r,0,T);g.fill()
  }
  for(let i=0;i<4;i++){rect(g,'#818d8f',i*64,0,1,256);rect(g,'#faffff',i*64+1,0,1,256)}
 })
 stone=surface(128,128,g=>{
  rect(g,'#bfbeb7',0,0,128,128)
  for(let i=0;i<4;i++)for(let k=0;k<4;k++)rect(g,['#e6e5de','#dbdcd6','#e0e1df','#dedfd9'][(i*11+k*9+i*k)%4],i*32+1,k*32+1,31,31)
 })
}
function frame(x,y,z,angle,w,h,tex,backTex=tex){
 const dx=S(angle)*.059,dz=C(angle)*.059
 wall(x-dx,y,z+dz,w,h,angle,WHITE,tex)
 wall(x+dx,y,z-dz,w,h,angle+PI,WHITE,backTex)
 for(let t of [-1,1])pole(x+C(angle)*t*w*.375,y+.55,z+S(angle)*t*w*.375,.023,.92,shade,6,1)
}
function shell(near){
 const floors=6,dy=3.72
 for(let i=0;i<outline.length;i++){
  const [x,z]=outline[i],[u,v]=outline[(i+1)%outline.length],a=Math.atan2(v-z,u-x),l=Math.hypot(u-x,v-z)
  const X=(x+u)/2,Z=(z+v)/2,m=Math.max(1,Math.round(l/4.1))
  const pane=(off,y,h,col,tex=0,rep=1)=>wall(X-S(a)*off,y,Z+C(a)*off,l+.038,h,a,col,tex,.96+.04*S(a),rep,1)
  if(i!==23)pane(0,2.83,5.66,WHITE,glass,m)
  for(let j=1;j<floors;j++){
   const y=1.59+dy*j
   pane(.35,y+1.73,3.5,WHITE,glass,m)
   pane(.56,y+.08,.54,china)
   pane(.62,y+1.83,2.93,WHITE,screen,m)
   pane(.65,y+3.32,.058,grey)
  }
  pane(.58,23.8,.49,china)
  if(i<13&&!near)continue
  for(let j=0;j<m;j++){
   const t=j/m,X=x+(u-x)*t,Z=z+(v-z)*t
   if(Math.abs(X+83)>3.36||Z< -72)pole(X-S(a)*.86,2.69,Z+C(a)*.86,.215,5.38,china,10,1)
   if(near)pole(X-S(a)*.65,14.6,Z+C(a)*.65,.052,18.5,al,5,1)
  }
 }
 for(let i=0;i<walls.length;i+=3){
  const q=j=>[outline[walls[i+j]][0],24,outline[walls[i+j]][1]]
  face(q(0),q(1),q(2),null,china)
 }
 for(let r=0;r<5;r++)plane(-96,24.06,-98+r*4.13,35,3.77,r%2?0x435963:0x334b59)
}
function planter(x,y,z,r,near){
 pole(x,y+.29,z,r,.59,0xdedfd9,24,1.04);pole(x,y+.604,z,r*.94,.025,0x394f35,22,1)
 for(let k=0;k<(near?10:3);k++){
  const a=2.39996*k,px=x+C(a)*r*.59,pz=z+S(a)*r*.59
  blob(px,y+.74,pz,r*.78,.63+.22*C(k),.79*r,[0x406d35,0x759540,0x568042][k%3],6,3)
  if(near&&k%2)blob(px,y+1.16,pz,.16,.31,.18,0xed7733,5,2)
 }
}
function portal(near){
 plane(-83,1.576,-60,12.1,9.9,WHITE,stone,5,4)
 box(-83,.78,-60,12.04,1.54,9.8,0xc2bcb2)
 box(-83,5.49,-60,12.4,.47,10.6,china,true)
 plane(-83,5.243,-60,12.1,10.45,0xc6cbc7)
 for(let x of [-88.32,-85.85,-80.17,-77.7]){
  pole(x,3.4,-56.16,.26,3.8,china,16,1)
  pole(x,1.69,-56.16,.28,.24,al,16,1)
  for(let i=0;i<3;i++)plane(x,5.215,-56.6-i*2.3,.58,.26,WHITE,LIT)
 }
 for(let i=-5;i<=5;i++)box(-83+i*1.07,5.13,-59.99,.037,.16,10.22,grey)
 box(-83,4.326,-54.953,4.53,.964,.19,china)
 wall(-83,4.326,-54.838,4.49,.932,0,WHITE,arc)
 box(-83,3.49,-61.97,6.54,3.8,.16,shade)
 wall(-85.6,3.39,-63.53,3.67,4.12,PI/2,WHITE,glass)
 wall(-79.55,3.39,-61.82,4.25,4.12,.12,WHITE,glass)
 wall(-83,3.49,-61.86,6.37,3.71,0,WHITE,glass)
 for(let d of [-1,1]){
  box(-83+d*.183,2.91,-61.76,.04,.78,.056,al)
  box(-83+d*1.42,3.32,-61.79,.06,3.4,.13,al)
 }
 wall(-83,4.73,-61.77,2.61,.62,0,WHITE,plaque)
 for(let j=-3;j<=3;j++)plane(-83+j*.21,1.606,-61.36,.113,.63,0xe1af2c)
 wall(-83,4.74,-55.27,4.93,1.1,PI,WHITE,returnTo)
 planter(-87.17,1.56,-58.75,1.49,near);planter(-78.96,1.56,-58.75,1.5,near)
 for(let x of [-87,-79])box(x,2.023,-60.92,2.79,.23,.62,0xad7953)
}
function path(){
 // Build a ruled deck using shared cross sections at each path vertex.
 for(let i=1;i<arcPath.length-2;i++){
  const [x,z,y]=arcPath[i],[X,Z,Y]=arcPath[i+1]
  const l=Math.hypot(X-x,Z-z),u=(X-x)/l,v=(Z-z)/l
  const at=(d,off,h)=>[x+u*d-v*off,y+(Y-y)*d/l+h,z+v*d+u*off]
  const strip=(off,a,b,h,col,tex=0,pad=.055)=>face(at(-pad,off+a,h),at(l+pad,off+a,h),at(l+pad,off+b,h),at(-pad,off+b,h),col,tex,1,l/2.5,1.23)
  const side=(off,h,to,col)=>face(at(0,off,h),at(l,off,h),at(l,off,to),at(0,off,to),col)
  const cross=i>=5&&i<=7,bend=i>=9,run=i<5
  const half=1.64
  if(!cross){
   strip(0,-half,half,0,WHITE,stone,bend?.29:.15)
   strip(0,-half-.11,half+.11,3.34,0x788788,0,bend?.37:.15)
   strip(0,-half-.09,half+.09,3.132,0xc4cece,0,bend?.35:.15)
   const steps=Math.ceil(l/4.35)
   for(let d=0;d<steps;d++){
    const t=(d+.5)*l/steps
    const [x,y,z]=at(t,0,3.115)
    plane(x,y,z,1.83,.154,WHITE,LIT,1,1,Math.atan2(v,u))
    for(let sign of [-1,1]){
     const [x,y,z]=at(t,sign*1.51,1.565)
     if(i<16)pole(x,y,z,.067,3.13,shade,8,1)
     for(let a of [-1,0,1]){
      const [xx,yy,zz]=at(t+a*l/steps/3,sign*1.48,.574)
      pole(xx,yy,zz,.028,1.13,al,6,1)
     }
    }
   }
   for(let dir of [-1,1]){
    const off=dir*1.49
    side(dir*half,0,-Math.max(Y,y)-.04,china)
    side(dir*(half+.093),3.13,3.34,al)
    for(const h of [.28,.65,1.049]){
     side(off,h,h+.052,run&&dir===-1?orange:al)
     strip(off,-.035,.035,h+.052,run&&dir===-1?orange:al)
    }
    if(dir===1&&run)side(off,.013,.8,china)
   }
  }else{
   if(i===6)for(let d=.34;d<l;d+=.92)stripCross(d)
   else {
    strip(0,-1.53,1.53,0,0xc1c0b8)
    for(let k=1;k<4;k++){
     const d=i===5?l-k*.18:k*.18
     face(at(d-.054,-1.33,.023),at(d+.054,-1.33,.023),at(d+.054,1.33,.023),at(d-.054,1.33,.023),0xe8b72b)
    }
   }
   function stripCross(d){
    face(at(d-.223,-1.35,.02),at(d+.223,-1.35,.02),at(d+.223,1.35,.02),at(d-.223,1.35,.02),0xf3f2e9)
   }
  }
 }
 plane(-69.3,.145,.45,3.18,3.6,WHITE,stone,1,1)
 box(-69.3,3.39,.34,3.64,.239,3.71,0x879695,true)
 frame(-9,2.61,.4,-PI/2,2.57,.67,straight,returnTo)
 frame(-54.86,2.63,.21,-PI/2,2.69,.675,straight,returnTo)
 frame(-70.51,2.52,.45,-PI/2,2.71,.7,turn)
 frame(-68.8,2.63,-4.36,PI,2.66,.685,back,straight)
 frame(-82.09,3.23,-38.48,0,2.7,.69,straight,returnTo)
 for(let i=0;i<6;i++)planter(-72.6+i*.25,0,-3-i*3.55,1.36,true)
 for(let i=0;i<5;i++)planter(-78.4-i*.26,.34,-39.9-i*3.17,1.4,true)
}
export function drawArc(o,near,tree){
 const id=cell(o.x,o.z)
 if(id===cell(-15398.5,263.3))local(base[0],0,base[1],base[2],()=>{
  levelPlot(-15398.5,263.3,()=>shell(near))
  portal(near)
 })
 if(near&&id===cell(...arcXZ(-57,-6))){
  local(base[0],0,base[1],base[2],path)
  const row=(n,x,z,dx,dz,w)=>{
   for(let i=0;i<n;i++){
    const [px,pz]=arcXZ(x+i*dx+S(2*i)*.75,z+i*dz+.72*C(i*4))
    tree(px,pz,w+1.9*S(i+5),i%4+1)
   }
  }
  row(8,-10,-6.5,-6.7,.08,10.3)
  row(8,-76.5,-3.5,-.45,-3.1,8.2)
  row(7,-89.66,-3.5,-1.15,-7.72,11.3)
  row(5,-74.6,-39.64,.4,-4.59,9.4)
  row(4,-42.5,-13.5,0,-7.0,9.1)
 }
}
