import { HONORS } from './fortuneHonors.js';
import { bindChart } from './fortuneChart.js';
import { achievementWall } from './fortuneWall.js';
import { bindPrizes } from './fortunePrizes.js';
import { fortuneArt } from './fortuneArt.js';
import { GACHA_POOL, GACHA_TIERS } from './gachaData.js';
import { balanceChange, usd, type FortuneMode } from './fortuneLedger.js';
import { affordability, catalogue, equivalentValues, rank, snapshot } from './fortuneValue.js';
import type { GachaStats } from './gachaStorage.js';
import './fortuneCenter.css';

type Section = 'equivalent' | 'buying' | 'wall' | 'stats';
const sections: Section[] = ['equivalent', 'buying', 'wall', 'stats'];
const items = Object.values(GACHA_POOL).flat();
const number = (n: number, digits = 0) => n.toLocaleString('en-US', { maximumFractionDigits: digits });
const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** All comparisons use the same balance independently. No purchase mutates the save. */
function equivalents(total: number, zh: boolean) {
  const v = equivalentValues(total);
  const gold = v.grams >= 1000 ? number(v.grams / 1000, 3) + ' kg' : number(v.grams, 2) + ' g';
  const stack = v.stackMm >= 1000 ? number(v.stackMm / 1000, 2) + ' m' : number(v.stackMm, 2) + ' mm';
  const duration = v.days >= 365 ? number(v.days / 365, 2) + (zh ? ' 年' : ' years')
    : v.days >= 1 || !total ? number(v.days, 2) + (zh ? ' 天' : ' days') : number(v.days * 24, 2) + (zh ? ' 小时' : ' h');
  const cards = [
    ['gold', zh ? '黄金' : 'Gold', gold, money(snapshot.goldOz) + (zh ? ' / 金衡盎司' : ' / troy oz')],
    ['bitcoin', zh ? '比特币' : 'Bitcoin', number(v.bitcoin, 6) + ' BTC', money(snapshot.btc) + ' / BTC'],
    ['cash', zh ? '百元美钞' : '$100 bills', number(v.notes) + (zh ? ' 张' : ' bills'), '$100'],
    ['oil', zh ? 'WTI 原油' : 'WTI oil', number(v.barrels, 2) + (zh ? ' 桶' : ' bbl'), money(snapshot.wti) + (zh ? ' / 桶' : ' / bbl')],
    ['diamond', zh ? '钻石' : 'Diamond', number(v.carats, 3) + ' ct', zh ? '估价 $10,000 / ct' : 'Est. $10,000 / ct'],
    ['gold', zh ? '一公斤金砖' : '1 kg gold bars', number(v.bars) + (zh ? ' 块' : ' bars'), '1 kg'],
  ];
  return `<p class="ft-hint">${zh ? '参考价' : 'Reference prices'} · ${snapshot.date}</p>
    <div class="ft-eq-grid">${cards.map(([id, label, amount, unit], index) =>
      `<article data-testid="equivalent-${index === 5 ? 'bars' : id}">
        <div class="ft-object">${fortuneArt(id)}</div>
        <div><h3>${label}</h3><strong>${amount}</strong><small>${unit}</small></div>
      </article>`).join('')}</div>
    <div class="ft-comparisons">
      <div><span>${zh ? '百元钞堆叠高度' : 'Height of your $100 stack'}</span><b>${stack}</b></div>
      <div><span>${zh ? '每天花 $10,000' : 'Spending $10,000 per day'}</span><b>${duration}</b></div>
    </div>`;
}

