import { type Kit, paper, iron, ink, cream } from './kit.ts'
import { pi } from './math.ts'
import { paired,turn } from './aeroLoft.ts'
import { pavement } from './undercarriage.ts'

const amber=0xf5ad4c,blue=0x267885
const cabSide=(q:number)=>Math.abs(q)<1e-7?0:Math.sign(q)*Math.abs(q)**.233
export const windscreen=paired('tug cab',(g,hi)=>{
  const profile=[[0,.66],[.946,.66],[1,.679],[1,1.026],[.963,1.05],[0,1.051]]
  g.patch(hi?40:20,profile.length-1,(u,v)=>{
    const [r,h]=profile[Math.round(v*(profile.length-1))]
    const slope=.091*(h-.66)/.391
    return [-.22+slope*.5+(.278-slope*.5)*r*cabSide(Math.cos(turn*u)),h,
      (.332-slope*.15)*r*cabSide(Math.sin(turn*u))]
  },true)
})
export function tow(k:Kit,x:number,z:number){
  k.add('round',x,.521,z,1.169,.253,.792,amber,48)
  k.add('round',x-.221,.655,z,.634,.069,.753,ink,50)
  k.add(windscreen,x,0,z,1,1,1,0x347384,52)
  k.add('round',x-.179,1.068,z,.593,.077,.724,cream,48)
  k.add('round',x-.179,1.106,z,.49,.019,.665,amber,48)
  k.add('round',x+.309,.711,z,.471,.181,.723,amber,48)
  k.add('round',x+.309,.794,z,.448,.041,.682,cream,48)
  k.add('round',x-.574,.414,z,.124,.128,.802,ink,50)
  k.add('round',x-.594,.543,z,.065,.146,.537,ink,50)
  k.cyl(x-.178,1.128,z,.139,.049,iron,49)
  k.cyl(x-.178,1.174,z,.114,.068,amber,9)
  k.ball(x-.178,1.205,z,.109,.066,.109,amber,9)
  for(const s of [-1,1]){
    k.rod(x-.462,.662,z+.287*s,x-.383,1.053,z+.279*s,.052,amber,48)
    k.rod(x+.034,.654,z+.303*s,x+.034,1.049,z+.294*s,.053,amber,48)
    k.add('round',x-.185,.546,z+.393*s,.407,.167,.02,0xffc266,48)
    k.add('round',x-.183,.357,z+.409*s,.295,.043,.104,iron,49)
    k.add('disc',x-.609,.551,z+.317*s,.141,.04,.141,ink,49,0,0,pi/2)
    k.add('disc',x-.632,.551,z+.317*s,.111,.027,.111,paper,9,0,0,pi/2)
    k.add('round',x+.552,.709,z+.216*s,.034,.065,.182,0xda4839,9)
    k.rod(x-.398,.906,z+.282*s,x-.411,.956,z+.457*s,.026,ink,49)
    k.add('round',x-.415,.956,z+.467*s,.037,.143,.094,ink,50,-s*.313)
    k.add('round',x-.399,.956,z+.472*s,.014,.121,.079,0xbad6dc,49,-s*.313)
    k.rod(x-.024,.722,z+.32*s,x-.024,.872,z+.32*s,.019,amber,49)
  }
  const previous=k.near
  k.near=true
  k.rod(x-.504,.699,z+.033,x-.455,.871,z+.151,.019,ink,50)
  k.rod(x-.467,.82,z+.241,x-.473,.793,z-.015,.02,ink,50)
  for(let i=-2;i<=2;i++){
    k.box(x-.628,.551+i*.021,z,.022,.009,.327,iron,49)
    k.add('round',x+.284+i*.056,.818,z,.027,.014,.341,ink,50)
  }
  k.near=previous
}

