// Each pair is captured by streetshots.mjs using the same pose and field of view.
import fs from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
const list=[
 ['diagonal','贝尔路站 D 口','旧图空地补上龙岗国际艺术中心，站口改为玻璃拱棚，校正线路编号。','?place=arts'],
 ['palm','中海日辉台','看路侧的橙色站棚、锯齿停靠标线、绿带和贝尔路指路牌。','?bus=M198&stop=7&manual=1'],
 ['ban','吉华路口','东南角补上坂田大厦深色玻璃切角、棕色立柱和底层店面。','?bus=M198&stop=5'],
 ['boulevard','华为站','骑行道与人行道之间增加绿带，沿线调整树冠、站口和白色护栏。','?bus=M198&stop=8'],
 ['junction','贝尔路口','路缘随车道弯曲，安全岛从右转支路和主路间的空隙生成。','?bus=M198&stop=7'],
 ['northgate','环城北路','往居里夫人大道方向，抬头可见路口预告牌，右侧是天安云谷。','?bus=M198&stop=10'],
 ['yun2','居里夫人大道','新增跨街连廊、街铺、楼号和人行道，连廊位置按设计方案推演。','?bus=M198&stop=11&manual=1'],
 ['bus10','天安云谷站','从站台望向园区，分层的门廊、楼体和店面成为到站参照。','?bus=M198&stop=11&manual=1']
]
const imgs=[]
for(const [name,title,detail,start]of list){
 const input=await Promise.all([process.argv[2],process.argv[3]].map(async root=>{
  const img=await loadImage(fs.readFileSync(root+'/'+name+'.jpg'))
  if(img.width!==1088||img.height!==612)throw Error('Unexpected aspect ratio')
  const cv=createCanvas(1088,612);cv.getContext('2d').drawImage(img,0,0)
  return 'data:image/webp;base64,'+cv.toBuffer('image/webp',88).toString('base64')
 }))
 imgs.push([title,detail,start,...input])
}
const template=fs.readFileSync('comparison-template.html','utf8')
fs.writeFileSync('dist/streets.html',template.replace('/*CAPTURES*/[]',()=>JSON.stringify(imgs)))

