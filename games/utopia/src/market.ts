import { type Kit, labels, cream, ink, gold, sign } from './kit.ts'
import { shops } from './shops.ts'
import { cafeFinish as join } from './cafeSurface.ts'
import { furnishing as oak } from './houseSurface.ts'
import { goods } from './goodsSurface.ts'
import { rounded, turned } from './marketGeometry.ts'
import { pastry, produce } from './bakery.ts'
import { album, book, bouquet, reading, turntable } from './wrappedGoods.ts'
import { noodles, tea } from './teaService.ts'
import { iceCream } from './parlor.ts'

const timber=0xa76940, honey=0xe0ac68
const menu=[null,pastry,bouquet,reading,produce,noodles,tea,turntable,iceCream]
const wall=[0xedd6b5,0xffedcb,0xf0d5c6,0xc5d6d6,0xc3d598,0xe0b586,0xbfd8c8,0xd1c2ae,0xbbdee1]
const jar=turned([[0,0],[.058,0],[.067,.006],[.07,.018],[.07,.136],[.069,.154],[.063,.167],
  [.055,.171],[.055,.183],[0,.183]],30)
const top=turned([[0,0],[.058,0],[.062,.005],[.062,.02],[.059,.024],[.022,.026],[.016,.034],
  [.022,.043],[.02,.048],[0,.051]],28)
function canister(k:Kit,x:number,y:number,z:number,style:number,n:number){
  const h=.94+.22*(n%3)
  const c=n%2===0?wall[style]:shops[style].color
  k.add(jar,x,y,z,1,h,1,c,goods.celadon)
  k.add(top,x,y+.18*h,z,1,1,1,timber,join.slab)
  k.add(rounded,x,y+.092*h,z+.067,.074,.078*h,.009,n%2?cream:shops[style].color,goods.label)
  for(const a of [-1,1])k.box(x,y+(.092+a*.012)*h,z+.072,.032+a*.009,.007,.002,n%2?ink:cream)
}

// All props use the upper surface of their support. Keep the rim outside
// the 720 mm cone stand as well as both feet of the tea and noodle sets.
export function order(k:Kit,x:number,y:number,z:number,style:number,n:number) {
  const display=menu[style]!
  if(style===2||style===3||style===7)return display(k,x,y,z,n,n%2===0)
  const paint=shops[style].color
  k.add(rounded,x,y+.011,z,.796,.022,.374,style===6?0x794025:0xc18a55,goods.tray(style))
  for(const a of [-1,1]){
    k.add(rounded,x+a*.391,y+.026,z,.014,.028,.374,paint,join.spindle)
    k.add(rounded,x,y+.026,z+a*.181,.77,.028,.012,paint,join.crosspiece)
    k.add(rounded,x+a*.391,y+.041,z,.014,.004,.342,gold,join.brass)
  }
  display(k,x,y+.022,z,n,false)
}

export function tradeTable(k:Kit,x:number,z:number,style:number){
  const paint=shops[style].color
  const seat=z-.627
  k.add(rounded,x,.6385,z,1.21,.074,.622,honey,goods.table(style,x>0?1:0))
  k.add(rounded,x,.591,z,1.109,.044,.505,paint,join.crosspiece)
  k.add(rounded,x,.566,z,1.08,.014,.496,0xe3b466,join.brass)
  k.add(rounded,x,.393,seat,.488,.052,.428,timber,join.slab)
  k.add(rounded,x,.431,seat,.47,.042,.387,paint,oak.seat(.47,.387))
  k.add(rounded,x,.667,seat-.204,.479,.184,.042,paint,goods.cloth)
  for(const s of [-1,1]){
    const u=x+s*.457
    k.add(rounded,u,.263, z,.091,.089,.49,timber,join.slab)
    k.add(rounded,u,.432,z,.072,.259,.097,paint,join.spindle)
    k.add(rounded,u,.345,z,.08,.018,.105,gold,join.brass)
    for(const a of [-1,1]){
      k.add(rounded,x+s*.192,.3045,seat+a*.159,.045,.13,.048,timber,join.spindle)
      k.add(rounded,x+s*.192,.229,seat+a*.159,.047,.021,.05,ink,goods.iron)
    }
    k.add(rounded,x+s*.186,.559,seat-.204,.046,.316,.04,timber,join.spindle)
    k.add(rounded,x+s*.186,.543,seat-.204,.05,.019,.044,gold,join.brass)
  }
  k.add(rounded,x,.377,z,.92,.039,.05,timber,join.crosspiece)
  order(k,x,.6755,z,style,x>0?1:0)
}

