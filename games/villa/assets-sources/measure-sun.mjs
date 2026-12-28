/** Measure the current built Villa with the existing pinned, reproducible
 * SwiftShader raster. No dependency on the pre-migration game catalogue. */
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { bakeField, packHeightfield, surveySource, survey, recipe } from '../tests/bake-exterior-sun.mjs';
import { readAtelierBuild } from './read-atelier-build.mjs';

const mode=process.argv[2];
assert(process.argv.length===3&&['--write','--check','--study'].includes(mode));
const build=await readAtelierBuild();
const {release,manifest,source}=build;
if(mode==='--write'){
  assert.match(process.env.VILLA_AUDIT_REVISION??'',/^[a-f0-9]{40}$/);
  assert.equal(release.revision,process.env.VILLA_AUDIT_REVISION);
}
const origin='http://127.0.0.1';
const browser=await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try{
  const page=await browser.newPage({serviceWorkers:'block'}), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin===origin&&!u.search){
      if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"><main id="gameApp"><canvas id="c"></canvas></main>'});
      const body=source.get(u.pathname);
      if(body){
        const type=({js:'text/javascript',webp:'image/webp',json:'application/json',woff2:'font/woff2'})[u.pathname.split('.').pop()]??'application/octet-stream';
        return route.fulfill({contentType:type,body});
      }
    }
    errors.push(u.href);return route.abort();
  });
  await page.goto(origin+'/');
  const eye={...release,apiVersion:1,entry:release.base+'entry.js'};
  const {casters,rawBase64,active,gpu}=await page.evaluate(survey,{recipe,release:eye});
  assert.deepEqual(errors,[]);
  const raw=Buffer.from(rawBase64,'base64');
  assert.equal(raw.length,bakeField.cols*bakeField.rows);
  const packed=packHeightfield(raw);
  const meta=surveySource(casters,packed);
  console.log({mode,version:release.version,entry:manifest.files['entry.js'],gpu,active,casters:casters.length,
    source:meta.sourceSha256,compressed:meta.encodedSha256,bytes:packed.length});
  const data=new URL('../public/assets/lighting/sun-survey.bin',import.meta.url);
  const file=new URL('../src/villaSunSurveyData.ts',import.meta.url);
  if(mode==='--write'){
    assert.deepEqual((await readAtelierBuild()).release,release);
    await writeFile(data,packed);
    await writeFile(file,meta.source);
  }
  if(mode!=='--study'){
    assert.equal(await readFile(file,'utf8'),meta.source);
    assert((await readFile(data)).equals(packed));
  }
}finally{await browser.close();}
