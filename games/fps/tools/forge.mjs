// Bake into memory before replacing any game files. An unavailable original,
// broken chart or failed AO pass must never leave half a set on disk.
import {readFileSync,writeFileSync} from 'node:fs'
import {archive} from './mesh.mjs'
import {galleryItems} from '../dist/loadout.js'
import {buildTrooper,horizon} from './operator.mjs'
import {buildTruck,stranded} from './vehicle.mjs'
import {courier,salvage} from './courier.mjs'
import {accessories} from './accessories.mjs'
import {buildProp,hands,tossedProp} from './equipment.mjs'
import {aircraft} from './kestrel.mjs'

const only=new Set(process.argv.slice(2))
const check=only.delete('--check')
for(const name of only)if(!['recon','atlas','kit','addons','arms','flight'].includes(name))
 throw Error('Unknown FPS sculpt group '+name)
const want=key=>!only.size||only.has(key)
const outputs=new Map()
function bake(key,models){
 const path='dist/art/'+key+'.bin'
 const bytes=archive(models)
 if(check&&!readFileSync(path).equals(bytes))throw Error('Outdated mesh '+path)
 console.log(path,bytes.length,check?'verified':'baked')
 outputs.set(path,bytes)
}
if(want('recon'))bake('recon',[horizon(),...[0,1,2].map(buildTrooper)])
if(want('atlas'))bake('atlas',[...[0,1,2].map(buildTruck),...[0,1].map(courier),...[0,1].map(salvage),stranded()])
if(want('kit')||want('addons'))bake('addons',accessories())
if(want('kit')){
 const ids=[...galleryItems].sort((a,b)=>a-b)
 bake('kit',ids.map(id=>buildProp(id,1)))
 for(const id of ids)bake('portrait'+id,[buildProp(id,2)])
}
if(want('arms'))bake('arms',[...[0,1].flatMap(id=>[1,2].map(l=>hands(id,l))),tossedProp(1),tossedProp(2)])
if(want('flight'))bake('flight',[0,2].map(aircraft))
if(!check)for(const [file,data] of outputs)writeFileSync(file,data)
console.log(outputs.size,'mesh archives',check?'match the bake':'written')
