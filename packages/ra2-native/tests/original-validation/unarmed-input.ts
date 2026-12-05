// SPDX-License-Identifier: GPL-3.0-or-later
// Host-side approval/gating only; all guest input remains real mouse/keyboard.
export {weaponProbePoint as unarmedProbePoint,installWeaponAudioObservation as installUnarmedAudioObservation} from './peace-weapons-input.ts';
export interface UnarmedApproval {
  schemaVersion: 1; scope: 'm3-none-probe'; allowVmStart: true;
  runtimeSha256: string;
  issuedAt: string; expiresAt: string;
  maps: {baseline: string; candidate: string};
  hostSources: {path: string; sha256: string}[];
}
export function validateUnarmedApproval(value: unknown, now = Date.now()): UnarmedApproval {
  const a=value as UnarmedApproval, digest=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
  if(!a||a.schemaVersion!==1||a.scope!=='m3-none-probe'||a.allowVmStart!==true)throw new Error('Explicit parent M3 VM release is required');
  const issued=Date.parse(a.issuedAt),expires=Date.parse(a.expiresAt);
  if(!Number.isFinite(issued)||!Number.isFinite(expires)||issued>now||expires<=now||expires<=issued||expires-issued>24*60*60*1000)throw new Error('A fresh, unexpired parent release of at most 24 hours is required');
  if(!digest(a.runtimeSha256)||!digest(a.maps?.baseline)||!digest(a.maps?.candidate))throw new Error('Pinned runtime and both map digests are required');
  if(!Array.isArray(a.hostSources)||a.hostSources.length===0||a.hostSources.some(x=>!x||typeof x.path!=='string'||!x.path.startsWith('/')||!digest(x.sha256))||new Set(a.hostSources.map(x=>x.path)).size!==a.hostSources.length)throw new Error('Pinned unique host sources required');
  return a;
}
// Playwright must not preempt the runner's UI Stop and observed teardown.
export const UNARMED_BROWSER_LAUNCH = Object.freeze({headless:true,handleSIGINT:false,handleSIGTERM:false,handleSIGHUP:false});
export class UnarmedStopRequested extends Error { readonly reason:string; constructor(reason:string){super(`M3 stop requested: ${reason}`);this.name='UnarmedStopRequested';this.reason=reason;} }
export function createUnarmedStopController(){
  const abort=new AbortController();let reason='';
  function check(){if(abort.signal.aborted)throw new UnarmedStopRequested(reason);}
  function waitFor<T>(operation:Promise<T>):Promise<T>{
    return new Promise((resolve,reject)=>{
      const stop=()=>reject(new UnarmedStopRequested(reason));
      abort.signal.addEventListener('abort',stop,{once:true});
      // Always observe the operation, even if cancellation wins the race.
      operation.then(value=>{abort.signal.removeEventListener('abort',stop);resolve(value);},error=>{abort.signal.removeEventListener('abort',stop);reject(error);});
      if(abort.signal.aborted)stop();
    });
  }
  return {get requested(){return abort.signal.aborted;},get reason(){return reason;},check,waitFor,
    request(value:string){if(abort.signal.aborted)return;reason=value;abort.abort();},
    async wait(ms:number){check();let timer:ReturnType<typeof setTimeout>|undefined;try{await waitFor(new Promise<void>(resolve=>{timer=setTimeout(resolve,ms);}));}finally{clearTimeout(timer);}},
  };
}
/** Host-only resource ordering. Synthetic tests may supply invented ports; native
 * runs use actual page UI Stop and read-only observation, never guest commands. */
export function createUnarmedCleanup(getResources:()=>{page?:any;context?:any;browser?:any;server?:any}, evidence:Record<string,any>){
  let closing:Promise<void>|undefined;
  return function cleanup(){return closing??=(async()=>{
    const {page,context,browser,server}=getResources(),errors:Error[]=[];
    const attempt=async(label:string,action:()=>Promise<void>)=>{try{await action();}catch(error){evidence[label+'Error']=String(error);errors.push(error instanceof Error?error:new Error(String(error)));}};
    if(page)await attempt('session',async()=>{
      if(page.isClosed())throw new Error('Page closed before native Stop observation');
      if(await page.locator('#stop').isEnabled())await page.locator('#stop').click({timeout:5000});
      await page.waitForFunction(()=>{const g=(globalThis as any).__sessionTrace;return !g?.session||(g.session.dead&&document.querySelector('#status')?.textContent?.includes('停止或取消'));},{},{timeout:20000});
      evidence.session=await page.evaluate(()=>{const g=(globalThis as any).__sessionTrace;return {sessionObserved:!!g?.session,dead:g?.session?.dead,phase:g?.session?.status,coreDestroyed:g?.core?.destroyed,sessionCoreReleased:g?.session?.core===null,audioReleased:g?.session?.audio===null};});
      evidence.stopStatus=await page.locator('#status').textContent();
      if(evidence.session.sessionObserved&&['dead','coreDestroyed','sessionCoreReleased','audioReleased'].some(k=>evidence.session[k]!==true))throw new Error('Native Stop release fields were not all observed true');
    });
    await attempt('context',async()=>{if(context){await context.close();evidence.contextClosed=true;}});
    await attempt('browser',async()=>{if(browser){await browser.close();evidence.browserClosed=true;}});
    await attempt('server',async()=>{if(server){try{await server.close();}finally{Object.assign(evidence,server.cleanup);}}});
    if(errors.length)throw new AggregateError(errors,'M3 resource cleanup incomplete');
  })();};
}
export interface UnarmedGate {label: string; kind: 'native-D';}
export function needsNativeDGate(command: {action?: string; key?: string}): boolean {
  return command.action==='key'&&command.key?.toLowerCase()==='d';
}
export function applyUnarmedVerdict(gate: UnarmedGate|null, command: {action?: string; gate?: string; result?: string; evidence?: string[]; reason?: string}) {
  if(!gate||command.action!=='verdict'||command.gate!==gate.label)throw new Error('Verdict must refer to pending native-D screenshot gate');
  if(!['verified','falsified'].includes(command.result??'')||!command.reason?.trim()||!Array.isArray(command.evidence)||!command.evidence.length||command.evidence.some(x=>!/^[a-zA-Z0-9-]+$/.test(x)))throw new Error('Explicit visual verdict, reason and captured evidence labels required');
  return {stop:command.result==='falsified',gate:null};
}
export function mayRunBehindGate(gate: UnarmedGate|null, command: {action?: string}) {
  return !gate||command.action==='verdict'||command.action==='stop'||command.action==='observe';
}
