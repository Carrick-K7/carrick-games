import {readMods} from './attachments.js?v=2.22.11'
import {loadout,blades,primaries,longarms,marksmen,sidearms,secondaries} from './loadout.js?v=2.22.11'
import {formats} from './matches.js?v=2.22.11'

// Browser storage is scoped to the original host. Only portable game state goes in this file.
const ranges={volume:[0,100],music:[0,100],feedback:[0,100],brightness:[0,100],sens:[5,100],quality:[0,2],shake:[0,1],fps:[0,1],fov:[54,88],format:[0,formats.length-1],team:[0,1],level:[0,2]}
function check(test){if(!test)throw new Error('Invalid Carrick FPS profile')}
function count(n,min=0,max=Number.MAX_SAFE_INTEGER){
 check(Number.isSafeInteger(n)&&n>=min&&n<=max)
 return n
}
function results(c){
 return {played:count(c.played),wins:count(c.wins,0,c.played),downs:count(c.downs)}
}
export function profile(src,career){
 check(typeof src.mute==='boolean'&&primaries.includes(src.kit)&&sidearms.includes(src.sidearm))
 const opposite=marksmen.includes(src.kit)?longarms:marksmen
 check(src.alternate===undefined||opposite.includes(src.alternate))
 check(src.secondary===undefined||secondaries.includes(src.secondary))
 check(src.blade===undefined||blades.includes(src.blade))
 const settings={mute:src.mute,...loadout(src)}
 const mods=readMods(src.mods,true)
 if(Object.keys(mods).length)settings.mods=mods
 for(const [key,range] of Object.entries(ranges))settings[key]=count(src[key],...range)
 if(src.previousMusic!==undefined)settings.previousMusic=count(src.previousMusic,0,100)
 check(Array.isArray(career.byMode)&&[3,formats.length].includes(career.byMode.length))
 const clean={...results(career),byMode:career.byMode.map(results)}
 while(clean.byMode.length<formats.length)clean.byMode.push({played:0,wins:0,downs:0})
 for(const key of ['assists','deaths','seconds'])clean[key]=count(career[key])
 return {type:'carrick-fps',version:4,settings,career:clean}
}
export function readProfile(text){
 check(text.length<=32768)
 const data=JSON.parse(text)
 check(data.type==='carrick-fps'&&[1,2,3,4].includes(data.version))
 if(data.version>=2)check(data.settings.alternate!==undefined&&data.settings.blade!==undefined)
 if(data.version===4)check(longarms.includes(data.settings.kit)&&secondaries.includes(data.settings.secondary))
 else delete data.settings.secondary
 return profile(data.settings,data.career)
}
export function transfers(page,cfg,stats,apply,note){
 const el=document.createElement('div')
 el.className='profileTools'
 el.innerHTML='<button type="button" class="saveProfile">导出存档</button><button type="button" class="loadProfile">导入存档</button><input type="file" accept="application/json,.json" aria-label="选择存档" hidden><span role="status"></span>'
 page.append(el)
 const picker=el.querySelector('input'),status=el.querySelector('span')
 el.querySelector('.saveProfile').onclick=()=>{
  try{
   const file=new Blob([JSON.stringify(profile(cfg,stats),null,2)],{type:'application/json'})
   const a=document.createElement('a')
   a.download='Carrick-FPS-Profile.json';a.href=URL.createObjectURL(file)
   el.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
   status.textContent='已发送下载请求，文件包含本机战绩与设置。'
  }catch{status.textContent='当前存档数据异常，未导出。'}
 }
 el.querySelector('.loadProfile').onclick=()=>picker.click()
 picker.onchange=async()=>{
  const f=picker.files[0];picker.value=''
  if(!f)return
  try{
   check(f.size<=32768)
   const data=readProfile(await f.text())
   if(!el.isConnected)return
   status.textContent='将用 '+data.career.played+' 局的存档替换本机战绩与设置。'
   const ok=document.createElement('button'),cancel=document.createElement('button')
   ok.textContent='确认替换';cancel.textContent='取消'
   ok.onclick=()=>{apply(data);note('已导入战绩与设置')}
   cancel.onclick=()=>{status.textContent=''}
   status.append(ok,cancel)
  }catch{status.textContent='无法读取，请使用 Carrick FPS 导出的 JSON 存档。'}
 }
}
