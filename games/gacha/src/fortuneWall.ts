import { fortuneArt } from './fortuneArt.js';
import { balanceChange, usd, type FortuneLedger } from './fortuneLedger.js';
import { catalogue } from './fortuneValue.js';

const medals = {
  peak: 'M3 16 1 6l6 4 5-8 5 8 6-4-2 10ZM4 20h16',
  streak: 'M5 19 12 3l8 8h-5l-4 10-1-8Z',
  profit: 'M2 19h20M4 14l6-6 4 4 7-8m-6 0h6v6',
  net: 'M2 9l5-6h10l5 6-10 12L2 9Zm0 0h20M9 3 7 9l5 12L17 9l-2-6',
};
function metric(id: keyof typeof medals, title: string, value: string) {
  return `<div class="ft-metric" data-testid="metric-${id}">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="${medals[id]}"/></svg>
    <span>${title}</span><b>${value}</b></div>`;
}

function chart(curve: number[], zh: boolean) {
  const low = Math.min(...curve), high = Math.max(...curve);
  const last = curve.length - 1;
  const coords = curve.map((value, i) => {
    const x = last === 0 ? 0 : i / last * 1000;
    const y = high === low ? 65 : 120 - (value - low) / (high - low) * 110;
    return [x.toFixed(2), y.toFixed(2)];
  });
  const points = last ? coords.map(p => p.join(',')).join(' ') : '0,65 1000,65';
  const title = zh ? '净值曲线' : 'Balance history';
  const change = balanceChange(curve[last] - curve[0], zh);
  return `<div class="ft-chart" data-testid="net-curve">
    <h3>${title}<small>${zh ? `最近 ${last} 笔 · 含签到` : `Last ${last} ${last === 1 ? 'entry' : 'entries'} · gifts included`}</small></h3>
    <div class="ft-plot">
      <svg viewBox="0 0 1000 130" preserveAspectRatio="none" aria-label="${title} ${change}" role="img">
        <defs><linearGradient id="ft-area" x2="0" y2="1"><stop stop-color="#cfa759" stop-opacity=".35"/><stop offset="1" stop-color="#eac479" stop-opacity="0"/></linearGradient></defs>
        <path d="M0 10H1000M0 65H1000M0 120H1000" fill="none" stroke="#e5cd921f" stroke-dasharray="5 4"/>
        <polygon points="0,130 ${points} 1000,130" fill="url(#ft-area)" />
        <polyline points="${points}" stroke="#f6d890" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" fill="none"/>
      </svg>
      <i style="left:${+coords[last][0]/10}%;top:${+coords[last][1]/1.3}%"></i>
      ${last ? `<input aria-label="${zh ? '逐笔查看净值' : 'Inspect balances'}" type="range" min="0" max="${last}" value="${last}" step="1">` : ''}
    </div>
    <div><span>${zh ? '期初' : 'Start'} ${usd(curve[0])}</span><output>${zh ? '当前' : 'Now'} ${usd(curve[last])}</output></div>
  </div>`;
}

export function bindChart(el: HTMLElement, curve: number[], zh: boolean) {
  const input = el.querySelector<HTMLInputElement>('.ft-chart input');
  if (!input) return;
  const dot = el.querySelector<HTMLElement>('.ft-plot i')!;
  const output = el.querySelector('output')!;
  const low = Math.min(...curve), high = Math.max(...curve);
  const inspect = () => {
    const i = Number(input.value);
    const label = i === curve.length - 1 ? (zh ? '当前' : 'Now') : i === 0 ? (zh ? '期初' : 'Start') : '#' + i;
    output.textContent = label + ' ' + usd(curve[i]) + (i ? ' · ' + balanceChange(curve[i] - curve[i-1], zh) : '');
    input.setAttribute('aria-valuetext', output.textContent);
    dot.style.left = 100 * i / (curve.length-1) + '%';
    dot.style.top = (high === low ? 50 : (120 - (curve[i]-low)/(high-low)*110)/1.3) + '%';
  };
  input.oninput = inspect;
  input.onkeydown = event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') event.stopPropagation();
  };
  inspect();
}

function milestones(wealth: FortuneLedger, zh: boolean) {
  // A previous high-water mark never implies the player can still afford that item.
  const affordable = catalogue.filter(item => item.price <= wealth.total);
  const next = catalogue[affordable.length];
  const shown = catalogue.slice(Math.max(0, Math.min(catalogue.length-4, affordable.length-2))).slice(0,4);
  return `<section class="ft-unlocks">
    <h3>${zh ? '身家里程碑' : 'Wealth milestones'} <small>${zh ? '按当前身家' : 'At current balance'} · ${affordable.length} / ${catalogue.length}</small></h3>
    <div>${shown.map(item => `<article data-reached="${item.price <= wealth.total}">
      <div class="ft-object">${fortuneArt(item.id)}</div><h3>${zh ? item.zh : item.name}</h3>
      <small>${usd(item.price)} · ${item.msrp ? (zh ? '美国起售价' : 'US launch price') : (zh ? '游戏估价' : 'Estimate')}</small>
      <b>${item.price <= wealth.total ? (zh ? '买得起' : 'In budget') : item.price <= wealth.peak ? (zh ? '曾达到' : 'Reached before') :
        (zh ? '还差 ' : 'Short by ') + usd(item.price - wealth.total)}</b>
    </article>`).join('')}</div>
    ${next ? `<progress max="${next.price}" value="${wealth.total}" aria-label="${zh ? next.zh : next.name}"></progress>
      <small>${zh ? '下一级' : 'Next'} · ${zh ? next.zh : next.name} · ${(100 * wealth.total / next.price).toFixed(1)}%</small>` : ''}
  </section>`;
}

export function achievementWall(w: FortuneLedger, zh: boolean) {
  return `<section class="ft-wall">
    <div class="ft-metrics">
      ${metric('peak',zh ? '历史最高财富' : 'Peak wealth',usd(w.peak))}
      ${metric('streak',zh ? '最长连赚' : 'Longest streak', w.bestStreak + (zh ? ' 局' : w.bestStreak === 1 ? ' round' : ' rounds'))}
      ${metric('profit',zh ? '最大连赚金额' : 'Best streak profit',balanceChange(w.bestStreakProfit, zh))}
      ${metric('net',zh ? '单局最高净赚' : 'Best round',balanceChange(w.bestNet, zh))}
    </div>
    <p class="ft-hint">${zh ? `当前连赚 ${w.streak} 局 · 只计扣除票价后有盈利的局，签到不影响连赚。` : `Current streak: ${w.streak}. Only net gains count. Check-ins do not affect streaks.`}</p>
    ${chart(w.curve, zh)}
    ${milestones(w,zh)}
  </section>`;
}
