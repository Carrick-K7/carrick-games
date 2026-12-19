// Rebuild after running node audit-access.mjs road.json on the current game.
import {readFileSync,writeFileSync} from 'node:fs'
import {coverage} from './dist/geodata.js'
import {segments,project} from './dist/geometry.js'
const {ways,connected,summary,ends}=JSON.parse(readFileSync(process.argv[2]))
const repaired=[
 [227499864,-1,-992,1657,'南坑路接入五和大道近侧车道'],
 [440710921,-1,74,621,'补齐街巷与居住区道路间的短缺口'],
 [794405951,1,486,2071,'匝道与主路中段共用接点，消除桥面高度差'],
 [913520718,1,-632,606,'和磡路接至和南路近侧车道'],
 [995216112,-1,-605,630,'对侧街巷接入和南路，保留分隔带'],
 [1341338343,1,1295,319,'接回同一组内部道路'],
 [227402158,1,-1075,-624,'统一辅路接点坐标，消除微小偏差'],
 [440710916,-1,-104,237,'接入南侧街巷'],
 [440710918,1,-13,235,'接入南侧街巷'],
 [727096120,-1,-1146,-638,'将匝道起点对齐吉华路共用节点'],
 [776892273,-1,-668,83,'补齐布龙路通往辅路的分流段'],
 ...[[1062096249,171],[1062096250,152],[1062096252,130],[1062096253,112]].map(([id,z])=>[id,1,631,z,'新增内部回转通道，串接四条平行支路']),
 [1256770696,1,1562,-895,'按通车资料补齐求索路至思诚路的连接'],
 [1449929350,1,-1650,-697,'短支路接入原有内部道路'],
 [385581601,1,-568,-2748,'接至马蹄山四路'],
 [720384006,1,-661,-3998,'补齐冲之大道西侧两段分离的内部路'],
 [1451079937,-1,-696,-3958,'连接北侧原封闭支路'],
 [1451079937,1,-719,-3931,'接入冲之大道近侧车道'],
 [-1900001,1,-448,-1392,'坂兴路东端对齐坂雪岗大道近侧车道']
].map(([id,dir,x,z,fix])=>({id,i:ways.findIndex(w=>w.id===id),dir,x,z,fix}))
if(summary.buried||summary.failures||summary.continuous||summary.endpoints!==333||repaired.some(p=>p.i<0))throw Error('Review changed road diagnostics before exporting')
const main=new Set(connected[0])
const names=ways.filter(o=>o.n).map(w=>({n:w.n,p:segments(w.p)}))
const records=[...repaired,...ends].map(({i,id,dir,x,z,border,fix},k)=>{
 const w=ways[i];let dist=Infinity,n=''
 for(const q of names)for(const t of q.p){
  const d=project(t,x,z),r=Math.hypot(t.x+t.u*d-x,t.z+t.v*d-z)
  if(r>=dist)continue
  n=q.n;dist=r
 }
 const name=w.n||(n&&dist<420?n+'附近':'未命名')+' · '+({service:'内部路',residential:'街巷',unclassified:'支路',motorway_link:'匝道',trunk_link:'匝道'}[w.k]||'道路')
 const state=fix?0:border?2:1
 const kind=({service:'内部道路',residential:'居住区街巷',unclassified:'未分级道路',tertiary:'城市支路'})[w.k]||'道路'
 let note=fix||(border?'道路在模拟范围边界截断。挡板外为远景，不能继续驾驶。':id===717429920||id===717429921?'平面位置与隧道重叠，但两条路高度不同，未建平交。':id===543420895||id===1062096256||id===913520686?'尽头靠近建筑，已缩短路面，给车头预留空间。':kind+'的模型中心线在此结束。没有确认同层通路，保留尽头。')
 if(fix&&![1256770696,-1900001,727096120,227402158,794405951].includes(id))note+='。连接线按游戏地形拟合。'
 return {i,id,k:k+1,x:+x.toFixed(2),z:+z.toFixed(2),dir,name,state,note,group:main.has(i)?'主体路网':'边界分段',type:kind}
})
const out={records,lines:ways.map(w=>w.p.map(([x,z])=>[+x.toFixed(1),+z.toFixed(1)])),boundary:coverage,summary}
writeFileSync('dist/access.html',readFileSync('access-template.html','utf8').replace('/*DATA*/null',()=>JSON.stringify(out).replaceAll('<','\\u003c')))
console.log('Endpoints',records.length,'unlinked interior components',connected.slice(1).filter(a=>!ends.some(e=>e.border&&a.includes(e.i))).length)
