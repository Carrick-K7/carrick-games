// SPDX-License-Identifier: GPL-3.0-or-later
// Offline reduction of this test's immutable JSON evidence. Does not run a browser or VM.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const root=resolve(process.argv[2]??'');
assert(root.startsWith('/root/projects/red-homestead-native-reference/persistent-original-validation/run-'));
const report=JSON.parse(await readFile(join(root,'report.json'),'utf8'));
const summary:any={scope:report.scope,runtime:report.runtime?.runtime,serverPolicy:report.serverPolicy,profile:report.profile,browserRuns:[],stages:[],sourceUnchanged:report.sourceUnchanged,originalUnchanged:report.originalUnchanged,derivedUnchanged:report.derivedUnchanged,fixturesUnchanged:report.fixturesUnchanged,pageErrors:report.pageErrors,externalRequests:report.externalRequests,cleanup:report.cleanup};
for(const run of report.browserRuns){
  const events=run.events??[],commits=[];
  for(const request of events.filter((e:any)=>e.type==='store-commit-request')){
    const invoke=events.find((e:any)=>e.type==='store-commit-invoke'&&e.commit===request.seq);
    const tx=events.filter((e:any)=>e.type==='idb-transaction-open'&&e.commit===request.seq);
    const completes=events.filter((e:any)=>e.type==='idb-transaction-complete'&&tx.some((t:any)=>t.seq===e.tx));
    const requestSuccess=events.filter((e:any)=>e.type==='idb-request-success'&&tx.some((t:any)=>t.seq===e.tx));
    const resolved=events.find((e:any)=>e.type==='store-commit-resolved'&&e.commit===request.seq);
    const rejected=events.find((e:any)=>e.type==='store-commit-rejected'&&e.commit===request.seq);
    const prepared=resolved&&events.find((e:any)=>e.type==='native-return-prepared'&&e.seq>resolved.seq&&e.key===request.nativeCall?.key&&e.stack===request.nativeCall?.stack);
    const nativeRelease=prepared&&events.find((e:any)=>e.type==='native-return-release'&&e.prepared===prepared.seq);
    commits.push({path:request.path,bytes:request.bytes,request,invoke,transactionOpen:tx,requestSuccess,transactionComplete:completes,resolved,rejected,prepared,nativeRelease,orderVerified:!!(resolved&&prepared&&nativeRelease&&completes.length&&completes.every((e:any)=>e.seq<resolved.seq)&&resolved.seq<prepared.seq&&prepared.seq<nativeRelease.seq)});
  }
  const holdEnter=events.find((e:any)=>e.type==='controlled-host-hold-enter'),holdRelease=events.find((e:any)=>e.type==='controlled-host-hold-release'),heldCommit=holdEnter&&commits.find(c=>c.request.seq===holdEnter.commit);
  const heldEvents=holdEnter&&holdRelease?events.filter((e:any)=>e.seq>holdEnter.seq&&e.seq<holdRelease.seq):[];
  const earlyNative=heldCommit?heldEvents.filter((e:any)=>e.type==='native-return-prepared'&&e.key===heldCommit.request.nativeCall?.key&&e.stack===heldCommit.request.nativeCall?.stack):[];
  summary.browserRuns.push({browserGeneration:run.browserGeneration,origin:run.origin,restoreSessionId:run.restoreSessionId,sessionId:run.sessionId,databasesBefore:run.databasesBefore,savedOptions:run.savedOptions,cleanup:run.cleanup,contextClosed:run.contextClosed,browserProcessClosed:run.browserProcessClosed,commits,missionSaved:events.filter((e:any)=>e.type==='mission-saved-visible'),findSaves:events.filter((e:any)=>e.type==='find-save-return'),hold:holdEnter?{enter:holdEnter,release:holdRelease,milliseconds:holdRelease?holdRelease.at-holdEnter.at:null,commit:heldCommit,earlyNative,earlyMissionSaved:heldEvents.filter((e:any)=>e.type==='mission-saved-visible'&&e.visible),writeTransactionDuringHold:heldEvents.filter((e:any)=>e.type==='idb-transaction-open'&&e.commit===holdEnter.commit)}:null});
}
for(const step of report.steps){
  if(!step.path||!step.label)continue;
  const s=JSON.parse(await readFile(step.path,'utf8'));
  summary.stages.push({label:step.label,path:step.path,browserGeneration:step.browserGeneration,at:s.at,presentedFrames:s.session?.presentedFrames,status:s.session?.phase,shellPage:s.session?.shellPage,hold:s.persistence?.hold,missionSavedVisible:s.persistence?.missionSavedVisible,controlItems:s.controlItems,committedFiles:s.committedFiles,durable:s.durable});
}
const before=summary.stages.filter((s:any)=>s.browserGeneration===1).at(-1),after=summary.stages.filter((s:any)=>s.browserGeneration===2).at(-1);
summary.coldSaveIdentity=before&&after?before.durable.files.filter((f:any)=>f.path.endsWith('.sav')).map((f:any)=>{const restored=after.durable.files.find((x:any)=>x.path===f.path);return{path:f.path,before:f,after:restored,bytesAndTimestampUnchanged:!!restored&&f.sha256===restored.sha256&&f.bytes===restored.bytes&&f.lastSaveTime?.ticks===restored.lastSaveTime?.ticks};}):[];
await writeFile(join(root,'SUMMARY.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({summary:join(root,'SUMMARY.json'),browserRuns:summary.browserRuns.length,holds:summary.browserRuns.map((r:any)=>r.hold?{milliseconds:r.hold.milliseconds,earlyNative:r.hold.earlyNative.length,earlyMissionSaved:r.hold.earlyMissionSaved.length,earlyTransaction:r.hold.writeTransactionDuringHold.length,commitOrdered:r.hold.commit?.orderVerified}:null),coldSaveIdentity:summary.coldSaveIdentity}));
