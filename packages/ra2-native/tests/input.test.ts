import { describe,it,expect } from 'vitest';
import { NativeInputBridge,nativeKeyLParam,nativeVirtualKey,type NativeKey,type NativeInputTarget } from '../src/input.js';
const key=(code:string,overrides:Partial<NativeKey>={}):NativeKey=>({code,key:code.startsWith('Key')?code.slice(3).toLowerCase():code,ctrlKey:false,altKey:false,metaKey:false,...overrides});
function fixture(){
  const messages:Array<[number,number,number]>=[],states=new Map<number,boolean>(),positions:Array<[number,number]>=[];
  const target:NativeInputTarget={postMessage(m,w=0,l=0){messages.push([m,w,l]);},setKeyState(k,v){states.set(k,v);},setCursorPosition(x,y){positions.push([x,y]);}};
  const input=new NativeInputBridge();input.bind(target);input.setArea({x:100,y:64,width:800,height:600},800,600);
  return {input,target,messages,states,positions};
}
describe('native Win32 input transport (not a gameplay simulation)',()=>{
  it('preserves physical VK, scan, repeat and release bits',()=>{
    const f=fixture();f.input.key(key('KeyA'),true);f.input.key(key('KeyA',{repeat:true}),true);f.input.key(key('KeyA'),false);
    expect(f.messages.map(m=>m.slice(0,2))).toEqual([[0x100,65],[0x102,97],[0x100,65],[0x102,97],[0x101,65]]);
    expect((f.messages[0]![2]>>>16)&255).toBe(0x1e);expect(f.messages[2]![2]>>>30).toBe(1);expect(f.messages[4]![2]>>>30).toBe(3);expect(f.states.get(65)).toBe(false);
  });
  it('snapshots prototype-accessor events before blur releases them',()=>{
    const f=fixture();const event=Object.create({code:'KeyW',key:'w',altKey:false,ctrlKey:false,metaKey:false}) as NativeKey;
    f.input.key(event,true);expect(()=>f.input.releaseAll()).not.toThrow();
    expect(f.states.get(87)).toBe(false);expect(f.messages.some(message=>message[0]===0x101&&message[1]===87)).toBe(true);
  });
  it('keeps generic Shift down until both physical shift keys are released',()=>{
    const f=fixture();f.input.key(key('ShiftLeft'),true);f.input.key(key('ShiftRight'),true);f.input.key(key('ShiftLeft'),false);
    expect(f.states.get(16)).toBe(true);expect(f.states.get(160)).toBe(false);expect(f.states.get(161)).toBe(true);
    f.input.key(key('ShiftRight'),false);expect(f.states.get(16)).toBe(false);
  });
  it('never captures F11, meta or shell chooser, but releases an already held key',()=>{
    const f=fixture();expect(f.input.key(key('F11'),true)).toBe(false);expect(f.input.key(key('KeyK',{ctrlKey:true}),true)).toBe(false);
    expect(f.input.key(key('KeyA',{metaKey:true}),true)).toBe(false);expect(f.messages).toEqual([]);
    f.input.key(key('KeyA'),true);f.input.key(key('KeyA',{metaKey:true}),false);expect(f.states.get(65)).toBe(false);
  });
  it('transports system keys without inventing a WM_CHAR for Alt/Ctrl combinations',()=>{
    const f=fixture();f.input.key(key('AltRight',{altKey:true}),true);f.input.key(key('KeyA',{altKey:true}),true);
    expect(f.messages.every(m=>m[0]===0x104)).toBe(true);expect(f.messages[0]![2]&0x01000000).not.toBe(0);
    expect(nativeVirtualKey(key('Numpad7'))).toBe(103);expect(nativeKeyLParam(key('ArrowRight'),false,false)&0x01000000).not.toBe(0);
  });
  it('maps SDK logical points and preserves Win32 button masks',()=>{
    const f=fixture();expect(f.input.button(0,true,50,50)).toBe(false);f.input.move(110,84);f.input.button(0,true,110,84,{ctrlKey:true});f.input.move(120,94,{shiftKey:true});
    expect(f.positions[0]).toEqual([10,20]);expect(f.messages[1]).toEqual([0x201,9,(20<<16)|10]);expect(f.messages[2]).toEqual([0x200,5,(30<<16)|20]);
    f.input.button(0,false,-10,-10);expect(f.messages.at(-1)).toEqual([0x202,0,(30<<16)|20]);expect(f.states.get(1)).toBe(false);
  });
  it('emits native double-click and wheel messages, never a fake game command',()=>{
    const f=fixture();f.input.button(2,true,200,100,{},2);expect(f.messages[0]![0]).toBe(0x206);
    f.input.wheel(-120,200,100,{ctrlKey:true});expect(f.messages[1]).toEqual([0x20a,(((-120&0xffff)<<16)|10)>>>0,(36<<16)|100]);
  });
  it('releases held input on pause and does not deliver new downs until enabled',()=>{
    const f=fixture();f.input.key(key('ArrowRight'),true);f.input.button(0,true,130,100);f.input.setEnabled(false);
    expect(f.states.get(39)).toBe(false);expect(f.states.get(1)).toBe(false);expect(f.messages.some(m=>m[0]===0x1f)).toBe(true);
    const count=f.messages.length;expect(f.input.key(key('KeyA'),true)).toBe(false);expect(f.input.button(0,true,130,100)).toBe(false);expect(f.messages).toHaveLength(count);
    f.input.setEnabled(true);expect(f.input.key(key('KeyA'),true)).toBe(true);
  });
  it('continues releasing other states if one transport callback fails',()=>{
    const f=fixture();f.input.key(key('KeyA'),true);f.input.key(key('KeyB'),true);
    f.target.postMessage=()=>{throw new Error('closed transport');};expect(()=>f.input.destroy()).toThrow('closed transport');
    expect(f.states.get(65)).toBe(false);expect(f.states.get(66)).toBe(false);expect(f.input.key(key('KeyC'),true)).toBe(false);
  });
  it('invalid native coordinate spaces are rejected and leaving the surface sends mouse-leave',()=>{
    const f=fixture();expect(()=>f.input.setArea({x:0,y:0,width:NaN,height:1},800,600)).toThrow('area');
    f.input.move(100,64);f.input.move(99,64);expect(f.messages.at(-1)![0]).toBe(0x2a3);
  });
});
