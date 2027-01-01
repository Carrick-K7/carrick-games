// Optional local replay against a clone with history. The release build
// uses a shallow checkout, so the archive tests work without Git.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const cwd=new URL('../',import.meta.url)
const data=id=>JSON.parse(gunzipSync(readFileSync(new URL('../qa/materials/'+id+'.json.gz',import.meta.url))))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const history=[
 ['2.10.0','4de2f0be9f49e7663548274d5773c10fa4a96720','lobby','base'],
 ['2.11.0','e5167ca794999e43c5bf74db989b47b031878bd0','lobby','trial'],
 ['2.12.0','c7d70f0b77781c706906fe92e01fda50bed149d6','window','trial'],
 ['2.13.0','a597bdc36c9559d700a9453ae8cb879e43171d47','deck','trial'],
 ['2.14.0','70369d16301bc13a90393b94eecc993f5434acd6','medicine','trial'],
 ['2.14.0','f3ca22f08e9d88a2dcf4fb1fd117bb83b6cb4fa1','axle','base'],
 ['2.15.0','3eb0d7aa670ecbf8152495cd603cbb48233114b4','axle','trial'],
 ['2.15.0','01bc31c5b18797d994bfd4dfa284cce15ed625e8','tarmac','base'],
 ['2.16.0','34444758fbc6021e948f7a96c7d57e697eb242dc','tarmac','trial'],
 ['2.16.1','b56834edc914d0220f85d079857f8f792eb0347c','interchange','trial'],
 ['2.17.0','0703cf41cb8a0af5fa903897c3ffce71aae0a040','cloud','trial'],
 ['2.17.1','95b6888005bc73a549af5d1b20ffe1887a7b2835','foyer','trial']
]
const git=(...args)=>execFileSync('git',args,{cwd,maxBuffer:64*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_OPTIONAL_LOCKS:'0'}})
const memo=new Map()
let previous
for(const [version,commit,id,side]of history){
 assert.match(commit,/^[a-f0-9]{40}$/)
 const bundle=data(id)
 if(previous&&side==='trial')assert.deepEqual(previous,bundle.files.base,id+' baseline')
 const {hash,digest}=bundle.files[side]
 if(previous&&side==='base'){
  assert(['axle','tarmac'].includes(id))
  assert.deepEqual({...previous.hash,'singapore.js':hash['singapore.js']},hash)
  assert.notEqual(previous.digest,digest)
 }
 assert.equal(sha(JSON.stringify(hash)),digest)
 const files=new Map()
 const tree=git('ls-tree','-r','-z',commit,'--','package.json','dist/').toString()
 for(const entry of tree.split('\0').filter(Boolean)){
  const row=/^100(?:644|755) blob ([a-f0-9]{40})\t(.+)$/.exec(entry)
  if(row)files.set(row[2],row[1])
 }
 const bytes=path=>{
  const oid=files.get(path)
  assert(oid,commit+' '+path)
  return git('cat-file','blob',oid)
 }
 assert.equal(JSON.parse(bytes('package.json')).version,version)
 for(const [key,expected]of Object.entries(hash)){
  assert(/^(?:sg\/profiles\.bin|[A-Za-z0-9_-]+\.[a-z0-9]+)$/.test(key),key)
  const file='dist/'+key,oid=files.get(file)
  if(!memo.has(oid))memo.set(oid,sha(bytes(file)))
  assert.equal(memo.get(oid),expected,commit+' '+file)
 }
 previous=bundle.files[side]
 console.log(version,commit,side,id,Object.keys(hash).length,digest)
}
console.log(memo.size,'distinct captured inputs from Git')
