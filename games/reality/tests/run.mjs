import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

for (const file of [
  'verify.mjs',
  'verify-alignment.mjs',
  ...readdirSync('.')
    .filter((f) => /^check-.*\.mjs$/.test(f))
    .sort(),
]) {
  console.log('Checking', file);
  const args = file === 'check-boon.mjs' ? ['', 'dist/validation/record.json'] :
    file === 'check-dispatch.mjs' ? ['--network'] : [];
  execFileSync(process.execPath, [file, ...args], { stdio: 'inherit' });
  if (file === 'check-boon.mjs') {
    execFileSync(process.execPath, [file, '', 'dist/validation/record-27111.json', '--biology'], { stdio: 'inherit' });
  }
}
for (const fixture of ['entry-621', 'visual-pilots']) {
  console.log('Checking', 'tests/' + fixture + '.mjs');
  execFileSync(process.execPath, ['tests/' + fixture + '.mjs'], { stdio: 'inherit' });
}
execFileSync(process.execPath, ['verify-milestones.mjs', '--check'], { stdio: 'inherit' });
