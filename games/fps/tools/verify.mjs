// Node 22+. Produce an optional manifest outside dist. No network requests.
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,writeFileSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {resolve,relative,dirname,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const sha=x=>createHash('sha256').update(x).digest('hex')
function walk(dir){
 const names=[]
 for(const f of readdirSync(dir,{withFileTypes:true})){
  if(f.name.startsWith('.')||['__pycache__','node_modules'].includes(f.name))continue
  const file=dir+'/'+f.name
  if(f.isDirectory())names.push(...walk(file))
  else if(f.isFile())names.push(file)
 }
 return names
}
function snapshot(){
 const paths=['VERSION',...['dist','tools','tests'].flatMap(walk)].sort()
 const records=paths.map(file=>{
  const bytes=readFileSync(file)
  return {file,bytes:bytes.length,sha256:sha(bytes)}
 })
 const runtime=records.filter(x=>x.file.startsWith('dist/'))
 return {records,sha256:sha(JSON.stringify(records)),runtimeSHA:sha(JSON.stringify(runtime)),
  runtimeFiles:runtime.length,runtimeBytes:runtime.reduce((n,x)=>n+x.bytes,0)}
}
function run(...args){
 const job=spawnSync(process.execPath,args,{encoding:'utf8',timeout:300000})
 if(job.error)throw job.error
 if(job.status!==0)throw Error(args.join(' ')+'\n'+job.stdout+job.stderr)
 return job.stdout.trim()
}
const version=readFileSync('VERSION','utf8').trim()
run('tools/version.mjs','--check')
const before=snapshot(),names=before.records.map(r=>r.file)
const versions=run('tools/resources.mjs','--check')
let modules=0
for(const file of names.filter(n=>/\.[cm]?js$/.test(n))){
 run('--check',file);modules++
 if(!file.startsWith('dist/')||file.startsWith('dist/vendor/'))continue
 const source=readFileSync(file,'utf8')
 for(const [,path]of source.matchAll(/(?:from\s*|import\s*\(\s*)['"](\.\.?\/[^'"]+)['"]/g)){
  const [p,v]=path.split('?')
  assert(existsSync(resolve(dirname(file),p)),file+' misses '+path)
  if(!p.includes('/vendor/'))assert.equal(v,'v='+version,file+' cache version '+path)
 }
}
const tests=names.filter(f=>f.endsWith('.test.mjs'))
if(process.argv.includes('--mix'))tests.push('tools/checkmix.mjs','tools/listening.mjs','tools/foley-check.mjs')
const results=[]
for(const test of tests){
 const output=run(test)
 results.push({test,output})
 console.log('PASS',test)
}
const after=snapshot()
assert.deepEqual(after,before,'A file changed during verification')
console.log(versions,modules,'modules,',results.length,'suites,',after.runtimeFiles,'runtime files,',after.runtimeBytes,'bytes,',after.runtimeSHA)
const index=process.argv.indexOf('--report')
if(index>0){
 const file=process.argv[index+1]
 assert(file?.endsWith('.json')&&!/^(dist|tools|tests)$/.test(relative('.',resolve(file)).split(sep)[0]),'Choose a report outside dist, tools and tests')
 writeFileSync(file,JSON.stringify({game:'Carrick FPS '+version,node:process.version,modules,versions,results,...after},null,1)+'\n')
}
