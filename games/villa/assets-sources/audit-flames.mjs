/** Compare independent fixed-camera clocks and films. A game's rAF intervals
 * cannot be inferred from a recorded film with deliberate frame readbacks. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {cameras,light} from './atelier-cameras.mjs';

const [oldLabel,newLabel]=process.argv.slice(2);
const pct=(sorted,q)=>sorted[Math.ceil(q*sorted.length)-1];
const round=n=>+n.toFixed(4);
let gpu;
async function measure(label,check){
  assert.match(label,/^[a-z0-9-]+$/);
  const at=key=>new URL('../../../.ci/atelier/fire'+key+label+'/',import.meta.url);
  const read=async key=>JSON.parse(await readFile(new URL('survey.json',at(key))));
  const time=await read('time'),film=await read('film');
  assert.deepEqual(time.entry,film.entry);
  for(const r of [time,film]){
    gpu??=r.meta.gpu;
    assert.deepEqual(r.meta.gpu,gpu);
    assert.equal(r.meta.software,false);
    assert.deepEqual(r.errors,[]);
    assert.equal(r.steady,true);
    assert.equal(r.film,r===film);
    assert.equal(r.results.length,1);
    const shot=r.results[0];
    assert.deepEqual(shot.eye,cameras['fired-lower']);
    assert.deepEqual(shot.light,light.fire);
    assert.equal(shot.samples.at(-1).index,r.frames-1);
    if(check)assert.deepEqual(r.meta.decoded.embers,{relief:'decoded',shade:'decoded'});
  }
  assert.deepEqual([time.width,time.height,time.frames],[1920,1080,1801]);
  assert.deepEqual([film.width,film.height,film.frames],[1280,720,1800]);
  assert.equal(film.results[0].intervals.length,0);
  const ticks=time.results[0].intervals.toSorted((a,b)=>a-b);
  assert.equal(ticks.length,1800);
  const path=fileURLToPath(new URL('fire.mp4',at('film')));
  const video=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path])).streams;
  assert.equal(video.length,1);
  const {width,height,nb_frames,duration,avg_frame_rate}=video[0];
  assert.deepEqual([width,height,+nb_frames,+duration,avg_frame_rate],[1280,720,900,30,'30/1']);
  // Compare the opening above the grate in spatial cells. Demean each cell
  // over all 30 s to remove static masonry, then suppress the common pulse
  // in each frame. A repeated shape will still have strong correlation.
  const n=900,cells=48*20;
  const data=execFileSync('ffmpeg',['-loglevel','error','-nostdin','-threads','2','-i',path,
    '-vf','crop=768:320:256:240,scale=48:20:flags=area','-pix_fmt','gray','-f','rawvideo','pipe:1'],{maxBuffer:n*cells+1024});
  assert.equal(data.length,n*cells);
  const means=new Float64Array(cells),diff=new Float32Array(data.length);
  for(let i=0;i<data.length;i++)means[i%cells]+=data[i]/n;
  const energy=new Float64Array(n);
  let peak=0,still=0,mean=0,squared=0;
  for(let i=0;i<n;i++){
    const k=i*cells;
    let value=0,movement=0;
    for(let j=k;j<k+cells;j++){
      value+=data[j]/cells;
      if(i)movement+=Math.abs(data[j]-data[j-cells])/cells;
    }
    if(i){
      peak=Math.max(peak,movement);
      if(movement<.05)still++;
    }
    mean+=value/n;
    squared+=value*value/n;
    for(let j=k;j<k+cells;j++)diff[j]=data[j]-means[j-k]-value;
  }
  for(let j=0;j<diff.length;j++){
    diff[j]+=mean;
    energy[Math.floor(j/cells)]+=diff[j]*diff[j];
  }
  let best=-1,period=0;
  // Keep at least half a film in common. Inspect every lag from 1 to 15 s.
  for(let lag=30;lag<=450;lag++){
    let a=0,b=0,cross=0;
    for(let i=lag;i<n;i++){a+=energy[i];b+=energy[i-lag];}
    const d=lag*cells;
    for(let j=d;j<diff.length;j++)cross+=diff[j]*diff[j-d];
    const corr=cross/Math.sqrt(a*b);
    assert(Number.isFinite(corr));
    if(corr>best){best=corr;period=lag/30;}
  }
  const sigma=Math.sqrt(energy.reduce((s,x)=>s+x,0)/diff.length);
  const record={version:time.release.version,sha256:createHash('sha256').update(await readFile(path)).digest('hex'),
    ms:[.5,.95,.99,1].map(q=>pct(ticks,q)),mean:round(mean),pulseSigma:round(Math.sqrt(squared-mean*mean)),
    shapeSigma:round(sigma),still,largestStep:round(peak),maxCorrelation:round(best),lagSeconds:round(period)};
  console.log(record);
  if(check){
    assert.equal(still,0,'Stalled frame');
    assert(sigma>2,'Room light without flame motion');
    assert(best<.85,'Repeated flame sequence');
  }
}
await measure(oldLabel,false);
await measure(newLabel,true);
