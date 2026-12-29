/** Compare two capture-atelier runs without replacing either one's evidence.
 * Static photographs and RAF samples are separate. A changed drawing buffer is
 * reported explicitly even if two presentation PNGs have identical dimensions.
 */
import assert from 'node:assert/strict';
import { readSurvey, quantiles } from './read-survey.mjs';
const args=process.argv.slice(2);
assert.equal(args.length,2);
const [a,b]=await Promise.all(args.map(readSurvey));
for (const key of ['width','height','frames']) assert.equal(a[key],b[key],key);
for (const key of ['gpu','browser']) assert.equal(a.meta[key],b.meta[key],key);
assert.equal(a.results.length,b.results.length);
let changed=0;
const review=[];
for (const [i, before] of a.results.entries()) {
  const after=b.results[i];
  for(const key of ['key','eye','light'])assert.deepEqual(before[key],after[key]);
  if(before.sha256!==after.sha256)changed++;
  const x=before.samples[0],y=after.samples[0];
  if(Math.abs(x.mean-y.mean)>22 || y.black-x.black>.012 || y.white-x.white>.012 ||
    y.sigma<.68*x.sigma || after.render.calls-before.render.calls>10)review.push(after.key);
}
function summary(run){
  const first=run.results[0];
  return {version:run.release.version,entry:run.entry,buffer:[first.width,first.height],
    meshes:run.meta.meshes,materials:run.meta.materials.length,frames:run.frames,
    intervalMs:quantiles(run.results.flatMap(r=>r.intervals)),calls:quantiles(run.results.map(r=>r.render.calls)),
    triangles:quantiles(run.results.map(r=>r.render.triangles)),meanLuma:quantiles(run.results.map(r=>r.samples[0].mean))};
}
console.log(JSON.stringify({compared:a.results.length,changed,before:summary(a),after:summary(b),review},null,2));
