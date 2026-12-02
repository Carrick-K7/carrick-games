// Offline analysis for silver-summit-study.mjs. Original lossless frames only, no image processing on the art.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const sha=b=>createHash('sha256').update(b).digest('hex'),round=v=>+v.toFixed(4);
const load=async(p)=>JSON.parse(await readFile(p,'utf8'));
const json=(p,o)=>writeFile(p,JSON.stringify(o,null,2)+'\n');
const method={source:'Original UI-free primary world, natural perspective (on foot 64°, mounted 68°). 960×600 inspection raster at the same eye/scene/clock as the also-saved native 528×330. No exposure, material, texture or camera changes to the photos.',
  mask:'After each original photo: two identical depth-tested range-only tag passes, no simulation step. Only final fragment RGB on alpine-divide geometry changes. 8-bit G difference >0 = any visible range including low grass; R difference >=192 (out of 255) = high-contribution fragments at world elevation >=60m. Foreground and transparent objects stay. The exported mask encodes all range in green, eligible summit subset additionally in red. Black = no range.',
  color:'8-bit displayed sRGB. Y′=.2126R+.7152G+.0722B. Bright gray/blue snow-like is a color proxy, not physical snow coverage: Y′>=150, R<=G+7, R<=B+8, B>=G−6. Split into gray/white (B−R<12) and ice-blue (B−R>=12). Amber: Y′>=100, R−G>=10, G−B>=6, R−B>=22. Bright Y′>=170; shade Y′<100. All percentages are of eligible summit pixels, NOT the frame.',
  relief:'P10/P50/P90 Y′ and P90−P10 (0–255), standard deviation, plus mean horizontal/vertical |ΔY′| over 4px interior pairs. Snow-interior excludes pairs crossing a non-bright-snow pixel; undefined for insufficient samples. These indicators do not substitute for looking at actual edges and snow on the images. No formal CI thresholds.',
  controls:'Actual RGB differences outside the union of BOTH full mountain masks. No convenient control patch or post-selected crop. Candidate near-black (max RGB<=2) and near-white clipping (min RGB>=250) are counted separately within the common high mountain mask.'};
