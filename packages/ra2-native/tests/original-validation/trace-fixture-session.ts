// SPDX-License-Identifier: GPL-3.0-or-later
// Serialized into the real validation page before the user-equivalent Run click.
// All wrappers call the original unchanged; no guest memory/API results are changed.
export async function installSessionObservation({srcRoot}) {
  const {VmCore}=await import(/* @vite-ignore */ `/@fs${srcRoot}/upstream/adapter/vmCore.ts`);
  const {NativeSession}=await import(/* @vite-ignore */ `/@fs${srcRoot}/session.ts`);
  const g={started:performance.now(),core:null,session:null,calls:0,counts:{},tail:[],sourceFrames:0,frameEvents:[],scheduleRequests:0,scheduleExecutions:0,draws:0,lastDraw:null,shellEvents:[],enableEvents:[],onFrameErrors:[],destroyed:false};
  globalThis.__sessionTrace=g;
  const elapsed=()=>performance.now()-g.started;
  const oldSessionStart=NativeSession.prototype.start;
  NativeSession.prototype.start=function(...args){g.session=this;return oldSessionStart.apply(this,args);};
  const oldDraw=NativeSession.prototype.draw;
  NativeSession.prototype.draw=function(ctx,content){const rect=oldDraw.call(this,ctx,content);g.draws++;g.lastDraw={at:elapsed(),content:{...content},rect:rect?{...rect}:null,canvasWidth:ctx.canvas.width,canvasHeight:ctx.canvas.height};return rect;};
  const oldCoreStart=VmCore.prototype.start;
  VmCore.prototype.start=function(...args){
    g.core=this;
    const factory=this.platform.createShim;
    this.platform.createShim=(...args)=>{const shim=factory(...args),dispatch=shim.dispatch.bind(shim);shim.dispatch=(call)=>{const watch=call.imported.key==='USER32.DLL!EnableWindow';const before=watch?shim.inspectWindowState().find(w=>w.hwnd===call.args[0]):null;const result=dispatch(call);if(watch){const b=args[0].read_memory(call.stack,4);g.enableEvents.push({at:elapsed(),key:call.imported.key,args:[...call.args],returnAddress:(b[0]|b[1]<<8|b[2]<<16|b[3]<<24)>>>0,result:result?.eax,before,after:shim.inspectWindowState().find(w=>w.hwnd===call.args[0])});}return result;};return shim;};
    const schedule=this.platform.scheduleFrame;
    this.platform.scheduleFrame=(emit)=>{g.scheduleRequests++;return schedule(()=>{g.scheduleExecutions++;return emit();});};
    const onFrame=this.callbacks.onFrame;
    this.callbacks.onFrame=(frame)=>{g.sourceFrames++;if(g.frameEvents.length<5000)g.frameEvents.push({at:elapsed(),width:frame.width,height:frame.height});return onFrame?.(frame);};
    const onShell=this.callbacks.onShellPage;
    this.callbacks.onShellPage=(page)=>{g.shellEvents.push({at:elapsed(),page});return onShell?.(page);};
    const onCall=this.callbacks.onCall;
    this.callbacks.onCall=(call,n)=>{g.calls=n;g.counts[call.imported.key]=(g.counts[call.imported.key]??0)+1;const mem=this.emulator;const read=p=>{const b=mem.read_memory(p,4);return(b[0]|b[1]<<8|b[2]<<16|b[3]<<24)>>>0;};g.tail.push({n,at:elapsed(),key:call.imported.key,args:[...call.args],stack:call.stack,returnAddress:read(call.stack),thread:read(0x60068)});if(g.tail.length>64)g.tail.shift();return onCall?.(call,n);};
    return oldCoreStart.apply(this,args);
  };
  globalThis.__sessionTraceSnapshot=async(label)=>{
    const s=g.session,c=g.core,shim=c?.shim,emulator=c?.emulator,cpu=emulator?.v86?.cpu;
    const read=p=>{const b=emulator.read_memory(p,4);return(b[0]|b[1]<<8|b[2]<<16|b[3]<<24)>>>0;};
    const canvas=document.querySelector('#gameCanvas'),context=canvas?.getContext('2d');let canvasFingerprint=null;
    if(context&&canvas.width&&canvas.height){const pixels=context.getImageData(0,0,canvas.width,canvas.height).data;let h=2166136261;for(let i=0;i<pixels.length;i+=97)h=Math.imul(h^pixels[i],16777619)>>>0;canvasFingerprint={width:canvas.width,height:canvas.height,sampledFnv32:h};}
    const value={label,at:elapsed(),session:s?{phase:s.status,presentedFrames:s.presentedFrames,shellPage:s.shellPage,frameSize:s.frameSize,frameRevision:s.frameRevision,pendingEmit:!!s.pendingEmit,scheduledFrame:s.scheduledFrame,requestedPause:s.requestedPause,failed:s.failed,dead:s.dead,mailboxPending:!!s.mailbox?.pending,input:{enabled:s.input.enabled,area:s.input.area,clientWidth:s.input.clientWidth,clientHeight:s.input.clientHeight,lastPoint:s.input.lastPoint}}:null,calls:g.calls,counts:{...g.counts},tail:g.tail.slice(-16),enableEvents:g.enableEvents.slice(-30),sourceFrames:g.sourceFrames,scheduleRequests:g.scheduleRequests,scheduleExecutions:g.scheduleExecutions,draws:g.draws,lastDraw:g.lastDraw,canvasFingerprint,shim:shim?{page:shim.inspectShellPageTitle(),windows:shim.inspectWindowState(),visibleControls:shim.inspectVisibleControlContent(),callback:shim.inspectCallbackState(),threads:shim.inspectGuestThreads(),inputTrace:shim.inspectHostInputTrace(),frameScheduled:shim.frameScheduled,disposed:shim.disposed,primary:shim.primarySurface,activeShell:shim.activeShellSurface,surfaces:[...shim.surfaces.values()].map(x=>({object:x.object,width:x.width,height:x.height,dirty:x.dirty,bpp:x.bpp})),failedOpens:[...shim.failedOpens]}:null,cpu:cpu?{eip:cpu.instruction_pointer[0]>>>0,previousEip:cpu.previous_ip[0]>>>0,registers:Array.from(cpu.reg32,n=>n>>>0),segments:Array.from(cpu.sreg),halted:cpu.in_hlt[0],instructionCounter:cpu.instruction_counter[0]>>>0,currentThread:read(0x60068),hypercall:read(0x6000c),stack:read(0x60000),callbackDepth:read(0x60048),jitCacheSize:cpu.wm.exports.jit_get_cache_size()}:null};
    if(c)value.diagnostics=await c.getDiagnostics('sample');return value;
  };
  return {installed:true};
}
