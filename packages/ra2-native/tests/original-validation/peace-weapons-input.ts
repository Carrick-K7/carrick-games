// SPDX-License-Identifier: GPL-3.0-or-later
// Read-only coordinate translation. Input itself always uses Playwright mouse/keyboard.
// The audio wrapper calls the original once and returns its unchanged result.
export async function installWeaponAudioObservation({srcRoot}: {srcRoot: string}) {
  const {WebAudioPcmSink}=await import(/* @vite-ignore */ `/@fs${srcRoot}/upstream/adapter/audio.ts`);
  const events:any[]=[];(globalThis as any).__weaponAudioEvents=events;
  const play=WebAudioPcmSink.prototype.play;
  WebAudioPcmSink.prototype.play=function(...args:any[]){
    const state=this.buffers.get(args[0]);let fnv32=2166136261,nonzero=0;
    if(state)for(const b of state.pcm){fnv32=Math.imul(fnv32^b,16777619)>>>0;if(b)nonzero++;}
    const result=play.apply(this,args);
    events.push({at:performance.now(),id:args[0],options:args[1],bytes:state?.pcm.length,fnv32,nonzero,format:state?.format,result,contextState:this.context?.state});
    if(events.length>10000)events.shift();return result;
  };
}
export function weaponProbePoint(c: {text?: string; id?: number; x?: number; y?: number}) {
  const g=(globalThis as any).__sessionTrace, ws=g.core.shim.inspectWindowState();
  const w=c.text?ws.find((w:any)=>w.text===c.text):c.id!==undefined?ws.find((w:any)=>w.id===c.id):null;
  if((c.text||c.id!==undefined)&&!w?.rect)throw new Error('Real control not found');
  const guest=w?{x:w.rect.x+w.rect.width/2,y:w.rect.y+Math.min(w.rect.height/2,15)}:{x:c.x!,y:c.y!};
  if(w){let parent=ws.find((item:any)=>item.hwnd===w.parent);const seen=new Set([w.hwnd]);while(parent&&!seen.has(parent.hwnd)){seen.add(parent.hwnd);guest.x+=parent.rect?.x??0;guest.y+=parent.rect?.y??0;parent=ws.find((item:any)=>item.hwnd===parent.parent);}}
  if(!Number.isFinite(guest.x)||!Number.isFinite(guest.y))throw new Error('Invalid guest coordinates');
  const r=document.querySelector('#gameCanvas')!.getBoundingClientRect(),d=g.lastDraw,inp=g.session.input;
  return {guest,target:w,point:{x:r.left+(d.rect.x+guest.x/inp.clientWidth*d.rect.width)*r.width/d.content.width,y:r.top+(d.rect.y+guest.y/inp.clientHeight*d.rect.height)*r.height/d.content.height}};
}
