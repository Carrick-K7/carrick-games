import './villaMenu.css';

/** A single entry to the Villa controls. The host still owns pausing,
 * input release, focus containment, return navigation and trusted resume. */
export function installVillaMenu() {
  const byId = (id: string) => document.getElementById(id)!;
  const menu = byId('overflowMenu'),
    trigger = byId('overflowBtn');
  const controls = byId('helpBtn'),
    resume = byId('menuCloseBtn');
  const home = byId('siteBrand'),
    title = byId('gameMenuTitle');
  controls.setAttribute('aria-controls', menu.id);
  controls.setAttribute('aria-haspopup', 'dialog');
  controls.setAttribute('aria-keyshortcuts', 'Escape');
  controls.replaceChildren();
  controls.addEventListener(
    'click',
    (e) => {
      e.stopImmediatePropagation();
      trigger.click();
    },
    true,
  );
  // Keep the real collection link and the native language/theme controls.
  const guide = byId('helpOverlay');
  const body = menu.querySelector('.menu-body')!;
  body.prepend(resume);
  body.append(home);
  document.querySelector('.vt-settings')?.append(menu.querySelector('[data-menu-group="page"]')!);
  const localize = () => {
    const zh = document.documentElement.lang.startsWith('zh');
    const label = zh ? '庄园菜单' : 'Villa menu';
    controls.setAttribute('aria-expanded', String(!menu.hidden));
    controls.title = label + ' (Esc)';
    controls.setAttribute('aria-label', label);
    title.textContent = zh ? '已暂停' : 'Paused';
    resume.textContent = zh ? '继续游玩' : 'Resume';
    resume.setAttribute('aria-label', resume.textContent);
    home.textContent = zh ? '返回游戏全集' : 'Back to Carrick Games';
  };
  const open = () => {
    localize();
    if (!menu.hidden) {
      menu.removeAttribute('aria-owns');
      body.scrollTop = 0;
      resume.focus({ preventScroll: true });
    }
  };
  new MutationObserver(open).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
  // The shared page rebuilds its default labels when showing the guide.
  new MutationObserver(localize).observe(guide, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(localize).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  localize();
  // An app switch must never resume a drive or flight on its own.
  const suspend = () => {
    if (menu.hidden && guide.hidden && byId('gameCanvas').dataset.gameRunning === 'true') trigger.click();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
  });
  document.addEventListener('freeze', suspend);
  window.addEventListener('blur', () => {
    if (!document.hasFocus()) suspend();
  });
  window.addEventListener('pagehide', (e) => {
    if (e.persisted) suspend();
  });
}
