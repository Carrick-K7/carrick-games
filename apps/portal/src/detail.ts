import { library } from './library';
import { guides } from './guides';
import './detail.css';

type Language = 'zh' | 'en';
type GameId = (typeof library)[number][0];
const mediaOptions: Partial<Record<GameId, { seconds: number; thumbnails: boolean; poster?: string }>> = {
  fps: { seconds: 48, thumbnails: true },
  villa: { seconds: 36, thumbnails: true, poster: 'poster.webp' },
  reality: { seconds: 60, thumbnails: true },
  utopia: { seconds: 40, thumbnails: true },
  snooker: { seconds: 48, thumbnails: true },
  fortune: { seconds: 32, thumbnails: true },
  poker: { seconds: 36, thumbnails: true, poster: 'poster.webp' },
};
const number = (value: number) => String(value).padStart(2, '0');

export function detail(index: number, statusText: (id: string) => Promise<string>) {
  const [id, name, copy] = library[index];
  const title = 'Carrick ' + name;
  document.title = title + ' · Carrick Games';
  const main = document.querySelector('main')!;
  main.replaceChildren(document.querySelector<HTMLTemplateElement>('#detail')!.content.cloneNode(true));
  const item = main.querySelector('article')!;
  item.dataset.id = id;
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => item.querySelector<T>(selector)!;
  const heading = find('#game');
  find('#game strong').textContent = name;
  if (id === 'fps') {
    const logo = new Image();
    logo.alt = '';
    logo.onload = () => heading.classList.add('with-logo');
    logo.src = import.meta.env.BASE_URL + 'scenes/fps.svg';
    heading.append(logo);
  }
  const enter = find<HTMLAnchorElement>('#enter');
  enter.href = '/' + id + '/';
  enter.dataset.launch = title;
  const release = find('#release');
  let request = 0;
  async function refresh() {
    const current = ++request;
    const text = await statusText(id);
    if (current === request) release.textContent = text;
  }
  void refresh();
  addEventListener('pageshow', (event) => {
    if (event.persisted) void refresh();
  });

  const turn = (amount: number) => {
    const [slug, game] = library[(index + amount + library.length) % library.length];
    const link = find<HTMLAnchorElement>(amount > 0 ? '#next' : '#previous');
    link.href = '/?game=' + slug;
    link.title = 'Carrick ' + game;
    link.setAttribute('aria-label', link.title);
  };
  turn(-1);
  turn(1);
  find('.turn span').textContent = number(index + 1) + ' / ' + number(library.length);

  const media = gallery(find('.media'), find<HTMLDialogElement>('.viewer'), id);
  return (lang: Language) => {
    const zh = lang === 'zh';
    find('#back span').textContent = zh ? '返回游戏库' : 'Back to library';
    find('.genre span').textContent = copy[lang].genre;
    find('.genre span + span').textContent = copy[lang].feature;
    find('.summary p').textContent = copy[lang].description;
    const action = zh ? '进入游戏' : 'Play now';
    enter.querySelector('span')!.textContent = action;
    enter.setAttribute('aria-label', action + ' · ' + title);
    find('#how').textContent = zh ? '玩法介绍' : 'How to play';
    find('.guide ol').replaceChildren(
      ...guides[id][lang].steps.map(([heading, body]) => {
        const li = document.createElement('li');
        const h3 = document.createElement('h3');
        h3.textContent = heading;
        const p = document.createElement('p');
        p.textContent = body;
        li.append(h3, p);
        return li;
      }),
    );
    media(lang);
  };
}

