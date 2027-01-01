// The GLB exporter still runs as a command-line program with the same
// arguments. Record exactly which game modules provided its geometry,
// including indirect imports. Avoid paths to local projects in receipts.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createRequire,registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const sha=data=>createHash('sha256').update(data).digest('hex')
const require=createRequire(import.meta.url)
const dist=new URL('../../dist/',import.meta.url).href
const fonts=['NotoSansCJK-Regular.ttc','NotoSansCJK-Bold.ttc']
const tools=['@napi-rs/canvas','gltf-validator']
export function worker(){
 return {
  node:process.versions.node,platform:process.platform,arch:process.arch,
  packages:Object.fromEntries(tools.map(name=>[name,require(name+'/package.json').version])),
  fonts:Object.fromEntries(fonts.map(name=>[name,sha(readFileSync('/usr/share/fonts/opentype/noto/'+name))]))
 }
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const env=worker(),scene=new Map()
 const hook=registerHooks({load(url,context,next){
  const result=next(url,context)
  if(!url.startsWith(dist))return result
  const key=url.slice(dist.length)
  assert.match(key,/^[a-z0-9-]+\.js$/)
  assert(!scene.has(key),key)
  const hash=sha(result.source)
  assert.equal(hash,sha(readFileSync(new URL(url))),key)
  scene.set(key,hash)
  return result
 }})
 try{
  await import('../../export.mjs')
 }finally{hook.deregister()}
 console.log(JSON.stringify({env,scene:Object.fromEntries([...scene].sort(([a],[b])=>a<b?-1:1))}))
}
