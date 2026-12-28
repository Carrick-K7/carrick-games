/** Resolve only the Villa currently built by the independent-apps pipeline.
 * Hash every byte before a browser sees it. Shared by offline art tools.
 * This local, possibly uncommitted, build is not a release receipt. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const sha=a=>createHash('sha256').update(a).digest('hex');
export const atelierRoot=fileURLToPath(new URL('../../../',import.meta.url));
export async function readAtelierBuild(root=atelierRoot) {
  const dist=join(root,'out');
  const release=JSON.parse(await readFile(join(dist,'villa/current.json')));
  const pkg=JSON.parse(await readFile(join(root,'games/villa/package.json')));
  assert.equal(release.id,'villa');
  assert.equal(release.version,pkg.version);
  assert.match(release.revision,/^[0-9a-f]{40}$/);
  assert.match(release.version,/^\d+\.\d+\.\d+$/);
  assert.equal(release.base,'/villa/releases/'+release.version+'/'+release.revision+'/');
  const descriptor=await readFile(join(dist,release.base,'release.json'));
  assert.equal(sha(descriptor),release.digest);
  const manifest=JSON.parse(descriptor);
  for(const key of ['id','schema','base','revision','version','updated'])assert.equal(release[key],manifest[key]);
  const source=new Map();
  assert(manifest.files['entry.js']&&manifest.files['index.html']);
  for(const [name,digest] of Object.entries(manifest.files)){
    assert(name.split('/').every(part=>/^[a-zA-Z0-9_.-]+$/.test(part)&&part!=='.'&&part!=='..'));
    const body=await readFile(join(dist,release.base,name));
    assert.equal(sha(body),digest,name);
    source.set(release.base+name,body);
  }
  return {source,release,manifest};
}
