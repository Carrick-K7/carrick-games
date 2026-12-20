// Loaded before either module graph. A failed module download must still
// leave a usable retry button, even when the renderer never started.
;(()=>{
 const el=id=>document.getElementById(id)
 const sg=!!el('loader'),screen=el(sg?'loader':'boot'),game=el(sg?'scene':'play')
 const message=el(sg?'message':'loading'),retry=el('retry'),fallback=el('fallback')
 const packed=window.name==='carrick-offline'&&parent!==window
 const cpu=new URLSearchParams(window.offlineSearch||location.search).has('cpu')
 let failed=false,ready=false
 function back(){
  if(packed)parent.postMessage('carrick-home','*')
  else location.href='./'
 }
 function restart(software){
  if(packed){
   parent.postMessage({action:'carrick-retry',cpu:software,ready},'*')
   return
  }
  if(!navigator.onLine){
   message.textContent='网络尚未恢复。请重新连接后再试，原有行程会保留。'
   return
  }
  const url=new URL(location.href)
  if(software)url.searchParams.set('cpu','1')
  else url.searchParams.delete('cpu')
  if(url.href===location.href){
   try{history.replaceState({...history.state,retryMap:true},'')}catch{}
   location.reload()
  }
  else location.replace(url)
 }
 function fail(error){
  if(failed)return
  failed=true
  const problem=error?.code==='graphics'||error?.code==='memory'||error?.name==='RangeError'
  const network=error?.code==='network'||(!packed&&!navigator.onLine)
  if(ready)window.dispatchEvent(new Event('reality-stop'))
  for(const dlg of document.querySelectorAll('dialog[open]'))dlg.close()
  for(const id of sg?['progress']:['bootNumber','bootLine'])el(id).hidden=true
  if(!sg)el('bootRecovery').hidden=false
  game.inert=true
  screen.hidden=false
  screen.classList.remove('depart')
  screen.removeAttribute('aria-hidden')
  message.setAttribute('role','alert')
  message.textContent=problem
   ?(cpu?'可用内存不足，请关闭其他页面后重试。':'图形设备已断开或显存不足。请重试，或使用兼容模式。')
   :network?'无法连接到地图资源。请检查网络后重新加载。'
   :error?.code==='data'?'地图数据损坏或不完整。请重新加载，原有行程会保留。'
   :'场景资源加载失败。请重试，或使用兼容模式。'
  retry.hidden=false;fallback.hidden=cpu
  retry.focus({preventScroll:true})
 }
 retry.onclick=()=>restart(cpu)
 fallback.onclick=()=>restart(true)
 if(el('back'))el('back').onclick=back
 window.addEventListener('error',e=>{
  if(e.target?.tagName==='SCRIPT')fail({code:'network'})
  else if(e.error&&(!ready||e.error.code==='memory'||e.error.code==='graphics'))fail(e.error)
 },true)
 window.addEventListener('webglcontextlost',e=>{
  if(e.target!==el('city'))return
  e.preventDefault()
  fail({code:'graphics'})
 },true)
 window.realityRecovery={get failed(){return failed},finish(){
  ready=true
  if(history.state?.retryMap){
   const state={...history.state}
   delete state.retryMap
   try{history.replaceState(state,'')}catch{}
  }
 },fail}
})()
