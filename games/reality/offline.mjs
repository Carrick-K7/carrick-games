import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {strict as assert} from 'node:assert'
import {Script} from 'node:vm'
import {gzipSync,gunzipSync} from 'node:zlib'

const root=new URL('./dist/',import.meta.url)
const src=path=>readFileSync(new URL(path,root),'utf8')
const data=(path,type)=>'data:'+type+';base64,'+readFileSync(new URL(path,root)).toString('base64')
const pkg=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8'))
const out=resolve(process.argv[2]||'Carrick-Reality-'+pkg.version+'-Offline.html')
const result=await build({
 entryPoints:[new URL('game.js',root).pathname],bundle:true,write:false,minify:true,
 target:'es2021',format:'iife',charset:'utf8',legalComments:'inline'
})
let js=result.outputFiles[0].text
for(const path of ['snacks.webp','fresh.webp','drinks.webp','produce.webp','marketside.webp','people.webp','windows.webp','render.wasm']){
 const value=data(path,path.endsWith('wasm')?'application/wasm':'image/webp')
 assert(js.includes('./'+path),path)
 js=js.replaceAll('./'+path,value)
}
new Script(js)
const links=[['accessLink','access.html'],['auditLink','checks.html'],['streetLink','streets.html']]
let html=src('bantian.html')
 .replace(/ *<link rel="(?:modulepreload|preload)"[^>]+>\n/g,'')
 .replace('<link rel="stylesheet" href="./app.css">',()=>'<style>'+src('app.css')+'</style>')
 .replace('./bantian.webp',data('bantian.webp','image/webp'))
