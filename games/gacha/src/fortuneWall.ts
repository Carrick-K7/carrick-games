import { HONORS } from './fortuneHonors.js';
import { chart } from './fortuneChart.js';
import { fortuneArt } from './fortuneArt.js';
import { prizeShelf } from './fortunePrizes.js';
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

function honors(count: number, zh: boolean) {
  return `<section class="ft-honors" data-testid="milestones">
    <h3>${zh ? '身家里程碑' : 'Wealth milestones'} <small>${count} / ${HONORS.length}</small></h3>
    <div>${HONORS.map(({target, bonus, zh: name, en}, i) => {
      const earned = i < count;
      const status = earned ? (zh ? '已达成' : 'Earned') : (zh ? '未达成' : 'Locked');
      const symbol = earned ? 'M4 12l5 5L20 6' : 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4';
      return `<article data-target="${target}" data-earned="${earned}">
        <div class="ft-emblem" aria-hidden="true" style="--col:${i % 4}"></div>
        <h3>${zh ? name : en}</h3>
        <strong>${usd(target)}</strong>
        <small>${zh ? '奖励' : 'Bonus'} +${usd(bonus)}</small>
        <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbol}"/></svg>${status}</span>
      </article>`;
    }).join('')}</div>
  </section>`;
}

function milestones(wealth: FortuneLedger, zh: boolean) {
  // A previous high-water mark never implies the player can still afford that item.
  const affordable = catalogue.filter(item => item.price <= wealth.total);
  const next = catalogue[affordable.length];

  return `<section class="ft-unlocks">
    <h3>${zh ? '购买力里程碑' : 'Buying power'} <small>${zh ? '按当前身家' : 'At current balance'} · ${affordable.length} / ${catalogue.length}</small></h3>
    <div>${catalogue.map(item => `<article data-object="${item.id}" data-reached="${item.price <= wealth.total}">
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
    ${prizeShelf(zh)}
    ${honors(w.honors, zh)}
    ${chart(zh)}
    <div class="ft-metrics">
      ${metric('peak',zh ? '历史最高财富' : 'Peak wealth',usd(w.peak))}
      ${metric('streak',zh ? '最长连赚' : 'Longest streak', w.bestStreak + (zh ? ' 局' : w.bestStreak === 1 ? ' round' : ' rounds'))}
      ${metric('profit',zh ? '最大连赚金额' : 'Best streak profit',balanceChange(w.bestStreakProfit, zh))}
      ${metric('net',zh ? '单局最高净赚' : 'Best round',balanceChange(w.bestNet, zh))}
    </div>
    <p class="ft-hint">${zh ? `当前连赚 ${w.streak} 局` : `Current streak · ${w.streak}`}</p>
    ${milestones(w,zh)}
  </section>`;
}
