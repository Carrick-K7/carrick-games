// SMRT notice 7 Dec 2026. Singapore service time uses UTC accessors.
// OSM node 2011798248, bay 1568133416, roof 1523908687. © OpenStreetMap
// contributors, ODbL. The platform centre and the in-bay path are estimated.
import {calendar} from './sg-dispatch.js'
import {campusBays,coveredPlatforms} from './sg-ntu-bays.js'
import {curve} from './sg-ntu-turns.js'
import {activateCampusStop} from './sg-kerbs.js'
export const biologyDay=Date.UTC(2026,11,27)
export const biologyCode='ntu-before-27111'
const stop='27111',from='27221',to='27231'
const at=[-15724.79,601.19,2.732,'NTU   •   SCHOOL OF BIOLOGICAL SCIENCE',2011798248,1568133416]
const services=new Set(['179','179A','179B'])
// Keep the original pair for a December through journey that was already
// running at midnight. Both splices coincide with actual source vertices.
function addBay(links){
 const link=links[from+'-'+to]
 const a=[-15737.1,579.6],b=[-15711.6,642.4]
 const index=([x,z])=>link.findIndex((v,i)=>!(i%2)&&v===Math.round(x*10)&&link[i+1]===Math.round(z*10))
 const i=index(a),j=index(b)
 if(i<0||j<=i)throw Error('Nanyang Drive approach needs review')
 links[from+'-'+stop]=[...link.slice(0,i+2),...curve(a,[-15733.85,587.88],[-15728.1,593.55],at,41)]
 links[stop+'-'+to]=[at[0]*10,at[1]*10,...curve(at,[-15719.57,613.2],[-15721.27,618.87],b,41),...link.slice(j+2)]
}
// Run once on the raw local data, before building tiles, timetables, or
// the map. Updating a route never edits sg/transit.bin or the source XML.
export function activateBiology([stops,lines],links,when){
 if(when<biologyDay||stops[stop])return false
 addBay(links)
 stops[stop]=[-157210,6016,'Sch of Biological Science','Nanyang Dr']
 campusBays[stop]=at
 coveredPlatforms.set(120476,[stop,1523908687])
 activateCampusStop(stop)
 const found=new Set()
 for(const [no,dir,,ids]of lines){
  if(!services.has(no))continue
  const i=ids.indexOf(to),key=no+'/'+dir,row=calendar[key]
  if(i<1||ids[i-1]!==from||!row?.offsets)throw Error('Check station order on '+key)
  // Link overrides are numbered by the departure stop. The late
  // westbound approach to Boon Lay, for instance, shifts from 22 to 23.
  for(let n=ids.length-2;n>=i;n--){
   const k=key+'/'+n
   if(links[k]){links[key+'/'+(n+1)]=links[k];delete links[k]}
  }
  ids.splice(i,0,stop)
  if(row.offsets.length===ids.length-1){
   const offsets=row.offsets.slice()
   // Service windows are unchanged. The new intermediate time is a
   // distance-weighted simulation, never an additional exact departure.
   offsets.splice(i,0,Math.round(offsets[i-1]+.39*(offsets[i]-offsets[i-1])))
   const partial=row.partial?.map(p=>({...p,index:ids.indexOf(p.origin)}))
   if(partial?.some(p=>p.index<0))throw Error('Missing short start on '+key)
   calendar[key]={...row,offsets,partial}
  }
  if(calendar[key].offsets.length!==ids.length)throw Error('Check intermediate times on '+key)
  found.add(no)
 }
 if(found.size!==3)throw Error('Missing NTU service')
 return true
}
export function biologyGap(line,day){
 if(!Number.isFinite(day)||day>=biologyDay||!services.has(line[0]))return
 const i=line[3].indexOf(stop)
 if(i>0)return {from:i,to:i,skip:[stop],until:biologyDay}
}
const archive=new WeakMap()
export function beforeBiology(line,gap){
 if(archive.has(line))return archive.get(line)
 const [no,dir,title,ids,raw]=line
 const ordinals=ids.map((_,i)=>i).filter(i=>i!==gap.from)
 const older=[no,dir,title,ordinals.map(i=>ids[i]),raw]
 older.ordinals=ordinals
 older.detour=biologyCode
 archive.set(line,older)
 return older
}