function purchasing(total: number, zh: boolean) {
  const count = catalogue.filter(p => total >= p.price).length;
  return `<div class="ft-catalogue-bar">
    <label><input type="checkbox" data-testid="affordable-only"> ${zh ? '只看买得起' : 'Affordable only'} (${count})</label></div>
    <div class="ft-estimate">
      <div role="status"><span>${zh ? '清单合计' : 'List total'} <b data-total></b></span>
      <span>${zh ? '预计剩余' : 'Would leave'} <b data-remainder></b></span></div>
      <button type="button" data-testid="clear-list">${zh ? '清空清单' : 'Clear list'}</button>
    </div>
    <div class="ft-products">${catalogue.map(product => {
      const { id, name, price, unit, msrp } = product;
      const qty = affordability(total, price);
      const quantity = zh ? `可买 ${number(qty)} ${unit}` : `Can buy × ${number(qty)}`;
      const priceType = msrp ? (zh ? '美国起售价' : 'US launch price') : (zh ? '游戏估价' : 'Game estimate');
      const title = zh ? product.zh : name;
      return `<article data-product="${id}" data-affordable="${qty > 0}">
        <div class="ft-object">${fortuneArt(id)}</div>
        <h3>${title}</h3><small>${priceType} · ${usd(price)}</small>
        <b>${qty ? quantity : zh ? '暂时买不起' : 'Out of budget'}</b>
        ${qty ? `<div class="ft-stepper">
          <button type="button" aria-label="${zh ? '减去' : 'Remove'} ${title}">−</button>
          <span>0</span>
          <button type="button" aria-label="${zh ? '加入' : 'Add'} ${title}">+</button>
        </div>` : ''}
      </article>`;
    }).join('')}</div>
    <p class="ft-empty" hidden>${zh ? '没有可购商品' : 'No items in budget'}</p>`;
}

