// VERSION is the release number, independent of site deployments and git history.
// No automatic bumps when building, testing or publishing.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const previous=readFileSync('VERSION','utf8').trim()
assert.match(previous,/^\d+\.\d+\.\d+$/)
const [action='--check',feature,...extra]=process.argv.slice(2)
const [major,minor,patch]=previous.split('.').map(Number)
let version=previous
if(action==='--major-feature'){
 assert(feature?.trim()&&!extra.length,'Name the major new feature for this release.')
 version=[major+1,0,0].join('.')
}else{
 assert(!feature&&['--check','--sync','--patch','--minor'].includes(action),'Expected --check, --sync, --patch, --minor or --major-feature "feature"')
 if(action==='--patch')version=[major,minor,patch+1].join('.')
 if(action==='--minor')version=[major,minor+1,0].join('.')
}
const plan=new Map()
function update(file,map){
 const before=readFileSync(file,'utf8')
 const after=map(before)
 if(before!==after)plan.set(file,after)
}
for(const dir of ['dist','tests'])for(const filename of readdirSync(dir)){
 if(!/\.(m?js|css|html)$/.test(filename))continue
 update(dir+'/'+filename,s=>{
  s=s.replace(/\?v=\d+\.\d+\.\d+/g,'?v='+version)
  if(filename==='index.html'){
   assert.match(s,/<meta name="version" content="[\d.]+">/)
   assert.match(s,/<span class="build">v[\d.]+<\/span>/)
   s=s.replace(/(<meta name="version" content=")[\d.]+/,(_,prefix)=>prefix+version)
   s=s.replace(/(<span class="build">v)[\d.]+/,(_,prefix)=>prefix+version)
  }
  return s
 })
}
update('dist/art/AUDIO-CREDITS.txt',s=>s.replace(/(Carrick FPS  )[\d.]+/,(_,prefix)=>prefix+version))
update('package.json',s=>s.replace(/("version": ")[\d.]+/,(_,prefix)=>prefix+version))
update('README.md',s=>s.replace(/^当前版本 [\d.]+/m,'当前版本 '+version))
if(action==='--check'){
 assert.equal(plan.size,0,'Version drift: '+[...plan.keys()].join(', '))
}else{
 for(const [file,data] of plan)writeFileSync(file,data)
 if(version!==previous)writeFileSync('VERSION',version+'\n')
}
console.log('Carrick FPS '+version+(feature?' / '+feature:''))
