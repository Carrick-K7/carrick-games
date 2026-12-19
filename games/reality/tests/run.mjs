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
  execFileSync(process.execPath, [file], { stdio: 'inherit' });
}
