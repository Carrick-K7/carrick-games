// SPDX-License-Identifier: GPL-3.0-or-later
// Independent two-role authority/review. No Scanner calibration, memory or HP access.
export const NEVERUSE_SCOPE='ifv-missile-neveruse-target-probe';
export const NEVERUSE_COVERAGE='empty-target-repair-only';
export const NEVERUSE_ROLES=['stock-control','candidate'] as const;
export type NeverUseRole=typeof NEVERUSE_ROLES[number];
export const NEVERUSE_GATE_ORDER:Record<NeverUseRole,readonly string[]>={
  'stock-control':['idle-sentinels','empty-selected','empty-target-positive','collateral-reviewed'],
  candidate:['idle-sentinels','engineer-mode','engineer-exit','empty-no-repair','engineer-reentry','repair-complete','engineer-exit-after-repair','empty-selected','empty-target-negative','collateral-reviewed'],
};
const digest=(s:unknown)=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const exactRoles=(r:any)=>JSON.stringify(r)===JSON.stringify(NEVERUSE_ROLES);
export function neverUseWindowMs(latency:number){if(!Number.isFinite(latency)||latency<=0||latency>12000)throw Error('Actual stock lethal latency must support a 30–60s bounded comparison');return Math.max(30000,5*latency);}
export function validateNeverUseApproval(a:any,now=Date.now()){
  if(!a||a.schemaVersion!==1||a.scope!==NEVERUSE_SCOPE||a.coverage!==NEVERUSE_COVERAGE||a.allowVmStart!==true||a.maxRuns!==2||!exactRoles(a.roles))throw Error('Fresh explicit NeverUse two-role release required');
  const begin=Date.parse(a.issuedAt),end=Date.parse(a.expiresAt);
  if(!Number.isFinite(begin)||!Number.isFinite(end)||begin>now||end<=now||end<=begin||end-begin>86400000)throw Error('Fresh bounded NeverUse release required');
  if(!digest(a.runtimeSha256)||!digest(a.manifestSha256)||!a.maps||!exactRoles(Object.keys(a.maps))||NEVERUSE_ROLES.some(v=>!digest(a.maps[v]))||a.maps.candidate===a.maps['stock-control'])throw Error('Exactly two distinct pinned NeverUse maps required');
  for(const list of [a.hostSources,a.fixtureSources])if(!Array.isArray(list)||!list.length||list.some(f=>typeof f?.path!=='string'||!f.path.startsWith('/')||!digest(f.sha256))||new Set(list.map(f=>f.path)).size!==list.length)throw Error('Unique absolute source pins required');
  for(const key of ['protocol','policy','gates','gateOrder','calibration','targetLatencyMs','groundEvent'])if(key in a)throw Error('Approval cannot provide executable policy or Scanner calibration');
  return a;
}
export function neverUseGateOrder(v:NeverUseRole,coverage:string){if(coverage!==NEVERUSE_COVERAGE||!NEVERUSE_ROLES.includes(v))throw Error('NeverUse scope/role mismatch');return NEVERUSE_GATE_ORDER[v];}
export function assertNeverUseCommandCoverage(coverage:string,c:any){
  if(coverage!==NEVERUSE_COVERAGE)throw Error('NeverUse coverage mismatch');
  if(c.action==='ground'||c.mode==='gi'||/(?:^|-)(?:ground|gi|calibration)(?:-|$)/i.test(c.gateKind??'')||['targetLatencyMs','singleDamagePathReviewed','fallbackExcluded','calibration','eventKind','reviewedFrameIds','ground','groundEvent'].some(k=>k in c))throw Error('Ground/GI/Scanner calibration is outside NeverUse scope');
  if(c.mode!==undefined&&!['empty','engineer'].includes(c.mode))throw Error('Only empty/Engineer modes allowed');
  if(c.action==='target'&&c.mode!=='empty')throw Error('Only empty target allowed');
}
export function validateNeverUseReview(gate:{label:string;kind:string}|null,c:any,ctx:{variant:NeverUseRole;coverage:string;completed:string[];availableEvidence:Set<string>;stockPositive?:any}){
  assertNeverUseCommandCoverage(ctx.coverage,c);
  assertNeverUseCommandCoverage(ctx.coverage,{...c,gateKind:gate?.kind});
  if(!gate||c.action!=='verdict'||c.gate!==gate.label||!['verified','falsified','inconclusive'].includes(c.result)||typeof c.reason!=='string'||!c.reason.trim()||!Array.isArray(c.evidence)||!c.evidence.length||c.evidence.some((x:any)=>typeof x!=='string'||!ctx.availableEvidence.has(x)))throw Error('Actual captured evidence and explicit NeverUse review required');
  if(!['exit-control','selection-check'].includes(gate.kind)&&neverUseGateOrder(ctx.variant,ctx.coverage)[ctx.completed.length]!==gate.kind)throw Error('NeverUse stage order mismatch');
  if(gate.kind==='empty-target-negative'&&(c.firingObserved===true||c.targetDestroyed===true))return {stop:true,result:'falsified',kind:gate.kind};
  if(c.result!=='verified')return {stop:true,result:c.result,kind:gate.kind};
  if(gate.kind==='exit-control'){if(!c.control||!['key','native-click'].includes(c.control.kind)||(c.control.kind==='key'&&typeof c.control.key!=='string'))throw Error('Original exit control not verified');return {stop:false,result:c.result,kind:gate.kind,exitControl:c.control};}
  if(gate.kind==='selection-check'){if(!['empty','engineer'].includes(c.mode)||c.actualSelectedFv!==true||c.modeAndPipReviewed!==true)throw Error('Fresh selected FV/mode evidence required');return {stop:false,result:c.result,kind:gate.kind,selectionMode:c.mode};}
  if(gate.kind==='idle-sentinels'&&(c.idleAlive!==true||c.sameLayout!==true))throw Error('Alive original sentinels/layout required');
  if(['empty-selected','engineer-mode','engineer-reentry'].includes(gate.kind)&&(c.actualSelectedFv!==true||c.modeAndPipReviewed!==true))throw Error('Actual selected FV/mode evidence required');
  if(gate.kind==='empty-target-positive'){
    neverUseWindowMs(c.stockLatencyMs);
    if(c.targetDestroyed!==true||c.originalMissileFiringReviewed!==true||c.otherObjectsReviewed!==true||c.collateralObserved!==false)throw Error('Original stock missile death and immediate collateral review required');
  }
  if(gate.kind==='empty-target-negative'){
    neverUseWindowMs(ctx.stockPositive?.latencyMs);
    if(c.targetAlive!==true||c.targetDestroyed!==false||c.firingObserved!==false||c.fullWindowReviewed!==true)throw Error('Full bounded target window and no observed firing/death required');
  }
  if(gate.kind==='repair-complete'&&(c.halfBefore!==true||c.fullAfter!==true))throw Error('Real half-to-full repair required');
  if(gate.kind==='empty-no-repair'&&(c.engineerOutside!==true||c.patientStillDamaged!==true))throw Error('Actual empty-mode no-repair evidence required');
  if(gate.kind.includes('exit')&&c.passengerOutside!==true)throw Error('Actual Engineer exit required');
  if(gate.kind==='collateral-reviewed'&&(c.otherObjectsReviewed!==true||c.collateralObserved!==false))throw Error('Independent final collateral review required');
  return {stop:false,result:c.result,kind:gate.kind};
}
export function validateNeverUsePrerequisite(v:any,e:any){
  if(e.variant!=='stock-control'||e.scope!==NEVERUSE_SCOPE||e.coverage!==NEVERUSE_COVERAGE)throw Error('NeverUse stock prerequisite identity required');
  if(!v||v.scope!==e.scope||v.coverage!==e.coverage||v.variant!=='stock-control'||v.result!=='reviewed-complete'||v.approvalSha256!==e.approvalSha256||v.runtime?.runtime?.sha256!==e.runtimeSha256||v.manifestSha256!==e.manifestSha256||v.originalInventorySha256!==e.originalInventorySha256||v.scenario?.sha256!==e.stockMapSha256)throw Error('NeverUse stock predecessor binding/completion mismatch');
  if(!exactRoles(v.approval?.roles)||v.approval?.maxRuns!==2||v.approval?.scope!==e.scope||v.approval?.coverage!==e.coverage||v.approval?.allowVmStart!==true||v.approval?.runtimeSha256!==e.runtimeSha256||v.approval?.manifestSha256!==e.manifestSha256||v.approval?.maps?.['stock-control']!==e.stockMapSha256)throw Error('Independent two-role predecessor approval required');
  const pins=(xs:any)=>Array.isArray(xs)?JSON.stringify([...xs].sort((a,b)=>a.path.localeCompare(b.path))):null;
  for(const key of ['fixtureSources','hostSources'])if(!pins(e[key])||pins(v[key])!==pins(e[key])||pins(v.approval[key])!==pins(e[key]))throw Error('Predecessor source pins do not match this release');
  if(JSON.stringify(v.completedGates)!==JSON.stringify(NEVERUSE_GATE_ORDER['stock-control'])||v.pendingGate||v.deadlineReached!==false)throw Error('NeverUse stock stages incomplete');
  if('calibration' in v||v.frameWindows?.length||['ground','groundEvent','targetLatencyMs','fallbackExcluded'].some(k=>k in v))throw Error('Scanner/full/partial evidence is not a NeverUse predecessor');
  neverUseWindowMs(v.stockPositive?.latencyMs);
  if(v.stockPositive?.originalMissileFiringReviewed!==true||typeof v.stockPositive?.deathEvidence!=='string'||!v.stockPositive.deathEvidence)throw Error('Actual stock missile positive evidence required');
  if(!['sourceUnchanged','immutableUnchanged','fixtureUnchanged','originalUnchanged','derivedUnchanged'].every(k=>v[k]===true)||['dead','coreDestroyed','sessionCoreReleased','audioReleased'].some(k=>v.cleanup?.session?.[k]!==true)||['contextClosed','browserClosed','viteClosed','serverClosed'].some(k=>v.cleanup?.[k]!==true)||!Array.isArray(v.pageErrors)||v.pageErrors.length||!Array.isArray(v.externalRequests)||v.externalRequests.length)throw Error('Stock run not cleanly acknowledged');
  return v;
}
