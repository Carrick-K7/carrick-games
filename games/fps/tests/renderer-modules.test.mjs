import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import * as sourceCore from '../tools/three-r180/three.core.js'
import * as sourceGL from '../tools/three-r180/three.module.js'
import * as core from '../dist/vendor/three.core.js'
import * as gl from '../dist/vendor/three.module.js'

// Offline tools, gallery, and the WebGL scene all share the same geometry types.
assert.equal(core.REVISION,'180')
for(const [name,upstream,runtime] of [['core',sourceCore,core],['module',sourceGL,gl]]){
 const file='three.'+name+'.js'
 const input=readFileSync(new URL('../tools/three-r180/'+file,import.meta.url))
 const shipped=readFileSync(new URL('../dist/vendor/'+file,import.meta.url))
 assert(shipped.includes('Copyright 2010-2025 Three.js Authors'))
 assert(shipped.includes('SPDX-License-Identifier: MIT'))
 assert(gzipSync(shipped).length<gzipSync(input).length*(name==='core'?.50:.85),file)
 assert.deepEqual(Object.keys(runtime),Object.keys(upstream))
 for(const key of Object.keys(upstream)){
  const a=upstream[key],b=runtime[key]
  assert.equal(typeof b,typeof a,key)
  if(typeof a==='function')assert.equal(b.name,a.name,key)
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
