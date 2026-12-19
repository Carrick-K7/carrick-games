import {createCanvas} from '@napi-rs/canvas'
import fs from 'node:fs'
globalThis.document={getElementById(){return null},createElement(){return createCanvas(1,1)}}
const {setCollector}=await import('./dist/render.js')
const {initPaint}=await import('./dist/paint.js')
const {makeCity,markedCrossings}=await import('./dist/city.js')
const {approaches,controllers,rules,speedLimits}=await import('./dist/signals.js')
const {crossingInfo}=await import('./dist/traffic-data.js')
setCollector(map=>map);initPaint();makeCity();
let path=process.argv[2]
console.log('Crossing anchors',markedCrossings.length,'exit distances',approaches.filter(q=>!q.hub.id).map(q=>q.exit))
function save(name,rows){fs.writeFileSync(path+'/'+name+'.csv','\uFEFF'+rows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n'))}
save('Signals',[['信号节点','来源','关联路段 OSM way','路口或路段','本地 X 米','本地 Z 米','行进方位角 北起顺时针','模拟周期 秒','模拟通行绿灯 秒','模拟独立左转绿灯 秒','模拟黄灯 秒','模拟全红 秒','节点链接'],...approaches.map(q=>[q.id||'',''+(q.id?'OSM 信号点':'补充模拟点'),q.w.id,q.hub.name,q.x.toFixed(3),q.z.toFixed(3),((q.h*180/Math.PI+360)%360).toFixed(2),q.hub.cycle,q.hub.steps[q.axis].length,q.left?q.hub.steps[q.axis+1].length:'',3,2,q.id?'https://www.openstreetmap.org/node/'+q.id:''])])
save('Crossings',[['过街节点','类型','本地 X 米','本地 Z 米','道路 way','绘制状态','节点链接'],...crossingInfo.map(([x,z,id,w,k])=>[id,k?'traffic_signals':'marked',x,z,w||'',markedCrossings.find(q=>q.id===id)?(w?'按关联路段绘制':'与邻近道路匹配'):'不在道路上，仅记录','https://www.openstreetmap.org/node/'+id])])
save('TurnRules',[['OSM relation','进入路段','目标路段','本地 X 米','本地 Z 米','限制','关系链接'],...rules.map(q=>[...q,'https://www.openstreetmap.org/relation/'+q[0]])])
save('SpeedLimits',[['OSM way','标注限速 km/h','路段链接'],...Object.entries(speedLimits).map(([id,v])=>[id,v,'https://www.openstreetmap.org/way/'+id])])
