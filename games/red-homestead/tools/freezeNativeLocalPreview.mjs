// SPDX-License-Identifier: GPL-3.0-or-later
// Development-only: retain a validated preview so advancing the source checkout does not strand an old home.
import assert from 'node:assert/strict';
import { lstat, realpath, readFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { EXTERNAL } from './prepareNativeAssets.mjs';
import { collectPreview, previewOptions } from './nativeLocalPreview.mjs';
import { freezeRetained } from './retainedNativePreview.mjs';

const [planFlag,plan,preparedFlag,prepared,receiptFlag,path,outFlag,name,...extra]=process.argv.slice(2);
assert(planFlag==='--plan'&&preparedFlag==='--prepared'&&receiptFlag==='--receipt'&&outFlag==='--retain'&&name&&!extra.length,
  'Usage: node freezeNativeLocalPreview.mjs --plan NAME --prepared NAME --receipt /private/path/pins.json --retain NEW-DIRECTORY-NAME');
const ref=dirname(EXTERNAL),where=relative(ref,resolve(path));assert(isAbsolute(path)&&where&&where!=='..'&&!where.startsWith('..'+sep)&&!isAbsolute(where)&&await realpath(path)===path,'Use a trusted non-redirected private receipt');
const st=await lstat(path);assert(st.isFile()&&st.nlink===1&&st.size>0&&st.size<=1024*1024,'Unexpected verification receipt');
const receipt=JSON.parse(await readFile(path,'utf8')).subject;const preview=await collectPreview(previewOptions(['--plan',plan,'--prepared',prepared]));
console.log(JSON.stringify(await freezeRetained(EXTERNAL,name,preview,receipt)));