function rgb(b,w,h){const out=execFileSync('ffmpeg',['-nostdin','-v','error','-threads','1','-i','pipe:0','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-threads','1','pipe:1'],{input:b,maxBuffer:8<<20});assert.equal(out.length,w*h*3);return out;}
async function frame(dir,row){
  const [w,h]=row.size,files={};for(const [name,hash] of Object.entries(row.files)){const b=await readFile(path.join(dir,name));assert.equal(sha(b),hash,'Changed original '+name);files[name]=b;}
  return {w,h,image:rgb(files[row.id+'.png'],w,h),mask:rgb(files[row.id+'-mask.png'],w,h),photo:files[row.id+'.png']};
}
const yAt=(d,k)=>.2126*d[k]+.7152*d[k+1]+.0722*d[k+2];
function describe({image:d,mask:m,w,h},other){
  let n=0,gray=0,blue=0,amber=0,light=0,dark=0,black=0,clip=0,sum=0,sq=0,grad=0,edges=0;
  const luminances=[],snowY=[],valid=k=>m[k]&&(!other||other[k]),snowAt=k=>yAt(d,k)>=150&&d[k]<=d[k+1]+7&&d[k]<=d[k+2]+8&&d[k+2]>=d[k+1]-6;let snowEdges=0,snowGrad=0;
  for(let k=0;k<d.length;k+=3){if(!valid(k))continue;
    const [r,g,b]=[d[k],d[k+1],d[k+2]],y=yAt(d,k);n++;sum+=y;sq+=y*y;luminances.push(y);
    const snow=snowAt(k);if(snow){snowY.push(y);if(b-r>=12)blue++;else gray++;}
    amber+=Number(y>=100&&r-g>=10&&g-b>=6&&r-b>=22);light+=Number(y>=170);dark+=Number(y<100);black+=Number(Math.max(r,g,b)<=2);clip+=Number(Math.min(r,g,b)>=250);
    const p=k/3;for(const dx of [1,w]){if(dx===1?p%w+4>=w:Math.floor(p/w)+4>=h)continue;
      if([1,2,3,4].every(i=>valid(k+3*dx*i))){const dY=Math.abs(y-yAt(d,k+12*dx));grad+=dY;edges++;
        if(snow&&[1,2,3,4].every(i=>snowAt(k+3*dx*i))){snowGrad+=dY;snowEdges++;}}}
  }
  assert(n>0&&edges>0);luminances.sort((a,b)=>a-b);snowY.sort((a,b)=>a-b);const q=f=>luminances[Math.floor((n-1)*f)],pct=x=>round(100*x/n);
  const snowInterior={neighborPairs:snowEdges,mean4pxDelta:snowEdges?round(snowGrad/snowEdges):null,p90minus10:snowY.length>1?round(snowY[Math.floor((snowY.length-1)*.9)]-snowY[Math.floor((snowY.length-1)*.1)]):null};
  return {pixels:n,grayPixels:gray,bluePixels:blue,amberPixels:amber,brightPixels:light,shadePixels:dark,snowLikePct:pct(gray+blue),grayPct:pct(gray),bluePct:pct(blue),amberPct:pct(amber),brightPct:pct(light),shadePct:pct(dark),p10:round(q(.1)),median:round(q(.5)),p90:round(q(.9)),p90minus10:round(q(.9)-q(.1)),mean:round(sum/n),sd:round(Math.sqrt(Math.max(0,sq/n-(sum/n)**2))),mean4pxDelta:round(grad/edges),neighborPairs:edges,snowInterior,blackPixels:black,clippedWhitePixels:clip};
}
function controls(a,b){
  let outside=0,changed=0,sad=0,max=0,strong=0,highMismatch=0,anyMismatch=0,both=0,either=0;
  for(let k=0;k<a.image.length;k+=3){const ar=!!a.mask[k],br=!!b.mask[k],ag=!!a.mask[k+1],bg=!!b.mask[k+1];highMismatch+=ar!==br;anyMismatch+=ag!==bg;both+=ar&&br;either+=ar||br;
    if(ag||bg)continue;outside++;const rr=Math.abs(a.image[k]-b.image[k]),gg=Math.abs(a.image[k+1]-b.image[k+1]),bb=Math.abs(a.image[k+2]-b.image[k+2]),v=Math.max(rr,gg,bb);
    sad+=rr+gg+bb;max=Math.max(max,v);changed+=v>0;strong+=v>3;
  }assert(outside>0&&either>0);return {outsidePixels:outside,changedPixels:changed,changedPct:round(100*changed/outside),over3RgbPixels:strong,meanAbsRgb:round(sad/(3*outside)),maxRgbChannelDelta:max,wholeRangeMaskDisagreements:anyMismatch,highMaskDisagreements:highMismatch,jointHighPixels:both,highMaskIoU:round(both/either)};
}
const rowPrint=(id,a)=>console.log(id,'silver/amber %',a.snowLikePct,a.amberPct,'Y10–90',a.p10,a.p90,'σ',a.sd,'local Δ',a.mean4pxDelta);
export async function measure(dir){
  const receipt=await load(path.join(dir,'study.json')),rows={};for(const r of receipt.shots){const m=describe(await frame(dir,r));assert.equal(m.pixels,r.summitCount);rows[r.id]=m;rowPrint(r.id,m);}
  const out={identity:receipt.identity,method,rows};await json(path.join(dir,'mountain-pixels.json'),out);return out;
}

