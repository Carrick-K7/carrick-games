// SPDX-License-Identifier: GPL-3.0-or-later
// M4 authority and observational gates. Reuse only proven host input/stop mechanics, not M3 approval.
export {weaponProbePoint as ifvProbePoint,installWeaponAudioObservation as installIfvAudioObservation} from './peace-weapons-input.ts';
export {UNARMED_BROWSER_LAUNCH as IFV_BROWSER_LAUNCH,createUnarmedStopController as createIfvStopController,UnarmedStopRequested as IfvStopRequested} from './unarmed-input.ts';
import {createUnarmedCleanup} from './unarmed-input.ts';
/** Actual host fields, read only. No guest addresses, callbacks or teardown methods are invoked. */
export function readIfvStopDiagnostics(){
  const g=(globalThis as any).__sessionTrace,s=g?.session,c=g?.core,a=s?.audio,f=s?.files;
  const records=c?.writeReceipts instanceof Map?[...c.writeReceipts.values()]:[];
  return {at:performance.now(),fileWriteObservation:(globalThis as any).__ifvFileWriteObservation??null,dom:{status:document.querySelector('#status')?.textContent??null,buttons:Object.fromEntries(['stop','run','pause','export'].map(id=>[id,{disabled:(document.querySelector('#'+id) as HTMLButtonElement|null)?.disabled??null}])),canvasRunning:(document.querySelector('#gameCanvas') as HTMLElement|null)?.dataset?.gameRunning??null},
    session:s?{dead:s.dead,phase:s.status,failed:s.failed,closingRequested:!!s.closing,requestedPause:s.requestedPause,pendingEmit:!!s.pendingEmit,scheduledFrame:s.scheduledFrame,coreReleased:s.core===null,audioReleased:s.audio===null}:null,
    core:c?{destroyed:c.destroyed,terminal:c.terminal,destructionRequested:!!c.destruction,starting:c.starting,handling:c.handling,emulatorPresent:!!c.emulator,shimPresent:!!c.shim,pollTimerActive:c.pollTimer!==null,activeWriteCallId:c.activeWriteCallId,writeReceiptsTotal:records.length,unsettledByOutcomeField:records.filter(r=>r.outcome===undefined).length,writeReceipts:records.slice(-64).map(r=>({path:r.path,bytes:r.bytes?.byteLength,generation:r.generation,callId:r.callId,observed:r.observed,outcome:r.outcome?{ok:r.outcome.ok,error:r.outcome.error?String(r.outcome.error):undefined}:null}))}:null,
    audio:a?{destroyed:a.destroyed,contextState:a.context?.state??null,buffers:a.buffers?.size,presentationPaused:a.presentationPaused}:null,
    files:f?{durability:f.durability,pendingBytes:f.pendingBytes,savedBytes:f.savedBytes,admissionFailure:f.admissionFailure?String(f.admissionFailure):null,errors:f.errors instanceof Map?[...f.errors].map(([path,error])=>({path,error:String(error)})):null}:null};
}
/** Adds before/click/timeout observations only; the original 20s waiter, predicate,
 * failure object and all subsequent resource closes remain unchanged. */
