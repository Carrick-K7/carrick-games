// SPDX-License-Identifier: GPL-3.0-or-later
import { V86 } from './vendor/v86-browser.mjs';
import { NativeFileProvider, type InstallationFile, type NativeWriteStore } from './files.js';
import { fingerprintInstallation } from './installation.js';
import { snapshotNativeModInstallation, snapshotNativeModPlan, validateNativeModPlan, type NativeModPlan } from './modPlan.js';
import { NativeModFileProvider } from './modFiles.js';
import type { GameFileProvider } from './upstream/resources/contracts.js';
import { loadNativeArtifacts, checkAborted, sha256, NATIVE_ARTIFACTS, type LoadedNativeArtifacts } from './artifacts.js';
import { GuestFrameMailbox, type ViewRect } from './frame.js';
import { GuestFramePresenter } from './presenter.js';
import { NativeInputBridge } from './input.js';
import { VmCore } from './upstream/adapter/vmCore.js';
import { WebAudioPcmSink } from './upstream/adapter/audio.js';
import { createRa2VmPlatform, prepareRa2Source } from './upstream/games/ra2/composition.js';
import { validateNativeIdentity, type NativeSaveIdentity } from './saveBackup.js';
import type { VmStatus } from './upstream/app/session/runtimeEvents.js';

function abortable<T>(operation:Promise<T>,signal:AbortSignal):Promise<T> {
  return new Promise((resolve,reject)=>{
    const aborted=()=>reject(new DOMException('Native session preparation canceled','AbortError'));
    if(signal.aborted){void operation.catch(()=>{});aborted();return;}
    signal.addEventListener('abort',aborted,{once:true});
    operation.then(value=>{signal.removeEventListener('abort',aborted);if(signal.aborted)aborted();else resolve(value);},error=>{signal.removeEventListener('abort',aborted);reject(error);});
  });
}
export interface NativeSessionOptions {
  label: string;
  /** Original installation inputs only. Derived MAPs never enter the original fingerprint. */
  files: readonly InstallationFile[];
  /** Fixed for this session; a different plan requires a new session. Revalidated before writer/Core.
   * An opaque-native-v1 backup stores only its composite binding, not reconstructible recipe metadata.
   */
  modPlan?: NativeModPlan;
  /** The owning GameHost.assetUrl closure, captured for this one instance. */
  assetUrl(relative: string): string;
  runtimeIdentity: NativeSaveIdentity['runtime'];
  mode: 'temporary' | 'persistent';
  restore?: { identity: NativeSaveIdentity; files: ReadonlyMap<string,Uint8Array> };
  /** Called only after source/artifact/identity preflight. The host must use an explicit CAS adoption. */
  activateWrites?(identity: NativeSaveIdentity, signal: AbortSignal): Promise<NativeWriteStore>;
  onStatus?(status: VmStatus): void;
  onError?(error: Error): void;
}
/** Original-executable host session. It has no replacement city state, art, economy or game rules.
 * A running PE or a presented frame is NOT a claim that RA2 compatibility/fidelity acceptance passed.
 * flushNativeWrites waits for saves the guest already made; it does not secretly issue a game Save command.
 */
