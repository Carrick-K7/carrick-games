// Only installed voices may read route data. The game also displays every
// stop and plays a two-note cue, including on devices without local voices.
export function announcements(locale,allowed){
 const synth=window.speechSynthesis
 let current,timer
 function cancel(){
  clearTimeout(timer)
  if(current){current=null;synth.cancel()}
 }
 function say(message,volume){
  cancel()
  if(!allowed()||!synth||!window.SpeechSynthesisUtterance)return
  const end=performance.now()+1800
  function begin(){
   if(!allowed())return
   const local=synth.getVoices().filter(v=>v.localService)
   const lang=locale.slice(0,2)
   const voice=local.find(v=>v.lang.replace('_','-')===locale)||
    local.find(v=>v.lang.startsWith(lang))||(lang==='en'&&local.find(v=>v.lang.startsWith('zh')))
   if(!voice){
    if(performance.now()<end)timer=setTimeout(begin,160)
    return
   }
   const u=current=new SpeechSynthesisUtterance(message)
   u.voice=voice;u.lang=voice.lang;u.volume=.84*volume/100;u.rate=1
   u.onend=u.onerror=()=>{if(current===u)current=null}
   synth.speak(u)
  }
  timer=setTimeout(begin,440)
 }
 return {cancel,say}
}
const words={Blk:'Block',Blks:'Blocks',Opp:'Opposite',Bef:'Before',Aft:'After',Int:'Interchange',Stn:'Station',Rd:'Road',Cres:'Crescent',Ave:'Avenue',Ctr:'Centre',Ter:'Terminal',Sch:'School',Lib:'Library',Dr:'Drive',Jln:'Jalan',Bt:'Bukit',Upp:'Upper',Pkwy:'Parkway',Twr:'Tower',MRT:'M R T',NTU:'N T U',NUS:'N U S'}
export function stationName(name){
 return name.replace(/\b[A-Za-z]+\b/g,word=>Object.hasOwn(words,word)?words[word]:word).replaceAll(' / ', ', ')
}
export function busCall(bus,previousIndex,served){
 const stop=bus.list[bus.index]
 if(!stop||bus.paused)return
 if(bus.index!==previousIndex)return {action:'go',name:stop.name}
 if(bus.auto?bus.wait>0&&!served:bus.served===bus.index&&served!==bus.index){
  return {action:'stop',name:stop.name}
 }
}