// CPU-only 2D typesetting: originals or the SAME rectangular crop on both sides. No auto contrast,
// sharpening, retouch, substitute landscape, or drawing on the photographs. Chinese system font needed.
async function sheet({detail,identity,panels,summary,kind}){
  const W=1360,M=36,P=632,G=24,H0=158,R=detail?244:449,H=H0+R*panels.length+88;
  const c=document.createElement('canvas');c.width=W;c.height=H;const ctx=c.getContext('2d');
  const ink='#1c332f',faded='#4b635e',rule='#bdccc4',green='#246454',page='#f4f6f2';ctx.fillStyle=page;ctx.fillRect(0,0,W,H);
  const text=(str,x,y,size,color=ink,bold=false,align='left')=>{ctx.save();ctx.fillStyle=color;ctx.textAlign=align;ctx.font=`${bold?'bold ':''}${size}px "WenQuanYi Zen Hei", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;ctx.fillText(str,x,y);ctx.restore();};
  const line=(y)=>{ctx.fillStyle=rule;ctx.fillRect(M,y,W-2*M,1);};
  const load=async data=>{const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();return img;};
  text(`WARM VILLA    /    雪峰观察    /    ${detail?'02   FACETS':'01   VIEWS'}`,M,30,15,green,true);
  text(detail?'四种光线下的山脊':'北望雪峰',M,80,42,ink,true);
  text(detail?'天台同一局部等比裁切：横向 152–783，纵向 150–339。无锐化、滤镜或调色。':'完整视野对照。天台与北岸为站立人眼；空中画面来自正常登机后自动驾驶的观景航段。',M,109,17,faded);
  const label=(j,id)=>{const x=M+j*(P+G);text((j?(kind==='public'?'更新后  /  ':'更新后（候选）  /  '):'更新前  /  ')+id.version,x,141,21,ink,true);text(`${id.revision.slice(0,10)}   ·   entry ${id.entrySha256.slice(0,12)}`,x+P,140,15,faded,false,'right');};
  identity.forEach((id,j)=>label(j,id));line(151);
  for(const [i,p] of panels.entries()){
    const y=H0+i*R,ih=detail?190:395;text(`${String(i+1).padStart(2,'0')}   ${p.label}`,M,y+26,20,ink,true);text(p.metric,W-M,y+25,16,faded,false,'right');
    for(let j=0;j<2;j++){const img=await load(p.images[j]),x=M+j*(P+G);if(detail)ctx.drawImage(img,152,150,P,ih,x,y+37,P,ih);else ctx.drawImage(img,x,y+37,P,ih);}
    line(y+R-3);
  }
  const end=H0+R*panels.length;text(detail?'明暗：报告山脸亮度 Y′ 的 10–90 分位（0–255），不把低地或天空算作山的阴影。':'灰蓝：亮灰白 / 冰蓝像素；琥珀：红黄优势像素。统计只采海拔 ≥60 米、贡献度高的可见山体。',M,end+24,17,ink);
  text(summary,M,end+53,16,faded);return c.toDataURL('image/png').split(',')[1];
}

export async function compare(root,kind){
  assert(['candidate','public'].includes(kind),'Choose candidate or public');
  const [old,current]=await Promise.all(['before',kind].map(k=>load(path.join(root,k+'.json'))));
  const dirs=[old,current].map(v=>{assert(v.directory===path.basename(v.directory));return path.join(root,v.directory);});
  const [a,b]=await Promise.all(dirs.map(d=>load(path.join(d,'study.json'))));
  assert.deepEqual(a.identity,old.identity);assert.deepEqual(b.identity,current.identity);assert.notEqual(a.identity.entrySha256,b.identity.entrySha256);
  assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);for(const k of ['gpu','chromium','viewport','decoded'])assert.deepEqual(a[k],b[k],k);
  assert.equal(a.shots.length,12);assert.deepEqual(a.shots.map(r=>r.id),b.shots.map(r=>r.id));
  const rows={},images=new Map();let outside=0,changed=0,maskDisagreements=0,nearBlack=0,clippedWhite=0;
  for(const [i,l] of a.shots.entries()){
    const r=b.shots[i],id=l.id;for(const k of ['name','pose','camera','matrix','eye','fov','aspect','near','far','standingStation','fitsStanding','occupancy','flight','time','climate','fog','exposure','liveShadows','nativeSize','size'])assert.deepEqual(l[k],r[k],id+' '+k);
    const [f,g]=await Promise.all([frame(dirs[0],l),frame(dirs[1],r)]),s=describe(f,g.mask),t=describe(g,f.mask),control=controls(f,g);
    assert.equal(s.pixels,t.pixels);assert.equal(s.pixels,control.jointHighPixels);assert(Number.isFinite(t.sd)&&t.p90>t.p10&&t.mean4pxDelta>0,'Flat/nonfinite summit: '+id);
    assert(s.pixels<=l.summitCount&&t.pixels<=r.summitCount);rows[id]={before:s,after:t,control};outside+=control.outsidePixels;changed+=control.changedPixels;maskDisagreements+=control.wholeRangeMaskDisagreements;nearBlack+=t.blackPixels;clippedWhite+=t.clippedWhitePixels;
    images.set(id,[f.photo.toString('base64'),g.photo.toString('base64')]);rowPrint(id,t);
  }
  const assets=[...new Set([...Object.keys(a.assets),...Object.keys(b.assets)])].filter(id=>id!=='entry.js');
  const identity=[a.identity,b.identity],aggregate={outsidePixels:outside,outsideChangedPixels:changed,outsideChangedPct:round(100*changed/outside),wholeRangeMaskDisagreements:maskDisagreements,candidateNearBlackPixels:nearBlack,candidateClippedWhitePixels:clippedWhite,loadedNonEntryAssets:assets.length,changedLoadedNonEntryAssets:assets.filter(id=>a.assets[id]!==b.assets[id])};
  const ranges=l=>l.shots[0].range,geometric={countsBefore:ranges(a),countsAfter:ranges(b),countsMatch:JSON.stringify(ranges(a))===JSON.stringify(ranges(b)),before:a.topology??null,after:b.topology??null};
  if(!geometric.before){const aux=await load(path.join(dirs[0],'topology.json'));assert.deepEqual(aux.identity,a.identity);assert.equal(aux.frames,0);geometric.before=aux.topology;}
  assert(geometric.before?.length&&geometric.after?.length,'Missing scene-buffer digest');
  geometric.actualBufferHashesMatch=JSON.stringify(geometric.before)===JSON.stringify(geometric.after);
  const views=[['alpenglow-roof-evening-clear','天台步行视角   ·   晴暮'],['alpenglow-north-bank-day-clear','溪流北岸   ·   晴日'],['willow-scenic-pass-evening-clear','自动驾驶观景航段   ·   晴暮']];
  const details=[['day-clear','白天   ·   晴'],['evening-clear','傍晚   ·   晴'],['night-clear','夜间   ·   晴'],['evening-rain','傍晚   ·   雨']].map(([id,v])=>['alpenglow-roof-'+id,v]);
  const output={};const browser=await chromium.launch({args:['--disable-gpu']});try{const page=await browser.newPage();
    for(const [detail,items] of [[false,views],[true,details]]){
      const panels=items.map(([id,label])=>{const l=rows[id].before,r=rows[id].after;
        const metric=detail?`Y′ P10–90： ${l.p10.toFixed(0)}–${l.p90.toFixed(0)}  →  ${r.p10.toFixed(0)}–${r.p90.toFixed(0)}`:`亮灰蓝 ${l.snowLikePct.toFixed(1)}%  →  ${r.snowLikePct.toFixed(1)}%     ·     琥珀 ${l.amberPct.toFixed(1)}%  →  ${r.amberPct.toFixed(1)}%`;
        return {label,metric,images:images.get(id)};});
      const fmt=n=>n.toLocaleString('en-US');const summary=`12 组同镜位、同时钟。两个版本全山体掩膜之外，${fmt(outside)} 个对照像素中 ${fmt(changed)} 个 RGB 有变化。`;
      const png=Buffer.from(await page.evaluate(sheet,{detail,identity,panels,summary,kind}),'base64'),name=`${kind}-${detail?'detail':'views'}.png`;
      await writeFile(path.join(dirs[1],name),png);await writeFile(path.join(root,name),png);output[name]={sha256:sha(png),sources:items.map(([id])=>id),crop:detail?[152,150,632,190]:[0,0,960,600]};
    }
  }finally{await browser.close();}
  const result={identity,receiptDirectories:[old.directory,current.directory],chromium:b.chromium,gpu:b.gpu,method,aggregate,topology:geometric,rows,output};await json(path.join(dirs[1],'comparison.json'),result);await json(path.join(root,kind+'-comparison.json'),result);
  console.log(JSON.stringify(aggregate),output);return result;
}
