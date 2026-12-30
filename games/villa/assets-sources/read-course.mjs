/** Compare registered pairs on the delivered game's full-resolution RGB
 * values. Do not accept a screenshot taken in the preview or redrawn UI.
 * Run audit-atelier first to check the full group, including unmeasured views. */
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {light} from './atelier-cameras.mjs';

export async function matchedCourse([prior,now],views,periods=['day','raking','night']){
  async function record(label){
    assert.match(label,/^[a-z0-9-]+$/);
    const at=new URL('../../../.ci/atelier/'+label+'/',import.meta.url);
    const report=JSON.parse(await readFile(new URL('survey.json',at)));
    assert.equal(report.meta.software,false);
    assert.equal(report.frames,0);
    assert.deepEqual(report.errors,[]);
    const shots=new Map(report.results.map(v=>[v.key,v]));
    assert.equal(shots.size,Object.keys(views).length*periods.length);
    for(const [id,eye] of Object.entries(views)){
      for(const period of periods){
        const key=id+'-'+period,shot=shots.get(key);
        assert(shot,key);
        assert.deepEqual(shot.eye,eye);
        assert.deepEqual(shot.light,light[period]);
        assert.deepEqual([shot.width,shot.height],[1920,1080]);
      }
    }
    async function read(key){
      const shot=shots.get(key);
      assert(shot,key);
      const png=await readFile(new URL(key+'.png',at));
      assert.equal(createHash('sha256').update(png).digest('hex'),shot.sha256);
      const data=execFileSync('ffmpeg',['-nostdin','-v','error','-i','pipe:0','-pix_fmt','rgb24','-frames:v','1',
        '-f','rawvideo','pipe:1'],{input:png,maxBuffer:8<<20,timeout:20000});
      const {width:w,height:h,eye:{position,target,fov}}=shot;
      assert.equal(data.length,w*h*3);
      const eye=new THREE.PerspectiveCamera(fov,w/h,.02,6000);
      eye.position.set(...position);
      eye.lookAt(...target);eye.updateMatrixWorld();
      const p=new THREE.Vector3();
      let black=0;
      const y=new Float32Array(w*h);
      for(let i=0,j=0;i<y.length;i++,j+=3){
        y[i]=data[j]*.2126+data[j+1]*.7152+data[j+2]*.0722;
        if(!y[i])black++;
      }
      function atPoint(x,hgt,z){
        p.set(x,hgt,z).project(eye);
        assert(p.x>=-1&&p.x<1&&p.y<=1&&p.y>-1&&p.z>=-1&&p.z<=1,'Point outside '+key);
        return y[Math.floor(h*.5*(1-p.y))*w+Math.floor(w*.5*(1+p.x))];
      }
      function rect(x0,z0,x1,z1){
        assert(x0>=0&&z0>=0&&x1>x0&&z1>z0&&x1<=w&&z1<=h);
        let sum=0,square=0,step=0,pairs=0,total=0,white=0,r=0,g=0,b=0;
        for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++){
          const i=z*w+x,l=y[i];
          sum+=l;square+=l*l;total++;
          r+=data[3*i];g+=data[3*i+1];b+=data[3*i+2];
          if(l>=250&&data[3*i]>=250&&data[3*i+1]>=250&&data[3*i+2]>=250)white++;
          if(x>x0){step+=(l-y[i-1])**2;pairs++;}
          if(z>z0){step+=(l-y[i-w])**2;pairs++;}
        }
        const mean=sum/total;
        return {mean,sigma:Math.sqrt(Math.max(0,square/total-mean*mean)),rms:Math.sqrt(step/pairs),clipped:white/total,rgb:[r/total,g/total,b/total]};
      }
      return {black,atPoint,rect};
    }
    return {report,read};
  }
  const a=await record(prior),b=await record(now);
  for(const k of ['gpu','browser'])assert.equal(a.report.meta[k],b.report.meta[k]);
  return {decoded:b.report.meta.decoded, pair:key=>Promise.all([a.read(key),b.read(key)])};
}
