// Asset claims for the two-city visual baseline. A reference for the address
// or vehicle class does not authenticate a reconstructed interior or UV map.
import {readFileSync} from 'node:fs'
const dimensions=JSON.parse(readFileSync(new URL('studio-mm.json',import.meta.url)))
export const grades={
 measured:'现场量测，须有日期、仪器、对象和误差记录',
 specification:'公开参数或机构名录，限资料实际列出的字段',
 mapped:'地图标注、地点与轮廓，不推定外观',
 inferred:'公开照片或轮廓推断的比例',
 simulated:'游戏作者的几何、颜色与表面设定'
}
export const kinds=['building','fitting','vehicle','plant','light','prop','ground','person','material','fixture']
const fact=(grade,claim,path,anchor)=>({grade,claim,path,anchor})
const data=(grade,claim,anchor)=>fact(grade,claim,'DATA.md',anchor)
const made=(claim,path)=>fact('simulated',claim,path)
const lift=data('mapped','621 楼号、临街门点','621 门厅')
const window78=data('mapped','78 号门牌、骑楼位置','78 Tanjong Pagar Road')
const carpark=data('specification','JM16 的登记属性与限高','HDB Carpark Information')
const sg=data('mapped','新加坡路网与轮廓','新加坡 · 资料与比例')
const sz=data('mapped','坂田街道和地块','建筑轮廓与高度依据')
const rows=[]
function put(id,kind,label,path,description,...facts){
 rows.push({id,kind,label,source:path,claims:[...facts,made(description,path)]})
}
put('sg.621.lobby','building','621 北侧门厅','dist/sg-vestibule.js','门厅纵深、梁和过道',lift)
put('sg.621.frame','fitting','门洞与收边','dist/sg-aperture.js','墙体开口和局部收边',lift)
put('sg.621.panel','fitting','呼梯面板','qa/visual/lift.py','板厚、圆角和按键',lift)
put('sg.621.mail','fitting','投递口','dist/sg-vestibule.js','开口、排数与内凹',lift)
put('sg.621.ceiling','light','门厅顶灯','dist/sg-lift-art.js','灯列位置与烘焙光斑',lift)
put('sg.78.shop','building','丹戎巴葛路 78 号','dist/sg-tailor.js','橱窗、后墙、门扇和展台',window78)
put('sg.78.pull','fitting','店门拉手','qa/visual/pull.py','管径、弯曲半径和固定座',window78)
put('sg.78.jacket','prop','西装','qa/visual/jacket.py','衣身、袖领、口袋和扣子',window78)
put('sg.78.bolts','prop','折布','dist/sg-tailor.js','层数、配色和陈列',window78)
put('sg.jm16.deck','building','裕廊西 659','dist/sg-mscp.js','车库结构、通道与非实测车位',carpark,sg)
put('sg.jm16.upper','building','JM16 楼层','dist/sg-jm16-upper.js','楼板、柱梁、车位和静态展示车辆',carpark,sg)
put('sg.jm16.strip','light','JM16 顶灯','dist/sg-jm16-light.js','车位照明、设备百叶及混凝土表面',carpark)
put('sg.a22.centre','fitting','A22 前轮中心件','qa/wheel-pilot/build.py','螺栓、孔壁与轮心厚度',
 data('inferred','车型外观和轮廓参照','车体按新加坡实车参考绘制'))
