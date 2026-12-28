/** Weave the originals at close-view resolution. From the repository root,
 * node games/villa/assets-sources/bake-textile.mjs --check (or --write).
 * Both plates retain the UVs of the instant scene-owned fallback. */
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {ink} from './loom-plates.mjs';

const mode=process.argv[2];
assert(['--check','--write'].includes(mode));
const root='games/villa/';
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
const {yarns,fleck}=await vite.ssrLoadModule('/games/villa/src/villaUpholsteryLoom.ts');
const {makeInteriorTextiles}=await vite.ssrLoadModule('/games/villa/src/villaUpholsteryFinish.ts');
const old=makeInteriorTextiles(), cloth=old.map.image.data, yarn=old.bumpMap.image.data;
old.map.dispose();old.bumpMap.dispose();old.dispose();
await vite.close();
const sha=b=>createHash('sha256').update(b).digest('hex');
const exec=(args,input)=>execFileSync('ffmpeg',['-v','error','-nostdin',...args],{input,maxBuffer:96*1024*1024});
const cards={};

async function pack(name,w,h,bytes) {
  const raw=['-f','rawvideo','-s',w+'x'+h,'-pix_fmt','rgb24'];
  const webp=exec([...raw,'-i','pipe:0','-frames:v','1','-c:v','libwebp','-lossless','1',
    '-compression_level','6','-f','webp','pipe:1'],bytes);
  const size=20+webp.readUInt32LE(16)+(webp.readUInt32LE(16)&1);
  assert.equal(webp.toString('ascii',8,16),'WEBPVP8L');
  if(size<webp.length) {
    assert.equal(webp.length,size+4);
    assert.equal(webp.readUInt32LE(size),size-8);
  }
  const file=webp.subarray(0,size);
  assert.equal(file.length,size);
  file.writeUInt32LE(size-8,4);
  const decoded=exec(['-f','image2pipe','-vcodec','webp','-i','pipe:0','-frames:v','1',
    '-pix_fmt','rgb24','-f','rawvideo','pipe:1'],file);
  assert(decoded.equals(bytes));
  const path='assets/atelier/loom-'+name+'.webp';
  if(mode==='--check')assert((await readFile(root+'public/'+path)).equals(file),name);
  else await writeFile(root+'public/'+path,file);
  cards[name]={path,w,h,bytes:size,sha256:sha(file),rgb:sha(bytes)};
  console.log(name,w,h,size,sha(file));
}

const tau=Math.PI*2;
function dye() {
  const w=3840,h=4096,out=Buffer.alloc(w*h*3);
  // Artwork, knots, little irregular weft offsets and low-amplitude abrash
  // are independent. No albedo highlights or painted contact shadows.
  for(let n=0;n<4;n++) {
    const ox=n%2*1920,oy=(n>>1)*1024;
    const palette=yarns[n].map(code=>[code>>16,(code>>8)&255,code&255]);
    for(let y=0;y<1024;y++) {
      const shift=.53*Math.sin(.056*y+n)+.375*Math.sin(.019*y)+.4*fleck(y,n);
      const thread=Math.round((fleck(y>>4,131+n)-.5)*8+(fleck(y,73)-.5)*6);
      for(let x=0;x<1920;x++){
        const a=(x+shift+.5)/1920, b=(y+.5)/1024;
        const pick=ink(n,a,b);
        const [r,g,blue]=palette[pick];
        const twist=(y & 1) ? x%3===0 : x%3===1;
        const slub=(fleck(x>>3,y>>1)-.5)*9, tufts=(fleck(x,y)-.5)*16;
        const variation=thread+2*Math.round((slub+tufts+(twist?3:-2))/2);
        const i=((oy+y)*w+ox+x)*3;
        out[i]=r+variation;out[i+1]=g+variation;out[i+2]=blue+variation;
      }
    }
  }
  // An individual swatch is 128 × 64 on the original loom. Keep the same
  // colours at the borders of the ticking, throw, cushion and coverlet.
  for(let y=2048;y<h;y++) for(let x=0;x<w;x++) {
    const j=(y*w+x)*3;
    const u=(x+.5)/5-.5,v=(y+.5)/4-.5;
    const col=Math.floor(u), row=Math.floor(v), a=u-col,b=v-row;
    const t=(y>>8)&7,knit=t===1?0:(x>>1)+(y>>1)&1;
    const fibre=Math.round((fleck(x%640,y%64)-.5)*11+(knit?1:-2)+1.75*Math.sin(tau*x/5));
    const fetch=(cx,cy,c)=>cloth[4*(Math.min(1023,Math.max(512,cy))*768+((cx+768)%768))+c];
    for(let c=0;c<3;c++){
      const z=(fetch(col,row,c)*(1-a)+fetch(col+1,row,c)*a)*(1-b)+
        (fetch(col,row+1,c)*(1-a)+fetch(col+1,row+1,c)*a)*b;
      out[j+c]=Math.min(255,Math.max(40,Math.round(z)+fibre));
    }
  }
  return out;
}

function pile(){
  const w=1024,h=4096,out=Buffer.alloc(w*h*3);
  for(let k=0;k<4;k++)for(let y=0;y<128;y++)for(let x=0;x<w;x++){
    const old=(u,v,c)=>yarn[4*((k*256+((v+32)%32))*256+(u+256)%256)+c];
    const u=(x+.5)/4-.5,v=(y+.5)/4-.5, i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const base=c=>(old(i,j,c)*(1-a)+old(i+1,j,c)*a)*(1-b)+(old(i,j+1,c)*(1-a)+old(i+1,j+1,c)*a)*b;
    const sx=Math.cos(tau*(x+.5)/4),sy=Math.cos(tau*(y+.5)/4);
    const spun=(((x>>2)+(y>>2))&1?sx:sy),grain=fleck(x,y)-.5;
    const relief=k===3 ? 122+spun*30+grain*75+17*(fleck(x>>2,y)-.5)
      : k===0?120+.42*(base(0)-125)+spun*18+23*grain
      : base(0)+grain*(k===1?19:9);
    const rough=base(1)+(k===1?12:6)*grain;
    const color=[Math.round(relief),Math.min(255,Math.round(rough)),0];
    for(let r=0;r<8;r++)out.set(color,3*((k*1024+r*128+y)*w+x));
  }
  return out;
}

await pack('dye',3840,4096,dye());
await pack('pile',1024,4096,pile());
const index='// Generated by assets-sources/bake-textile.mjs. Keep the UV charts of the four original rugs.\n'+
 'export const VILLA_LOOM_CARDS = '+JSON.stringify(cards,null,2)+' as const;\n';
const target=root+'src/villaLoomCards.ts';
if(mode==='--write')await writeFile(target,index);
else assert.equal(await readFile(target,'utf8'),index);
