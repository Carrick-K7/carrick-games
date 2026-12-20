import './style.css';
import { library, destination, versionLabel } from './library';
import { showcase } from './showcase';
import { detail } from './detail';

function route() {
  const url = destination(location.hash, location.search);
  if (url) location.replace(url);
  return !!url;
}
addEventListener('hashchange', route);
if (!route()) renderPage();

function read(key: string) {
  try {
    return localStorage.getItem('cg:portal:' + key) ?? (key === 'view' ? null : localStorage.getItem('cg-' + key));
  } catch {
    return null;
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem('cg:portal:' + key, value);
  } catch {
    /* session only */
  }
}

async function statusText(id: string) {
  try {
    const response = await fetch('/' + id + '/current.json', { cache: 'no-cache' });
    const row = response.ok && (await response.json());
    const label = versionLabel(row, id);
    if (label)
      return typeof row.updated === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.updated)
        ? label + '  ·  ' + row.updated
        : label;
  } catch {
    /* A missing status document never disables navigation. */
  }
  return '';
}

function renderPage() {
  const root = document.documentElement;
  const language = document.querySelector<HTMLButtonElement>('#language')!;
  const theme = document.querySelector<HTMLButtonElement>('#theme')!;
  let lang: 'zh' | 'en' = read('lang') === 'en' ? 'en' : 'zh';
  const stored = read('theme');
  root.dataset.theme = stored === 'light' || stored === 'system' ? stored : 'dark';
  const id = new URLSearchParams(location.search).get('game');
  const index = library.findIndex(([slug]) => slug === id);
  root.dataset.view = index >= 0 ? 'detail' : read('view') === 'list' ? 'list' : 'gallery';
  const render = index >= 0 ? detail(index, statusText) : renderLibrary();

  function paint() {
    const zh = lang === 'zh';
    root.lang = zh ? 'zh-CN' : 'en';
    language.querySelector('span')!.textContent = zh ? 'English' : '中文';
    const modes = zh ? ['跟随系统', '浅色', '深色'] : ['System', 'Light', 'Dark'];
    const current = modes[['system', 'light', 'dark'].indexOf(root.dataset.theme!)];
    theme.querySelector('use')!.setAttribute('href', '#' + root.dataset.theme);
    theme.title = (zh ? '切换主题 · ' : 'Theme · ') + current;
    theme.setAttribute('aria-label', theme.title);
    render(lang);
  }
  language.onclick = () => {
    lang = lang === 'zh' ? 'en' : 'zh';
    save('lang', lang);
    paint();
  };
  theme.onclick = () => {
    const next = root.dataset.theme === 'system' ? 'dark' : root.dataset.theme === 'dark' ? 'light' : 'system';
    root.dataset.theme = next;
    save('theme', next);
    paint();
  };
  paint();
}

function renderLibrary() {
  const root = document.documentElement;
  const gallery = document.querySelector<HTMLButtonElement>('#gallery')!;
  const list = document.querySelector<HTMLButtonElement>('#list')!;
  const template = document.querySelector<HTMLTemplateElement>('#card')!;
  const shelf = document.querySelector('#shelf')!;
  const stage = showcase(select);
  let lang: 'zh' | 'en';
  let active = 0;
  let hover: number | undefined;

  const cards = library.map(([id, name, copy], index) => {
    const card = template.content.firstElementChild!.cloneNode(true) as HTMLAnchorElement;
    card.href = '/?game=' + id;
    card.dataset.id = id;
    card.querySelector('h3')!.textContent = 'Carrick ' + name;
    const art = card.querySelector('img')!;
    art.onerror = () => (art.hidden = true);
    art.src = import.meta.env.BASE_URL + 'covers/' + id + '.webp';
    shelf.append(card);

    // A deliberate hover previews the title. Clicking always follows the real link.
    card.onpointerenter = (event) => {
      if (event.pointerType === 'mouse' && root.dataset.view === 'gallery') {
        clearTimeout(hover);
        hover = window.setTimeout(() => select(index), 160);
      }
    };
    card.onpointerleave = () => clearTimeout(hover);
    card.onfocus = () => {
      if (card.matches(':focus-visible') && root.dataset.view === 'gallery') select(index);
    };
    card.onkeydown = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || root.dataset.view !== 'gallery') return;
      const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (offset) cards[(index + offset + cards.length) % cards.length].card.focus();
    };

    const label = card.querySelector('small')!;
    let request = 0;
    async function refresh() {
      const current = ++request;
      const text = await statusText(id);
      if (request !== current) return;
      label.textContent = text;
      stage.updateVersion(index, text);
    }
    void refresh();
    return {
      card,
      label,
      refresh,
      paint() {
        const { genre, feature, description } = copy[lang];
        card.querySelector('.genre span')!.textContent = genre;
        card.querySelector('.genre span + span')!.textContent = feature;
        card.querySelector('p')!.textContent = description;
        card.querySelector('.open span')!.textContent = lang === 'zh' ? '查看详情' : 'View details';
      },
    };
  });
  addEventListener('pageshow', (event) => {
    if (event.persisted) for (const card of cards) void card.refresh();
  });

  function select(index: number) {
    clearTimeout(hover);
    cards[active].card.classList.remove('selected');
    active = index;
    const { card, label } = cards[active];
    card.classList.add('selected');
    if (root.dataset.view === 'gallery') stage.render(active, lang, label.textContent ?? '');
  }
  function paint(next: 'zh' | 'en') {
    lang = next;
    const zh = lang === 'zh';
    document.querySelector('#title')!.textContent = zh ? '游戏库' : 'Library';
    document.querySelector('#count')!.textContent = String(library.length);
    document.querySelector('.views')!.setAttribute('aria-label', zh ? '显示方式' : 'View');
    gallery.title = zh ? '封面视图' : 'Cover view';
    list.title = zh ? '列表视图' : 'List view';
    for (const button of [gallery, list]) button.setAttribute('aria-label', button.title);
    for (const button of [gallery, list]) {
      button.setAttribute('aria-pressed', String(button.id === root.dataset.view));
    }
    for (const card of cards) card.paint();
    select(active);
  }
  for (const button of [gallery, list]) {
    button.onclick = () => {
      if (root.dataset.view === button.id) return;
      root.dataset.view = button.id;
      save('view', button.id);
      paint(lang);
      window.scrollTo(0, 0);
    };
  }
  return paint;
}
