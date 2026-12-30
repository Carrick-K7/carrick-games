import assert from 'node:assert/strict'
import {structureStudy} from '../tools/structure-study.mjs'

// Full station sweep: node tools/structure-study.mjs --all --offset
const {cuts,tags}=structureStudy({spot:true,all:true})
assert.deepEqual(tags.map(t=>t.name),[
 ...Array(4).fill('hall'),...Array(3).fill('interior'),
 ...Array(2).fill('roof'),...Array(6).fill('crane')
])
assert.equal(cuts.length,tags.length*4)
for(const [i,tag] of tags.entries()){
 const rows=cuts.filter(c=>c.index===i)
 assert.equal(rows.length,4)
 assert.deepEqual(rows.map(t=>t.trigger),[.49,.38,.49,.38])
 assert(rows.every(c=>c.drawn>0&&c.outside===0),tag.name+' at '+[tag.x,tag.z]+' lost its edge')
}
console.log(cuts.length,'occupied transition pairs,',tags.length*20,'dead-band round trips')
