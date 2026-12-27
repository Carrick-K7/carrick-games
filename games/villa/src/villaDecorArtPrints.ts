import * as THREE from 'three';
import type { DecorArtId } from './villaDecorArt.js';
import { petPortrait } from './villaDecorArtPortrait.js';
import { grove, hills, lake, moon, pavilion } from './villaDecorArtViews.js';

export type PrintId = Exclude<DecorArtId, 'quince'|'cosmos'|'fern'|'jade'|'heron'|'loop'>;
type Paint = string | CanvasGradient;

/** Original two-dimensional drawings. All coordinates are in the local
 * plate, with no dependency on fonts, external images or player files. */
export class Ink {
  private seed = 1693;
  constructor(readonly c: CanvasRenderingContext2D) {}
  random() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223)>>>0;
    return this.seed/4294967296;
  }
  wash(paint: Paint, path: string) {
    this.c.fillStyle=paint; this.c.fill(new Path2D(path));
  }
  line(paint: Paint, width: number, path: string) {
    this.c.strokeStyle=paint; this.c.lineWidth=width; this.c.stroke(new Path2D(path));
  }
  box(paint: Paint, x: number, y: number, width: number, height: number) {
    this.c.fillStyle=paint; this.c.fillRect(x,y,width,height);
  }
  spot(paint: Paint, x: number, y: number, rx: number, ry=rx, angle=0) {
    this.c.fillStyle=paint; this.c.beginPath(); this.c.ellipse(x,y,rx,ry,angle,0,2*Math.PI); this.c.fill();
  }
  fade(top: number, bottom: number, ...inks: string[]) {
    const mix = this.c.createLinearGradient(0,top,0,bottom);
    inks.forEach((ink,j)=>mix.addColorStop(j/(inks.length-1),ink));
    return mix;
  }
  local(x: number, y: number, sx: number, sy: number, draw: ()=>void) {
    this.c.save(); this.c.translate(x,y); this.c.scale(sx,sy); draw(); this.c.restore();
  }
}

const plates: Record<PrintId,[number,number,(ink: Ink)=>void]> = {
  'portrait-cat': [200,268,ink => petPortrait(ink,true)],
  'portrait-dog': [200,268,ink => petPortrait(ink,false)],
  'estate': [420,282,pavilion],
  'print-lake': [700,400,lake],
  'print-grove': [400,614,grove],
  'print-hills': [820,320,hills],
  'print-moon': [500,500,moon],
};

export function createDecorPrint(id: PrintId, aspect: number) {
  if (typeof document==='undefined' || typeof Path2D==='undefined') return;
  const canvas = document.createElement('canvas');
  const [w,h,draw] = plates[id], longest = id.startsWith('print-') ? 768 : 320;
  const width = Math.round(longest*Math.min(aspect,1)), height = Math.round(longest*Math.min(1/aspect,1));
  canvas.width=width+32; canvas.height=height;
  const c = canvas.getContext('2d');
  if (!c) return;
  const ink = new Ink(c);
  // A white strip is reserved for the mitres, easel and mat in this draw.
  ink.box('#ffffff',0,0,width+32,height);
  c.save(); c.beginPath(); c.rect(0,0,width,height); c.clip();
  c.scale(width/w,height/h); c.lineCap='round'; c.lineJoin='round';
  draw(ink);
  if (id.startsWith('print-')) {
    ink.local(w-38,h-43,1,1,()=>{
      ink.box('#a7412d',0,0,17,23);
      ink.line('#f3ba88',1.4,'M4 4H13V8H4V18H7V12H13V18H10M8 1V5');
    });
    for(let j=0;j<1250;j++) ink.box(j%2?'#efe2c624':'#312a241a',ink.random()*w,ink.random()*h,1+ink.random()*3,.71);
  }
  c.restore();
  const map = new THREE.CanvasTexture(canvas);
  map.name='decor/impression/'+id; map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4; map.minFilter=THREE.LinearMipmapLinearFilter;
  return map;
}
