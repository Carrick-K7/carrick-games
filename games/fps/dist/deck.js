// Original lobby insignia. Geometry shares the same stroke weight across all three game formats.
const patches=[
 '<path d="M6 1h4v38H6zm7 3c9-5 15 5 24 0v17c-9 5-15-5-24 0zM1 40v-4h14v4z"/><path d="m21 26 5-1 6 6-6 6h-5l6-6zm8 0 5-1 6 6-6 6h-5l6-6z"/>',
 '<path d="M1 1l10 3 23 24 3-3 3 3-5 5 5 5-3 3-5-5-5 5-3-3 4-4L4 11zm38 0-3 10-11 11-6-6L29 5zM12 24l5 5-5 5 4 4-3 3-5-5-5 5-3-3 5-5-5-5 3-3 4 4z"/>',
 '<path d="M7 2h24v5h6v32H3V7h4zm5 5h14V5H12zM7 11v24h26V11z"/><path d="M10 14h20v8H10zm1 12h4v6h-4zm7 0h4v6h-4zm7 0h4v6h-4z"/>'
]
export function modeTiles(formats){
 return formats.map(({title,size},i)=>`<button data-config="format" data-val="${i}" aria-pressed="false" aria-label="${title}，${size} 对 ${size}">
  <svg class="patch" aria-hidden="true" viewBox="0 0 41 42" fill-rule="evenodd" fill="currentColor">${patches[i]}</svg>
  <span><strong>${title}</strong><small>${size} <em>VS</em> ${size}</small></span>
  <svg class="selectedMark" aria-hidden="true" viewBox="0 0 25 25"><path d="M0 0h25v25Z" fill="currentColor"/><path d="m12 6 3.2 3 6-6" stroke="#17232a" stroke-width="2" fill="none"/></svg>
 </button>`).join('')
}

export const grade=points=>String(Math.floor(points/2000)+1).padStart(2,'0')
const number=n=>Number(n).toLocaleString('zh-CN')
const metric=(key,value)=>'<div>'+key+'<b>'+number(value)+'</b></div>'
export function serviceRecord(stats,formats){
 const xp=Number(stats.points)%2000
 const minutes=Math.floor(stats.seconds/60)
 const elapsed=Math.floor(minutes/60)+' 小时 '+minutes%60+' 分'
 const pct=(v)=>v.played?Math.round(v.wins/v.played*100)+'%':'—'
 const wins=formats.map(({title},i)=>{
  const v=stats.byMode[i]
  return `<tr><th scope="row"><svg aria-hidden="true" fill-rule="evenodd" viewBox="0 0 41 42" fill="currentColor">${patches[i]}</svg>${title}</th>
   <td>${number(v.played)}</td><td>${number(v.wins)}</td><td>${pct(v)}</td><td>${number(v.downs)}</td></tr>`
 }).join('')
 return `<div class="serviceHead">
  <div><div class="eyebrow"><i class="slashes"></i>SERVICE RECORD</div><h2>生涯战绩</h2></div>
  <div class="grade"><div><strong>LV. ${grade(stats.points)}</strong><span>距下一级还差 ${number(2000-xp)} 分</span></div>
  <progress max="2000" value="${xp}" aria-label="当前等级积分"></progress></div>
 </div>
 <div class="records">${[metric('完成对局',stats.played),metric('胜场',stats.wins),metric('累计得分',stats.points),metric('击杀',stats.downs),metric('助攻',stats.assists),metric('阵亡',stats.deaths)].join('')}</div>
 <div class="modeRecord"><table aria-label="分模式战绩">
  <thead><tr><th>模式</th><th>对局</th><th>胜场</th><th>胜率</th><th>击杀</th></tr></thead>
  <tbody>${wins}</tbody>
 </table></div>
 <p class="tip">累计作战 ${elapsed}　·　每局结束后自动保存到当前浏览器。</p>`
}