function statistics(stats: GachaStats, zh: boolean) {
  const { wealth } = stats;
  const names = zh ? { case: '开箱', scratch: '刮刮乐', dice: '猜大小', checkin: '签到', milestone: '里程碑奖励' } : { case: 'Cases', scratch: 'Scratch', dice: 'Dice', checkin: 'Check-in', milestone: 'Milestone' };
  const modes: FortuneMode[] = ['case', 'scratch', 'dice'];
  const date = new Intl.DateTimeFormat(zh ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `<div class="ft-stats">
    <h3 class="ft-hint">${zh ? '累计净收益' : 'Lifetime net'}</h3>
    <div class="ft-modes">${modes.map(mode =>
      `<div><h3>${names[mode]}</h3><b>${balanceChange(wealth.earned[mode] - wealth.spent[mode], zh)}</b>
        <small>${number(wealth.rounds[mode])} ${zh ? '次' : 'played'}</small></div>`).join('')}</div>
    <div class="ft-summary"><h3>${zh ? '开箱分布' : 'Case breakdown'}</h3>
      ${GACHA_TIERS.map(tier =>
        `<span><i style="background:${tier.color}"></i>${zh ? tier.nameZh : tier.name} <b>${number(stats.tierCounts[tier.id])}</b></span>`).join('')}
    </div>
    <div class="ft-log"><h3>${zh ? '最近记录' : 'Recent activity'}</h3>
    ${wealth.history.map(row => {
      const item = row.mode === 'case' && items.find(i => i.id === row.itemId);
      const honor = row.mode === 'milestone' && HONORS.find(h => h.bonus === row.amount);
      const detail = item ? (zh ? item.nameZh : item.name) : honor ? (zh ? honor.zh : honor.en) : '';
      // Only fixed catalogue labels, validated dates and numbers enter the markup.
      return `<div><time>${date.format(row.at)}</time><span>${names[row.mode]}${detail ? ' · ' + detail : ''}${row.cost ? `<small>${zh ? '奖金' : 'Prize'} ${usd(row.amount)} · ${zh ? '票价' : 'Ticket'} ${usd(row.cost)}</small>` : ''}</span><b>${balanceChange(row.amount - row.cost, zh)}</b></div>`;
    }).join('') || `<p class="ft-empty">${zh ? '还没有游戏记录' : 'No games played yet'}</p>`}
    </div></div>`;
}

export class FortuneCenter {
  private section: Section = 'equivalent';
  private affordable = false;
  private signature = '';
  // A temporary comparison only. Both balance and save stay untouched.
  private readonly quantities = new Map<string, number>();

  private bindList(total: number) {
    const clear = this.el.querySelector<HTMLButtonElement>('[data-testid="clear-list"]')!;
    const controls = catalogue.flatMap(({ id, price }) => {
      const stepper = this.el.querySelector(`[data-product="${id}"] .ft-stepper`);
      if (!stepper) return [];
      const [minus, plus] = stepper.querySelectorAll<HTMLButtonElement>('button');
      const value = stepper.querySelector('span')!;
      return [{ id, price, minus, plus, value }];
    });
    const render = () => {
      const cost = controls.reduce((sum, p) => sum + (this.quantities.get(p.id) ?? 0) * p.price, 0);
      this.el.querySelector('[data-total]')!.textContent = usd(cost);
      this.el.querySelector('[data-remainder]')!.textContent = usd(total - cost);
      clear.disabled = cost === 0;
      for (const { id, price, minus, plus, value } of controls) {
        const qty = this.quantities.get(id) ?? 0;
        value.textContent = number(qty);
        minus.disabled = qty === 0;
        plus.disabled = price > total - cost;
      }
    };
    for (const { id, minus, plus } of controls) {
      const adjust = (delta: number) => {
        this.quantities.set(id, (this.quantities.get(id) ?? 0) + delta);
        render();
      };
      minus.onclick = () => adjust(-1);
      plus.onclick = () => adjust(1);
    }
    clear.onclick = () => { this.quantities.clear(); render(); };
    render();
  }

  constructor(private readonly el: HTMLElement) {
    el.className = 'ft-center';
  }

  select(page: 'stats' | 'wealth') {
    this.section = page === 'stats' ? 'wall' : 'equivalent';
  }

  move(direction: number) {
    this.section = sections[(sections.indexOf(this.section) + direction + sections.length) % sections.length];
  }

  update(stats: GachaStats, today: number, zh: boolean, paused: boolean) {
    const { wealth } = stats;
    if (this.el.inert !== paused) this.el.inert = paused;
    const key = [this.section, zh, wealth.total, today, wealth.history[0]?.at].join(':');
    if (this.signature === key) return;
    this.signature = key;
    const labels = zh ? ['等价物', '购买力', '成就墙', '明细'] : ['Value', 'Buying power', 'Awards', 'Activity'];
    const focus = this.el.contains(document.activeElement);
    const panel = this.section === 'equivalent' ? equivalents(wealth.total, zh)
      : this.section === 'buying' ? purchasing(wealth.total, zh)
      : this.section === 'wall' ? achievementWall(wealth, zh) : statistics(stats, zh);
    this.el.innerHTML = `<div class="ft-center-inner" data-section="${this.section}">
      <div class="ft-vault">
        <div class="ft-vault-copy">
          <span>${zh ? '我的身家' : 'NET WORTH'}</span>
          <strong class="${wealth.total >= 10000000 ? 'ft-large' : ''}" style="--digits:${usd(wealth.total).length}" data-testid="fortune-balance">${usd(wealth.total)}</strong>
          <div><span class="ft-title-badge">${rank(wealth.peak, zh)}</span><span>${zh ? '今日' : 'Today'} <b>${balanceChange(today, zh)}</b></span>
          <span>${zh ? '历史最高' : 'Peak'} <b>${usd(wealth.peak)}</b></span></div>
        </div>
        <div class="ft-vault-art" aria-hidden="true"><i></i></div>
      </div>
      <div class="ft-tabs" role="group" aria-label="${zh ? '财富中心' : 'Wealth center'}">
      ${sections.map((id, i) => `<button type="button" data-testid="wealth-${id}" aria-pressed="${this.section === id}">${labels[i]}</button>`).join('')}
      </div>${panel}
    </div>`;
    this.el.scrollTop = 0;
    this.el.querySelectorAll<HTMLButtonElement>('.ft-tabs button').forEach((button, i) => {
      button.onclick = () => {
        if (this.el.inert) return;
        this.section = sections[i];
        this.update(stats, today, zh, false);
      };
      if (focus && this.section === sections[i]) {
        button.focus({ preventScroll: true });
        if (this.el.clientHeight < 370) button.scrollIntoView({ block: 'start' });
      }
    });
    if (this.section === 'wall') {
      bindPrizes(this.el, stats, zh);
      bindChart(this.el, wealth, zh);
    }
    const toggle = this.el.querySelector<HTMLInputElement>('[data-testid=affordable-only]');
    if (toggle) {
      this.bindList(wealth.total);
      const filter = () => {
        this.affordable = toggle.checked;
        this.el.querySelectorAll<HTMLElement>('[data-affordable="false"]').forEach(product => product.hidden = this.affordable);
        this.el.querySelector<HTMLElement>('.ft-empty')!.hidden = !this.affordable || wealth.total >= catalogue[0].price;
      };
      toggle.checked = this.affordable;
      toggle.onchange = filter;
      filter();
    }
  }
}
