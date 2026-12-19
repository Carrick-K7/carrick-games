import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {grade,serviceRecord,modeTiles} from '../dist/deck.js?v=2.7.0'
import {formats} from '../dist/matches.js?v=2.7.0'
const home=readFileSync('dist/index.html','utf8')
assert.match(home,/<title>Carrick FPS<\/title>/)
assert.match(home,/alt="Carrick FPS"/)
for(const asset of home.matchAll(/(?:src|href)="([^"?]+)/g))assert.ok(existsSync('dist/'+asset[1]),asset[1])
const tiles=modeTiles(formats)
assert.equal((tiles.match(/data-config="format"/g)||[]).length,formats.length)
formats.forEach((q,i)=>{assert.ok(tiles.includes(q.title+'，'+q.size+' 对 '+q.size));assert.ok(tiles.includes('data-val="'+i+'"'))})
assert.deepEqual([0,1999,2000,4100].map(grade),['01','01','02','03'])
const stats={played:4,wins:3,downs:9,assists:2,deaths:1,points:4100,seconds:3785,byMode:[{played:4,wins:3,downs:9},...Array(2).fill({played:0,wins:0,downs:0})]}
const service=serviceRecord(stats,formats)
for(const v of ['LV. 03','1,900 分','1 小时 3 分','75%','>—<','value="100"'])assert.ok(service.includes(v),v)
assert.ok(!/NaN|Infinity|undefined/.test(service))
console.log('All three lobby modes, level thresholds, career stats and branding OK')
