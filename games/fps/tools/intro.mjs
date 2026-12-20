// Four or five bars of each original score, followed by a 100 ms guard. Keep the
// offsets in dist/score.js in sync. No part of a different song is played.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {statSync} from 'node:fs'
import {pieces} from '../dist/score.js'

process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const out='dist/art/intro.mp3'
const inputs=pieces.flatMap(p=>['-i','dist/art/'+p.file+'.mp3'])
const cuts=pieces.map(({lead},i)=>
 '['+i+':a]atrim=duration='+lead+',asetpts=PTS-STARTPTS,apad=pad_dur=0.1[b'+i+']')
const graph=[...cuts,'[b0][b1][b2]concat=n=3:v=0:a=1[music]'].join(';')
execFileSync('ffmpeg',['-loglevel','error',...inputs,'-filter_complex',graph,'-map','[music]',
 '-map_metadata','-1','-ar','24000','-ac','2','-codec:a','libmp3lame','-b:a','48k','-write_xing','1','-y',out])
console.log(out,statSync(out).size)
