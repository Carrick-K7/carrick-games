// SPDX-License-Identifier: GPL-3.0-or-later
// Real browser canvas and the actual presenter. Pixel fixtures are synthetic; no guest, original artwork or HTTP.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from '@playwright/test';
import { build } from 'vite';
import { fileURLToPath } from 'node:url';

describe('native presenter copies pixels to the screen without resetting an unchanged framebuffer',()=>{
  let browser: Browser|undefined, code: string;
  beforeAll(async()=>{
    const result=await build({configFile:false,envFile:false,publicDir:false,logLevel:'error',build:{write:false,copyPublicDir:false,
      lib:{entry:fileURLToPath(new URL('../src/presenter.ts',import.meta.url)),name:'TestNativePresenter',formats:['iife']},target:'es2020'}});
    const bundle=Array.isArray(result)?result[0]:result;
    if(!bundle||!('output' in bundle))throw Error('Missing real presenter bundle');
    const script=bundle.output.find(x=>x.type==='chunk'); if(script?.type!=='chunk')throw Error('Missing compiled presenter');code=script.code;
    browser=await chromium.launch({headless:true});
  });
  afterAll(async()=>{await browser?.close();});
  it('does no same-size backing-store resets or full copies of owned pixels, while still uploading animated cursor contents',async()=>{
    const page=await browser!.newPage();try{
      await page.addScriptTag({content:code});const result=await page.evaluate(()=>{
        const screen=document.createElement('canvas');screen.width=3;screen.height=2;const context=screen.getContext('2d')!;
        const presenter=new (window as any).TestNativePresenter.GuestFramePresenter();
        const dims:string[]=[],buffers:boolean[]=[],allowed=new Set<ArrayBufferLike>();
        for(const name of ['width','height'] as const){const proto=HTMLCanvasElement.prototype,desc=Object.getOwnPropertyDescriptor(proto,name)!;
          Object.defineProperty(proto,name,{...desc,set(this:HTMLCanvasElement,value:number){if(this!==screen)dims.push(name);return desc.set!.call(this,value);}});}
        const original=CanvasRenderingContext2D.prototype.putImageData;
        CanvasRenderingContext2D.prototype.putImageData=function(this:CanvasRenderingContext2D,...a:Parameters<typeof original>){
          if(this.canvas!==screen)buffers.push(allowed.has(a[0].data.buffer));return Reflect.apply(original,this,a);
        } as typeof original;
        const fresh=(v:number[])=>{const a=new Uint8ClampedArray(v.length+8);const slice=a.subarray(4,-4);slice.set(v);allowed.add(slice.buffer);return slice;};
        const red=[255,0,0,255],blue=[0,0,255,255],green=[0,255,0,255],empty=[0,0,0,0];
        const first=fresh([...red,...red,...red,...red]),cursor=fresh(blue);
        const geometry={width:1,height:1,x:1,y:1,hotspotX:0,hotspotY:0,handle:7};
        const draw=(w:number)=>{context.clearRect(0,0,3,2);const rect=presenter.draw(context,{x:0,y:0,width:w,height:2});const data=Array.from(context.getImageData(0,0,w,2).data);return {rect,data};};
        presenter.accept({width:2,height:2,rgba:first,cursor:{...geometry,rgba:cursor}});first.fill(0);cursor.fill(0);const a=draw(2);
        dims.length=0;const next=fresh([...blue,...green,...empty,...red]);const animated=fresh(green);
        presenter.accept({width:2,height:2,rgba:next,cursor:{...geometry,x:0,y:0,rgba:animated}});const b=draw(2),sameDims=dims.splice(0);
        presenter.accept({width:3,height:2,rgba:fresh([...red,...green,...blue,...blue,...empty,...red])});const c=draw(3),resize=dims.splice(0);
        const iframe=document.createElement('iframe');document.body.append(iframe);const foreign=new (iframe.contentWindow as any).Uint8ClampedArray(red);allowed.add(foreign.buffer);
        presenter.accept({width:1,height:1,rgba:foreign});iframe.remove();context.clearRect(0,0,3,2);presenter.draw(context,{x:0,y:0,width:1,height:1});const fromForeign=Array.from(context.getImageData(0,0,1,1).data);
        const growable=new (ArrayBuffer as any)(4,{maxByteLength:8});if(growable.resizable){const a=new Uint8ClampedArray(growable,0,4);a.set(blue);allowed.add(growable);presenter.accept({width:1,height:1,rgba:a});}
        presenter.destroy();const stopped=presenter.draw(context,{x:0,y:0,width:2,height:2});return {sameDims,resize,buffers,a,b,c,fromForeign,growableTested:!!growable.resizable,stopped};
      });
      const red=[255,0,0,255],blue=[0,0,255,255],green=[0,255,0,255],empty=[0,0,0,0];
      expect(result.a.data).toEqual([...red,...red,...red,...blue]);expect(result.b.data).toEqual([...green,...green,...empty,...red]);
      expect(result.c.data).toEqual([...red,...green,...blue,...blue,...empty,...red]);expect(result.stopped).toBeNull();
      expect(result.c.rect).toEqual({x:0,y:0,width:3,height:2});expect(result.sameDims).toEqual([]);expect(result.resize).toEqual(['width']);
      expect(result.fromForeign).toEqual(red);expect(result.buffers).toEqual([true,true,true,true,true,false,...(result.growableTested?[false]:[])]);
    }finally{await page.close();}
  });
});
