// SPDX-License-Identifier: GPL-3.0-or-later
/** Transport shape matching RA2 VM's VmFrame at the pinned research revision.
 * This file converts actual supplied frame pixels; it contains no city renderer or game simulation.
 */
export interface GuestFrame {
  width: number; height: number;
  pixels: Uint8Array;
  /** DirectDraw PALETTEENTRY: RGB + flags; the fourth byte is not alpha. */
  palette: Uint8Array;
  rgba?: Uint8Array;
  rgb565?: Uint16Array;
  cursor?: {
    handle: number; width: number; height: number; hotspotX: number; hotspotY: number;
    x: number; y: number; rgba: Uint8Array;
  };
}
export interface DecodedFrame {
  width: number; height: number; rgba: Uint8ClampedArray;
  cursor?: Omit<NonNullable<GuestFrame['cursor']>, 'rgba'> & { rgba: Uint8ClampedArray };
}
export interface ViewRect { x: number; y: number; width: number; height: number }
export const FRAME_LIMITS = Object.freeze({ dimension: 4096, pixels: 8_294_400, cursor: 256 });
function dimensions(width: number, height: number, limit: number = FRAME_LIMITS.dimension) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width > limit || height > limit || width * height > FRAME_LIMITS.pixels) throw new Error('native-frame-dimensions');
  return width * height;
}
function bytes(value: unknown, expected: number, label: string): asserts value is Uint8Array {
  if (!(value instanceof Uint8Array) || value.byteLength !== expected) throw new Error(`native-frame-${label}`);
}
export function decodeGuestFrame(frame: GuestFrame): DecodedFrame {
  const count = dimensions(frame.width, frame.height);
  if (frame.rgba !== undefined && frame.rgb565 !== undefined) throw new Error('native-frame-ambiguous-format');
  const rgba = new Uint8ClampedArray(count * 4);
  if (frame.rgba !== undefined) {
    bytes(frame.rgba, count * 4, 'rgba-length'); rgba.set(frame.rgba);
  } else if (frame.rgb565 !== undefined) {
    if (!(frame.rgb565 instanceof Uint16Array) || frame.rgb565.length !== count) throw new Error('native-frame-rgb565-length');
    for (let i=0;i<count;i++) {
      const value=frame.rgb565[i]!, r=value>>>11, g=(value>>>5)&63, b=value&31;
      rgba[i*4]=(r<<3)|(r>>>2); rgba[i*4+1]=(g<<2)|(g>>>4); rgba[i*4+2]=(b<<3)|(b>>>2); rgba[i*4+3]=255;
    }
  } else {
    bytes(frame.pixels, count, 'index-length'); bytes(frame.palette, 1024, 'palette-length');
    for(let i=0;i<count;i++) { const source=frame.pixels[i]!*4;rgba[i*4]=frame.palette[source]!;rgba[i*4+1]=frame.palette[source+1]!;rgba[i*4+2]=frame.palette[source+2]!;rgba[i*4+3]=255; }
  }
  const result:DecodedFrame={width:frame.width,height:frame.height,rgba};
  if(frame.cursor) {
    const cursor=frame.cursor, n=dimensions(cursor.width,cursor.height,FRAME_LIMITS.cursor);
    bytes(cursor.rgba,n*4,'cursor-length');
    for(const value of [cursor.x,cursor.y,cursor.hotspotX,cursor.hotspotY]) if(!Number.isSafeInteger(value)||value < -0x80000000||value>0x7fffffff) throw new Error('native-cursor-coordinate');
    if(!Number.isSafeInteger(cursor.handle)||cursor.handle<0||cursor.handle>0xffffffff) throw new Error('native-cursor-handle');
    if(cursor.hotspotX<0||cursor.hotspotX>=cursor.width||cursor.hotspotY<0||cursor.hotspotY>=cursor.height) throw new Error('native-cursor-hotspot');
    result.cursor={...cursor,rgba:new Uint8ClampedArray(cursor.rgba)};
  }
  return result;
}
/** Aspect preserving only. The host selects a content rectangle clear of shell controls. */
export function fitGuestFrame(width:number,height:number,view:ViewRect):ViewRect {
  dimensions(width,height);
  if(![view.x,view.y,view.width,view.height].every(Number.isFinite)||view.width<=0||view.height<=0) throw new Error('native-view-rectangle');
  const fit=Math.min(view.width/width,view.height/height),scale=fit>=1?Math.floor(fit):fit;
  const w=width*scale,h=height*scale;
  return {x:view.x+(view.width-w)/2,y:view.y+(view.height-h)/2,width:w,height:h};
}
/** Map SDK logical coordinates, not backing-store pixels, to the native Win32 client. */
export function guestPoint(x:number,y:number,view:ViewRect,clientWidth:number,clientHeight:number):{x:number;y:number}|null {
  dimensions(clientWidth,clientHeight);
  if(![x,y,view.x,view.y,view.width,view.height].every(Number.isFinite)||view.width<=0||view.height<=0) return null;
  if(x<view.x||y<view.y||x>=view.x+view.width||y>=view.y+view.height)return null;
  return {x:Math.min(clientWidth-1,Math.floor((x-view.x)*clientWidth/view.width)),y:Math.min(clientHeight-1,Math.floor((y-view.y)*clientHeight/view.height))};
}
/** Exclusive frame leases are returned exactly once, including stale, failed and canceled frames. */
export class GuestFrameMailbox {
  private pending:{frame:GuestFrame;release:()=>void}|null=null;
  private closed=false;
  submit(frame:GuestFrame,release:()=>void):void {
    if(this.closed){release();return;}
    const previous=this.pending;this.pending={frame,release};previous?.release();
  }
  consume():DecodedFrame|null {
    const item=this.pending;this.pending=null;if(!item)return null;
    try{return decodeGuestFrame(item.frame);}finally{item.release();}
  }
  discard(){const item=this.pending;this.pending=null;item?.release();}
  destroy(){this.closed=true;this.discard();}
}
