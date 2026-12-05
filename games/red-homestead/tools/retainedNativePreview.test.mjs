// SPDX-License-Identifier: GPL-3.0-or-later
// All route data invented. Separate real proof checks the independently built R3 preview, with no guest start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, readFile, symlink, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { freezeRetained, readRetained } from './retainedNativePreview.mjs';
import { listenLocal } from './nativeLocalTransport.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex'), temp=()=>mkdtemp(join(tmpdir(),'cg-retained-native-test-'));
import {invented} from './retainedNativeFixture.mjs';
test('retained inventory matches a prior observation; check works outside Git and npm and does not listen',async()=>{
  const p=await temp(),{preview,receipt}=invented(),r=await freezeRetained(p,'first',preview,receipt());
  assert.equal(r.distinctObjects,r.routes-1);const restored=await readRetained(r.dir,r.inventorySha256);assert.deepEqual([...restored.routes].sort(),[...preview.routes].sort());
  const verified=spawnSync(process.execPath,[join(r.dir,'start.mjs'),'--check'],{cwd:tmpdir(),encoding:'utf8',timeout:5000});assert.equal(verified.status,0,verified.stderr);assert.match(verified.stdout,/Checked private preview/);assert.doesNotMatch(verified.stdout,/http:\/\//);
  await assert.rejects(freezeRetained(p,'first',preview,receipt()),{code:'EEXIST'});await assert.rejects(freezeRetained(p,'../other',preview,receipt()),/Invalid snapshot/);
  const http=await listenLocal(restored.routes,0);try{assert.equal(await(await fetch(http.origin)).text(),preview.routes.get('/').toString());assert.equal((await fetch(http.origin+'/objects/'+r.inventorySha256)).status,404);assert.equal((await fetch(http.origin,{method:'POST',body:'never upload'})).status,405);}finally{await http.close();}
});
test('refuses a changed build or source inventory, user data, or an injected path before creating the snapshot',async()=>{
  const parent=await temp();for(const [i,kind] of ['different-entry','no-source','personal-save','path-escape','foreign-route'].entries()){
    const {preview,receipt,game}=invented(),observed=receipt();if(kind==='different-entry')observed.entrySha256='0'.repeat(64);
    if(kind==='no-source')preview.routes.delete(game+'native/'+preview.summary.sourceArchive.path);
    if(kind==='personal-save')preview.routes.set(game+'save0029.sav',Buffer.from('synthetic'));
    if(kind==='path-escape')preview.routes.set(game+'../outside.js',Buffer.from('synthetic'));
    if(kind==='foreign-route')preview.routes.set('/games/other/app.js',Buffer.from('synthetic'));
    preview.summary.routes=preview.routes.size;await assert.rejects(freezeRetained(parent,`mismatch${i}`,preview,observed));await assert.rejects(stat(join(parent,`mismatch${i}`)),{code:'ENOENT'});
  }
});
test('uses no mutable fallback if retained bytes or the complete object set change',async()=>{
  const parent=await temp(),{preview,receipt}=invented(),r=await freezeRetained(parent,'sealed',preview,receipt()),first=hash(preview.routes.get('/'));
  await assert.rejects(readRetained(r.dir,'0'.repeat(64)),/Wrong retained inventory/);
  const p=join(r.dir,'objects',first),b=await readFile(p);b[3]^=1;await writeFile(p,b);await assert.rejects(readRetained(r.dir,r.inventorySha256),/Corrupt retained object/);
  await writeFile(join(r.dir,'objects','extra'),Buffer.from('x'),{flag:'wx'});await assert.rejects(readRetained(r.dir,r.inventorySha256),/Unexpected retained object/);
});
test('refuses an output parent redirected through a symlink',{skip:process.platform==='win32'},async()=>{
  const dir=await temp(),link=join(await temp(),'link'),{preview,receipt}=invented();await symlink(dir,link);await assert.rejects(freezeRetained(link,'test',preview,receipt()));
});
