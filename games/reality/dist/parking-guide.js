// Parking references checked on 26 Dec 2026. Coordinates apply to survey
// points, never the old practice bays. © OpenStreetMap contributors, ODbL 1.0.
// W57 building data also uses HDB Carpark Information (Singapore ODL).
// Per-location sources, date limits and conflicts are listed in qa/parking.md.
export const reviewed='2026-12-26'
export const parkingGuide={
 NUS:['国大大学城','西侧地下入口候选，支路连入车道。','Stephen Riady Centre 访客停车分时收费，不能确认此口与该场相通。',null,[-5339.6,5023.6,'n10657616855','w1145117020']],
 NTU:['南大南洋连路','南洋连路旁露天场，双向停车通道。','地图标记收费，校内各场许可和费率不同。',null,[-15242.9,945.7,'w1148733061','w1148733062']],
 SEN:['圣淘沙英比奥','英比奥路旁有闸杆，具体场界待核。','英比奥场日间按时计费，入岛另有规则。',null,[-144,10506.5,'n5134024634','w744816026']],
 BAY:['滨海湾花园 · Bayfront Plaza','经 Marina Boulevard 进场，露天停车，场内单向。','地图记录 05:00 至翌日 02:00 开放，收费。',null,[4462.2,7774.5,'w1121873001','w765316018','w643880317','w750445385']],
 ECP:['东海岸公园 C2','East Coast Park Service Road 接单向车道。','公园公布 331 个小车位，包含无障碍设施。',null,[10292.9,5370.4,'w172471263','w427934678','w541979666']],
 ORC:['乌节路 · ION 一带','Orchard Boulevard 旁两个车库口，具体归属待核。','ION 按日型分时收费，请勿将落客区当作车库入口。',null,[1373.5,5158.4,'n6364137832','n6364137829','w679651766']],
 PGL:['榜鹅 · Waterway Point','Punggol Central 一侧双口分流，沿左侧入口下坡。','商场按日型收费。旧落客点曾改作车库通道。',null,[9117.6,-6162.9,'n4699936575','w701921366','w706826007','n6677230467','w710272276','w710272274']],
 WDL:['兀兰 · Woodlands Square','广场旁支路连地下入口，具体场属待核。','邻近 Causeway Point 工作日小车首小时 S$1.40。',null,[-3614,-9420.6,'n7838484042','w840001096']],
 SIN:['樟宜机场 · T2 车库','T2 多层场单向入口候选。2A 入口在 2021 年标示限高 1.9 米，现状待核。','T2 小车每 15 分钟或不足 15 分钟 S$0.65。',null,[18734,-918.6,'n5227343920','w651135609']],
 BNL:['文礼 · 裕廊坊一带','靠转换站有两个地下车库口，单向分流。','裕廊坊 2026 年 7 月起工作日日间首小时 S$1.60，另计税。',null,[-12851.4,1239.7,'n6925704975','n10826701122','w1533841824','w1572998065']],
 W57:['兀兰 · 892C','Woodlands Drive 50，HDB 多层停车楼，南侧通道推算。','10 层停车平台，电子闸机，全天开放短时和夜间停车。',2.15,[-3402,-9555.8,'w154430278','w644811657']],
 VAN:['坂田万科广场','东坡路商场地下场，坡道和入口位置待核。','不同活动的免费时长有冲突。'],
 CLD:['天安云谷','一期地下停车场，有商户资料，场内通道待核。','缺少经营方当期费率。'],
 YMG:['杨美站','布龙路 506 号扬马小区停车场为候选，出口不能视作入口。','访客准入和收费待核。'],
 HUA:['华为站','基地 B 区立体车库有出入口记录。','未核实访客权限，不引导驶入园区。'],
 XUE:['雪象站','宝吉路东侧呈祥花园一期有地面停车场入口记录。','访客准入和收费待核。'],
 GYY:['光雅园站','五和南路 49 号金方华电商产业园有停车场记录。','园区准入和收费待核。'],
 THS:['天虹商场','吉华路 696 号，停车资料指向 B2。','具体分流、入口和当期费率待核。']
}
export function referenceFor(lot){
 const [name,entry,rule,height,point]=parkingGuide[lot.source||lot.id]
 return {name,entry,rule,height:height||null,point:point||null,reviewed,
  gap:point?Math.round(Math.hypot(lot.x-point[0],lot.z-point[1])):null}
}
