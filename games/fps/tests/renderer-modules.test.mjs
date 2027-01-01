import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import * as sourceCore from '../tools/three-r180/three.core.js'
import * as sourceGL from '../tools/three-r180/three.module.js'
import * as core from '../dist/vendor/three.core.js'
import * as gl from '../dist/vendor/three.module.js'

// Shorten local identifiers while keeping the generated API inspectable.
// Check their public names, arity and descriptors without invoking getters.
function shape(fn){
 const method=v=>typeof v==='function'?[v.name,v.length]:typeof v
 const members=target=>target&&Reflect.ownKeys(target).map(k=>{
  const d=Object.getOwnPropertyDescriptor(target,k)
  return [k,d.enumerable,d.configurable,d.writable,method(d.value),method(d.get),method(d.set)]
 })
 return [method(fn),members(fn),members(fn.prototype)]
}
// Offline tools, gallery, and the WebGL scene all share the same geometry types.
assert.equal(core.REVISION,'180')
for(const [name,upstream,runtime] of [['core',sourceCore,core],['module',sourceGL,gl]]){
 const file='three.'+name+'.js'
 const input=readFileSync(new URL('../tools/three-r180/'+file,import.meta.url))
 const shipped=readFileSync(new URL('../dist/vendor/'+file,import.meta.url))
 assert(shipped.includes('Copyright 2010-2025 Three.js Authors'))
 assert(shipped.includes('SPDX-License-Identifier: MIT'))
 for(const note of ['Real-Time Collision Detection','Morgan Kaufmann','under the accompanying license','by Brent Burley.']){
  const count=buf=>buf.toString('utf8').split(note).length-1
  assert.equal(count(shipped),count(input),file+' '+note)
 }
 const bytes=gzipSync(shipped).length
 assert(bytes<gzipSync(input).length*(name==='core' ? .50 : .85),file)
 // Bound the two cold paths separately so the gallery doesn't pay for WebGL.
 assert(bytes<(name==='core'?111000:87000),file)
 assert(shipped.length<(name==='core'?420000:365000),file)
 assert.deepEqual(Object.keys(runtime),Object.keys(upstream))
 for(const key of Object.keys(upstream)){
  const a=upstream[key],b=runtime[key]
  assert.equal(typeof b,typeof a,key)
  if(typeof a==='function')assert.deepEqual(shape(b),shape(a),key)
  else if(typeof a!=='object')assert.equal(b,a,key)
  if(name==='module'&&key in core)assert.equal(b,core[key],key)
 }
}
assert.deepEqual(gl.ShaderChunk,sourceGL.ShaderChunk)
assert.deepEqual(Object.keys(gl.ShaderLib),Object.keys(sourceGL.ShaderLib))
for(const [key,shader] of Object.entries(sourceGL.ShaderLib)){
 assert.equal(gl.ShaderLib[key].vertexShader,shader.vertexShader,key)
 assert.equal(gl.ShaderLib[key].fragmentShader,shader.fragmentShader,key)
}
