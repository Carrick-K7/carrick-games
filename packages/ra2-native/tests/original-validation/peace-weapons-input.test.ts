// SPDX-License-Identifier: GPL-3.0-or-later
import {test} from 'vitest';
import assert from 'node:assert/strict';
import {weaponProbePoint} from './peace-weapons-input.ts';
test('nested original control coordinates include every parent exactly once',()=>{
  const oldDoc=globalThis.document,oldTrace=(globalThis as any).__sessionTrace;
  try{
    (globalThis as any).document={querySelector:()=>({getBoundingClientRect:()=>({left:10,top:20,width:800,height:600})})};
    (globalThis as any).__sessionTrace={core:{shim:{inspectWindowState:()=>[{hwnd:1,parent:0,rect:{x:20,y:30}},{hwnd:2,parent:1,rect:{x:100,y:50}},{hwnd:3,parent:2,text:'OK',rect:{x:10,y:20,width:100,height:40}}]}},lastDraw:{rect:{x:0,y:0,width:800,height:600},content:{width:800,height:600}},session:{input:{clientWidth:800,clientHeight:600}}};
    assert.deepEqual(weaponProbePoint({text:'OK'}).guest,{x:180,y:115});
    const p=weaponProbePoint({text:'OK'}).point;assert(Math.abs(p.x-190)<1e-9&&Math.abs(p.y-135)<1e-9);
    assert.deepEqual(weaponProbePoint({x:5,y:6}).point,{x:15,y:26});
    assert.throws(()=>weaponProbePoint({text:'missing'}),/not found/);
    assert.throws(()=>weaponProbePoint({x:NaN,y:0}),/Invalid/);
  }finally{globalThis.document=oldDoc;(globalThis as any).__sessionTrace=oldTrace;}
});
