import {archive} from './mesh.mjs'
import {galleryItems} from '../dist/loadout.js'
import {buildTrooper,horizon} from './operator.mjs'
const args=process.argv.slice(2);
const want=k=>!args.length||args.includes(k);
if(want('recon'))archive([horizon(),...[0,1,2].map(buildTrooper)],'dist/art/recon.bin')
import {buildTruck,stranded} from './vehicle.mjs'
import {courier,salvage} from './courier.mjs'
if(want('atlas'))archive([...[0,1,2].map(buildTruck),...[0,1].map(courier),...[0,1].map(salvage),stranded()],'dist/art/atlas.bin')
import {accessories} from './accessories.mjs'
if(want('kit')||want('addons'))archive(accessories(),'dist/art/addons.bin')
import {buildProp} from './equipment.mjs'
if(want('kit')){
 const ids=[...galleryItems].sort((a,b)=>a-b)
 archive(ids.map(id=>buildProp(id,1)),'dist/art/kit.bin')
 for(const id of ids)archive([buildProp(id,2)],'dist/art/portrait'+id+'.bin')
}
import {hands,tossedProp} from './equipment.mjs'
if(want('arms'))archive([...([0,1].flatMap(id=>[1,2].map(l=>hands(id,l)))),tossedProp(1),tossedProp(2)],'dist/art/arms.bin')
import {aircraft} from './kestrel.mjs'
if(want('flight'))archive([0,2].map(aircraft),'dist/art/flight.bin')
