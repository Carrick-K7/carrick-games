// Optional F8 diagnostics only. Timer results are read after availability;
// never wait for GPU completion or use readPixels/finish to time a frame.
export function createRenderDiagnostics(renderer,enabled=false){
 let gl=null,extension=null,initialized=false,active=null,pending=[],frame=0,gpuMs=-1,device='';
 function initialize(){
  if(initialized)return;initialized=true;
  try{
   gl=renderer.getContext?.();if(!gl)return;
   const debug=gl.getExtension('WEBGL_debug_renderer_info');
   device=String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)||'');
   extension=gl.getExtension('EXT_disjoint_timer_query_webgl2');
   if(!gl.createQuery||!gl.beginQuery)extension=null;
  }catch{extension=null;}
 }
 function clear(){
  try{if(active){gl.endQuery(extension.TIME_ELAPSED_EXT);gl.deleteQuery(active);}for(const q of pending)gl.deleteQuery(q);}catch{}
  active=null;pending=[];gpuMs=-1;frame=0;
 }
 // With F8 already enabled, read the adapter before the first expensive
 // scene submission. A later synchronous renderer query can stall frame one.
 if(enabled)initialize()
 return {
  begin(enabled){
   if(!enabled)return;initialize();if(!extension)return;
   try{
    if(gl.isContextLost?.()){clear();initialized=false;return;}
    frame++;
    if(frame%12===1){
     if(gl.getParameter(extension.GPU_DISJOINT_EXT)){clear();return;}
     while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
      const query=pending.shift(),value=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;gl.deleteQuery(query);if(Number.isFinite(value)&&value>=0)gpuMs=value;
     }
     if(!active&&pending.length<3){active=gl.createQuery();if(active)gl.beginQuery(extension.TIME_ELAPSED_EXT,active);}
    }
   }catch{clear();extension=null;}
  },
  end(){if(!active)return;try{gl.endQuery(extension.TIME_ELAPSED_EXT);pending.push(active);active=null;}catch{clear();extension=null;}},
  clear,
  get gpuMs(){return gpuMs;},get device(){return device;}
 };
}
