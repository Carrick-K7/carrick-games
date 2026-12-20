import { balanceChange, usd, type FortuneLedger } from './fortuneLedger.js';

type Period = 'round' | 'day' | 'week' | 'month';
const options: [Period, string, string][] = [
  ['round', '逐局', 'Round'], ['day', '日', 'Day'], ['week', '周', 'Week'], ['month', '月', 'Month'],
];

// Stored keys are already local dates. Calendar arithmetic in UTC avoids DST
// shifting a Sunday into the following week or changing past days on travel.
function periodKey(day: string, period: Period) {
  if (period === 'month') return day.slice(0, 7);
  if (period === 'week') {
    const date = new Date(day);
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return date.toISOString().slice(0, 10);
  }
  return day;
}

export function series(w: FortuneLedger, period: Period) {
  if (period === 'round') {
    const played = w.rounds.case + w.rounds.scratch + w.rounds.dice;
    const offset = Math.max(0, played + 1 - w.curve.length);
    return w.curve.map((value, i) => ({
      label: i ? '#' + (offset + i) : '', value: w.curve.length === 1 ? w.total : value,
    }));
  }
  const groups = new Map<string, number>();
  for (const day of Object.keys(w.closes).sort()) groups.set(periodKey(day, period), w.closes[day]);
  if (!groups.size) return [{ label: '', value: w.total }];
  return Array.from(groups, ([label, value]) => ({ label, value }));
}

export function chart(zh: boolean) {
  const title = zh ? '净值曲线' : 'Balance history';
  return `<section class="ft-chart" data-testid="net-curve">
    <header><h3>${title}</h3><div role="group" aria-label="${title}">
    ${options.map(([period, cn, en]) => `<button type="button" data-period="${period}" data-testid="curve-${period}">${zh ? cn : en}</button>`).join('')}
    </div></header>
    <div class="ft-plot"></div>
    <div><span></span><output></output></div>
  </section>`;
}

export function bindChart(el: HTMLElement, w: FortuneLedger, zh: boolean) {
  const root = el.querySelector<HTMLElement>('.ft-chart')!;
  const plot = root.querySelector<HTMLElement>('.ft-plot')!;
  const output = root.querySelector('output')!;
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-period]');
  function show(period: Period) {
    const points = series(w, period);
    const values = points.map(p => p.value);
    const low = Math.min(...values), high = Math.max(...values);
    const last = points.length - 1;
    const x = (i: number) => last ? 1000 * i / last : 500;
    const y = (i: number) => high === low ? 65 : 120 - (values[i] - low) / (high - low) * 110;
    const line = last ? points.map((_, i) => `${x(i).toFixed(2)},${y(i).toFixed(2)}`).join(' ') : '0,65 1000,65';
    const label = (i: number) => {
      const name = points[i].label;
      if (period === 'week' && name) return zh ? name + ' 起' : 'Week of ' + name;
      return name || (last ? (zh ? '期初' : 'Start') : (zh ? '当前' : 'Now'));
    };
    root.dataset.period = period;
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.period === period)));
    root.querySelector('span')!.textContent = last ? label(0) + ' ' + usd(values[0])
      : period === 'round' ? (zh ? '0 局' : '0 rounds') : '';
    plot.innerHTML = `<svg viewBox="0 0 1000 130" preserveAspectRatio="none" aria-label="${zh ? '净值' : 'Balance'} ${balanceChange(values[last] - values[0], zh)}" role="img">
      <defs><linearGradient id="ft-area" x2="0" y2="1"><stop stop-color="#cfa759" stop-opacity=".35"/><stop offset="1" stop-color="#eac479" stop-opacity="0"/></linearGradient></defs>
      <path d="M0 10H1000M0 65H1000M0 120H1000" fill="none" stroke="#e5cd921f" stroke-dasharray="5 4"/>
      <polygon points="0,130 ${line} 1000,130" fill="url(#ft-area)"/>
      <polyline points="${line}" stroke="#f6d890" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" fill="none"/>
    </svg><i></i>
    ${last ? `<input aria-label="${zh ? '查看净值' : 'Inspect balances'}" type="range" min="0" max="${last}" value="${last}" step="1">` : ''}`;
    const dot = plot.querySelector('i')!;
    const input = plot.querySelector('input');
    function inspect() {
      const i = Number(input?.value ?? 0);
      output.textContent = label(i) + ' ' + usd(values[i]) + (i ? ' · ' + balanceChange(values[i] - values[i-1], zh) : '');
      input?.setAttribute('aria-valuetext', output.textContent);
      dot.style.left = x(i) / 10 + '%';
      dot.style.top = y(i) / 1.3 + '%';
    }
    if (input) {
      input.oninput = inspect;
      input.onkeydown = event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') event.stopPropagation();
      };
    }
    inspect();
  }
  buttons.forEach((b, i) => b.onclick = () => show(options[i][0]));
  show('round');
}