export function handling(k:Kit,z:number,i:number){
  const left=215.66,lane=z-6.83
  for(let j=0;j<4;j++){
    const X=left+j*1.25
    k.add('round',X,.369,lane,1.168,.182,.765,ink,49)
    if(!j){
      tow(k,X,lane)
    }else{
      k.box(X-.627,.266,lane,.537,.048,.066,iron,49)
      const col=[0xba6345,blue,0x303c56,0xd3a353,0x834b4f,0x6f7f5b]
      for(let a=-1;a<=1;a++){
        const x=X+a*.325
        k.add('round',x,.703,lane,.309,.491,.516,col[(i+j+a)%6],50)
        k.add('round',x,.707,lane,.061,.493,.526,a===0?amber:paper)
        const previous=k.near
        k.near=true
        for(const u of [-.073,.073]){
          k.cyl(x,.973,lane+u,.024,.064,ink,50)
          k.cyl(x,.954,lane+u,.044,.009,iron,49)
        }
        k.add('round',x,1.002,lane,.044,.027,.176,ink,50)
        k.add('round',x+.092,.852,lane-.259,.067,.113,.012,cream,48,0,0,.173)
        k.near=previous
      }
      for(const s of [-1,1]){
        k.box(X+.539*s,.689,lane,.041,.481,.729,steel,49)
        for(const d of [-.498,.498])k.cyl(X+d,.736,lane+.346*s,.046,.607,iron,49)
        for(const h of [.581,.852])k.box(X,h,lane+.355*s,1.056,.037,.04,steel,49)
      }
      k.add('round',X,1.062,lane,1.149,.063,.779,cream)
    }
    for(const s of [-1,1])for(const u of [-1,1]){
      k.add('c',X+.334*s,pavement+.171,lane+u*.358,.342,.121,.342,0x252e31,[50,0,-1],0,pi/2)
      k.add('disc',X+.334*s,pavement+.171,lane+u*.417,.205,.035,.205,iron,49,0,pi/2)
      k.add('c',X+.334*s,pavement+.171,lane+u*.434,.117,.039,.117,ink,49,0,pi/2)
      k.add('c',X+.334*s,pavement+.171,lane+u*.457,.077,.014,.077,j?steel:amber,48,0,pi/2)
    }
  }
  for(const a of [213.741,214.321,214.901]){
    k.box(a,.099,lane-1.406,.227,.043,.227,ink,50)
    k.add('cone',a,.272,lane-1.406,.182,.343,.182,0xec6f39)
    k.cyl(a,.292,lane-1.406,.092,.048,paper)
  }
  for(const x of [213.42,221.8]){
    k.box(x,.081,lane,.051,.004,2.12,paper,44)
    k.box((x+217.61)*.5,.081,lane+1.041,4.21,.004,.062,paper,44)
  }
  k.cyl(212.5,.298,z+9.37,.438,.465,ink)
  k.cyl(212.5,.593,z+9.37,.291,.203,steel,49)
  for(const s of [-1,1])k.rod(212.5,7.733,z+9.37,212.5,8.487,z+9.37+s*.784,.068,steel,49)
}
const steel=0xa4b8bc
export function edgeDrain(k:Kit,strip:number,s:number){
  k.box(strip+s*8.664,.078,-6,.148,.004,227.44,ink,49)
  for(const q of [-1,1])
    k.box(strip+s*8.664+q*.061,.08,-6,.037,.006,227.44,iron,49)
  for(let j=-118;j<108;j+=3.2){
    if(Math.abs(j+91)<=5.5||Math.abs(j-79)<=5.5)continue
    k.add('round',strip+s*8.916,.109,j,.348,.069,.398,ink,49)
    k.add('round',strip+s*8.916,.139,j,.287,.045,.369,iron,49)
  }
  for(const j of [-1,1])for(let i=1;i<=4;i++){
    const x=strip+s*.93,z=-6+j*(114+i*2)
    k.box(x,.227,z,.091,.422,.079,iron,49)
    k.box(x,.388,z,.741,.069,.211,ink)
    k.box(x,.087,z,.363,.093,.314,steel,49)
  }
}
