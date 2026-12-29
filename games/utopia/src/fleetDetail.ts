import { type Kit, cream, ink, iron, paper } from './kit.ts'
import { thin, stem } from './civicObjects.ts'
import { enamelPaint, smokedGlass } from './vehicleSurface.ts'

const sides=[-1,1], black=0x182b39, silver=0xcad7dc, cast=49

// All mounting planes are relative to the existing box van. The hinged
// cargo doors sit on -X. The three original cold chain boards stay proud
// of the rub rail and lock bars.
export function freightDetail(k:Kit,l:number,w:number,paint:number,cold:boolean,label:boolean){
  const bottom=.518,top=1.63, x=-l*.5-.008,front=l*.5,split=front-1.128
  const tint=cold?0xa4c8d1:0xe0d9c5
  k.add(thin,-.568,top+.009,0,l-1.085,.036,w+.047,cream,enamelPaint)
  k.box(x-.014,1.087,0,.025,1.052,.034,black)
  k.add(thin,x-.026,bottom+.022,0,.081,.084,w+.016,iron,cast)
  for(const side of sides){
    k.add(thin,x-.012,1.079,.282*side,.036,1.034,.541,tint,enamelPaint)
    const bar=.245*side
    k.add(stem,x-.053,1.074,bar,.027,1.045,.027,silver,cast)
    for(const y of [.614,.928,1.438,1.548]){
      k.add(thin,x-.042,y,bar,.041,.033,.095,ink,cast)
      k.add(thin,x-.037,y,.513*side,.037,.037,.115,iron,cast)
    }
    for(const y of [.697,1.492])
      k.add(stem,x-.052,y,.569*side,.056,.132,.056,ink,cast)
    k.box(x-.071,.871,.179*side,.021,.038,.173,iron,cast)
    const z=side*(w*.5+.017)
    for(const y of [bottom+.025,top-.043])k.add(thin,-.568,y,z,l-1.081,.043,.036,iron,cast)
    for(const u of [x+.033,split-.023])
      k.add(thin,u,1.077,z,.049,1.126,.036,paper,cast)
    // Down the unlabelled sides, shallow ribs follow the folded edge.
    if(!label) for(let i=0;i<7;i++){
      const u=x+.156+i*(l-1.452)/6
      k.add(thin,u,1.239,z,.029,.671,.026,cream,enamelPaint)
    }
    const p=side*w
    k.add(thin,front-.546,1.201,.477*p,.981,.056,.037,paint,enamelPaint)
    k.add(thin,front-.544,.703,.479*p,.981,.053,.034,paint,enamelPaint)
    k.add(thin,front-.918,.943,.478*p,.051,.533,.035,ink,cast)
    k.add(thin,front-.826,.639,.504*p,.164,.034,.027,silver,cast)
    k.rod(front-.252,1.208,.453*p,front-.14,1.18,.567*p,.029,black,cast,stem)
    k.rod(front-.178,.841,.452*p,front-.14,.894,.567*p,.025,black,cast,stem)
    k.add(thin,front-.138,1.037,.567*p,.077,.313,.103,black,cast)
    k.add(thin,front-.179,1.037,.567*p,.015,.272,.087,0x7698ad,smokedGlass)
    k.rod(front-.075,.726,side*.415,front-.069,.779,side*.288,.011,ink,cast,stem)
    k.add(thin,front-.067,.783,side*.254,.016,.019,.356,black,cast)
    k.rod(front-.072,.665,side*.523,front-.072,1.286,side*.509,.044,paint,enamelPaint,stem)
  }
  if (cold) {
    const cx=front-1.06
    // Two cowl vents discharge above the refrigerated body.
    for(const s of sides){
      const v=s*.264
      k.add(stem,cx,1.623,v,.288,.068,.288,iron,cast)
      k.add('lowring',cx,1.686,v,.254,.254,.481,silver,cast,0,Math.PI/2)
      for(const d of sides)k.box(cx+d*.128,1.669,v,.012,.036,.027,silver,cast)
      k.add(stem,cx,1.657,v,.25,.01,.25,black,50)
      for(let j=0;j<7;j++){
        const a=j*2*Math.PI/7
        k.add(thin,cx+Math.cos(a)*.067,1.669,v-Math.sin(a)*.067,.105,.011,.038,0x647583,cast,a+.22)
        const x=cx+(j-3)*.034
        k.box(x,1.687,v,.006,.009,2*Math.sqrt(.127**2-(x-cx)**2),silver,cast)
      }
      k.add(stem,cx,1.674,v,.059,.016,.059,cream,cast)
    }
    k.add(thin,cx+.175,1.482,0,.033,.191,.842,black,cast)
    for(let j=-2;j<=2;j++)k.add(thin,cx+.193,1.482+j*.034,0,.036,.012,.819,iron,cast,0,0,.17)
    for(const s of sides)k.add(thin,cx+.178,1.477,s*.451,.039,.213,.033,paint,enamelPaint)
  }
}

// Roof hardware is kept off the destination and illuminated side boards.
// It follows the original AC casing, including the two-level bus.
export function coachDetail(k:Kit,kind:number,length:number,width:number){
  const roof=kind===11?1.96:kind===13?1.28:1.48
  for(const s of sides){
    const x=-length*.18+s*length*.071,y=roof+.144
    k.add(stem,x,y,0,.437,.032,.437,ink,cast)
    k.add(stem,x,y+.013,0,.394,.018,.394,black,cast)
    for(let i=0;i<8;i++)k.add(thin,x,y+.024,0,.39,.007,.015,iron,cast,i*Math.PI/8)
    k.add(stem,x,y+.028,0,.105,.013,.105,silver,cast)
    k.add(thin,length*.303,roof+.064,.195*s,.458,.032,.312,iron,cast)
    k.add(thin,length*.303,roof+.086,.195*s,.393,.033,.284,0x476375,smokedGlass)
    for(let j=0;j<6;j++)
      k.add(thin,-length*.442,.381+.027*j,(width*.5+.009)*s,.226,.012,.014,black,cast)
  }
}