const ntu=fact('mapped','40429 建筑轮廓和 59 Nanyang Drive 的原位置','qa/facade/README.md','40429 号建筑')
put('sg.ntu.envelope','building','南大医学院两翼','dist/sg-ntu-envelope.js','临街两段窗框和室内纵深',ntu)
put('sg.ntu.rooms','light','南大幕墙灯光与卷帘','dist/sg-ntu-light.js','玻璃起伏、铝材表面与亮灯分布',ntu)
put('sg.a22.axles','fitting','MAN A22 前后轮组','qa/wheel-pilot/press.py','双轴轮盘、孔壁、螺母和胎圈',data('inferred','车型外观和轮廓参照','车体按新加坡实车参考绘制'))
put('sg.a22.sidewall','material','轮胎表面','qa/facade/rubber.ptex','橡胶颗粒与侧壁压纹')
put('sg.road.chip','material','沥青集料','qa/materials/chip.ptex','石粒高度、粗糙度和洼地分布')
put('sg.road.aggregate','ground','露天路面干湿表面','dist/sg-aggregate.js','连续磨痕与干湿合成')
put('sg.boon.hall','building','文礼换乘站','dist/sg-boon-hall.js','两厅地面、吊顶和站位的相对关系')
put('sg.boon.signs','fixture','文礼候车设施','dist/sg-boon-fixtures.js','半透明隔屏、吊箱背板、柱套和等候区')
put('sg.boon.contact','light','文礼脚座遮蔽','dist/sg-occlusion.js','按面积光源被矩形挡住的比例估算局部阴影')
put('sz.b203.bread','prop','B203 烘焙陈列','qa/visual/oven.py','两层陈列与 60 件烘焙食品')
put('sz.b203.oak','material','B203 橡木','qa/facade/oak.ptex','柜面、侧墙和木纹')
put('sz.b203.return','fitting','B203 顶封与橱窗','dist/cloud-bakehouse.js','玻璃、封板、柜台与照明',sz)
put('sz.3b.counter','fixture','3B 接待台','qa/visual/reception.py','踢脚、台唇与嵌条')
put('sz.3b.travertine','material','3B 洞石','qa/facade/travertine.ptex','洞石层理与孔洞')
put('sz.3b.entry','building','3B 首层门厅','dist/cloud-foyer.js','立柱、玻璃、门厅和后墙',sz)
put('sg.621.cassette','fitting','信箱锁芯与铝框','qa/visual/cassette.py','六个闭合零件，毫米制')
put('sg.621.faceplate','fitting','信箱安装位置','dist/sg-mail.js','卷边、衬卡、卡框、密封垫、锁圈和钥匙槽',lift)
put('sg.road.lane','material','道路沥青','qa/materials/asphalt.ptex','颗粒、磨损、色调和尺度')
put('sg.ntu.glass','material','幕墙玻璃','qa/facade/glass.ptex','玻璃反射共用底图')
put('sg.building.slab','material','板材','qa/facade/slab.ptex','板材细粒')
put('sg.hardware.hairline','material','拉丝纹','qa/facade/brushed.ptex','局部方向纹理')
for(const [name,label] of Object.entries({
 tile:'门厅地砖',plaster:'墙面灰泥',steel:'电梯钢门',brass:'拉手黄铜',walnut:'木饰面',twill:'人字纹布',mat:'地垫',glass:'门玻璃'
})){
 const lobby=['tile','plaster','steel'].includes(name)
 put('qa.swatch.'+name,'material',label,lobby?'dist/sg-lift-art.js':'dist/sg-tailor-art.js',
  '程序表面、昼夜颜色和明暗响应',lobby?lift:window78)
}
put('qa.stage.metric','fixture','一米往返样件','qa/visual/datum.py','标尺、方向键与四角倒圆')
put('qa.stage.surfaces','fixture','五形材质台','qa/visual/swatch.mjs','几何、相机、灯光和模拟接触阴影')
put('sg.island.relief','ground','地形与道路','dist/sg-relief.js','控制点之间的插值地形',sg)
put('sg.island.tree','plant','街树','dist/sg-world.js','树干、树冠与尺寸变化')
put('sg.island.rider','person','乘客','dist/sg-rider.js','虚拟乘客的体型、服装和姿态')
put('sg.island.lamps','light','车辆灯具','dist/sg-lamps.js','灯罩、亮度与光斑')
put('sz.bantian.relief','ground','坂田地形','dist/relief.js','坡面与高程插值',sz)
put('sz.bantian.tree','plant','绿道','dist/greenways.js','树池与植被分布')
put('sz.bantian.pedestrian','person','街道行人','dist/actors.js','虚拟行人和动作')
put('sz.cloud.shell','building','天安云谷','dist/cloud-park.js','基座、体量与外观',sz)
put('sz.cloud.shop','prop','商业街店内陈列','dist/cloud-shops.js','道具、货架和招牌')
const studio=Object.keys(dimensions)
for(const key of studio){
 const [city,...rest]=key.split('-'),model=rest.join('-')
 let file,facts
 if(city==='sg'&&['e200','carrera','jazz'].includes(model)){
  file='dist/sg-coachwork.js'
  facts=[data('specification','车身长宽高、轴距','Honda Jazz Crosstar')]
 }else if(city==='sg'&&model==='taxi'){
  file='dist/sg-fleet.js'
  facts=[data('inferred','出租车外观参考','蓝色出租车参考')]
 }else if(city==='sg'){
  file='dist/sg-fleet.js'
  facts=[data('inferred','车体外形与车门布局','车体按新加坡实车参考绘制')]
 }else if(/^\d+$/.test(model)){
  file='dist/coachwork.js'
  facts=[data('specification','公开尺寸与轴距','厂商标注的长宽高'),data('inferred','外形和座舱参照','车辆形态参考')]
 }else{
  file='dist/bus-model.js'
  facts=[data('inferred','同级车辆外观与配车参考','车型选择参考深圳交通百科')]
 }
 put(city+'.vehicle.'+model.toLowerCase(),'vehicle',key,file,'截面、轮廓细部、涂装与展示包围盒',...facts)
}
export const assets=rows
export const focus={
 city:'place=bay&car=e200',
 front0:[-13122.282930397898,5.55,1384.7808751015077,-3.1186355152418193,.012730646324466362,0,1.08,.65]
}
export const classes=['纸片感','重复纹理','穿模','漂浮','过曝','锯齿','阴影','尺度','帧停顿']
export const issues=[
 // Source version, actual pose from the bank and proof retrievable at that revision.
 ['R01','sg.621.lobby','纸片感','2.10.0','hall','axis0','P0','2.11.0','qa/visual/lobby-211.json.gz','入口从平面改为可从侧面观察的实景纵深'],
 ['R02','sg.621.mail','纸片感','2.10.0','hall','post0','P1','2.11.0','check-sg-lift.mjs','28 个投递口内凹 20 毫米，逐孔射线复测'],
 ['R03','sg.78.shop','纸片感','2.11.0','tailor','window0','P0','2.12.0','qa/visual/window-images.json.gz','后墙、货架和双层玻璃的实机、软件渲染遮挡复核'],
 ['R04','sg.78.jacket','纸片感','2.11.0','tailor','menswear0','P1','2.12.0','check-sg-tailor.mjs','翻领、袖口、手帕与折布有独立深度'],
 ['R05','sg.78.shop','帧停顿','2.12.0-draft1','desktop','city','P0','2.12.0','qa/visual/window.md','矩形预制范围误触发，改用距离和接近方向，保留两次失败的帧间隔'],
 ['R06','sg.jm16.deck','纸片感','2.12.0','deck','front0','P0','2.13.0','qa/visual/deck.md','上层楼板、车辆、灯具的逐跨遮挡和昼夜横移。五处驾驶帧时间单列'],
 ['R07','sg.ntu.envelope','纸片感','2.13.0','medicine','school0','P0','2.14.0','qa/visual/medicine.md','沿街顶灯视差、玻璃后退和室内遮挡，保留校名和站台'],
 ['R08','sg.a22.axles','纸片感','2.14.0','axle','leftTurn0','P1','2.15.0','qa/visual/axle.md','斜视通风孔与紧固件，按实车轮位检查转角、接地和转动'],
 ['R09','sg.road.chip','重复纹理','2.15.0','paving','dryWest0','P0','2.16.0','qa/visual/tarmac.md','查看同一路段的磨耗、骨料、路肩与雨中连续性'],
 ['R1601','sg.boon.signs','纸片感','2.16.0','boon','b03-sign-0','P0','2.16.1','qa/visual/interchange.md','从队列和车道分别看灯箱厚度、背板、安装拉杆与连接件'],
 ['R1602','sg.boon.hall','重复纹理','2.16.0','boon','b07-line-2','P0','2.16.1','qa/visual/interchange.md','东厅灯带和地面铺贴对齐月台轴线，夜间仍能分辨护栏'],
 ['R10','sz.b203.bread','纸片感','2.16.1','b203','shelves0','P1','2.17.0','qa/visual/cloud.md','在步道上核对前后托盘、夹具、吊灯与后墙的相对位移'],
 ['R11','sz.3b.entry','纸片感','2.17.0','foyer','straight0','P1','2.17.1','qa/visual/foyer.md','接待台和后墙铜字有真实进深，雨棚下的立柱、门体和石饰面层次分开'],
 ['R12','sg.621.cassette','纸片感','2.17.2','mail','macro0','P1','2.18.0','qa/visual/geometry.md','侧向看钥匙槽孔壁与卡片四角的距离，复核钢槽与铝框倒角']
]
