import { describe,it,expect } from 'vitest';
import { decodeGuestFrame,fitGuestFrame,guestPoint,GuestFrameMailbox,FRAME_LIMITS,type GuestFrame } from '../src/frame.js';
const empty=()=>({width:1,height:1,pixels:new Uint8Array(),palette:new Uint8Array()});
const rgba=():GuestFrame=>({...empty(),rgba:new Uint8Array([10,20,30,255])});
describe('original-frame transport, not a replacement game renderer',()=>{
  it('copies RGBA without editing the supplied guest buffer',()=>{
    const source=rgba(),result=decodeGuestFrame(source);expect([...result.rgba]).toEqual([10,20,30,255]);
    source.rgba![0]=99;expect(result.rgba[0]).toBe(10);expect(result.rgba.buffer).not.toBe(source.rgba!.buffer);
  });
  it('expands true RGB565 primaries without a style filter',()=>{
    const source={...empty(),width:4,rgb565:new Uint16Array([0xf800,0x07e0,0x001f,0xffff])};
    expect([...decodeGuestFrame(source).rgba]).toEqual([255,0,0,255,0,255,0,255,0,0,255,255,255,255,255,255]);
  });
  it('retains intermediate RGB565 bit-replication values used by the pinned runtime',()=>{
    const result=decodeGuestFrame({...empty(),width:2,rgb565:new Uint16Array([0x1234,0x7bef])});
    expect([...result.rgba]).toEqual([16,69,165,255,123,125,123,255]);
  });
  it('uses PALETTEENTRY flags as flags, not transparency or SHP transparent zero',()=>{
    const palette=new Uint8Array(1024);palette.set([3,7,11,0],0);palette.set([21,22,23,1],4);
    expect([...decodeGuestFrame({...empty(),width:2,pixels:new Uint8Array([0,1]),palette}).rgba]).toEqual([3,7,11,255,21,22,23,255]);
  });
  it('copies a separate cursor without painting over the original framebuffer bytes',()=>{
    const source={...rgba(),cursor:{handle:1,width:1,height:1,hotspotX:0,hotspotY:0,x:0,y:0,rgba:new Uint8Array([50,60,70,128])}};
    const result=decodeGuestFrame(source);source.cursor.rgba[0]=0;expect(result.cursor?.rgba[0]).toBe(50);expect(result.rgba[0]).toBe(10);
  });
  it.each([0,-1,Infinity,NaN,4097])('rejects invalid width %s before accepting a frame',width=>{
    expect(()=>decodeGuestFrame({...rgba(),width})).toThrow('native-frame-dimensions');
  });
  it('rejects ambiguous, truncated and excessive buffers',()=>{
    expect(()=>decodeGuestFrame({...rgba(),rgb565:new Uint16Array([1])})).toThrow('ambiguous-format');
    expect(()=>decodeGuestFrame({...rgba(),rgba:new Uint8Array(3)})).toThrow('rgba-length');
    expect(()=>decodeGuestFrame({...empty(),rgb565:new Uint16Array()})).toThrow('rgb565-length');
    expect(()=>decodeGuestFrame({...empty(),pixels:new Uint8Array([1]),palette:new Uint8Array(4)})).toThrow('palette-length');
    expect(()=>decodeGuestFrame({...rgba(),width:4096,height:4096})).toThrow('dimensions');expect(FRAME_LIMITS.pixels).toBe(8294400);
  });
  it('preserves aspect and integer magnification, and excludes letterbox clicks',()=>{
    const rect=fitGuestFrame(800,600,{x:0,y:64,width:1920,height:1080});
    expect(rect).toEqual({x:560,y:304,width:800,height:600});
    expect(guestPoint(560,304,rect,800,600)).toEqual({x:0,y:0});
    expect(guestPoint(1359.9,903.9,rect,800,600)).toEqual({x:799,y:599});
    expect(guestPoint(1360,904,rect,800,600)).toBeNull();expect(guestPoint(100,100,rect,800,600)).toBeNull();
    const small=fitGuestFrame(800,600,{x:0,y:64,width:320,height:500});expect(small.width/small.height).toBeCloseTo(4/3);
  });
  it('returns each dropped/consumed/invalid/destroyed lease exactly once',()=>{
    const mailbox=new GuestFrameMailbox(),released:number[]=[];
    mailbox.submit(rgba(),()=>released.push(1));mailbox.submit(rgba(),()=>released.push(2));expect(released).toEqual([1]);
    expect(mailbox.consume()?.rgba[0]).toBe(10);expect(released).toEqual([1,2]);expect(mailbox.consume()).toBeNull();
    mailbox.submit({...rgba(),width:0},()=>released.push(3));expect(()=>mailbox.consume()).toThrow('dimensions');
    mailbox.submit(rgba(),()=>released.push(4));mailbox.destroy();mailbox.destroy();mailbox.submit(rgba(),()=>released.push(5));expect(released).toEqual([1,2,3,4,5]);
  });
});
