// SPDX-License-Identifier: GPL-3.0-or-later
// Win32 message transport only: the original executable interprets every game command.
import { guestPoint, type ViewRect } from './frame.js';

export interface NativeInputTarget {
  setKeyState(key: number, down: boolean): void;
  postMessage(message: number, wParam?: number, lParam?: number): void;
  setCursorPosition(x: number, y: number): void;
}
export interface NativeKey {
  code: string; key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean;
  shiftKey?: boolean; repeat?: boolean; isComposing?: boolean;
}
export interface NativeModifiers { shiftKey?: boolean; ctrlKey?: boolean }
const VIRTUAL: Readonly<Record<string, number>> = {
  Backspace:8,Tab:9,Enter:13,NumpadEnter:13,ShiftLeft:16,ShiftRight:16,ControlLeft:17,ControlRight:17,
  AltLeft:18,AltRight:18,Pause:19,CapsLock:20,Escape:27,Space:32,PageUp:33,PageDown:34,End:35,Home:36,
  ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,PrintScreen:44,Insert:45,Delete:46,
  MetaLeft:91,MetaRight:92,ContextMenu:93,NumpadMultiply:106,NumpadAdd:107,NumpadSubtract:109,
  NumpadDecimal:110,NumpadDivide:111,NumLock:144,ScrollLock:145,Semicolon:186,Equal:187,Comma:188,
  Minus:189,Period:190,Slash:191,Backquote:192,BracketLeft:219,Backslash:220,BracketRight:221,Quote:222,
};
const SCAN: Readonly<Record<string, number>> = {
  Escape:1,Digit1:2,Digit2:3,Digit3:4,Digit4:5,Digit5:6,Digit6:7,Digit7:8,Digit8:9,Digit9:10,Digit0:11,
  Minus:12,Equal:13,Backspace:14,Tab:15,KeyQ:16,KeyW:17,KeyE:18,KeyR:19,KeyT:20,KeyY:21,KeyU:22,
  KeyI:23,KeyO:24,KeyP:25,BracketLeft:26,BracketRight:27,Enter:28,NumpadEnter:28,ControlLeft:29,
  ControlRight:29,KeyA:30,KeyS:31,KeyD:32,KeyF:33,KeyG:34,KeyH:35,KeyJ:36,KeyK:37,KeyL:38,
  Semicolon:39,Quote:40,Backquote:41,ShiftLeft:42,Backslash:43,KeyZ:44,KeyX:45,KeyC:46,KeyV:47,
  KeyB:48,KeyN:49,KeyM:50,Comma:51,Period:52,Slash:53,NumpadDivide:53,ShiftRight:54,NumpadMultiply:55,
  PrintScreen:55,AltLeft:56,AltRight:56,Space:57,CapsLock:58,F1:59,F2:60,F3:61,F4:62,F5:63,F6:64,
  F7:65,F8:66,F9:67,F10:68,NumLock:69,Pause:69,ScrollLock:70,Home:71,Numpad7:71,ArrowUp:72,Numpad8:72,
  PageUp:73,Numpad9:73,NumpadSubtract:74,ArrowLeft:75,Numpad4:75,Numpad5:76,ArrowRight:77,Numpad6:77,
  NumpadAdd:78,End:79,Numpad1:79,ArrowDown:80,Numpad2:80,PageDown:81,Numpad3:81,Insert:82,Numpad0:82,
  Delete:83,NumpadDecimal:83,F11:87,F12:88,MetaLeft:91,MetaRight:92,ContextMenu:93,
};
const EXTENDED = new Set(['ControlRight','AltRight','Insert','Delete','Home','End','PageUp','PageDown',
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','NumpadDivide','NumpadEnter','PrintScreen','MetaLeft','MetaRight','ContextMenu']);
const SIDE: Readonly<Record<string, number>> = { ShiftLeft:160,ShiftRight:161,ControlLeft:162,ControlRight:163,AltLeft:164,AltRight:165 };
const MOUSE = [{vk:1,mask:1,down:0x201,up:0x202,double:0x203},{vk:4,mask:16,down:0x207,up:0x208,double:0x209},{vk:2,mask:2,down:0x204,up:0x205,double:0x206}];
export function nativeVirtualKey(key: NativeKey): number {
  if(/^Key[A-Z]$/.test(key.code))return key.code.charCodeAt(3);
  if(/^Digit[0-9]$/.test(key.code))return key.code.charCodeAt(5);
  if(/^Numpad[0-9]$/.test(key.code))return 96+Number(key.code.slice(6));
  if(/^F(?:[1-9]|1[0-2])$/.test(key.code))return 111+Number(key.code.slice(1));
  return VIRTUAL[key.code]??0;
}
export function nativeKeyLParam(key: NativeKey, released: boolean, wasDown: boolean): number {
  return (1|((SCAN[key.code]??0)<<16)|(EXTENDED.has(key.code)?0x01000000:0)|(key.altKey?0x20000000:0)|
    (wasDown?0x40000000:0)|(released?0x80000000:0))>>>0;
}
function character(key: NativeKey): number|null {
  if(key.ctrlKey||key.altKey||key.metaKey||key.isComposing)return null;
  if(key.key.length===1)return key.key.charCodeAt(0);
  return ({Enter:13,Tab:9,Backspace:8,Escape:27} as Record<string,number>)[key.key]??null;
}
const packed=(x:number,y:number)=>((x&0xffff)|((y&0xffff)<<16))>>>0;
/** The caller owns DOM listeners and calls releaseAll before shell pause, blur and teardown. */
export class NativeInputBridge {
  private keys=new Map<string,{key:NativeKey;vk:number}>();
  private buttons=new Set<number>();
  private target:NativeInputTarget|null=null;
  private area:ViewRect|null=null;
  private clientWidth=0;
  private clientHeight=0;
  private lastPoint:{x:number;y:number}|null=null;
  private inside=false;
  private enabled=false;
  bind(target:NativeInputTarget|null):void {this.releaseAll();this.target=target;this.enabled=!!target;this.lastPoint=null;this.inside=false;}
  setArea(area:ViewRect,clientWidth:number,clientHeight:number):void {
    if(![area.x,area.y,area.width,area.height].every(Number.isFinite)||area.width<=0||area.height<=0||
      !Number.isSafeInteger(clientWidth)||!Number.isSafeInteger(clientHeight)||clientWidth<1||clientHeight<1||clientWidth>4096||clientHeight>4096)throw new Error('native-input-area');
    this.area={...area};this.clientWidth=clientWidth;this.clientHeight=clientHeight;
  }
  setEnabled(enabled:boolean):void {
    const next=enabled&&!!this.target;if(next===this.enabled)return;
    if(!next)this.releaseAll();this.enabled=next;
  }
  key(key:NativeKey,down:boolean):boolean {
    const target=this.target;if(!target)return false;
    const existing=this.keys.get(key.code);
    // F11/fullscreen and meta/browser-owned operations are never captured by the game.
    const reserved=key.code==='F11'||key.code.startsWith('Meta')||key.metaKey||key.isComposing||((key.ctrlKey||key.metaKey)&&key.code==='KeyK');
    if(reserved&&(down||!existing))return false;
    const vk=nativeVirtualKey(key);if(!vk||(!this.enabled&&down))return false;
    if(down){
      // KeyboardEvent fields are prototype accessors, not enumerable own properties.
      const snapshot:NativeKey={code:key.code,key:key.key,altKey:key.altKey,ctrlKey:key.ctrlKey,metaKey:key.metaKey,
        shiftKey:key.shiftKey,repeat:key.repeat,isComposing:key.isComposing};
      this.keys.set(key.code,{key:snapshot,vk});target.setKeyState(vk,true);
      if(SIDE[key.code])target.setKeyState(SIDE[key.code]!,true);
      const system=key.altKey||key.code.startsWith('Alt');
      target.postMessage(system?0x104:0x100,vk,nativeKeyLParam(key,false,!!existing||!!key.repeat));
      const code=character(key);if(code!==null)target.postMessage(0x102,code,nativeKeyLParam(key,false,!!existing||!!key.repeat));
      return true;
    }
    this.keys.delete(key.code);
    if(SIDE[key.code])target.setKeyState(SIDE[key.code]!,false);
    target.setKeyState(vk,[...this.keys.values()].some(value=>value.vk===vk));
    if(!existing)return false;
    const system=existing.key.altKey||key.code.startsWith('Alt');
    target.postMessage(system?0x105:0x101,vk,nativeKeyLParam({...existing.key,altKey:key.altKey},true,true));return true;
  }
  private point(x:number,y:number):{x:number;y:number}|null {
    return this.area?guestPoint(x,y,this.area,this.clientWidth,this.clientHeight):null;
  }
  private mask(modifiers:NativeModifiers):number {
    let value=(modifiers.shiftKey?4:0)|(modifiers.ctrlKey?8:0);
    for(const button of this.buttons)value|=MOUSE[button]!.mask;
    return value;
  }
  move(x:number,y:number,modifiers:NativeModifiers={}):boolean {
    if(!this.enabled||!this.target)return false;
    const point=this.point(x,y);if(!point){if(this.inside)this.target.postMessage(0x2a3,0,0);this.inside=false;return false;}
    this.inside=true;this.lastPoint=point;this.target.setCursorPosition(point.x,point.y);
    this.target.postMessage(0x200,this.mask(modifiers),packed(point.x,point.y));return true;
  }
  button(button:number,down:boolean,x:number,y:number,modifiers:NativeModifiers={},clickCount=1):boolean {
    const target=this.target,type=MOUSE[button];if(!target||!type||(!this.enabled&&down))return false;
    const point=this.point(x,y)??(!down?this.lastPoint:null);
    if(!point||(!down&&!this.buttons.has(button)))return false;
    this.lastPoint=point;target.setCursorPosition(point.x,point.y);
    if(down)this.buttons.add(button);else this.buttons.delete(button);
    target.setKeyState(type.vk,down);
    const message=down?(clickCount>0&&clickCount%2===0?type.double:type.down):type.up;
    target.postMessage(message,this.mask(modifiers),packed(point.x,point.y));return true;
  }
  /** delta is already in Win32 wheel units; callers normalize their DOM device units explicitly. */
  wheel(delta:number,x:number,y:number,modifiers:NativeModifiers={}):boolean {
    if(!this.enabled||!this.target||!Number.isFinite(delta)||delta===0)return false;
    const point=this.point(x,y);if(!point)return false;
    this.lastPoint=point;this.target.setCursorPosition(point.x,point.y);
    const value=Math.max(-32768,Math.min(32767,Math.trunc(delta)));
    this.target.postMessage(0x20a,((value&0xffff)<<16|this.mask(modifiers))>>>0,packed(point.x,point.y));return true;
  }
  releaseAll():void {
    const target=this.target;const held=[...this.keys.values()].sort((a,b)=>Number(!!SIDE[a.key.code])-Number(!!SIDE[b.key.code]));
    this.keys.clear();const buttons=[...this.buttons];this.buttons.clear();this.inside=false;
    if(!target)return;
    let failure:unknown;const attempt=(action:()=>void)=>{try{action();}catch(error){failure??=error;}};
    for(const {key,vk} of held){
      attempt(()=>target.setKeyState(vk,false));if(SIDE[key.code])attempt(()=>target.setKeyState(SIDE[key.code]!,false));
      attempt(()=>target.postMessage(key.altKey||key.code.startsWith('Alt')?0x105:0x101,vk,nativeKeyLParam(key,true,true)));
    }
    const point=this.lastPoint??{x:0,y:0};
    // Cancel capture/drag intent before releasing physical buttons; do not synthesize a new down/click.
    if(buttons.length)attempt(()=>target.postMessage(0x1f,0,0));
    for(const button of buttons){const type=MOUSE[button]!;attempt(()=>target.setKeyState(type.vk,false));attempt(()=>target.postMessage(type.up,0,packed(point.x,point.y)));}
    for(const key of [1,2,4,16,17,18,160,161,162,163,164,165])attempt(()=>target.setKeyState(key,false));
    if(failure)throw failure;
  }
  destroy():void {try{this.releaseAll();}finally{this.target=null;this.enabled=false;this.area=null;this.lastPoint=null;}}
}
