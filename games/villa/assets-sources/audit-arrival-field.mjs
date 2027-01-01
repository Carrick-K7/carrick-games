/** Recheck the Villa's first visible surfaces from the seven-frame probe.
 * Only requires the original first and settled PNGs plus proof.json. The
 * garden animals are free to move below the facade throughout the capture. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const [entry,...probes] = process.argv.slice(2);
assert.match(entry,/^[a-f0-9]{64}$/);
const hash = src => createHash('sha256').update(src).digest('hex');

async function readImage(dir,row,w,h) {
  assert.deepEqual(row.size,[w,h]);
  const png=await readFile(join(dir,row.key+'.png'));
  assert.equal(hash(png),row.hash);
  assert.equal(png.readUInt32BE(16),w);
  assert.equal(png.readUInt32BE(20),h);
  const pixels=execFileSync('ffmpeg',[
    '-v','error','-nostdin','-threads','1','-f','image2pipe','-vcodec','png','-i','pipe:0',
    '-frames:v','1','-threads','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1',
  ],{input:png,maxBuffer:3*w*h+4096});
  assert.equal(pixels.length,w*h*3);
  return pixels;
}

function measure(a,b,w,h) {
  // Identical architectural bounds to capture-arrival, but decoded
  // independently of the game's canvas and browser colour pipeline.
  const rows=Math.round(w*(w>h?270/660:273/202));
  assert(rows>0&&rows<h);
  const n=rows*w;
  const light=(p,i)=>Math.fround(.2126*p[i]+.7152*p[i+1]+.0722*p[i+2]);
  let sum=0,large=0;
  for(let i=0;i<3*n;i+=3){
    const d=Math.abs(light(a,i)-light(b,i));
    sum+=d;
    if(d>20)large++;
  }
  return {n,mae:+(sum/n).toFixed(5),over20:+(large/n).toFixed(7)};
}

const required=new Set([720,1045,1320].flatMap(m=>['2560x1440','390x844'].map(key=>key+'-'+m)));
const observed=new Set();
let session;
for(const dir of probes){
  const raw=await readFile(join(dir,'proof.json'));
  const {release,entry:seen,data:s,metrics,errors,unknown,agent,kind,software,log}=JSON.parse(raw);
  assert.equal(seen,entry);
  assert.equal(agent,'native');
  assert.equal(software,false);
  assert.equal(kind,'settle');
  assert.deepEqual([...errors,...unknown,...s.errors],[]);
  assert.deepEqual([s.dataset.id,s.dataset.version,s.dataset.running,s.dataset.instance],
    ['villa',release.version,'true','1']);
  assert.equal(s.hidden,false);
  assert.deepEqual(s.firstPaint,{opening:false,visibility:'visible'});
  assert(s.first>0&&s.first<=s.ready&&s.ready<=s.visible);
  const [w,h]=s.main;
  assert.deepEqual(s.view,[w,h,1]);
  const run=[release.digest,s.gl.renderer,s.gl.color];
  session??=run;
  assert.deepEqual(run,session);
  const key=w+'x'+h+'-'+s.customMinute;
  const images=log.filter(x=>/\.(webp|bin)$/.test(x.name));
  assert.equal(images.length,40);
  assert.equal(new Set(images.map(x=>x.name)).size,40);
  assert.equal(s.decode.length,27);
  assert(s.decode.every(x=>x.end>0&&!x.error));
  const row=name=>s.collected.find(r=>r.key===name);
  const first=row('first'), settled=row('settled');
  assert.equal(first.frame,1);
  assert(settled.at-first.at>=8000);
  for(const field of ['villaPosition','villaLook','villaRoom','villaWeather','villaAtmosphere','villaLights']){
    assert(first.pose[field]);
    assert.equal(first.pose[field],settled.pose[field],field);
  }
  assert.equal(first.pose.villaWeather,'clear');
  assert.equal(first.pose.villaRoom,'garden');
  assert.deepEqual(JSON.parse(first.pose.villaPosition),{x:-17,y:0,z:19.5});
  assert.deepEqual(JSON.parse(first.pose.villaLook),{yaw:-.74,pitch:.14});
  assert.equal(s.held.hold,'house');
  assert.deepEqual(s.held.runningAt.slice(0,2),[s.first,s.ready]);
  assert.equal(s.held.count,37);
  const locked=images.filter(x=>!x.name.startsWith('assets/ground/')).map(x=>x.name);
  // The server holds the active connections. The browser queues further
  // requests behind its per-origin socket limit. Verify all response
  // times, including those still queued when the first image was drawn.
  assert.equal(locked.length,37);
  assert(s.held.pending.length>0);
  assert.deepEqual(s.held.pending,locked.slice(0,s.held.pending.length));
  for(const name of locked){
    const arrivals=s.resources.filter(x=>x.name===name.split('/').pop());
    assert.equal(arrivals.length,1);
    assert(arrivals[0].ttfb>s.ready&&arrivals[0].end>=arrivals[0].ttfb&&arrivals[0].end<settled.at);
  }
  assert.equal(s.decode.filter(x=>x.end<=s.first&&x.kind==='bitmap').length,0);
  const a=await readImage(dir,first,w,h),b=await readImage(dir,settled,w,h);
  const result=measure(a,b,w,h);
  assert.deepEqual(result,metrics.first.entrance.outside);
  assert(result.mae<1&&result.over20<.01,key+' delayed finish '+JSON.stringify(result));
  assert(required.has(key)&&!observed.has(key),key);
  observed.add(key);
  console.log(key,s.first,result.mae,result.over20,hash(raw));
}
assert.deepEqual(observed,required);
console.log('All six delayed-house samples passed',entry,session);
