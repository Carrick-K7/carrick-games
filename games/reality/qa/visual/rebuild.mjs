// Offline comparison only. The game and its standard verification do not
// require Blender, Material Maker, build123d or a Windows installation.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {basename,dirname,join,extname,isAbsolute} from 'node:path'
import {readFileSync,mkdtempSync,mkdirSync,copyFileSync,realpathSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import validator from 'gltf-validator'
import {inventory} from './inventory.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const manifest=JSON.parse(readFileSync(join(root,'qa/visual/sources.json')))
assert.deepEqual(await inventory(),manifest,'Resolve file or source mismatches before reproducing the approved collection')
const args=new Set(process.argv.slice(2))
const pool=[...manifest.sources,...manifest.models]
const groups={'Material Maker':'mm',build123d:'cad',Blender:'blender'}
const names=new Set(['all',...pool.map(row=>row.id),...Object.values(groups)])
assert(args.size&&[...args].every(a=>names.has(a)),'Select all, mm, cad, blender or existing asset IDs')
const rows=pool.filter(r=>args.has('all')||args.has(r.id)||args.has(groups[r.tool.software]))
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const tool=name=>{
 const p=process.env[name]
 assert(p&&isAbsolute(p),'Provide the local executable in '+name)
 // Preserve the virtual environment when its interpreter is a symlink.
 realpathSync(p)
 return p
}
const run=(file,args,opts={})=>{
 const r=spawnSync(file,args,{cwd:root,encoding:'utf8',timeout:420000,maxBuffer:16*1024*1024,...opts})
 if(r.error)throw r.error
 const output=r.stdout+'\n'+r.stderr
 if(r.status!==0)throw Error(basename(file)+' exit '+r.status+'\n'+output.slice(-1600))
 return output
}
const windows=program=>process.platform==='linux'&&extname(program).toLowerCase()==='.exe'
const systemPath=(exe,path)=>windows(exe)?run('wslpath',['-w',path]).trim():path
function launch(program,args){
 const opts={cwd:dirname(program)}
 if(windows(program))return run('/init',[program,basename(program),...args],{...opts,argv0:'WSLInterop'})
 return run(program,args,opts)
}
function workspace(exe){
 if(!windows(exe))return tmpdir()
 const location=process.env.CGR_WINDOWS_TEMP
 assert(location&&isAbsolute(location),'Set CGR_WINDOWS_TEMP to a writable Windows temporary folder mounted inside WSL')
 return realpathSync(location)
}
async function render(row,type,exe,directory){
 const {path}=row.source,name=basename(path,extname(path))
 const output=join(directory,basename(row.result.path))
 const info={}
 if(type==='mm'){
  const graph=join(directory,name+'.ptex'),result=join(directory,'maps')
  copyFileSync(join(root,path),graph)
  mkdirSync(result)
  const logs=launch(exe,['--export-material','-t','Blender','--size','512','-o',
   systemPath(exe,result),systemPath(exe,graph)])
  const image=join(result,name+'_albedo.png')
  info.png=sha(image)
  assert.equal(info.png,row.exported.sha256,row.id+' source PNG differs')
  info.exitResourceNotice=/resources? still in use at exit/i.test(logs)
  assert(/succes+fully exported|successfully exported|Done\b/i.test(logs),'Exporter did not finish')
  run(process.execPath,[join(root,row.pack.path),image,output,name])
 }else if(type==='cad'){
  const target=path.startsWith('qa/wheel-pilot/')?directory:output
  run(exe,['-B',join(root,path),target])
 }else{
  const log=launch(exe,['--background','--factory-startup','--disable-autoexec','--threads','1','--python-exit-code','1',
   '--python',systemPath(exe,join(root,path)),'--',systemPath(exe,directory)])
  assert(log.includes('Blender '+row.tool.version),'Check the Blender version')
  const data=readFileSync(join(directory,name+'.glb'))
  const result=await validator.validateBytes(data,{writeTimestamp:false})
  const {numErrors,numWarnings}=result.issues
  assert.equal(numErrors,0,row.id+' invalid GLB')
  assert.equal(numWarnings,0,row.id+' GLB warnings')
  Object.assign(info,{numErrors,numWarnings,triangles:result.info.totalTriangleCount})
  assert(info.triangles>0)
 }
 info.sha256=sha(output)
 assert.equal(info.sha256,row.result.sha256,row.id+' compiled artifact differs')
 return info
}
const result=[],fingerprints=new Map()
for(const row of rows){
 const type=groups[row.tool.software],exe=tool('CGR_'+type.toUpperCase())
 if(!fingerprints.has(exe)){
  if(type==='cad')assert.equal(run(exe,['-B','-c','from importlib.metadata import version; print(version("build123d"))']).trim(),row.tool.version)
  fingerprints.set(exe,sha(exe))
 }
 const dir=mkdtempSync(join(workspace(exe),'cgr-qa-'))
 try{
  const runs=[]
  for(let pass=0;pass<2;pass++){
   const target=join(dir,'run-'+pass)
   mkdirSync(target)
   runs.push(await render(row,type,exe,target))
  }
  assert.equal(runs[0].sha256,runs[1].sha256,row.id+' nondeterministic export')
  result.push({id:row.id,tool:row.tool.software,version:row.tool.version,
   executable:fingerprints.get(exe),source:row.source.sha256,pack:row.pack?.sha256,runs})
 }finally{
  // Only the private directory returned by mkdtemp belongs to this call.
  rmSync(dir,{recursive:true,force:true,maxRetries:3})
 }
}
console.log(JSON.stringify(result,null,1))
