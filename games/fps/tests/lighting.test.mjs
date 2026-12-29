import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.module.js'
import {Pack} from '../dist/geo.js?v=2.22.37'
import {Daylight} from '../dist/daylight.js?v=2.22.37'
const flat=new T.MeshStandardMaterial(),edge=new T.MeshBasicMaterial()
const geometry=new Pack()
geometry.at(1,0,1)
const color=new T.Color(1,0,0)
geometry.box(0,1,0,1,1,1,color)
color.setRGB(0,1,0)
for(let j=0;j<2800;j++)geometry.box(j,1,0,1,1,1,color)
geometry.add('plane',0,0,0,1,1,1,color,'edge',0,0,0,2,1.125,.1,.66)
const s=geometry.build({flat,edge}),[large,small]=s.children.map(m=>m.geometry)
assert.ok(large.index.array instanceof Uint32Array)
assert.ok(small.index.array instanceof Uint16Array)
assert.equal(large.attributes.position.count,2801*24)
assert.equal(large.userData.chunks.length,2801*8)
assert.equal(large.attributes.color.getX(0),1)
assert.equal(large.attributes.color.getY(32),1)
assert.equal(large.userData.chunks[0],1)
assert.equal(large.index.count,2801*36)
assert.equal(small.attributes.uv.getX(1),2)
assert.equal(small.attributes.uv.getY(0),Math.fround(.76/1.125))
for(const g of [large,small]){
 assert.ok(g.index.array.every(i=>i>=0&&i<g.attributes.position.count))
 for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite))
}
const vm=new T.Scene()
vm.add(new T.Mesh(small,edge))
const cfg={brightness:75}
const pipeline=new Daylight({s,vm,cfg,soft:false})
for(const material of [flat,edge]){
 const shader={fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}}
 material.onBeforeCompile(shader,null)
 assert.equal(shader.fragmentShader.match(/uniform float portLight/g).length,1)
 assert.ok(shader.fragmentShader.indexOf('vec3 harborRGB')>shader.fragmentShader.indexOf('#include <colorspace_fragment>'))
 assert.equal(shader.uniforms.portLight,pipeline.strength)
}
cfg.brightness=0;pipeline.update()
assert.equal(pipeline.strength.value,0)
assert.ok(!T.ShaderChunk.colorspace_fragment.includes('portLight'))
console.log('Packed indices and UVs, color transforms, shared material shaders and live exposure passed.')