export function createIfvCleanup(getResources:()=>{page?:any;context?:any;browser?:any;server?:any},evidence:Record<string,any>){
  return createUnarmedCleanup(()=>{const resources=getResources(),page=resources.page;if(!page)return resources;
    const record=async(stage:string)=>{try{(evidence.stopDiagnostics??={})[stage]=await page.evaluate(readIfvStopDiagnostics);}catch(error){(evidence.stopDiagnosticErrors??=[]).push({stage,error:String(error)});}};
    const wrapped={isClosed:()=>page.isClosed(),evaluate:(...args:any[])=>page.evaluate(...args),
      locator:(selector:string)=>{const locator=page.locator(selector);if(selector!=='#stop')return locator;return {isEnabled:async()=>{await record('before');const enabled=await locator.isEnabled();(evidence.stopAttempt??={}).enabledBefore=enabled;return enabled;},click:async(options:any)=>{(evidence.stopAttempt??={}).clickStarted=true;try{const result=await locator.click(options);evidence.stopAttempt.clickResolved=true;await record('afterClick');return result;}catch(error){evidence.stopAttempt.clickError=String(error);await record('clickError');throw error;}}};},
      waitForFunction:async(...args:any[])=>{evidence.stopWait={timeout:args[2]?.timeout,predicate:String(args[0])};try{return await page.waitForFunction(...args);}catch(error){await record('timeoutOrWaitError');throw error;}},
    };
    return {...resources,page:wrapped};
  },evidence);
}
// Prepare the actual exported provider class before NativeSession.start. No instance is constructed here.
export async function prepareIfvFileWriteObservation({srcRoot}:{srcRoot:string}){const {NativeFileProvider}=await import(/* @vite-ignore */ `/@fs${srcRoot}/files.ts`);(globalThis as any).__ifvFileProviderPrototype=NativeFileProvider.prototype;}
// The same self-contained installer is used in synthetic tests and serialized into the private page.
// Its wrapper is synchronous, forwards exactly once, and returns the original Promise object untouched.
export function installIfvFileWriteObservation(){
  const g=globalThis as any;if(g.__sessionTrace?.session)throw new Error('Write observation must precede NativeSession.start');if(g.__ifvFileWriteObservation)throw new Error('Write observation already installed');
  const prototype=g.__ifvFileProviderPrototype;if(typeof prototype?.write!=='function')throw new Error('Actual NativeFileProvider prototype is missing');const original=prototype.write;
  const state={installedAt:performance.now(),calls:0,dropped:0,observationErrors:0,events:[] as any[],firstAdmissionFailure:null as any};g.__ifvFileWriteObservation=state;
  prototype.write=function(this:any,...args:any[]){
    let before:any;try{before=this?.admissionFailure;}catch{}const calledAt=performance.now();
    const record=(synchronousThrow:boolean,error?:unknown)=>{try{const after=this?.admissionFailure,path=typeof args[0]==='string'?args[0].slice(0,512):'<non-string>',tail=g.__sessionTrace?.tail?.at(-1);const event={sequence:++state.calls,calledAt,returnedAt:performance.now(),path,pathTruncated:typeof args[0]==='string'&&args[0].length>512,byteLength:typeof args[1]?.byteLength==='number'?args[1].byteLength:null,providerLabel:typeof this?.label==='string'?this.label.slice(0,160):null,durability:this?.durability,admissionChanged:before!==after,admissionBefore:before?String(before).slice(0,512):null,admissionAfter:after?String(after).slice(0,512):null,synchronousThrow,thrownError:error?String(error).slice(0,512):null,lastObservedApi:tail?{key:tail.key,n:tail.n,at:tail.at}:null};if(before!==after&&after&&!state.firstAdmissionFailure)state.firstAdmissionFailure=event;if(state.events.length<256)state.events.push(event);else state.dropped++;}catch{state.observationErrors++;}};
    let result;try{result=original.apply(this,args);}catch(error){record(true,error);throw error;}record(false);return result;
  };
  return {installed:true,maxEvents:256,maxPathChars:512};
}
const digest=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export interface IfvApproval {schemaVersion:1;scope:'m4-ifv-probe';allowVmStart:true;issuedAt:string;expiresAt:string;runtimeSha256:string;maps:{baseline:string;candidate:string};hostSources:{path:string;sha256:string}[];}
export function validateIfvApproval(value:unknown,now=Date.now()):IfvApproval {
  const a=value as IfvApproval;if(!a||a.schemaVersion!==1||a.scope!=='m4-ifv-probe'||a.allowVmStart!==true)throw new Error('Fresh explicit M4 IFV approval required; M3 authority is not accepted');
  const start=Date.parse(a.issuedAt),end=Date.parse(a.expiresAt);if(!Number.isFinite(start)||!Number.isFinite(end)||start>now||end<=now||end<=start||end-start>86400000)throw new Error('Fresh bounded M4 approval required');
  if(!digest(a.runtimeSha256)||!digest(a.maps?.baseline)||!digest(a.maps?.candidate)||!Array.isArray(a.hostSources)||!a.hostSources.length||a.hostSources.some(f=>!f||!f.path?.startsWith('/')||!digest(f.sha256))||new Set(a.hostSources.map(f=>f.path)).size!==a.hostSources.length)throw new Error('Pinned M4 runtime/map/host identities required');return a;
}
export const IFV_GATE_KINDS=['exit-control','passenger-entry','passenger-exit','empty-mode','GI-mode','engineer-mode','pre-save-half-health','native-save-complete','native-load-complete','repair-complete'] as const;
export type IfvGateKind=typeof IFV_GATE_KINDS[number];
export interface IfvGate {label:string;kind:IfvGateKind;}
export interface IfvExitControl {kind:'key'|'native-click';key?:string;}
export function createIfvVisualGate(command:{label:string;gateKind?:string}):IfvGate|null {if(!command.gateKind)return null;if(!(IFV_GATE_KINDS as readonly string[]).includes(command.gateKind))throw new Error('Unknown M4 visual gate');return {label:command.label,kind:command.gateKind as IfvGateKind};}
export function mayRunBehindIfvGate(gate:IfvGate|null,command:{action?:string}){return !gate||['observe','verdict','stop'].includes(command.action??'');}
export function applyIfvVerdict(gate:IfvGate|null,c:{action?:string;gate?:string;result?:string;reason?:string;evidence?:string[];control?:IfvExitControl}){
  if(!gate||c.action!=='verdict'||c.gate!==gate.label||!['verified','falsified'].includes(c.result??'')||!c.reason?.trim()||!c.evidence?.length||c.evidence.some(x=>!/^[a-zA-Z0-9-]+$/.test(x)))throw new Error('M4 verdict requires pending gate and actually reviewed evidence');
  if(gate.kind==='exit-control'&&c.result==='verified'&&(!c.control||!['key','native-click'].includes(c.control.kind)||(c.control.kind==='key'&&!c.control.key?.trim())))throw new Error('Actual original UI exit binding must be recorded, not guessed');
  return {stop:c.result==='falsified',verifiedKind:c.result==='verified'?gate.kind:null,exitControl:gate.kind==='exit-control'&&c.result==='verified'?c.control:null};
}
export function requireVerifiedIfvExit(c:{action?:string;key?:string;passengerExit?:boolean},control:IfvExitControl|null){
  // D is not silently borrowed from other units; original IFV exit control must first be observed.
  const needs=c.passengerExit||(c.action==='key'&&c.key?.toLowerCase()==='d');if(!needs)return;
  if(!control)throw new Error('Passenger exit control is not verified');
  if(c.action==='key'&&(control.kind!=='key'||c.key?.toLowerCase()!==control.key?.toLowerCase()))throw new Error('Passenger exit key differs from observed binding');
  if(c.action==='click'&&control.kind!=='native-click')throw new Error('Passenger exit click differs from observed control');
}
export function newNativeSavWrites(before:{path:string;bytes:number}[],after:{path:string;bytes:number}[]){const old=new Set(before.map(x=>x.path.toLowerCase()));return after.filter(x=>/\.sav$/i.test(x.path)&&x.bytes>0&&!old.has(x.path.toLowerCase()));}
export interface IfvBackupBinding {schemaVersion:1;scope:'m4-ifv-probe';variant:'baseline'|'candidate';profile:'original-loose-map';writeMode:'temporary-export-import';runtimeSha256:string;scenarioSha256:string;originalInventorySha256:string;backupSha256:string;nativeIdentity:unknown;saveEvidence:string[];}
export function validateIfvRestoreBinding(value:unknown,expected:{variant:string;runtimeSha256:string;scenarioSha256:string;originalInventorySha256:string;backupSha256:string}):IfvBackupBinding{
  const b=value as IfvBackupBinding;if(!b||b.schemaVersion!==1||b.scope!=='m4-ifv-probe'||b.profile!=='original-loose-map'||b.writeMode!=='temporary-export-import')throw new Error('M4 temporary export/import binding required; not same-IDB restoration');
  for(const k of ['variant','runtimeSha256','scenarioSha256','originalInventorySha256','backupSha256'] as const)if(b[k]!==expected[k])throw new Error(`Cold binding mismatch: ${k}`);
  if(!digest(b.runtimeSha256)||!digest(b.scenarioSha256)||!digest(b.originalInventorySha256)||!digest(b.backupSha256)||!b.nativeIdentity||!b.saveEvidence?.length)throw new Error('Incomplete actual native save binding');
  const identity=b.nativeIdentity as any;if(identity.game!=='ra2'||identity.runtime?.sha256!==b.runtimeSha256||!digest(identity.executable?.sha256)||identity.mod?.id!=='selected-installation-chunk-chain-v1'||!digest(identity.mod?.sha256))throw new Error('Actual native R/I identity is missing or inconsistent');return b;
}
