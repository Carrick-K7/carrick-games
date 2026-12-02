// Optional game-owned end-to-end art acceptance. Use the NORMAL live/pinned
// shell, trusted keyboard/touch input, real simulation clock and permanent garage spawn. No
// route interception, import of runtime internals, teleport or state writes.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import path from 'node:path';
import villaPackage from '../package.json' with {type:'json'};
import {VILLA_AIRPORT_DROPOFF as head} from '../src/villaAirfieldLayout.ts';
import {VILLA_SOUTH_GATE as gate} from '../src/villaSouthGateLayout.ts';
import {surveyVillaAirportAlignment,villaApproachOffset} from '../src/villaAirportAlignment.ts';
const survey=surveyVillaAirportAlignment(gate,head),roadLength=survey.at(-1).s;
const parked={x:head.x+2.4,z:head.z-2};
const origin=new URL(process.env.VILLA_AUDIT_BASE??'https://games.carrick7.com').origin;
assert(origin==='https://games.carrick7.com'||/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
const revision=process.env.VILLA_AUDIT_REVISION;assert(/^[a-f0-9]{40}$/.test(revision??''));
const out=process.env.VILLA_AUDIT_OUT??'games/villa/test-results/downland-drive';await mkdir(out,{recursive:true});
const json=async p=>{const r=await fetch(origin+p,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15_000)});assert.equal(r.status,200,p);return r.json();};
const entry=(await json('/games/index.json')).games.find(g=>g.id==='villa');assert.equal(entry.revision,revision);assert.equal(entry.version,villaPackage.version);
const release=await json(entry.assetBase+'game.json');assert.equal(release.revision,revision);const sha=b=>createHash('sha256').update(b).digest('hex');
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[],events=[],states=[],held=new Set();let page;
try {
  page=await b.newPage({viewport:{width:900,height:570},deviceScaleFactor:1,hasTouch:true,locale:'zh-CN'});
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url()===origin+entry.entry)events.push({entry:r.status(),url:r.url()});});
  const state=()=>page.locator('#gameCanvas').evaluate(c=>{const d=c.dataset;return {car:JSON.parse(d.villaDriving),at:JSON.parse(d.villaPosition),seat:d.villaSeat,door:d.villaCarAccess,room:d.villaRoom,gate:Number(d.villaGateOpening),map:d.villaMap==='true',target:d.villaTarget,park:JSON.parse(d.villaPark).find(p=>p.id==='car')};});
  const wait=(test,arg,timeout=60_000)=>page.waitForFunction(test,arg,{timeout,polling:100});
  const press=k=>page.keyboard.press(k);
  const set=async (key,on)=>{if(on&&!held.has(key)){await page.keyboard.down(key);held.add(key);}else if(!on&&held.has(key)){await page.keyboard.up(key);held.delete(key);}};
  const walk=async(k,fn,value,run=false)=>{if(run)await set('Shift',true);await set(k,true);try{await wait(fn,value);}finally{await set(k,false);if(run)await set('Shift',false);}};
  const snap=async name=>{const st=await state();states.push({name,...st});const png=Buffer.from((await page.locator('#gameCanvas').evaluate(c=>c.toDataURL('image/png'))).split(',')[1],'base64');await writeFile(path.join(out,name+'.png'),png);console.log(name,st.car.x.toFixed(2),st.car.z.toFixed(2),'gate',st.gate,'seat',st.seat,'image',sha(png).slice(0,12));};
  await page.goto(origin+'/#/villa',{waitUntil:'domcontentloaded',timeout:30000});
  await wait(version=>{const d=document.querySelector('#gameCanvas')?.dataset;return d?.gameRunning==='true'&&d.villaRenderer==='webgl'&&d.villaVersion===version;},villaPackage.version,80000);
  assert(events.some(e=>e.entry===200));await page.locator('#gameCanvas').click({position:{x:385,y:263}});await press('h');
  await wait(()=>{const d=document.querySelector('#gameCanvas').dataset,p=JSON.parse(d.villaPosition);return d.villaSeat==='none'&&Math.abs(p.z-11.5)<.05&&Math.abs(p.x)<.05;});
  const coord=(x)=>JSON.parse(document.querySelector('#gameCanvas').dataset.villaPosition).x>=x;
  await walk('d',coord,30.4,true);await walk('d',coord,32.13);
  await walk('w',()=>JSON.parse(document.querySelector('#gameCanvas').dataset.villaPosition).z<=1.39);
  await walk('d',coord,34.03);await walk('w',()=>{const d=document.querySelector('#gameCanvas').dataset;return d.villaTarget==='car'&&JSON.parse(d.villaPosition).z< -1.27;});
  await press('e');await wait(()=>{const d=document.querySelector('#gameCanvas').dataset;return d.villaSeat==='car'&&d.villaCarAccess==='idle'&&d.villaCarDoor==='closed';});await snap('from-garage');
  // Use the actual touch steering control (continuous wheel angle). Repeated
  // full-lock keyboard pulses aren't representative of steering round a long
  // bend when the automation process is also taking a picture on software GL.
  const cdp=await page.context().newCDPSession(page),pad=await page.locator('#gameCanvas').evaluate(c=>{const r=c.getBoundingClientRect();return{x:r.x+90,y:r.bottom-92,id:7};});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pad]});
  const stick=async(turn,throttle)=>cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...pad,x:pad.x+56*Math.max(-1,Math.min(1,turn)),y:pad.y-56*Math.max(-1,Math.min(1,throttle))}]});
  // Reference chainage from the physical survey (not the game's parking
  // planner). Round the last estate T-junction, then follow the right-hand
  // lane to the surveyed terminal. A metered lookahead avoids hunting left/right.
  const controls=[[32.4,-2.6],[32.5,7],[32.2,14],[30.7,21],[26.1,28],[22.5,35],[21.4,40.3],[23,51],[30,65],[32,80],[29.6,88],[25,100],[28,111],[32,120],[32.1,129],[29.8,139],[26.5,144],[24.0,147.8],[21.96,148.0],[19.98,148.60],[18.17,149.57],[16.58,150.88],[15.27,152.47],[14.3,154.28],[13.7,156.25],[13.5,158.30],[13.5,162.3],[13.45,166],[13.75,173],[15.5,179],[18.1,184.2],[23.1,188.9],[30.2,192.9],[39,195.8],[47,197.1],[53,197.4],...survey.filter(p=>p.x>53).map(p=>{const q=villaApproachOffset(p,-2.4);return [q.x,q.z];}),[parked.x,parked.z]];
  const route=[],dist=[0];for(let j=0;j<controls.length-1;j++){const a=controls[j],c=controls[j+1],n=Math.ceil(Math.hypot(c[0]-a[0],c[1]-a[1])/1.1);for(let i=0;i<n;i++){const q=[a[0]+(c[0]-a[0])*i/n,a[1]+(c[1]-a[1])*i/n];if(route.length)dist.push(dist.at(-1)+Math.hypot(q[0]-route.at(-1)[0],q[1]-route.at(-1)[1]));route.push(q);}}route.push(controls.at(-1));dist.push(dist.at(-1)+1.1);
  const peaks={gate:0,speed:0,deviation:0};let along=0,logAt=0,nextShot=0,sawOpening=false;const start=Date.now(),d0=(await state()).car.distance;
  // Wall timeout includes software-GL frames. The driven distance, per-stop
  // speed, zero collisions and gate transition below are independent of it.
  while(Date.now()-start<(12+roadLength/100)*60_000){
    const s=await state(),v=s.car;assert.equal(s.seat,'car');assert.equal(v.collisions,0,'hit an obstacle at '+JSON.stringify(v));
    let best=Infinity;for(let i=Math.max(0,along-1);i<Math.min(route.length,along+21);i++){const q=route[i],d=Math.hypot(v.x-q[0],v.z-q[1]);if(d<best){best=d;along=i;}}peaks.deviation=Math.max(peaks.deviation,best);
    assert(best<7,'left the intended lane '+JSON.stringify({v,along,best}));
    const remaining=dist.at(-1)-dist[along],look=Math.max(3.4,Math.min(7.8,2.4+v.speed*.66));let guide=along;while(guide<route.length-1&&dist[guide]-dist[along]<look)guide++;
    const q=route[guide],dx=q[0]-v.x,dz=q[1]-v.z,delta=Math.atan2(Math.sin(Math.atan2(dx,dz)-v.yaw),Math.cos(Math.atan2(dx,dz)-v.yaw)),l=Math.max(.25,Math.hypot(dx,dz));
    const steer=-Math.atan(2*2.92*Math.sin(delta)/l);
    const tight=v.z>142&&v.z<163&&v.x<27, open=v.x>85&&v.x<head.x-92;
    const pace=remaining<14?Math.min(3.3,Math.max(.65,remaining*.46)):tight?2.9:open?Math.max(6,12.4-Math.abs(delta)*8):v.z<6?3.3:v.z>159?4.6:Math.max(3.7,6.3-Math.abs(delta)*3);
    await stick(remaining<1.2?0:steer/.56,remaining>1.2?Math.min(.85,.43*(pace-v.speed)) : 0);
    await set('Space',remaining<1.2);
    peaks.gate=Math.max(peaks.gate,s.gate);peaks.speed=Math.max(peaks.speed,v.speed);if(s.gate>0&&s.gate<100)sawOpening=true;
    if(dist[along]>logAt){events.push({s:+dist[along].toFixed(1),x:+v.x.toFixed(2),z:+v.z.toFixed(2),speed:+v.speed.toFixed(2),gate:s.gate});logAt+=7;}
    if(nextShot===0&&v.z>126){await snap('south-loop');nextShot++;}
    if(nextShot===1&&v.x<17&&v.z>155){await snap('gate-on-approach');nextShot++;}
    if(nextShot===2&&v.z>166&&v.x<20){assert(s.gate>=95);await snap('past-the-old-boundary');nextShot++;}
    if(nextShot===3&&v.x>head.x*.48){await snap('airport-bend');nextShot++;}
    if(nextShot===4&&v.x>head.x-10&&v.z<102){await snap('terminal-in-view');nextShot++;}
    if(remaining<1.2&&Math.abs(v.speed)<.002)break;
    // Wait for the next UPDATE rather than busy polling the browser while a GL frame is pending.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
  for(const k of [...held])await set(k,false);let s=await state();assert(nextShot===5&&peaks.gate===100&&sawOpening);assert(Math.hypot(s.car.x-parked.x,s.car.z-parked.z)<2);assert(s.car.distance-d0>roadLength+135);assert(Math.abs(s.car.speed)<.02);await snap('parked-at-terminal');
  await press('e');await wait(()=>document.querySelector('#gameCanvas').dataset.villaSeat==='none');s=await state();assert.equal(s.room,'airport-terminal');await snap('landside-on-foot');await press('m');await wait(()=>document.querySelector('#gameCanvas').dataset.villaMap==='true');await snap('destination-on-map');
  if(process.env.VILLA_AUDIT_FLIGHT==='1')await (await import('./retreat-flight-study.mjs')).continueVillaNativeFlight(page,out,{origin,release:entry.version,revision,entry:release.files[release.entry]});
  assert.deepEqual(errors,[]);await writeFile(path.join(out,'drive.json'),JSON.stringify({at:new Date().toISOString(),release:entry.version,revision,entry:release.files[release.entry],origin,method:'trusted keyboard and continuous touch joystick; rendered normal shell; read-only DOM telemetry',peaks,states,events,errors},null,2));
}catch(e){const report=page&&await page.locator('#gameCanvas').evaluate(c=>({at:c.dataset.villaPosition,car:c.dataset.villaDriving,gate:c.dataset.villaGateOpening,room:c.dataset.villaRoom,seat:c.dataset.villaSeat})).catch(()=>null);console.error('Drive stopped:',report,e.message);await writeFile(path.join(out,'drive-attempt.json'),JSON.stringify({events,states,report,errors,error:e.message},null,2));throw e;}finally{await b.close();}