export class NativeSession {
  readonly input = new NativeInputBridge();
  /** Original installation plus committed guest writes only, never host-derived MAPs. */
  readonly files: NativeFileProvider;
  private readonly guestFiles: GameFileProvider;
  private readonly entries: InstallationFile[];
  private readonly options: NativeSessionOptions;
  private readonly abort = new AbortController();
  private readonly mailbox = new GuestFrameMailbox();
  private readonly presenter = new GuestFramePresenter();
  private core: VmCore|null = null;
  private audio: WebAudioPcmSink|null = null;
  private writer: NativeWriteStore|null = null;
  private assets: LoadedNativeArtifacts|null = null;
  private starting: Promise<void>|null = null;
  private closing: Promise<void>|null = null;
  private dead = false;
  private failed = false;
  private failureHold:Promise<void>|null=null;
  private requestedPause = false;
  private pauseRevision = 0;
  private scheduledFrame: number|null = null;
  private pendingEmit: (()=>void)|null = null;
  private latestSize: {width:number;height:number}|null = null;
  private clientSize: {width:number;height:number}|null = null;
  private frameRevision = 0;
  private frameCount = 0;
  private shellPageValue: string|null = null;
  private identityValue: NativeSaveIdentity|null = null;
  private phase: VmStatus = {phase:'loading',detail:'Original program has not started'};
  constructor(options: NativeSessionOptions) {
    if(options.mode==='persistent'&&!options.activateWrites)throw new Error('native-persistent-writer-required');
    this.entries=snapshotNativeModInstallation(options.files);
    // Synchronous owned snapshots: caller mutation during any later await cannot swap the plan.
    this.options={...options,files:this.entries,modPlan:options.modPlan===undefined?undefined:snapshotNativeModPlan(options.modPlan),runtimeIdentity:structuredClone(options.runtimeIdentity),restore:options.restore?{
      identity:structuredClone(options.restore.identity),files:new Map([...options.restore.files].map(([key,bytes])=>[key,new Uint8Array(bytes)])),
    }:undefined};
    const deferred:NativeWriteStore={durability:options.mode==='persistent'?'persistent':'volatile',commit:async(path,bytes)=>{
      if(!this.writer)throw new Error('native-writer-not-activated');
      await this.writer.commit(path,bytes);
    }};
    this.files=new NativeFileProvider(options.label,this.entries,deferred,this.options.restore?.files,true);
    this.guestFiles=this.options.modPlan?new NativeModFileProvider(this.files,this.options.modPlan.overlays):this.files;
  }
  get status():VmStatus {return {...this.phase};}
  get identity():NativeSaveIdentity|null {return this.identityValue?structuredClone(this.identityValue):null;}
  get presentedFrames():number {return this.frameCount;}
  get shellPage():string|null {return this.shellPageValue;}
  get frameSize():{width:number;height:number}|null {return this.latestSize?{...this.latestSize}:null;}
  start():Promise<void> {
    if(this.dead)return Promise.reject(new Error('native-session-destroyed'));
    if(this.starting)return this.starting;
    this.starting=this.startOnce();return this.starting;
  }
  private statusChanged(status:VmStatus):void {
    if(this.dead||this.failed)return;this.phase={...status};
    if(['blocked','error','exited','stopped'].includes(status.phase))this.input.setEnabled(false);
    if(status.phase==='blocked'||status.phase==='error'){
      this.failed=true;this.requestedPause=true;this.pauseRevision++;this.cancelFrame();this.pendingEmit=null;
      // A failure screen must never hide a still-running original program. stop() is
      // terminal here; a storage/API error is not cleared by closing a shell overlay.
      const core=this.core;
      if(core){
        this.failureHold=core.stop().catch(async error=>{try{await core.destroy();}finally{this.report(error);}});
        void this.failureHold.catch(error=>this.report(error));
      }
    }
    this.options.onStatus?.({...status});
  }
  private report(error:unknown):Error {
    const failure=error instanceof Error?error:new Error(String(error));
    if(!this.dead)this.options.onError?.(failure);return failure;
  }
  private async startOnce():Promise<void> {
    try{
      checkAborted(this.abort.signal);
      this.statusChanged({phase:'loading',detail:'Validating original installation and owned runtime artifacts'});
      checkAborted(this.abort.signal);
      const worklet=new URL(this.options.assetUrl(NATIVE_ARTIFACTS.worklet.path),location.href);
      if(worklet.origin!==location.origin||worklet.search||worklet.hash)throw new Error('native-artifact-outside-owned-base');
      const audio=new WebAudioPcmSink({workletUrl:worklet.href,onError:error=>this.report(error)});audio.setMasterVolume(1);this.audio=audio;
      // Start from the caller's launch gesture, before asynchronous file hashing loses browser activation.
      if(this.requestedPause)await audio.setPresentationPaused(true);else void audio.unlock();
      checkAborted(this.abort.signal);
      const [source,assets,mod]=await abortable(Promise.all([
        prepareRa2Source(this.guestFiles),loadNativeArtifacts(this.options.assetUrl,this.abort.signal),
        this.options.modPlan
          ?validateNativeModPlan(this.entries,this.options.modPlan,{signal:this.abort.signal}).then(plan=>plan.binding)
          :fingerprintInstallation(this.entries,this.abort.signal).then(hash=>({id:'selected-installation-chunk-chain-v1',sha256:hash})),
      ]),this.abort.signal);
      checkAborted(this.abort.signal);
      const identity:NativeSaveIdentity={game:'ra2',executable:{name:'game.exe',sha256:await sha256(source.executableBytes)},
        runtime:structuredClone(this.options.runtimeIdentity),mod:{...mod}};
      validateNativeIdentity(identity);
      if(this.options.restore){
        const expected=this.options.restore.identity;validateNativeIdentity(expected);
        if(expected.game!==identity.game||expected.executable.name.toLowerCase()!==identity.executable.name||expected.executable.sha256!==identity.executable.sha256||
          expected.runtime.id!==identity.runtime.id||expected.runtime.version!==identity.runtime.version||expected.runtime.sha256!==identity.runtime.sha256||
          expected.mod.id!==identity.mod.id||expected.mod.sha256!==identity.mod.sha256)throw new Error('native-save-installation-or-runtime-mismatch');
      }
      checkAborted(this.abort.signal);
      const writer=this.options.activateWrites?await abortable(this.options.activateWrites(structuredClone(identity),this.abort.signal),this.abort.signal):{durability:'volatile' as const,async commit(){}};
      checkAborted(this.abort.signal);
      if(this.options.mode==='persistent'&&writer.durability!=='persistent')throw new Error('native-persistent-writer-required');
      this.writer=writer;this.identityValue=identity;this.assets=assets;
      if(worklet.href!==assets.workletUrl)throw new Error('native-artifact-resolver-changed');
      if(this.requestedPause)await audio.setPresentationPaused(true);
      checkAborted(this.abort.signal);
      this.core=new VmCore({
        onStatus:status=>this.statusChanged(status),
        onShellPage:title=>{if(!this.dead&&!this.failed)this.shellPageValue=title.slice(0,160);},
        onBlocked:call=>this.report(new Error(`Native API is unsupported: ${call.imported.key}`)),
        onFrame:frame=>{
          if(this.dead||this.failed)return;this.mailbox.submit(frame,()=>{});this.latestSize={width:frame.width,height:frame.height};
          this.frameRevision++;
          const pointer=this.core?.getPointerState();
          if(pointer&&pointer.clientWidth>0&&pointer.clientHeight>0)this.clientSize={width:pointer.clientWidth,height:pointer.clientHeight};
        },
      },source,createRa2VmPlatform({
        wasmUrl:assets.cpuUrl,firmwareUrl:assets.firmwareUrl,audio,fastFileRead:true,
        createEmulator:options=>new V86({...options,wasm_fn:async imports=>{
          const instance=await WebAssembly.instantiate(assets.cpu,imports);
          const capability=instance.exports.ra2vm_cpu_single_step;
          if(typeof capability!=='function'||capability()!==1)throw new Error('native-cpu-capability-missing');
          return instance.exports;
        }}),
        fetchBytes:async url=>{
          if(url!==assets.firmwareUrl)throw new Error('native-unowned-bootstrap-request');
          checkAborted(this.abort.signal);return new Uint8Array(assets.firmware);
        },
        scheduleFrame:emit=>{if(this.dead)return;this.pendingEmit=emit;this.scheduleEmit();},
      }));
      this.input.bind(this.core);this.input.setEnabled(false);
      if(this.requestedPause)await this.core.setPresentationPaused(true);
      checkAborted(this.abort.signal);
      await abortable(this.core.start(),this.abort.signal);checkAborted(this.abort.signal);
    }catch(error){
      const failure=this.report(error);if(!this.dead)this.statusChanged({phase:'error',detail:failure.message});this.failed=true;
      this.abort.abort();this.cancelFrame();this.pendingEmit=null;this.input.setEnabled(false);
      try{await this.core?.destroy();}finally{await this.audio?.destroy();}throw failure;
    }
  }
  private scheduleEmit():void {
    if(this.dead||this.failed||this.requestedPause||this.scheduledFrame!==null||!this.pendingEmit)return;
    this.scheduledFrame=requestAnimationFrame(()=>{
      this.scheduledFrame=null;if(this.dead||this.failed||this.requestedPause)return;
      const emit=this.pendingEmit;this.pendingEmit=null;emit?.();
    });
  }
  private cancelFrame():void {if(this.scheduledFrame!==null)cancelAnimationFrame(this.scheduledFrame);this.scheduledFrame=null;}
  draw(ctx:CanvasRenderingContext2D,content:ViewRect):ViewRect|null {
    if(this.dead)return null;
    if(!this.requestedPause&&!this.failed){const frame=this.mailbox.consume();if(frame){this.presenter.accept(frame);this.frameCount++;}}
    const rect=this.presenter.draw(ctx,content),size=this.clientSize??this.latestSize;
    if(rect&&size){this.input.setArea(rect,size.width,size.height);this.input.setEnabled(!this.requestedPause&&this.phase.phase==='running');}
    return rect;
  }
  /** Forward a real caller-owned input gesture to audio; no document-global listeners are installed. */
  unlockAudio():Promise<boolean> {return this.dead||this.requestedPause?Promise.resolve(false):(this.audio?.unlock()??Promise.resolve(false));}
  async setPresentationPaused(paused:boolean):Promise<void> {
    if(this.dead||this.failed)return;
    const revision=++this.pauseRevision;this.requestedPause=paused;
    if(paused){this.input.setEnabled(false);this.cancelFrame();}
    if(this.core)await this.core.setPresentationPaused(paused);else if(this.audio)await this.audio.setPresentationPaused(paused);
    if(this.dead||revision!==this.pauseRevision)return;
    if(!paused)this.scheduleEmit();
  }
  async flushNativeWrites():Promise<void> {await this.core?.flushFiles();await this.files.flush();}
  /** Terminal, not a native Save operation. The caller must await/reject errors, never label failure 'saved'. */
  destroy():Promise<void> {
    if(this.closing)return this.closing;
    this.dead=true;this.abort.abort();this.cancelFrame();this.pendingEmit=null;
    let resolve!:()=>void,reject!:(error:unknown)=>void;
    this.closing=new Promise<void>((yes,no)=>{resolve=yes;reject=no;});
    void this.finishDestroy().then(resolve,reject);return this.closing;
  }
  private async finishDestroy():Promise<void> {
    let failure:unknown;
    try{this.input.destroy();}catch(error){failure=error;}
    // Destroy installs an irreversible CPU/init fence immediately. Do not wait for an
    // earlier audio pause/resume promise before requesting cancellation of the core.
    try{await this.core?.destroy();}catch(error){failure??=error;}
    try{await this.core?.flushFiles();await this.files.flush();}catch(error){failure??=error;}
    finally{
      try{await this.audio?.destroy();}catch(error){failure??=error;}
      this.mailbox.destroy();this.presenter.destroy();this.core=null;this.audio=null;this.assets=null;
    }
    this.phase={phase:'stopped',detail:'Original program execution stopped; only already committed native saves are retained'};
    if(failure)throw failure;
  }
}
