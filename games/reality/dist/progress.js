// Keep the original save as a read-only migration source. Older tabs may still
// be running their autosave loop. One tab per city writes the current game.
export function progress(city,legacy){
 const key='carrick.reality.'+city+'.1',owner=key+'.active'
 const token=Date.now().toString(36)+Math.random().toString(36)
 const web=typeof window!=='undefined'&&typeof document!=='undefined'
 const claim=()=>{
  if(web&&document.hidden)return
  try{
   if(localStorage.getItem(owner)!==token)localStorage.setItem(owner,token)
   const value=city==='sg'?'1':'0'
   if(localStorage.getItem('carrick.reality.last')!==value)localStorage.setItem('carrick.reality.last',value)
  }catch{}
 }
 if(web){
  // A stale tab can only take over following fresh interaction by the player.
  for(const name of ['pointerdown','keydown'])window.addEventListener(name,e=>{
   if(e.isTrusted&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey)claim()
  },true)
 }
 return {
  read(){
   if(web)claim()
   try{return localStorage.getItem(key)??localStorage.getItem(legacy)}catch{return null}
  },
  write(value){
   try{
    if(web&&localStorage.getItem(owner)!==token)return false
    localStorage.setItem(key,value);return true
   }catch{return false}
  }
 }
}
