// Bake into memory before replacing any game files. An unavailable original,
// broken chart or failed AO pass must never leave half a set on disk.
import {readFileSync,writeFileSync} from 'node:fs'
import {archive} from './mesh.mjs'
import {propAtlas} from '../dist/preparation.js'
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
// Group the two van variants by distance and keep the armour levels
// beside the disabled hull. The field pack reuses wheel and fixture
// records across adjacent models and skips the closest hull.
if(want('atlas'))bake('atlas',[
 salvage(1),courier(1),courier(0),salvage(0),
 stranded(),buildTruck(0),buildTruck(1),buildTruck(2)
])
if(want('kit')||want('addons'))bake('addons',accessories())
if(want('kit')){
 // Put the two source atlases together before the vertex-painted
 // pieces. The neighbouring UV records compress better in both kits.
 // Model names, selection order and all per-gun buffers stay intact.
 const band=id=>propAtlas(id)?0:1
 const ids=[...galleryItems].sort((a,b)=>band(a)-band(b)||a-b)
 bake('kit',ids.map(id=>buildProp(id,1)))
 for(const id of ids)bake('portrait'+id,[buildProp(id,2)])
}
if(want('arms'))bake('arms',[...[0,1].flatMap(id=>[1,2].map(l=>hands(id,l))),tossedProp(1),tossedProp(2)])
if(want('flight'))bake('flight',[0,2].map(aircraft))
if(!check)for(const [file,data] of outputs)writeFileSync(file,data)
console.log(outputs.size,'mesh archives',check?'match the bake':'written')
