import {cloudPlaces} from './cloud-district.js'
import {markets,platforms} from './network.js'
import {retail} from './retail.js'
import {pois} from './geodata.js'
const $=id=>document.getElementById(id)
const types=['全部','地标','门店','地铁','公交','道路']
const color=['','#f6ca86','#ffad82','#76e4ca','#8bc0ff','#b8bdd6']
const icon=['','◆','店','M','B','↗']
const norm=t=>t.normalize('NFKC').toLowerCase().replace(/[號漁燒烤銀雲穀鮮棟樓層]/g,k=>'号渔烧烤银云谷鲜栋楼层'['號漁燒烤銀雲穀鮮棟樓層'.indexOf(k)]).replace(/半地下|负一[楼层]|地下[一1][层楼]/g,'b1').replace(/一(?=[栋座期])|二(?=[栋座期])|三(?=[栋座期])|四(?=[栋座期])/g,k=>'一二三四'.indexOf(k)+1).replace(/首层|一楼|一层|1[楼层]/g,'1f').replace(/[二两2][楼层]/g,'2f').replace(/[四4][楼层]/g,'4f').replace(/大厦|产业园|[\s·.\-–’'、/()]/g,'')
const terms=t=>norm(t).replace(/(天安云谷|坂田|深圳|[12]期|\d+栋|[abcd]座|[124]f|b1(?!\d)|店$)/g,' $1 ').split(' ').filter(x=>x&&x!=='店'&&x!=='深圳')
export function matchPlace(label,query){
 const key=norm(label)
 return query.toLowerCase().trim().split(/\s+/).every(t=>key.includes(norm(t))||terms(t).length>0&&terms(t).every(k=>key.includes(k)))
}
let floor=''
let kind=0,term='',pick=null,selectedRow=null,rows=[]
const records=new Map()
export function atlasFilter(type){return !kind||type===kind}
export function atlasFocus(){return pick}
export function shown(obj){
 const entry=records.get(obj)
 return !entry||!entry.row.hidden
}
export function clearFocus(){
 selectedRow?.row.classList.remove('pinFocus')
 pick=selectedRow=null
}
export function resetAtlas(){
 kind=0;term='';floor='';pick=null;selectedRow=null
 $('search').value=''
 filter()
}
function filter(){
 for(const [k,b] of [...$('categories').children].entries())b.setAttribute('aria-pressed',k===kind)
 $('storeFloors').hidden=kind!==2
 for(const b of $('storeFloors').children)b.setAttribute('aria-pressed',b.dataset.floor===floor)
 let found=false
 for(const r of rows){
  r.row.hidden=!atlasFilter(r.type)||!!floor&&(!r.obj?.slug?.startsWith('cloud-')||floor!=='park'&&r.obj.floor!==floor)||!!term&&!matchPlace(r.key,term)
  if(!r.row.hidden)found=true
  r.row.classList.toggle('pinFocus',r===selectedRow)
 }
 $('places').scrollTop=0
 document.querySelector('.noresult').hidden=found
}
export function setupAtlas({go,visit,transit,arrive,focus,redraw,roads,demos}){
 const list=$('places')
 const pin='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>'
 const button=(action,title,cls)=>{
  const b=document.createElement('button')
  b.type='button';b.onclick=action;b.className=cls;b.title=title;b.setAttribute('aria-label',title)
  return b
 }
 function add(type,name,sub,x,z,run,alias='',obj=null){
  const row=document.createElement('div')
  const entry={name,x,z,type,row,run,obj,key:norm(name+' '+sub+' '+alias)}
  rows.push(entry);if(obj!==null)records.set(obj,entry)
  row.className='destination'+(obj?.floor?' withFloor':'')
  const display=type===4?name+'站台 · 往'+obj.lines[0][1]:name
  const b=button(run,'前往'+display,'reach')
  const mark=document.createElement('b');mark.textContent=obj?.floor||icon[type];mark.style.color=color[type]
  const label=document.createElement('span'),small=document.createElement('small')
  label.textContent=name;small.textContent=sub;label.append(small)
  const arrow=document.createElement('i');arrow.textContent='前往'
  b.append(mark,label,arrow)
  const locate=button(()=>{
   selectedRow?.row.classList.remove('pinFocus')
   pick=selectedRow=entry;row.classList.add('pinFocus');focus(x,z,type===2?32:10)
  },'查看'+display+'的位置','peek')
  locate.innerHTML=pin
  row.append(b,locate)
  if(type===4){
   const service=button(()=>transit(obj),'选择'+name+'的公交线路','timetable')
   service.textContent='线路';row.append(service)
  }
  list.append(row)
 }
 function landmark(i){
  const [name,x,z,,,,road]=pois[i],m=name.endsWith('站')
  add(m?3:1,name,m?'地铁 · '+road:name==='天安云谷'?'云平台 · 步行':road,x,z,()=>go(i),'',pois[i])
 }
 const first=['天安云谷','坂田万科广场','坂田站','天虹商场','五和站']
 landmark(pois.findIndex(p=>p[0]===first[0]))
 for(const [i,q] of markets.entries())add(2,'沃尔玛 · '+q.name,q.place+' · '+q.status,q.x,q.z,()=>visit(i,false),'沃集鲜 Walmart',q)
 for(const name of first.slice(1))landmark(pois.findIndex(p=>p[0]===name))
 for(const q of cloudPlaces)add(1,q.name+' · '+q.branch,q.address,q.x,q.z,()=>arrive(q),q.alias,q)
 for(const q of retail)add(2,q.name+' · '+q.branch,q.address,q.x,q.z,()=>arrive(q),q.alias,q)
 for(const [i,[name]] of pois.entries())if(!first.includes(name))landmark(i)
 for(const d of demos)add(1,d[0],d[6],d[1],d[2],()=>go(d))
 for(const p of platforms){
  const routes=[...new Set(p.lines.map(q=>q[0]))].join(' ')
  add(4,p.name,routes+' · 往'+p.lines[0][1],p.x,p.z,()=>arrive(p),'公交站'+routes,p)
 }
 for(const [name,{at}] of roads)add(5,name,'道路 · 驾车',at[1],at[2],()=>go(at))
 const empty=document.createElement('div');empty.className='noresult';empty.textContent='没找到匹配项，试试街道名或附近的地标。';list.after(empty)
 for(const [k,text] of types.entries()){
  const b=button(()=>{kind=k;floor='';clearFocus();filter();if(k===2&&!term)focus(-246,-3620,12);else redraw()},text,'')
  b.textContent=text;$('categories').append(b)
 }
 for(const [k,label]of [['','全区'],['park','天安云谷'],['B1','B1'],['1F','1F'],['2F','2F'],['4F','4F']]){
  const b=button(()=>{
   floor=k;clearFocus();filter()
   const results=rows.filter(r=>!r.row.hidden)
   if(results.length===1)results[0].row.querySelector('.peek').click()
   else if(k)focus(-246,-3620,12)
   else redraw()
  },k&&k!=='park'?'天安云谷 '+label:label,'')
  b.textContent=label;b.dataset.floor=k;$('storeFloors').append(b)
 }
 $('search').oninput=()=>{
  term=$('search').value.trim();if(term)floor='';clearFocus()
  filter()
  const matches=rows.filter(r=>!r.row.hidden)
  if(term&&matches.length===1)matches[0].row.querySelector('.peek').click()
  else if(term&&matches.length&&matches.every(r=>r.obj?.slug?.startsWith('cloud-')))focus(-246,-3620,12)
  else redraw()
 }
 $('search').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing&&!e.repeat){
   const hit=rows.find(r=>!r.row.hidden&&norm(r.name)===norm(term))||rows.find(r=>!r.row.hidden)
   if(hit){e.preventDefault();hit.run()}
  }
 }
 resetAtlas()
}
