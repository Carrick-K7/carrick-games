// SPDX-License-Identifier: GPL-3.0-or-later
// Synthetic fixtures for loopback inventory tests only. No original game bytes.
import{createHash}from'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
export function invented(version='test',R='b'.repeat(64)){
  const revision='a'.repeat(40),game=`/games/red-homestead/0.2.0/${revision}/`,shell=`/shell/${revision}/`,path=`corresponding-source-${R}.tar`;
  const names=['/','/manifest.json','/games/index.json',shell+'index.html',shell+'manifest.json',...['entry.js','game.json','CREDITS.md','native/identity.json','native/prepared-manifest.json','native/artifact-manifest.json','native/cpu.wasm','native/boot.bin','native/pcmStreamWorklet.js','native/licenses/NOTICE.txt','native/'+path].map(p=>game+p)];
  const routes=new Map(names.map((p,i)=>[p,Buffer.from(`synthetic-not-game-data-${i}`)]));routes.set(shell+'index.html',routes.get('/'));
  const archive=routes.get(game+'native/'+path),summary={scope:'Private local preview, not a published release',revision,shell:'0.6.0',runtime:{id:'red-homestead-native',version,sha256:R},gameEntrySha256:hash(routes.get(game+'entry.js')),sourceArchive:{path,bytes:archive.length,sha256:hash(archive)},routes:routes.size};
  const receipt=()=>({...summary,entrySha256:summary.gameEntrySha256,routes:[...routes].map(([url,b])=>({url,bytes:b.length,sha256:hash(b)}))});
  return {preview:{routes,summary},receipt,game,shell};
}
