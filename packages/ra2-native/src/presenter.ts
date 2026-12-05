// SPDX-License-Identifier: GPL-3.0-or-later
import { fitGuestFrame, type DecodedFrame, type ViewRect } from './frame.js';
type PixelPlane = Pick<DecodedFrame,'width'|'height'|'rgba'>;
function fixedBuffer(bytes: Uint8ClampedArray): bytes is Uint8ClampedArray<ArrayBuffer> {
  const buffer=bytes.buffer;
  return buffer instanceof ArrayBuffer && !(buffer as ArrayBuffer & {resizable?:boolean}).resizable;
}
function blit(canvas:HTMLCanvasElement,{width,height,rgba}:PixelPlane):void {
  // Assigning even the SAME width/height clears the backing store and resets the 2D context.
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  // decodeGuestFrame already made an owned host copy before releasing the native frame lease. putImageData
  // consumes it synchronously. Keep a fixed ArrayBuffer fallback for shared, resizable or cross-realm input.
  const pixels=fixedBuffer(rgba)?rgba:new Uint8ClampedArray(rgba);
  canvas.getContext('2d')!.putImageData(new ImageData(pixels,width,height),0,0);
}
/** Blit guest-produced pixels into the existing shared 2D canvas. No simulation or redrawn UI. */
export class GuestFramePresenter {
  private surface:HTMLCanvasElement|null=null;
  private pointer:HTMLCanvasElement|null=null;
  private frame:DecodedFrame|null=null;
  accept(frame:DecodedFrame):void {
    this.surface??=document.createElement('canvas');
    blit(this.surface,frame);
    if(frame.cursor){
      this.pointer??=document.createElement('canvas');blit(this.pointer,frame.cursor);
    }
    this.frame=frame;
  }
  draw(ctx:CanvasRenderingContext2D,content:ViewRect):ViewRect|null {
    if(!this.frame||!this.surface)return null;
    const frame=this.frame,rect=fitGuestFrame(frame.width,frame.height,content),scale=rect.width/frame.width;
    ctx.save();ctx.beginPath();ctx.rect(rect.x,rect.y,rect.width,rect.height);ctx.clip();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(this.surface,rect.x,rect.y,rect.width,rect.height);
    if(frame.cursor&&this.pointer){const cursor=frame.cursor;ctx.drawImage(this.pointer,rect.x+(cursor.x-cursor.hotspotX)*scale,rect.y+(cursor.y-cursor.hotspotY)*scale,cursor.width*scale,cursor.height*scale);}
    ctx.restore();return rect;
  }
  destroy(){this.frame=null;this.surface=null;this.pointer=null;}
}
