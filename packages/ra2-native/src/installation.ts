// SPDX-License-Identifier: GPL-3.0-or-later
import { NativeFileProvider, type InstallationFile } from './files.js';
import { checkAborted, sha256 } from './artifacts.js';
const encoder=new TextEncoder();
const immutable=/\.(?:mix|dll|ini|map|mpr|shp|vxl|hva|pal|tmp|tem|sno|urb|des|csf|aud|wav|fnt|vpl|vqp|pcx|bik|vqa)$/i;
/** Folder selection is rooted explicitly; never search a parent for an alternate executable. */
export function directoryInstallation(files:Iterable<File>):InstallationFile[] {
  const input=[...files];const paths=input.map(file=>file.webkitRelativePath||file.name);
  const directory=input.some(file=>!!file.webkitRelativePath);
  let root='';
  if(directory){
    if(input.some(file=>!file.webkitRelativePath))throw new Error('native-mixed-directory-selection');
    root=paths[0]?.split('/')[0]??'';
    if(!root||paths.some(path=>!path.startsWith(root+'/')))throw new Error('native-multiple-directory-roots');
  }
  const result=input.map((file,index)=>({file,path:directory?paths[index]!.slice(root.length+1):paths[index]!}));
  new NativeFileProvider('installation validation',result);return result;
}
/** Full-content chunk-chain fingerprint for compatibility binding, NOT authenticity or licensing.
 * No game/authorization bytes are exported. Mutable SAV/RA2.INI and licence/launcher data are excluded.
 */
export async function fingerprintInstallation(files:readonly InstallationFile[],signal?:AbortSignal):Promise<string> {
  new NativeFileProvider('fingerprint validation',files);
  const selected=files.map(entry=>({file:entry.file,path:entry.path.replace(/\\/g,'/').replace(/^c:\/game\//i,'').split('/').filter(part=>part!=='.').join('/').toLowerCase()}))
    .filter(entry=>entry.path!=='ra2.ini'&&(immutable.test(entry.path)||entry.path==='game.exe'||entry.path==='ra2.exe'||entry.path==='subtitle.txt'))
    .sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  const manifest:Array<[string,number,string]>=[];
  for(const entry of selected){
    checkAborted(signal);let chain=await sha256(encoder.encode(`CG_NATIVE_FILE_CHAIN_V1\0${entry.path}\0${entry.file.size}`));
    let index=0;
    for(let offset=0;offset<entry.file.size;offset+=4*1024*1024){
      checkAborted(signal);const bytes=new Uint8Array(await entry.file.slice(offset,Math.min(entry.file.size,offset+4*1024*1024)).arrayBuffer());
      if(bytes.byteLength!==Math.min(entry.file.size-offset,4*1024*1024))throw new Error('native-fingerprint-short-read');
      const digest=await sha256(bytes);checkAborted(signal);
      chain=await sha256(encoder.encode(`${chain}\0${index++}\0${bytes.length}\0${digest}`));
    }
    manifest.push([entry.path,entry.file.size,chain]);
  }
  checkAborted(signal);return sha256(encoder.encode(JSON.stringify({algorithm:'cg-native-installation-chunk-chain-v1',files:manifest})));
}