// Defer comparison page allocation until the player opens either link.
const extras=[]
for(const [id,name] of links){
 html=html.replace('href="./'+name+'"','href="#"')
 extras.push('document.getElementById('+JSON.stringify(id)+').addEventListener("click",function(){this.href=URL.createObjectURL(new Blob(['+JSON.stringify(src(name))+'],{type:"text/html;charset=utf-8"}))},{once:true})')
}
const safe=code=>code.replace(/<\/script/gi,'<\\/script')
const embedRecovery=doc=>doc.replace('<script src="./recovery.js"></script>',()=>'<script>'+safe(src('recovery.js'))+'</script>')
html=embedRecovery(html)
html=html.replace('<script type="module" src="./game.js"></script>',()=>'<script type="module">\n'+safe(js)+'\n'+safe(extras.join('\n'))+'\n</script>')
assert(!/<(?:link|script|img)[^>]+(?:src|href)="\.\//.test(html))
assert.equal((html.match(/<\/script>/g)||[]).length,3)
assert(html.includes('data:application/wasm;base64,'))
assert(html.includes('<title>Carrick Reality</title>'))
assert(!/["']\.\/(?:[^'"]+\.(?:js|wasm|css|webp|html))["']/.test(html))
const sg=await build({
 entryPoints:[new URL('singapore.js',root).pathname],bundle:true,write:false,minify:true,
 target:'es2021',format:'iife',charset:'utf8',legalComments:'inline'
})
const code=sg.outputFiles[0].text.replaceAll('./render.wasm',data('render.wasm','application/wasm'))
new Script(code)
const pack={}
for(let k of ['roads','blocks','land','transit','places','links','streets','areas','volumes','walk','markings','fronts','profiles']){
 const b=readFileSync(new URL('sg/'+k+'.bin',root))
 assert(JSON.parse(gunzipSync(b)))
 pack[k]=b.toString('base64')
}
const sgStyle=src('singapore.css').replace('./sg-cover.webp',data('sg-cover.webp','image/webp'))
let singapore=embedRecovery(src('singapore.html'))
 .replace('<link rel="stylesheet" href="./singapore.css">',()=>'<style>'+sgStyle+'</style>')
 .replace('<script type="module" src="./singapore.js"></script>',()=>'<script>window.sgPacked='+JSON.stringify(pack)+'</script><script type="module">'+safe(code)+'</script>')
for(let k of Object.keys(pack))singapore=singapore.replace('href="./sg/'+k+'.bin" download','href="data:application/octet-stream;base64,'+pack[k]+'" download="'+k+'.bin"')
for(const file of ['sg-priority.js','sg-passages.js','sg-stations.js','sg-aprons.js','sg-wood-data.js','sg-boon.js','sg-kerbs.js','sg-biology.js','sg-walk-data.js','sg-nodes.js','sg-deck-data.js','sg-tunnel-data.js','sg-rule-data.js','sg-bus-openings.js','sg-kerb-links.js','sg-access-data.js','parking-guide.js']){
 const token='href="./'+file+'" download'
 assert(singapore.includes(token))
 singapore=singapore.replace(token,()=>'href="'+data(file,'application/octet-stream')+'" download="'+file+'"')
}
assert(!/href="\.\/[^"]+" download/.test(singapore))
assert(!/<(?:link|script|img)[^>]+(?:src|href)="\.\//.test(singapore))
assert(singapore.includes('data:application/wasm;base64,'))
// Data downloads are assigned lazily, so the map byte strings only need to occur once.
singapore=singapore.replace(/href="data:application\/octet-stream;base64,[^"]+" download="([a-z]+).bin"/g,'href="#" data-file="$1" download="$1.bin"')
 .replace('</body>',`<script>
for(const e of document.querySelectorAll('[data-file]'))e.onclick=()=>{e.href='data:application/octet-stream;base64,'+window.sgPacked[e.dataset.file]}
</script></body>`)
const chunks=[html,singapore].map(x=>{
 const b=gzipSync(Buffer.from(x),{level:7})
 assert.equal(gunzipSync(b).toString(),x)
 return b.toString('base64')
})
const wrap=`
const cities=${JSON.stringify(chunks)}
let frame,currentCity,currentSearch
window.launchOffline=async(i,search)=>{
 if(window.inGame)return
 currentCity=i;currentSearch=search
 window.inGame=true
 document.querySelector('.start span').textContent='正在加载…'
 try{
  const bytes=atob(cities[i]),buf=new Uint8Array(bytes.length)
  for(let j=0;j<buf.length;j++)buf[j]=bytes.charCodeAt(j)
  let doc=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
  if(search)doc=doc.replace('<head>',()=>'<head><script>window.offlineSearch=decodeURIComponent("'+encodeURIComponent(search)+'")<'+ '/script>')
  frame=document.createElement('iframe')
  frame.name='carrick-offline'
  frame.title='Carrick Reality'
  frame.allow='fullscreen; autoplay'
  frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:none;background:#0c1d24;z-index:9'
  frame.srcdoc=doc
  document.body.append(frame)
  frame.focus()
  document.querySelector('main').inert=true
 }catch(e){
  window.inGame=false
  document.querySelector('.start span').textContent='请使用新版 Chrome 或 Edge'
  console.error(e)
 }
}
window.addEventListener('message',e=>{
 if(!frame||e.source!==frame.contentWindow)return
 const retry=e.data?.action==='carrick-retry'
 if(!retry&&e.data!=='carrick-home')return
 frame.remove();frame=null;window.inGame=false
 if(retry){
  const search=new URLSearchParams(e.data.ready?'':currentSearch)
  if(e.data.cpu)search.set('cpu','1')
  else search.delete('cpu')
  window.launchOffline(currentCity,search.toString())
  return
 }
 document.querySelector('main').inert=false
 select(city)
})
`
new Script(wrap)
let main=src('index.html')
 .replace(/<a href="\/" title="返回 Carrick Games"[\s\S]*?<\/a>/,'')
 .replaceAll('./bantian.webp',data('bantian.webp','image/webp'))
 .replaceAll('./sg-cover.webp',data('sg-cover.webp','image/webp'))
 .replace('<script>',()=>'<script>'+safe(wrap)+'\n')
for(const m of main.matchAll(/<script>([\s\S]*?)<\/script>/gi))new Script(m[1])
assert(main.includes('window.launchOffline')&&main.includes('iframe'))
assert(!main.includes('href="/"'))
writeFileSync(out,main)
console.log(pkg.version,Buffer.byteLength(main),'bytes, both playable maps, WebAssembly, all map data and artwork embedded')
