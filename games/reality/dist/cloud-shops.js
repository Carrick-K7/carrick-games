// Unit evidence and ambiguities in DATA.md. A named unit denotes a published
// address; t is an artistic placement on the corresponding building, not a lease plan.
import {rect,txt} from './paint.js'
export const cloudBrands={
 seafood:['79号渔船海鲜饭店','NO.79 SEAFOOD','#103b59','#ffebb0','food','现捞海鲜'],
 longfa:['龙发鸡煲','LONG FA','#652820','#fff1ca','food','招牌鸡煲'],
 toripeng:['鸟鹏烧鸟居酒屋','TORI PENG','#252624','#e7d2ab','food','炭烤烧鸟'],
 fei:['费大厨辣椒炒肉','FEI DA CHU','#efecdc','#151d1a','food','湖南小炒'],
 han:['韩欢喜朝鲜族拌饭','HAN HUAN XI','#a52c26','#f9f5e9','food','韩式石锅'],
 linlee:['LINLEE 林里','LINLEE','#0c614a','#fbf4cb','tea','手打柠檬茶'],
 fried:['喜姐炸串','XIJIE','#f4e9d3','#b32823','food','现炸小串'],
 farmers:['农耕记湖南土菜','NONG GENG JI','#f7edde','#894232','food','湖南土菜'],
 bj:['北京银行','BANK OF BEIJING','#f3f4f3','#911624','bank','自助服务'],
 icbc:['中国工商银行','ICBC','#f3f3f1','#1f2529','bank','智慧银行'],
 ccb:['中国建设银行','China Construction Bank','#005c9e','#f4faff','bank','自助银行'],
 jsb:['江苏银行','BANK OF JIANGSU','#f2f2eb','#12345e','bank','智慧柜台'],
 pab:['平安银行','PING AN BANK','#f96019','#ffffff','bank','自助银行'],
 cotti:['库迪咖啡','COTTI COFFEE','#bb322b','#faf3ef','coffee','咖啡工坊'],
 brown:['煲珠公','BAO ZHU GONG','#e9c796','#4b2721','tea','老红糖珍珠奶茶'],
 cmb:['招商银行','CHINA MERCHANTS BANK','#a1111c','#fffef6','bank','自助银行'],
 cib:['兴业银行','INDUSTRIAL BANK','#f6f8f5','#00509e','bank','智慧柜台'],
 ama:['阿嬷手作','A MA HANDMADE','#ede5d4','#332e27','tea','手作鲜奶茶'],
 coco:['CoCo都可','CoCo Fresh Tea & Juice','#f17b22','#fff9ed','tea','鲜果茶饮'],
 milk:['茉酸奶','MORE YOGURT','#224638','#f7f4dc','tea','牛油果酸奶'],
 hx:['海王星辰','NEPSTAR','#045ba7','#fffdf0','rx','健康药房'],
 hkc:['品正品茶餐厅','HONG KONG CAFE','#175047','#f3d99d','food','港式烧味'],
 watsons:['屈臣氏','watsons','#049d9c','#ffffff','rx','健康与美'],
 cdc:['大家乐','CAFÉ DE CORAL','#e77a17','#fffef1','food','港味饭堂'],
 dumpling:['喜家德虾仁水饺','XIJIADE','#ecebe1','#292823','food','虾仁水饺'],
 manner:['MANNER COFFEE','MANNER','#fbf9f5','#1e2326','coffee','精品咖啡'],
 sub:['赛百味','SUBWAY','#087140','#ffda39','food','现做三明治'],
 beef:['八合里潮汕鲜牛肉火锅','BAHELI','#901c19','#ffedd6','food','潮汕鲜牛肉'],
 hdl:['海底捞火锅','Haidilao','#c32228','#fff7e9','food','自选小料'],
 river:['丹江渔村','DAN JIANG','#152b37','#e4bb78','food','湖北菜'],
 canton:['三清一味','CANTONESE CUISINE','#efe5cf','#5c4930','food','创意粤菜'],
 kofu:['KOFU','KOFU ESPRESSO','#293734','#fcf5de','coffee','精品咖啡'],
 spice:['新辣宴','XIN LA YAN','#951d12','#ffeabc','food','湘菜'],
 bbq:['木屋烧烤','MUWU BBQ','#281c19','#ffdd9e','food','炭火烧烤'],
 barns:['汉堡·谷仓','BURGER BARNS','#773422','#ffdf95','food','现煎牛肉'],
 ph:['必胜汉堡','PIZZA HUT','#291f1d','#fff4de','food','现做汉堡'],
}
const M=717440130,N=717429911,H=705403730,B=717440131,D=717440132,A=717429910,C=717440133,F=717440128,S=717429913,T=717429912,Y=7.56
const branchNames={kfc2:'天安云谷二餐厅',cmb:'天安云谷支行',muwu:'天安云谷店',bbq:'坂田云谷二店','79':'坂田店',beef:'天安云谷店',icbc:'深圳云谷支行',ccb:'坂田支行',pab:'深圳坂田支行',jsb:'深圳坂田支行',bj:'天安云谷小微支行',cotti:'天安云谷 2 栋店'}
export const cloudTenants=[
 ['muwu','bbq','一期 3 栋 A 座二层 · 2A01',M,0,.205,21.25,Y],
 ['toripeng','toripeng','一期 3 栋 A 座二层 · 202-2 / 205',M,0,.559,16.86,Y],
 ['longfa','longfa','一期 3 栋 A 座二层 · 206-2',M,0,.85,14.1,Y],
 ['79','seafood','一期 3 栋 B 座四层',B,0,.523,37.7,16.2,1.81],
 ['brown','brown','一期 3 栋 B 座二层 · B209',B,1,.84,9.62,Y],
 ['fei','fei','一期 3 栋 C 座二层',C,3,.252,18.35,Y],
 ['han','han','一期 3 栋 C 座首层 · 19',C,3,.214,14.67],
 ['linlee','linlee','一期 3 栋 C 座首层',C,3,.555,10.63],
 ['fried','fried','一期 3 栋 C 座首层',C,3,.83,10.23],
 ['mcd','mac','一期 3 栋 D 座首层 · 得来速',D,0,.797,13,0,2.22],
 ['hx','hx','一期 3 栋 D 座 · 1D06-2D',D,0,.49,9.7],
 ['chacanting','hkc','一期 3 栋 D 座 · D103–104',D,0,.182,13.9],
 ['watsons','watsons','一期 3 栋 D 座二层 · D204 / 205 / 209',D,3,.612,22.5,Y],
 ['coffee','coffee','一期 3 栋 B 座二层 · B01 / B02-1',B,0,.226,16.8,Y],
 ['bread','bread','一期 3 栋 B 座二层 · B203',B,0,.54,11,Y],
 ['coco','coco','一期 3 栋 B 座二层 · B207',B,0,.818,12.1,Y],
 ['yogurt','milk','一期 3 栋 C 座二层',C,3,.625,10.12,Y],
 ['ama','ama','一期 2 栋二层 · 205-1',705403730,3,.656,10.83,Y],
 ['cmb','cmb','一期 1 栋半地下 · B01 / B02 / B03-2',N,1,.257,26.2],
 ['bj','bj','一期 1 栋半地下 · B06 / B08',A,1,.269,21],
 ['ccb','ccb','一期 2 栋首层 · 101–103',H,1,.239,20.26],
 ['cotti','cotti','一期 2 栋首层大堂',H,1,.519,5.87],
 ['jsb','jsb','一期 2 栋首层 · 104',H,1,.79,17.71],
 ['pab','pab','一期 2 栋首层 · 108–111',H,2,.526,25.33],
 ['icbc','icbc','二期 11 栋首层',T,1,.253,26.41],
 ['cib','cib','一期 1 栋半地下 · B05-4',A,1,.764,18.5],
 ['kfc','chicken','二期 4 栋首层 · 101 / 103 / 104-1',F,21,.239,16,0,2.2],
 ['coral','cdc','二期 4 栋首层 · 102 / 104-2 / 105',F,21,.478,13.1],
 ['dumplings','dumpling','二期 4 栋首层 · 106–108',F,21,.69,12.8],
 ['heytea','tea','二期 4 栋首层',F,21,.89,10.95],
 ['manner','manner','二期 4 栋首层 · 110-2',F,19,.71,10.82],
 ['subway','sub','二期 4 栋首层 · 121',F,19,.26,10.53],
 ['farmers','farmers','二期 4 栋二层 · 214 / 215',F,19,.46,19.8,Y],
 ['beef','beef','二期 4 栋二层 · 208–210',F,21,.718,21.8,Y],
 ['haidilao','hdl','二期 4 栋二、三层 · 201 / 202 / 301',F,21,.264,24,Y],
 ['river','river','二期 6 栋首层 · 102',S,1,.734,20.8],
 ['canton','canton','二期 6 栋东座二层 · 201',S,2,.27,17.2,Y],
 ['kofu','kofu','二期 8 栋首层 · 101',717429916,1,.68,12.04],
 ['spice','spice','二期 11 栋首层 · 101',T,1,.754,16.61],
 ['bbq','bbq','二期 11 栋负一层 · B101 / B102',T,2,.146,15.65],
 ['barns','barns','二期 11 栋负一层 · B1-05',T,2,.375,12.51],
 ['kfc2','chicken','二期 11 栋负一层 · B127 / B128-1',T,2,.61,14.8],
 ['pizza','ph','二期 11 栋负一层 · B128-2 / B129 / B130',T,2,.858,15.55]
].map(([slug,key,address,id,j,t,w,y=0,depth=y?1.24:1.68])=>['cloud-'+slug,key,branchNames[slug]||'天安云谷',address,id,j,t,w,y,depth])
function circle(g,r,c){g.fillStyle=c;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill()}
export function glyph(g,key){
 const [name,en,bg,fg]=cloudBrands[key]
 if(key==='seafood'){
  circle(g,46,fg);circle(g,42,bg);txt(g,'79',0,-6,51,fg,71,900)
  for(let j=0;j<2;j++){g.beginPath();g.moveTo(-27,17+j*7);g.bezierCurveTo(-12,32+j*7,9,4+j*7,27,16+j*7);g.strokeStyle=fg;g.lineWidth=3;g.stroke()}
  return
 }
 if(key==='bbq'||key==='beef'){
  circle(g,44,key==='bbq'?'#b03020':'#f7d098');circle(g,39,key==='bbq'?'#aa2c19':bg)
  if(key==='bbq'){txt(g,'木屋',0,-15,32,'#fff4d2',59);txt(g,'烧烤',0,16,32,'#fff4d2',59)}
  else {g.strokeStyle='#ffdfaa';g.lineWidth=5;g.beginPath();g.moveTo(-29,-23);g.bezierCurveTo(-20,7,19,7,29,-23);g.stroke();txt(g,'牛',0,10,39,fg,45)}
  return
 }
 if(key==='hx'){rect(g,fg,-12,-40,24,80);rect(g,fg,-40,-12,80,24);rect(g,'#61b940',-6,-34,12,68);rect(g,'#61b940',-34,-6,68,12);return}
 if(key==='cib'||key==='cmb'){
  circle(g,40,fg);circle(g,32,bg)
  if(key==='cib')for(let s of [-1,1]){g.beginPath();g.moveTo(-27*s,5*s);g.bezierCurveTo(16*s,27*s,5*s,-19*s,27*s,-5*s);g.lineWidth=8;g.strokeStyle=fg;g.stroke()}
  else for(let k=0;k<3;k++){g.rotate(2*Math.PI/3);g.fillStyle=fg;g.beginPath();g.moveTo(0,-28);g.lineTo(20,9);g.lineTo(0,-1);g.lineTo(-20,9);g.fill()}
  return
 }
 if(key==='hdl'||key==='watsons'||key==='coco'||key==='manner'){
  circle(g,43,fg)
  txt(g,({hdl:'Hi',watsons:'W',coco:'CoCo',manner:'M'})[key],0,2,56,bg,76,900)
  return
 }
 if(key==='ph'||key==='hkc'||key==='bbq'||key==='beef'||key==='dumpling'){
  circle(g,42,key==='dumpling'?'#b5281f':'#d43222')
  txt(g,key==='ph'?'必':name[0],0,1,60,'#fff4cc',67,800);return
 }
 circle(g,42,fg);circle(g,38,bg);circle(g,32,fg)
 txt(g,name[0],0,2,45,bg,59,900)
}
export function cloudSign(g,key){
 const [name,en,bg,fg,type]=cloudBrands[key]
 if(['bbq','beef','seafood'].includes(key)){
  g.save();g.translate(118,64);glyph(g,key);g.restore()
  const beef=key==='beef',fish=key==='seafood'
  txt(g,beef?'八 合 里':fish?'79号渔船':'木 屋 烧 烤',439,66,95,fg,478,900)
  rect(g,fg,706,24,2,81)
  txt(g,beef?'潮汕鲜牛肉火锅':fish?'海鲜饭店':'炭火烧烤',845,47,38,fg,227)
  txt(g,en,845,93,23,fg,225,700);return
 }
 if(key==='manner'||key==='kofu'){txt(g,key==='kofu'?en:'M A N N E R    C O F F E E',512,66,74,fg,812,800);return}
 if(key==='watsons'){
  txt(g,'watsons',338,59,106,fg,366,800);txt(g,'屈 臣 氏',710,65,72,fg,306)
  rect(g,'#ed3854',187,111,349,6);return
 }
 if(key==='sub'){
  txt(g,'SUB',358,64,119,fg,257,900);txt(g,'WAY',633,64,119,'#fffef5',293,900)
  txt(g,'▶',802,33,47,'#fffef5');txt(g,'◀',212,95,47,fg);return
 }
 g.save();g.translate(147,64);glyph(g,key);g.restore()
 if(type==='bank'){txt(g,name,520,47,70,fg,549,800);txt(g,en,517,98,28,fg,567,700);txt(g,key==='cmb'?'天安云谷支行':key==='icbc'?'云谷支行':key==='cib'||key==='bj'?'天安云谷':'坂田支行',886,65,31,fg,181);return}
 if(key==='coco'){txt(g,'CoCo',423,65,107,fg,332,900);txt(g,'都可',736,68,69,fg,179);return}
 txt(g,name.length>4?name:name.split('').join(' '),455,66,73,fg,463,800)
 txt(g,en,824,65,36,fg,258,600)
 if(['hkc','canton','river','bbq','beef'].includes(key))for(const v of [7,117])rect(g,fg,16,v,992,2)
}