function shelf(k:Kit,x:number,y:number,z:number,style:number,n:number) {
  const c=shops[style].color
  if(style===3){
    const jackets=[0xa35532,0x2e6465,0xdda354,0xd3c6ab,0x73648a,0x464553]
    for(let j=0;j<9;j++){
      const h=.269+.034*((j*3+n)%5), u=x-.759+.108*j
      k.add(rounded,u,y+h/2,z,.102,h,.244,jackets[(j+n)%6],oak.spine)
      k.add(rounded,u,y+h,z,.082,.005,.203,cream,oak.page)
      for(const band of [-1,1])k.box(u,y+h*.5+band*.087,z+.122,.085,.011,.003,0xddac66,join.brass)
    }
    for(let j=0;j<4;j++)book(k,x+.49,y+j*.071,z,n+j,.524-j*.026)
  }else if(style===7){
    for(let j=-1;j<=1;j++)album(k,x+j*.553,y,z+.043,n+j+1)
  }else if(style===2){
    for(let j=-1;j<=1;j++)bouquet(k,x+j*.547,y,z,n+j+1)
  }else{
    const side=n%2?-1:1
    order(k,x+.344*side,y,z,style,n+2)
    for(let j=0;j<4;j++)canister(k,x-(.163+.183*j)*side,y,z+.015*(j%2),style,n+j)
  }
  k.add(rounded,x,y-.03,z,1.781,.06,.406,honey,goods.shelf(style,n))
  k.add(rounded,x,y-.034,z+.201,1.748,.037,.014,c,join.crosspiece)
  for(const side of [-1,1]){
    const u=x+.854*side
    k.add(rounded,u,y-.073,z,.034,.026,.354,gold,join.brass)
    k.rod(u,y-.231,z-.174,u,y-.081,z+.093,.022,0xaf884e,join.brass)
  }
}

// The service passage runs between -1.62 and -1.012. The tray and receipt
// printer stay inside the front counter, even with the rear wall removed.
export function tradeCounter(k:Kit,i:number,short:boolean) {
  const c=shops[i].color, x=-.916, z=-.79
  k.add(rounded,x,.366,z,3.728,.081,.302,timber,join.slab)
  k.add(rounded,x,.622,z,3.78,.457,.34,c,join.crosspiece)
  k.add(rounded,x,.844,z,3.848,.047,.372,0x794025,join.crosspiece)
  k.add(rounded,x,.889,z,3.91,.096,.443,honey,goods.counter(i))
  k.add(rounded,x,.835,z+.191,3.817,.014,.016,gold,join.brass)
  for(let j=-4;j<=4;j++){
    const u=x+.414*j
    k.add(rounded,u,.606,z+.17,.388,.354,.025,c,join.spindle)
    k.add(rounded,u,.607,z+.185,.344,.298,.016,c,join.crosspiece)
    k.add(rounded,u,.664,z-.162,.38,.306,.032,0x8a4c2d,oak.drawer)
    k.add(rounded,u,.736,z-.186,.127,.021,.023,gold,join.brass)
  }
  for(let j=0;j<2;j++)order(k,j?.365:-2.212,.937,z,i,j+2)
  const u=-.896
  k.add(rounded,u,.966,z,.489,.058,.34,0x403c32,goods.iron)
  k.add(rounded,u,1.038,z,.083,.151,.089,ink,join.paint)
  k.add(rounded,u,1.171,z,.417,.281,.05,ink,join.paint)
  k.add(rounded,u,1.171,z-.025,.376,.222,.009,0xb9dcd2,join.display)
  k.add(rounded,u,1.153,z+.026,.336,.121,.01,c,join.paint)
  for(let j=0;j<4;j++)k.box(u-.094+j*.063,1.154,z+.032,.047,.026,.004,cream)
  k.add(rounded,u+.362,1.006,z,.155,.138,.224,cream,join.paint)
  k.add(rounded,u+.362,1.075,z,.124,.01,.029,ink,goods.iron)
  k.add(rounded,u+.362,1.115,z,.104,.088,.004,cream,goods.print,0,.086)
  if(short){
    k.add(rounded,0,.47,-1.88,5.728,.289,.337,timber,join.slab)
    for(const a of [-1,1])shelf(k,1.956*a,.6745,-1.837,i,a+1)
    return
  }
  k.box(0,1.344,-2.058,5.86,2.037,.079,wall[i],goods.tile)
  const name=labels.indexOf(shops[i].name)
  k.add(rounded,0,1.81,-1.984,1.951,.56,.087,0x855331,join.crosspiece)
  sign(k,0,1.81,-1.921,1.88,.49,c,name)
  for(const a of [-1,1]) {
    for(const b of [-1,1])
      k.add(rounded,1.956*a+b*.854,1.34,-1.993,.038,2.029,.069,timber,join.spindle)
    for(let j=0;j<2;j++)shelf(k,1.956*a,1.05+j*.66,-1.833,i,a+1+j)
  }
}

// Spun metal, rolled lip and a dish of opal glass. The centre of the
// diffuser stays on the existing lamp socket in roomLight.
const bell=turned([[.184,-.006],[.201,-.009],[.209,-.004],[.213,.006],
  [.211,.013],[.205,.018],[.202,.025],[.185,.086],[.157,.137],
  [.133,.165],[.102,.188],[.066,.198],[.044,.204],[.043,.23],[0,.23],
  [0,.19],[.082,.17],[.13,.142],[.157,.1],[.178,.042],[.184,-.006]],54)
export function pendant(k:Kit,x:number,h:number,z:number,style:number){
  const y=h-.71
  k.cyl(x,h-.098,z,.169,.052,ink,goods.iron)
  k.cyl(x,h-.119,z,.152,.019,gold,join.brass)
  k.cyl(x,h-.286,z,.014,.335,ink,goods.iron)
  k.cyl(x,y+.238,z,.098,.063,gold,join.brass)
  k.add(bell,x,y,z,1,1,1,shops[style].color,join.paint)
  k.cyl(x,y+.005,z,.427,.012,0xe8ae5d,join.brass)
  k.add('disc',x,y,z,.368,.044,.368,0xffd180,[10,1])
}