function gallery(container: HTMLElement, viewer: HTMLDialogElement, id: GameId) {
  const video = container.querySelector('video')!;
  const poster = container.querySelector<HTMLButtonElement>('.poster')!;
  const photo = poster.querySelector('img')!;
  const reel = container.querySelector<HTMLElement>('.reel')!;
  const error = container.querySelector<HTMLElement>('.media-error')!;
  const zoom = viewer.querySelector('img')!;
  const close = viewer.querySelector<HTMLButtonElement>('.close')!;
  const prev = viewer.querySelector<HTMLButtonElement>('.prev')!;
  const next = viewer.querySelector<HTMLButtonElement>('.next')!;
  const base = import.meta.env.BASE_URL;
  const dir = base + 'media/' + id + '/';
  const { seconds, thumbnails, poster: posterFile } = mediaOptions[id] ?? { seconds: 12, thumbnails: false };
  const art = posterFile ? dir + posterFile : base + 'scenes/' + id + '.webp';
  const duration = poster.querySelector('time')!;
  duration.dateTime = 'PT' + seconds + 'S';
  duration.textContent = Math.floor(seconds / 60) + ':' + number(seconds % 60);
  const sources = [art, ...guides[id].zh.shots.map((_, n) => dir + (n + 1) + '.webp')];
  const thumbs = sources.map((src, n) => {
    const button = document.createElement('button');
    const image = new Image();
    image.alt = '';
    // Request high-resolution screenshots only when selected.
    image.src = thumbnails && n > 0 ? dir + n + '-thumb.webp' : src;
    image.onerror = () => {
      image.hidden = true;
    };
    button.append(image);
    if (!n) button.append(poster.querySelector('.start-film')!.cloneNode(true));
    button.onclick = () => select(n);
    reel.append(button);
    return button;
  });

  let current = 0;
  let zh = true;
  const labels = () => [zh ? '实机预告片' : 'Gameplay trailer', ...guides[id][zh ? 'zh' : 'en'].shots];
  const describe = () => {
    const names = labels();
    const label = names[current];
    container.setAttribute('aria-label', zh ? '视频和截图' : 'Video and screenshots');
    thumbs.forEach((button, n) => {
      button.setAttribute('aria-label', names[n]);
      button.title = names[n];
      button.setAttribute('aria-pressed', String(current === n));
    });
    poster.querySelector('.legend span')!.textContent = label;
    poster.setAttribute('aria-label', (current ? (zh ? '放大' : 'Enlarge') : zh ? '播放' : 'Play') + ' · ' + label);
    video.setAttribute('aria-label', names[0]);
    zoom.alt = label;
    viewer.setAttribute('aria-label', zh ? '实机截图' : 'Screenshots');
    viewer.querySelector('span')!.textContent = label;
    close.setAttribute('aria-label', zh ? '关闭' : 'Close');
    prev.setAttribute('aria-label', zh ? '上一张' : 'Previous screenshot');
    next.setAttribute('aria-label', zh ? '下一张' : 'Next screenshot');
  };
  function select(n: number) {
    current = n;
    video.pause();
    video.hidden = true;
    poster.hidden = false;
    poster.classList.toggle('still', !!n);
    error.textContent = '';
    photo.hidden = false;
    photo.src = sources[n];
    if (viewer.open) zoom.src = sources[n];
    describe();
  }
  photo.onerror = () => {
    if (!current && photo.getAttribute('src') === art) photo.src = base + 'covers/' + id + '.webp';
    else {
      photo.hidden = true;
      error.textContent = zh ? '图片暂时无法显示' : 'Image unavailable';
    }
  };
  function unavailable() {
    if (current) return;
    video.hidden = true;
    poster.hidden = false;
    error.textContent = zh ? '视频暂时无法播放，可重试或浏览截图。' : 'Video unavailable. Retry or browse screenshots.';
  }
  video.onerror = unavailable;
  poster.onclick = () => {
    if (current) {
      zoom.src = sources[current];
      viewer.showModal();
      return;
    }
    error.textContent = '';
    poster.hidden = true;
    video.hidden = false;
    if (!video.src || video.error) video.src = dir + 'trailer.mp4';
    video.focus();
    void video.play().catch((reason) => {
      if (reason.name !== 'AbortError') unavailable();
    });
  };
  addEventListener('pagehide', () => video.pause());

  function step(by: number) {
    const first = viewer.open ? 1 : 0;
    const count = sources.length - first;
    select(first + ((current - first + by + count) % count));
    if (!viewer.open) thumbs[current].focus({ preventScroll: true });
  }
  prev.onclick = () => step(-1);
  next.onclick = () => step(1);
  close.onclick = () => viewer.close();
  viewer.onclick = (event) => {
    if (event.target === viewer) viewer.close();
  };
  for (const target of [reel, viewer]) {
    target.onkeydown = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
  }
  let touch: Touch | undefined;
  for (const surface of [poster, zoom]) {
    surface.ontouchstart = (event) => {
      touch = event.touches.length === 1 ? event.touches[0] : undefined;
    };
    surface.ontouchend = (event) => {
      if (!touch) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - touch.clientX;
      if (Math.abs(dx) > Math.max(46, Math.abs(end.clientY - touch.clientY) * 1.5)) {
        if (event.cancelable) event.preventDefault();
        step(dx < 0 ? 1 : -1);
      }
      touch = undefined;
    };
  }
  select(0);
  return (lang: Language) => {
    zh = lang === 'zh';
    describe();
  };
}
