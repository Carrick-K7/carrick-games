import './style.css';
import { library, destination, versionLabel } from './library';

function route() {
  const url = destination(location.hash, location.search);
  if (url) location.replace(url);
  return !!url;
}
addEventListener('hashchange', route);
if (!route()) renderLibrary();

function read(key: string) {
  try {
    return localStorage.getItem('cg:portal:' + key) ?? localStorage.getItem('cg-' + key);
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

function renderLibrary() {
  let zh = read('lang') !== 'en';
  const language = document.querySelector<HTMLButtonElement>('#language')!;
  const theme = document.querySelector<HTMLButtonElement>('#theme')!;
  const root = document.documentElement;
  root.dataset.theme = read('theme') ?? 'system';
  const cards = library.map(([id, name, descZh, descEn]) => {
    const card = document
      .querySelector<HTMLTemplateElement>('#card')!
      .content.firstElementChild!.cloneNode(true) as HTMLAnchorElement;
    card.href = '/' + id + '/';
    card.querySelector('h3')!.textContent = 'Carrick ' + name;
    const art = card.querySelector('img')!;
    art.src = import.meta.env.BASE_URL + 'covers/' + id + '.webp';
    art.onerror = () => {
      art.hidden = true;
    };
    document.querySelector('#shelf')!.append(card);
    const label = card.querySelector('small')!;
    async function refresh() {
      try {
        const response = await fetch(card.href + 'current.json', { cache: 'no-cache' });
        const row = response.ok && (await response.json());
        const text = versionLabel(row, id);
        if (text) {
          label.textContent = text;
          if (typeof row.updated === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.updated))
            label.textContent += '  ·  ' + row.updated;
        }
      } catch {
        /* A missing status document never disables navigation. */
      }
    }
    void refresh();
    addEventListener('pageshow', (event) => {
      if (event.persisted) void refresh();
    });
    return () => {
      card.querySelector('p')!.textContent = zh ? descZh : descEn;
      card.querySelector('.open')!.textContent = zh ? '进入 →' : 'Play →';
    };
  });
  function paint() {
    root.lang = zh ? 'zh-CN' : 'en';
    document.querySelector('#title')!.textContent = zh ? '游戏库' : 'Library';
    language.textContent = zh ? 'English' : '中文';
    const modes = zh ? ['跟随系统', '浅色', '深色'] : ['System', 'Light', 'Dark'];
    const current = modes[['system', 'light', 'dark'].indexOf(root.dataset.theme!)];
    theme.title = (zh ? '切换主题 · ' : 'Theme · ') + current;
    theme.setAttribute('aria-label', theme.title);
    for (const paintCard of cards) paintCard();
  }
  language.onclick = () => {
    zh = !zh;
    save('lang', zh ? 'zh' : 'en');
    paint();
  };
  theme.onclick = () => {
    const next = root.dataset.theme === 'system' ? 'light' : root.dataset.theme === 'light' ? 'dark' : 'system';
    root.dataset.theme = next;
    save('theme', next);
    paint();
  };
  paint();
}
