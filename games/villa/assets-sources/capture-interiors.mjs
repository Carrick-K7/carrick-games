/** Offline authoring, never run by the game or its tests. Build the clean
 * source revision first. Node's resolver only has to map the game's own
 * emitted .js type imports back to the .ts source. See INTERIORS.md. */
import { registerHooks } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';

const game=new URL('../',import.meta.url),source=new URL('src/',game);
const hook=registerHooks({resolve(id,ctx,next){
  try{return next(id,ctx);}catch(e){
    if(e.code==='ERR_MODULE_NOT_FOUND'&&ctx.parentURL?.startsWith(source.href)&&id.startsWith('./')&&id.endsWith('.js'))
      return next(id.slice(0,-3)+'.ts',ctx);
    throw e;
  }
}});
const {bakeRooms,mirrorOptions,verifyMirrorEntry}=await import('../tests/bake-room-mirrors.mjs');
hook.deregister();
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const store=fileURLToPath(new URL('../../out/',game));
const opt=mirrorOptions(process.argv.slice(2),{...process.env,VILLA_AUDIT_DIST:store,VILLA_AUDIT_BASE:'http://127.0.0.1:8187'});
const here=fileURLToPath(game);
const git=(...args)=>execFileSync('git',args,{cwd:here,encoding:'utf8'}).trim();
const pkg=JSON.parse(await readFile(new URL('package.json',game)));
assert.match(opt.revision??'',/^[a-f0-9]{40}$/,'Pin VILLA_AUDIT_REVISION to the authoring SHA');
assert.match(opt.expected??'',/^[a-f0-9]{64}$/,'Pin VILLA_AUDIT_ENTRY_SHA256 to the exact built module');
async function authoringBuild(){
  assert.equal(git('rev-parse','HEAD'),opt.revision,'Author a single checkout at a time');
  if(opt.mode==='--write')assert.equal(git('status','--porcelain','--','.'),'','Commit the source build before authoring the new plates');
  const current=await readFile(join(store,'villa/current.json')),c=JSON.parse(current);
  const base='/villa/releases/'+pkg.version+'/'+opt.revision+'/';
  assert(c.schema===2&&c.id==='villa'&&c.base===base&&c.version===pkg.version&&c.revision===opt.revision);
  const dir=join(store,base);
  const descriptor=await readFile(join(dir,'release.json')),d=JSON.parse(descriptor);
  assert.equal(sha(descriptor),c.digest);
  for(const key of ['schema','id','base','version','revision','updated'])assert.equal(d[key],c[key]);
  const files=d.files;
  for(const [name,hash] of Object.entries(files)){
    assert(/^[a-zA-Z0-9_./-]+$/.test(name)&&name.split('/').every(s=>s&&s!=='.'&&s!=='..'));
    assert.equal(sha(await readFile(join(dir,name))),hash,name);
  }
  const body=await readFile(join(dir,'entry.js'));
  const entrySha256=verifyMirrorEntry(opt.expected,files['entry.js'],body,await readFile(join(dir,'entry.js')));
  const release={id:'villa',apiVersion:1,version:c.version,revision:c.revision,base,entry:base+'entry.js',standalone:true};
  const auth={schema:2,source:'offline standalone build',version:c.version,revision:c.revision,entrySha256,
    descriptorSha256:c.digest,catalogSha256:sha(current),authorToolSha256:sha(await readFile(fileURLToPath(import.meta.url)))};
  return {release,body,files,auth};
}
// The browser receives only the bytes above from an in-memory loopback
// fixture. The catalog digest is for the local current.json, not production.
await bakeRooms(opt,authoringBuild);
