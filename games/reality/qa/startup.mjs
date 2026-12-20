// Run on the local build after npm run build -- reality. The development
// server always revalidates resources. Serve *only* this build on loopback
// with immutable subresources so that we can prove actual cache hits.
import {readFileSync,createReadStream} from 'node:fs'
import {writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {extname,resolve,sep} from 'node:path'
import {createServer} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const root=fileURLToPath(new URL('../../../out/',import.meta.url))
const current=JSON.parse(readFileSync(resolve(root,'reality/current.json')))
const dir=resolve(root,'.'+current.base)
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version
assert.equal(current.version,version)
assert(current.base.startsWith('/reality/releases/')&&dir.startsWith(resolve(root,'reality/releases')+sep))
const files=JSON.parse(readFileSync(resolve(dir,'release.json'))).files
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.wasm':'application/wasm','.webp':'image/webp'}
const server=createServer((request,response)=>{
 const path=new URL(request.url,'http://localhost').pathname
 const name=path.slice(current.base.length)
 if(!path.startsWith(current.base)||!Object.hasOwn(files,name)||!resolve(dir,name).startsWith(dir+sep)){
  response.writeHead(404);response.end();return
 }
 response.writeHead(200,{'content-type':types[extname(name)]||'application/octet-stream',
  'cache-control':name.endsWith('.html')?'no-store':'public, max-age=31536000, immutable'})
 createReadStream(resolve(dir,name)).pipe(response)
})
server.listen(Number(process.env.CG_PREVIEW_PORT)||0,'127.0.0.1')
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port+current.base
const runs=[]
let browser
try{
 browser=await chromium.launch()
 for(const sg of [true,false]){
  const city=sg?'singapore':'bantian'
  for(let j=0;j<5;j++){
   const context=await browser.newContext({viewport:{width:1080,height:690}})
   for(const warm of [false,true]){
    const page=await context.newPage(),errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(url+city+'.html?cpu=1',{waitUntil:'domcontentloaded'})
    await page.locator(sg?'#loader':'#boot').waitFor({state:'hidden',timeout:70000})
    await page.keyboard.press('m')
    await page.locator('#mapSwitch').waitFor({timeout:10000})
    const result=await page.evaluate(async()=>{
     const important=performance.getEntriesByType('resource').filter(e=>/\.(wasm|bin|js)$/.test(e.name))
     return {ms:Math.round(performance.now()),resources:important.length,
      buildings:!!(await caches.match('./sg/blocks.bin',{cacheName:'carrick.reality.sg.blocks.1'})),
      cached:important.filter(e=>e.transferSize===0&&e.decodedBodySize>0).length,
      downloaded:important.filter(e=>e.transferSize>0).map(e=>e.name.slice(e.name.lastIndexOf('/')+1)),
      transferred:important.reduce((n,e)=>n+e.transferSize,0)}
    })
    assert.deepEqual(errors,[])
    assert(result.resources>=20&&result.ms>0)
    assert.equal(result.buildings,sg)
    if(warm){
     assert(result.cached>=20&&result.transferred===0,'Warm cache incomplete '+JSON.stringify(result))
     assert.equal(result.resources+Number(sg),runs.at(-1).resources)
    }
    else assert(result.transferred>1000000,'Cold run unexpectedly reused resources')
    delete result.downloaded
    runs.push({city,warm,...result})
    console.log(city,j+1,warm?'warm':'cold',result.ms+'ms',result.cached+'/'+result.resources)
    await page.close()
   }
   await context.close()
  }
 }
 if(process.argv[2])await writeFile(process.argv[2],JSON.stringify({version,browser:browser.version(),mode:'cpu',width:1080,height:690,runs},null,1)+'\n')
}finally{
 await browser?.close()
 server.close()
}
