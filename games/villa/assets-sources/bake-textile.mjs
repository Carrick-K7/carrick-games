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
// Develop the lap rug and the green lumbar pillow on the fine loom.
// The coarse pattern remains the boot swatch. Resolve the picks against
// the true 640 × 256 texels instead of magnifying its 128 × 64 grid.
function brocade(x, y, pillow) {
  const warp=(x+.5)/5, pick=(y+.5)/4;
  const edgeX=Math.min(warp,128-warp), edgeY=Math.min(pick,64-pick);
  const selvedge=Math.min(edgeX-8,edgeY-2);
  const stripe=(p,c,r)=>Math.abs(p-c)<r;
  const repeat=(v,d)=>Math.abs(v%d-d*.5);
  const seed=(fleck(x,y)-.5)*11;
  const spin=((x+((x>>2)%2?y:-y))&3)===0;
  const knot=1+(seed+(spin?5:-2))/232;
  const ivory=[237,213,165],bronze=[163,111,63];
  let tint;
  if(pillow) {
    const pendant=Math.abs(edgeX-30.5)+repeat(pick+9.5,10);
    const rose=repeat(warp+3.5,14)+repeat(pick+2.5,10);
    const line=stripe(edgeX,23.5,.46)||stripe(edgeX,26.5,.45)||
      stripe(edgeX,35.5,.49)||stripe(edgeX,37,.54)||stripe(edgeY,6.5,.46);
    tint=selvedge<1.7 ? [91,111,105] :
      line || stripe(pendant,3.72,.94) ? ivory :
      pendant<2.78 ? bronze :
      edgeX>=24 && edgeX<38 ? [56,84,78] :
      edgeX>=38 && stripe(rose,4.78,.95) ? [98,134,116] : [75,111,101];
  } else {
    const branch=repeat(warp,16);
    const herringbone=(branch+pick)%8;
    tint=stripe(edgeY,9.5,.54)||stripe(edgeY,13.5,1.58)||stripe(edgeY,20.5,.51)
      ? [232,218,195] : stripe(edgeY,11.5,.52)||stripe(edgeY,17.5,.52)
      ? [172,130,79] : herringbone<3 ? [77,103,93] : [112,137,125];
  }
  return tint.map(c=>Math.max(40,Math.min(255,Math.round(c*knot))));
}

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
    if((t===6 || t===7) && x>=2560 && x<3200) {
      const c=brocade(x-2560, y%256,t===7);
      out[j]=c[0];out[j+1]=c[1];out[j+2]=c[2];
      continue;
    }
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
