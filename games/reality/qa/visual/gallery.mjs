// Produce a self-contained local comparison. This is QA output only.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
const [spec,out]=process.argv.slice(2)
const {title,caption,scenes,sets}=JSON.parse(readFileSync(spec))
assert(sets.length===2&&scenes.length)
const frames={},canvas=createCanvas(1920,1080),g=canvas.getContext('2d')
for(const {id,names} of scenes){
 assert(/^[a-zA-Z0-9_-]+$/.test(id))
 for(const name of names){
  if(frames[name])continue
  assert(/^[a-zA-Z0-9_-]+$/.test(name))
  frames[name]=[]
  for(const set of sets){
   const img=await loadImage(readFileSync(join(set.path,name+'.png')))
   assert(img.width===canvas.width&&img.height===canvas.height)
   g.drawImage(img,0,0)
   frames[name].push('data:image/webp;base64,'+canvas.toBuffer('image/webp',96).toString('base64'))
  }
 }
}
const data=JSON.stringify({title,caption,scenes,labels:sets.map(s=>s.label),frames}).replaceAll('<','\\u003c')
writeFileSync(out,`<!doctype html><html lang="zh-Hans"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Carrick Reality</title>
<style>
:root{color-scheme:dark;font-family:system-ui,"Microsoft YaHei",sans-serif;background:#101719;color:#edf5f3}
body{max-width:1580px;margin:auto;padding:clamp(12px,2.5vw,42px)}
header,nav,footer,.control{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header{justify-content:space-between}small{letter-spacing:.16em;font-weight:650;color:#95d9ca}
h1{font-size:clamp(18px,2.6vw,34px);font-weight:600;margin:8px 0}
nav{margin:12px 0}button,select{border:1px solid #39474a;border-radius:5px;font:inherit;color:inherit;background:#1c272a;padding:6px 12px}
button,select,input{cursor:pointer;min-height:34px}button[aria-pressed=true]{background:#a9eddb;color:#102a26}
figure{position:relative;aspect-ratio:16 / 9;overflow:hidden;margin:0;border-radius:6px;--x:45%;background:#263539}
figure img,figure input{position:absolute;inset:0;width:100%;height:100%;margin:0;user-select:none}
#old{clip-path:inset(0 calc(100% - var(--x)) 0 0)}
figure:after{content:"";position:absolute;left:var(--x);height:100%;width:2px;box-shadow:0 0 4px #0007;background:#fff;pointer-events:none}
figure input{opacity:0;cursor:ew-resize;touch-action:pan-y}figure:focus-within{outline:2px solid #96eddf}
footer,.control{margin:10px 0;justify-content:space-between}
footer input,.control input{flex:1;accent-color:#a9eddb}p,output{color:#b2c3c3;line-height:1.6;font-size:14px}
[hidden]{display:none}output{min-width:90px;text-align:right}
</style>
<header><div><small>CARRICK REALITY &nbsp; / &nbsp; 1920 × 1080</small><h1></h1></div><select aria-label="机位"></select></header>
<nav></nav>
<figure><img id="new" alt="新版"><img id="old" alt="原版"><input aria-label="拖动对比原版与新版" type="range" value="45"></figure>
<footer><span></span><input aria-label="对比分界" type="range" value="45"><span></span></footer>
<div class="control"><label for="motion">横移机位</label><input id="motion" type="range" value="0"><output></output></div><p></p>
<script>
const {title,caption,scenes,labels,frames}=${data}
const el=s=>document.querySelector(s),scene=el('select'),motion=el('#motion')
document.title=title;el('h1').textContent=title;el('p').textContent=caption
document.querySelectorAll('footer span').forEach((e,i)=>e.textContent=labels[i])
for(const [i,{label}] of scenes.entries())scene.add(new Option(label,i))
for(const input of document.querySelectorAll('figure input,footer input'))input.oninput=()=>{
 el('figure').style.setProperty('--x',input.value+'%')
 el('figure input').value=el('footer input').value=input.value
}
let mode='0'
function draw(){
 const {modes,names}=scenes[+scene.value]
 const key=names[+motion.value*modes.length+modes.indexOf(mode)]
 el('#old').src=frames[key][0];el('#new').src=frames[key][1]
 el('output').textContent=(+motion.value+1)+' / '+(+motion.max+1)
 for(const e of el('nav').children)e.setAttribute('aria-pressed',e.value===mode)
}
scene.onchange=()=>{
 const {names,modes}=scenes[+scene.value]
 if(!modes.includes(mode))mode=modes[0]
 motion.max=names.length/modes.length-1;motion.value=Math.floor(motion.max/2)
 el('.control').hidden=motion.max==0
 el('nav').replaceChildren()
 for(const value of modes){
  const b=document.createElement('button')
  b.value=value;b.textContent=['白天','黄昏','夜间'][+value]
  b.onclick=()=>{mode=value;draw()};el('nav').append(b)
 }
 draw()
}
motion.oninput=draw;scene.onchange()
</script></html>`)
console.log(out,Object.keys(frames).length+' pairs')
