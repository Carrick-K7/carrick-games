/** Derive the first visible light field from the actual four Villa bakes.
 * Run on Linux from the repository root. No camera or framebuffer is stored.
 * The color and data channels of the limestone follow different transfer curves. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {VILLA_RADIANCE_MAPS} from '../src/villaRadianceData.ts';
import {VILLA_QUARRY} from '../src/villaQuarry.ts';
import {VILLA_FACADE_SITES, VILLA_RADIANCE_SITES} from '../src/villaRadianceSites.ts';

const digest = data => createHash('sha256').update(data).digest('hex');
const ff = (args,input) => execFileSync('ffmpeg',
  ['-v','error','-nostdin','-threads','1',...args],
  {input,maxBuffer:48*1024*1024});
const decode = webp => ff(['-f','image2pipe','-vcodec','webp','-i','pipe:0',
  '-frames:v','1','-threads','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],webp);
async function readPlate(record) {
  const webp = await readFile(new URL('../public/'+record.path,import.meta.url));
  assert.equal(digest(webp),record.sha256,record.path);
  const data = decode(webp);
  assert.equal(digest(data),record.rgb,record.path);
  return data;
}

function encode(pixels,w,h) {
  const webp = ff(['-f','rawvideo','-pix_fmt','rgb24','-s',w+'x'+h,'-i','pipe:0',
    '-frames:v','1','-threads','1','-c:v','libwebp','-lossless','1','-compression_level','6',
    '-f','webp','pipe:1'],pixels);
  assert.equal(webp.toString('ascii',8,16),'WEBPVP8L');
  const n = webp.readUInt32LE(16), total = 20+n+(n&1);
  if (webp.length !== total) {
    assert.equal(webp.length,total+4);
    assert.equal(webp.readUInt32LE(total),total-8);
  }
  webp.writeUInt32LE(total-8,4);
  const file = webp.subarray(0,total);
  assert(decode(file).equals(pixels));
  return file;
}

const srgb = Array.from({length:256},(_,i)=>{
  const x = i/255;
  return x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4;
});
const transfer = v => Math.round(255*(v<=.0031308 ? v*12.92 : 1.055*v**(1/2.4)-.055));
const stride = 1024, sheetHeight = 456, stoneY = 4*sheetHeight;

// Average the light field in its encoded space, exactly where the original
// shader interpolates it before decoding energy. The edge of each reflective
// band lies on a 4-pixel boundary. Each 2-pixel border becomes half a texel.
// No filter crosses a room, a roughness band, a channel or a lighting phase.
function reduce(src,w,h,step,linearize,dst,left,top) {
  assert.equal(src.length,3*w*h);
  assert(!(w%step||h%step));
  assert(left+w/step<=stride && top+h/step<=dst.length/3/stride);
  for (let y=0; y<h; y+=step) for (let x=0; x<w; x+=step) {
    const offset=3*((top+y/step)*stride+left+x/step);
    for (let c=0; c<3; c++) {
      let sum=0;
      for (let v=0;v<step;v++) {
        const row=3*((y+v)*w+x)+c;
        for (let u=0;u<step;u++) {
          const sample=src[row+u*3];
          sum+=linearize ? srgb[sample] : sample;
        }
      }
      const mean=sum/(step*step);
      dst[offset+c]=linearize ? transfer(mean) : Math.round(mean);
    }
  }
}

// Support squares in quarter-resolution pixels, including the two rows of
// padding on the final lobe. Never average across tiles or roughness values.
const boxes=[[0,0,113],[113,0,57],[113,57,29],[113,86,15],[113,101,8],[113,109,5]];
function filterSquare(rgb,left,top,n,step) {
  if(step===1)return;
  for(let y0=0;y0<n;y0+=step)for(let x0=0;x0<n;x0+=step){
    const w=Math.min(step,n-x0),h=Math.min(step,n-y0);
    const base=3*((top+y0)*stride+left+x0);
    for(let c=0;c<3;c++){
      let sum=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)sum+=rgb[base+3*(y*stride+x)+c];
      const value=Math.round(sum/(w*h));
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)rgb[base+3*(y*stride+x)+c]=value;
    }
  }
}

// Preserve the clear garden reflections on the two south elevations, the
// normal map, and the entire veining of the stone. Use progressively wider
// samples for interior reflections. Repeated pixels compress losslessly
// and share the final shader's projection, filtering and layer indexes.
function prepareLight(rgb) {
  assert.equal(VILLA_RADIANCE_SITES.length,24);
  assert.equal(VILLA_FACADE_SITES.length,24);
  for(let layer=0;layer<96;layer++){
    const garden=layer>=72, eye=layer%24;
    const left=layer%6*170,top=Math.floor(layer/6)*114;
    const room=VILLA_RADIANCE_SITES[eye][0];
    const open=['living','gallery-0','east-lounge','master'].includes(room);
    const step=garden ? (VILLA_FACADE_SITES[eye][0]==='south' ? 1 : 2) : (open ? 3 : 4);
    for(const [band,[x,y,n]] of boxes.entries()){
      // The garden shader only reads the first, clear band.
      if(garden&&band){
        for(let j=0;j<n;j++){
          const base=3*((top+y+j)*stride+left+x);
          rgb.fill(0,base,base+3*n);
        }
      }else filterSquare(rgb,left+x,top+y,n,Math.min(step,Math.floor(n/3)));
    }
  }
}

export async function packOpening(mode) {
  assert(['--study','--write','--check'].includes(mode));
  const pixels = Buffer.alloc(stride*(stoneY+128)*3);
  for(const [i,key] of ['day','night','lit','garden'].entries()){
    const raw=await readPlate(VILLA_RADIANCE_MAPS[key]);
    reduce(raw,4080,1824,4,false,pixels,0,sheetHeight*i);
  }
  for(const [i,key] of ['grain','relief'].entries()){
    const plate=VILLA_QUARRY[key];
    reduce(await readPlate(plate),plate.w,plate.h,16,i===0,pixels,i*256,stoneY);
  }
  prepareLight(pixels);
  const file=encode(pixels,stride,stoneY+128);
  const target=new URL('../src/villaAperture.webp',import.meta.url);
  const record=new URL('./opening-light.json',import.meta.url);
  const meta=JSON.stringify({
    width:stride,height:stoneY+128,bytes:file.length,sha256:digest(file),rgb:digest(pixels),
    sources:Object.values({...VILLA_RADIANCE_MAPS,...VILLA_QUARRY}).map(({path,sha256})=>({path,sha256})),
  },null,2)+'\n';
  if(mode==='--write'){
    await writeFile(target,file);
    await writeFile(record,meta);
  }
  if(mode==='--check'){
    assert((await readFile(target)).equals(file),'Refresh Villa opening light and stone after the final bake');
    assert.equal(await readFile(record,'utf8'),meta);
  }
  console.log(JSON.stringify({width:stride,height:stoneY+128,bytes:file.length,sha256:digest(file),rgb:digest(pixels)}));
}

if(process.argv[1]===fileURLToPath(import.meta.url))await packOpening(process.argv[2]);
