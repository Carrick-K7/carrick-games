/** Registered camera samples. Always read the original 1080p pixels,
 * never the preview page, a phone-scale fit or a re-encoded PNG. */
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {ceilingViews} from './ceiling-views.mjs';
import * as THREE from 'three';
import {light} from './atelier-cameras.mjs';

const [prior,now]=process.argv.slice(2);
async function record(label) {
  assert.match(label,/^[a-z0-9-]+$/);
  const at=new URL('../../../.ci/atelier/'+label+'/',import.meta.url);
  const report=JSON.parse(await readFile(new URL('survey.json',at)));
  assert(!report.meta.software);
  assert.equal(report.frames,0);
  assert.deepEqual(report.errors,[]);
  for(const camera of Object.keys(ceilingViews)){
    for(const period of ['day','raking','night']){
      const view=report.results.find(v=>v.key===camera+'-'+period);
      assert.deepEqual(view.eye,ceilingViews[camera]);
      assert.deepEqual(view.light,light[period]);
      assert.deepEqual([view.width,view.height],[1920,1080]);
    }
  }
  async function read(camera){
    const view=report.results.find(v=>v.key===camera);
    const png=await readFile(new URL(camera+'.png',at));
    assert.equal(createHash('sha256').update(png).digest('hex'),view.sha256);
    const data=execFileSync('ffmpeg',['-nostdin','-v','error','-i','pipe:0','-pix_fmt','rgb24','-frames:v','1',
      '-f','rawvideo','pipe:1'],{input:png,maxBuffer:8<<20,timeout:20000});
    assert.equal(data.length,1920*1080*3);
    const sample={};
    sample.unlit=()=>{
      let count=0;
      for(let i=0;i<data.length;i+=3)if(data[i]+data[i+1]+data[i+2]===0)count++;
      return count;
    };
    const luma=(x,y)=>{
      const i=3*(y*1920+x);
      return .2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
    };
    sample.energy=()=>{
      let mean=0,hot=0;
      for(let i=0;i<data.length;i+=3){
        const l=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
        if(l>=254)hot++;
        mean+=l;
      }
      return {hot,mean:mean/(1920*1080)};
    };
    sample.flutes=(radius,depth)=>{
      // Project two real circles on the 708 mm casting. Measure the
      // amplitude at exactly 72 cycles, independent of angular phase.
      const {fov,position,target}=view.eye;
      const eye=new THREE.PerspectiveCamera(fov,16/9,.02,6000);
      eye.position.set(...position);
      eye.lookAt(...target);eye.updateMatrixWorld();
      const point=new THREE.Vector3();
      const n=1440;
      let x=0,y=0;
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n;
        point.set(-7.7+radius*Math.cos(a),3.12+depth,4.1+radius*Math.sin(a)).project(eye);
        const l=luma(Math.floor(960*(1+point.x)),Math.floor(540*(1-point.y)));
        x+=l*Math.cos(72*a);y+=l*Math.sin(72*a);
      }
      return 2*Math.hypot(x,y)/n;
    };
    return sample;
  }
  return {report,read};
}
const a=await record(prior),b=await record(now);
for(const key of ['browser','gpu'])assert.equal(a.report.meta[key],b.report.meta[key]);
const pair=key=>Promise.all([a.read(key),b.read(key)]);
for(const hour of ['day','raking','night']){
  const lamps=await pair('opal-lens-'+hour);
  for(const [r,h] of [[.156,-.111],[.220,-.068]]){
    const [from,to]=lamps.map(l=>l.flutes(r,h));
    console.log(hour,r,'72 flutes',from.toFixed(3),to.toFixed(3));
    assert(to>.85&&to>from+1,'Prisms disappeared from the glass');
  }
}
for(const key of ['opal-lens','opal-bowl','opal-master','opal-rose','pin-shield','rib-end','rib-cook','opal-hall']){
  const views=await pair(key+'-night');
  const [old,fresh]=views.map(v=>v.energy());
  console.log(key,'Y>=254',old.hot,fresh.hot,'mean',old.mean.toFixed(2),fresh.mean.toFixed(2));
  assert(fresh.hot<old.hot*.10,'Aperture overexposed');
  assert(fresh.mean>old.mean*.70&&fresh.mean<old.mean*1.02,'Room darkened or light source blown out');
  if(key==='opal-hall')assert(Math.abs(old.mean-fresh.mean)<4,'Whole-room exposure changed');
  assert(views[1].unlit()<=views[0].unlit()+20,'New black pixels');
}
for(const key of ['crown-south','crown-west','crown-master','flight-light','flight-upper','socket-west','socket-upper']){
  const views=await pair(key+'-day');
  assert(views[1].unlit()<=views[0].unlit()+20,'Black pixels at '+key);
}
