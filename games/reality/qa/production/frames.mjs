// Share storage between identical raw captures INSIDE a new QA folder.
// Never scan a tree or follow a link provided on the command line. All
// user-supplied roots, source models and release archives are out of scope.
import {mkdtempSync,lstatSync,readFileSync,linkSync,renameSync,realpathSync,
 existsSync,rmSync,rmdirSync} from 'node:fs'
import {dirname,extname,join,relative,resolve,sep} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const same=(a,b)=>a.ino===b.ino&&a.dev===b.dev
const sha=b=>createHash('sha256').update(b).digest('hex')
export function captureFolder(parent){
 const root=mkdtempSync(join(realpathSync(parent),'reality-frames-'))
 const original=lstatSync(root)
 const bins=new Map()
 let saved=0,shared=0,frames=0
 function frame(path){
  assert(same(original,lstatSync(root))&&root===realpathSync(root))
  const p=resolve(root,path),rel=relative(root,p)
  assert(!rel.startsWith('..')&&rel.split(sep).every(k=>/^[a-z0-9._-]+$/i.test(k)))
  assert(['.webp','.png','.jpg'].includes(extname(p)))
  assert.equal(p,realpathSync(p))
  const st=lstatSync(p)
  assert(st.isFile()&&st.nlink===1)
  const bytes=readFileSync(p)
  assert(bytes.length>0)
  const key=sha(bytes),group=bins.get(key)
  if(!group)bins.set(key,{first:st,paths:[p]})
  else{
   // A hash match cannot identify a replaced file. Also account for
   // every previous link, even when moving one leaves nlink unchanged.
   const {first,paths}=group,ref=paths[0]
   const ownsLinks=extra=>{
    for(const name of paths){
     assert.equal(realpathSync(name),name)
     const link=lstatSync(name)
     assert(link.isFile()&&same(link,first)&&link.nlink===paths.length+extra)
    }
   }
   ownsLinks(0)
   const item=lstatSync(ref)
   assert(item.isFile()&&st.dev===item.dev&&!same(st,item)&&st.mode===item.mode)
   assert(bytes.equals(readFileSync(ref)))
   const dir=mkdtempSync(join(dirname(p),'.verify-'))
   const temp=join(dir,'same')
   try{
    linkSync(ref,temp)
    assert(same(item,lstatSync(temp))&&same(st,lstatSync(p)))
    assert(bytes.equals(readFileSync(p))&&bytes.equals(readFileSync(temp)))
    ownsLinks(1)
    const current=lstatSync(p)
    assert(same(current,st)&&current.nlink===1&&realpathSync(p)===p)
    renameSync(temp,p)
    assert(same(item,lstatSync(p)))
    paths.push(p)
    shared++;saved+=bytes.length
   }finally{
    if(existsSync(temp))rmSync(temp)
    rmdirSync(dir)
   }
  }
  frames++
  return key
 }
 return {root,frame,report:()=>({frames,shared,saved})}
}
