// Keep the unmodified r180 distribution alongside the other offline inputs.
// Compact whitespace and local identifiers. Preserve ESM boundaries, names,
// notices, shader text and the separate MIT license in the public directory.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {transformWithEsbuild} from 'vite'
import assert from 'node:assert/strict'

const check=process.argv[2]==='--check'
assert(process.argv.length===(check?3:2),'Expected --check or no arguments')
for(const name of ['three.core.js','three.module.js']){
 const source=readFileSync(new URL('./three-r180/'+name,import.meta.url),'utf8')
 const target=new URL('../dist/vendor/'+name,import.meta.url)
 // Retain the references in the collision routines and material description.
 const input=source.replace(/^(\s*)\/\/ (?=(?:algorithm thanks to|from) Real-Time Collision Detection|published by Morgan Kaufmann|under the accompanying license)/gm,'$1//! ')
  .replace(/\/\*\*[\s\S]*?\*\//g,doc=>doc.includes('by Brent Burley.')?'/*!'+doc.slice(3):doc)
 const {code}=await transformWithEsbuild(input,name,{
  minifyWhitespace:true,minifyIdentifiers:true,keepNames:true,
  legalComments:'inline',charset:'utf8',target:'esnext',sourcemap:false
 })
 assert(code.includes('SPDX-License-Identifier: MIT'))
 if(check)assert.equal(readFileSync(target,'utf8')===code,true,'Rebuild '+name+' with node tools/three.mjs')
 else writeFileSync(target,code)
 console.log(name,'gzip',gzipSync(source).length,'->',gzipSync(code).length)
}
