import {sideName} from './matches.js?v=2.22.10'

function laurels(){
 const leaves=Array.from({length:8},(_,i)=>{
  const a=i*10.75
  return '<path transform="rotate('+a+' 60 56)" d="M53 105q-6-9-16-10 6 10 16 10M51 103q-6-11-3-17 7 7 3 17"/>'
 }).join('')
 const side='<path d="M60 106A50 50 0 0 1 12 42Q7 75 38 98L60 108Z"/>'+leaves
 return '<svg class="honor" aria-hidden="true" viewBox="0 0 120 115"><defs><linearGradient id="ribbon" x2=".32" y2="1"><stop stop-color="#fff8d9"/><stop offset=".38" stop-color="#dfb676"/><stop offset=".54" stop-color="#fff4c5"/><stop offset="1" stop-color="#bd8849"/></linearGradient></defs>'+
 '<g fill="url(#ribbon)">'+side+'<g transform="translate(120 0) scale(-1 1)">'+side+'</g>'+
 '<path d="M60 6l3 9 10 1-8 6 3 10-8-6-8 6 3-10-8-6 10-1ZM60 35l33 19v9L60 45 27 63v-9ZM60 51l27 15v9L60 61 33 75v-9ZM60 68l13 8-13 8-13-8Z"/></g></svg>'
}
function duration(t){
 // Adding 1/60 for eight minutes leaves the clock just below 480 seconds.
 // Absorb the floating-point error without promoting an unfinished tick.
 const seconds=Math.floor(t+1e-6)
 return [Math.floor(seconds/60),seconds%60].map(v=>String(v).padStart(2,'0')).join(':')
}
export function outcome(r,replay,performance){
 const p=r.p,team=r.team
 const state=r.draw?'draw':r.win?'victory':'loss'
 const title=r.draw?'战平':r.win?'胜利':'失利'
 const score=r.format?
  '<div class="teamScore">我方 <b>'+r.scores[team]+'</b><i></i><b>'+r.scores[1-team]+'</b> 对方</div>':
  '<div class="sectorScore"><b>'+r.phase+' <small>/ '+r.zones.length+'</small></b> 据点已突破　·　'+(r.phase===r.zones.length?'港区已被攻占':r.tickets<=0?'进攻方增援耗尽':'守军坚持到最后')+'</div>'
 const figures=[['击杀',p.kills],['助攻',p.assists],['阵亡',p.deaths],r.format===3?['占领',p.captures]:['命中率',r.shots?(100*r.hits/r.shots).toFixed(1)+'%':'—']]
 const content='<div class="operation">'+(replay?'回放结束　/　':'')+'东岬港　/　'+r.rules.title+'　/　'+sideName(r)+'<time>'+duration(r.time)+'</time></div>'+
  score+'<div class="merits">'+figures.map(([label,value])=>'<div><span>'+label+'</span><b>'+value+'</b></div>').join('')+'</div>'+
  (performance?'<details class="perf"><summary>性能统计</summary>'+performance+'</details>':'')+
  '<div class="afterActions"><button data-do="play">再战一局<span aria-hidden="true">›</span></button><button data-do="again"><svg aria-hidden="true" viewBox="0 0 18 18"><path fill="none" stroke="currentColor" stroke-width="1.45" d="M3 8a6.3 6.3 0 1 1 .8 4M2 3v5h4.7"/><path fill="currentColor" d="M7.5 6v6l5-3z"/></svg>'+(replay?'重新播放':'回看本局')+'</button><button data-do="leave">返回大厅</button></div>'
 return {state,title,content,badge:r.win?laurels():''}
}
