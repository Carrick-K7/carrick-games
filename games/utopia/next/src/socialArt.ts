import type { Kit } from './kit.ts'
import type { Person } from './simulation.ts'

// Called once per arm, in the figure's local (+X forward) frame.
export function hobbyHands(k:Kit,p:Person,s:number,bob:number,t:number,cloth:number,skin:number,near:boolean){
  const name=p.action
  const music=name==='草坪吉他演奏',photo=name==='街区摄影'||name==='观鸟笔记',
    sketch=name==='公园速写'||name==='围坐读书',exercise=name==='户外舒展'
  if(!music&&!photo&&!sketch&&!exercise)return false
  const u=t+p.id,ink=0x253942,paper=0xfff0c8
  let x=.22,y=.51,z=s*.129, ex=.076,ey=.493,ez=.199*s
  if(music){
    // A scalloped sound box, fretboard, strings and six tuning pegs.
    const neck=(z:number)=>.453+(.055-z)*.255
    if(s<0){
      k.ball(.205,.425+bob,.168,.148,.314,.31,0x994e2c)
      k.ball(.206,.453+bob,-.006,.145,.235,.213,0xa9572d)
      k.ball(.243,.425+bob,.168,.086,.292,.288,0xf0b568)
      k.ball(.243,.453+bob,-.006,.086,.221,.203,0xf0b568)
      k.ball(.282,.451+bob,.052,.013,.079,.079,ink)
      k.rod(.218,neck(.01)+bob,.01,.218,neck(-.39)+bob,-.39,.062,0x763c24)
      k.rod(.249,neck(.01)+bob,.01,.249,neck(-.38)+bob,-.38,.035,ink)
      k.box(.219,neck(-.41)+bob,-.41,.059,.077,.105,0x753921)
      if(near){
        k.box(.282,neck(.189)+bob,.189,.014,.105,.019,0x7d422e)
        for(let i=-1;i<=1;i++){
          k.rod(.29,neck(.184)+i*.009+bob,.184,.267,neck(-.37)+i*.009+bob,-.37,.003,paper)
          for(const dz of [-1,1])k.ball(.22,neck(-.41)+.05*dz+bob,-.41+.032*i,.015,.029,.015,paper)
        }
        for(let i=0;i<7;i++)k.box(.264,neck(-.074-i*.042)+bob,-.074-i*.042,.006,.036,.006,0xdbd3bc)
      }
    }
    x=s>0?.30:.25
    z=s>0?.08:-.245+.032*Math.sin(1.6*u)
    y=neck(z)+(s>0?.044*Math.sin(12*u):.004)
    ex=.137;ey=s>0?.522:.48;ez=.25*s
  }else if(photo){
    const h=.69+.071*Math.sin(.89*u)
    ex=.146; ey=.535; ez=.183*s
    x=.265; y=h; z=.114*s
    if(s<0){
      k.add('round',.272,h+bob,0,.102,.131,.238,ink)
      k.box(.276,h+.043+bob,0,.101,.036,.237,0xbdcccb)
      k.box(.262,h+.07+bob,-.021,.084,.04,.059,ink)
      k.rod(.322,h-.008+bob,0,.407,h-.008+bob,0,.106,0x172431)
      k.rod(.408,h-.008+bob,0,.417,h-.008+bob,0,.082,0x3f798e)
      if(near)k.ball(.419,h+.012+bob,.016,.007,.016,.024,0xc6f7ff)
    }
  }else if(sketch){
    const writing=name==='公园速写'
    if(s<0){
      for(const i of [-1,1]){
        k.add('round',.244,.524+bob,i*.074,.172,.028,.15,0x316759,0,0,i*.19,.72)
        k.add('b',.23,.545+bob,i*.073,.146,.022,.133,paper,0,0,i*.19,.72)
        if(near)for(let j=0;j<3;j++)
          k.add('b',.211+.023*j,.544+bob+.02*j,i*.073,.005,.007,.095,0x9c9883,0,0,i*.19,.72)
      }
    }
    x=.202; y=.502;z=.144*s
    if(writing&&s>0){
      x=.217+.017*Math.sin(6*u);y=.58;z=.051+.027*Math.sin(3.3*u)
      k.rod(x+.017,y-.029+bob,z-.01,x-.059,y+.063+bob,z+.06,.012,0xdb6731)
    }
  }else{
    const a=.45+1.12*Math.sin(1.9*u)
    x=.033;ex=.029
    y=.602+.398*Math.sin(a);ey=.602+.195*Math.sin(a)
    z=s*(.157+.398*Math.cos(a));ez=s*(.157+.195*Math.cos(a))
  }
  k.ball(0,.595+bob,.151*s,.119,.133,.115,cloth)
  k.rod(0,.60+bob,.15*s,ex,ey+bob,ez,.105,cloth)
  k.ball(ex,ey+bob,ez,.105,.108,.109,cloth)
  k.rod(ex,ey+bob,ez,x,y+bob,z,.09,cloth)
  k.ball(x,y+bob,z,.094,.095,.094,skin,12)
  return true
}
