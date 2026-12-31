'use strict'
// Sent to the page through CDP. Do not ask an uninitialised canvas for a
// context: that would choose its rendering mode before the game does.
module.exports=function drivingScene(previous){
 if(performance.timeOrigin===previous)return 'previous page'
 const loader=document.getElementById('loader'),city=document.getElementById('city')
 const settings=document.getElementById('settings')
 if(window.realityRecovery?.failed)return {failed:true}
 // The navigation bar precedes the loader in the response. A missing
 // element has no width either. Only the first paint hides the loader.
 if(!loader?.hidden||loader.offsetWidth||!city||!settings?.offsetWidth||!window.realityRecovery)return 'loading'
 const gl=city.getContext('webgl')||city.getContext('webgl2')
 const renderer=gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL)
 return {visible:document.visibilityState,w:city.width,h:city.height,renderer}
}
