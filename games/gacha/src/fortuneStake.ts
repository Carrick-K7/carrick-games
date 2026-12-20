import { canPlay, maxLeverage, TICKETS, usd, type FortuneMode } from './fortuneLedger.js';

export function stakeButton(zh: boolean, factor: number, locked: boolean) {
  const label = zh ? '杠杆' : 'Leverage';
  return `<button type="button" class="ft-factor" aria-haspopup="dialog" data-testid="leverage"
      aria-label="${label} ${factor}×" ${locked ? 'disabled' : ''}>
    <span>${label}</span><b>${factor}×</b>
    <svg viewBox="0 0 12 8" aria-hidden="true"><path d="m1 1 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
  </button>`;
}

// The native modal traps focus. Only confirmation changes the next ticket.
export function adjustStake(nav: HTMLElement, mode: FortuneMode, zh: boolean, balance: number,
    factor: number, apply: (factor: number) => void) {
  const trigger = nav.querySelector<HTMLButtonElement>('.ft-factor');
  if (!trigger || trigger.disabled) return;
  trigger.onclick = () => {
    if (nav.inert) return;
    const max = maxLeverage(balance, mode);
    const dialog = document.createElement('dialog');
    dialog.className = 'ft-stake';
    const name = zh ? '杠杆倍率' : 'Leverage';
    dialog.setAttribute('aria-label', name);
    dialog.innerHTML = `<form novalidate>
      <header><h3>${name}</h3><button type="button" aria-label="${zh ? '关闭' : 'Close'}">×</button></header>
      <label><input data-testid="leverage-input" aria-label="${name}" type="text" inputmode="numeric"
        autocomplete="off" value="${factor}">×</label>
      <div>${[1,2,5,10].map(n => `<button type="button" data-factor="${n}" ${n > max ? 'disabled' : ''}>${n}×</button>`).join('')}
        <button type="button" data-factor="${max}">${zh ? '最高' : 'Max'}</button></div>
      <output aria-live="polite"></output>
      <button type="submit" data-testid="leverage-apply">${zh ? '确认' : 'Apply'}</button>
    </form>`;
    nav.append(dialog);
    const input = dialog.querySelector('input')!;
    const output = dialog.querySelector('output')!;
    const submit = dialog.querySelector<HTMLButtonElement>('[type=submit]')!;
    const presets = dialog.querySelectorAll<HTMLButtonElement>('[data-factor]');
    const read = () => /^[1-9][0-9]*$/.test(input.value) ? Number(input.value) : 0;
    const update = () => {
      const n = read();
      submit.disabled = !canPlay(balance, mode, n);
      input.setAttribute('aria-invalid', String(submit.disabled));
      output.textContent = submit.disabled
        ? (zh ? `可用倍率 1–${max}×` : `Choose 1–${max}×`)
        : (zh ? '票价 ' : 'Ticket ') + usd(n * TICKETS[mode]) + '  ·  ' + (zh ? '奖金 ' : 'Prize ') + n + '×';
      presets.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.factor) === n)));
    };
    input.oninput = update;
    input.onfocus = () => input.select();
    presets.forEach(b => b.onclick = () => { input.value = b.dataset.factor!; update(); });
    dialog.querySelector('button')!.onclick = () => dialog.close();
    dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
    dialog.onclose = () => dialog.remove();
    dialog.querySelector('form')!.onsubmit = e => {
      e.preventDefault();
      const n = read();
      if (nav.inert || !canPlay(balance, mode, n)) return;
      dialog.close();
      apply(n);
      nav.querySelector<HTMLButtonElement>('.ft-factor')?.focus({ preventScroll: true });
    };
    update();
    dialog.showModal();
  };
}
