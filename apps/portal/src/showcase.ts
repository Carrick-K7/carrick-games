import { library } from './library';

const number = (value: number) => String(value).padStart(2, '0');

// Keep the game link usable while the larger, optional backdrop is in flight.
function backdrop(id: string) {
  const scene = document.createElement('div');
  scene.className = 'scene';
  if (id === 'poker') {
    // The three face cards share a single, game-owned court illustration.
    for (const rank of ['J', 'Q', 'K']) {
      const card = document.createElement('div');
      card.textContent = rank;
      scene.append(card);
    }
    return scene;
  }
  const image = new Image();
  image.alt = '';
  image.fetchPriority = 'high';
  image.onload = () => image.classList.add('ready');
  image.onerror = () => {
    image.onerror = null;
    image.src = import.meta.env.BASE_URL + 'covers/' + id + '.webp';
  };
  image.src = import.meta.env.BASE_URL + 'scenes/' + id + '.webp';
  scene.append(image);
  return scene;
}

export function showcase(select: (index: number) => void) {
  const stage = document.querySelector<HTMLElement>('#showcase')!;
  const enter = stage.querySelector<HTMLAnchorElement>('#enter')!;
  const previous = stage.querySelector<HTMLButtonElement>('#previous')!;
  const next = stage.querySelector<HTMLButtonElement>('#next')!;
  const meter = stage.querySelector<HTMLElement>('.meter')!;
  const release = stage.querySelector('#release')!;
  // Stack the localized blurbs in a single grid cell. The longest one reserves
  // space so that browsing can never move the controls under the pointer.
  const descriptions = library.map(() => {
    const text = document.createElement('p');
    stage.querySelector('.descriptions')!.append(text);
    return text;
  });
  const logo = new Image();
  logo.alt = '';
  logo.onload = () => stage.querySelector('#game')!.classList.add('with-logo');
  stage.querySelector('#game')!.append(logo);
  meter.querySelector('span')!.textContent = number(library.length);
  let active = 0;

  function step(direction: number) {
    select((active + direction + library.length) % library.length);
  }
  previous.onclick = () => step(-1);
  next.onclick = () => step(1);
  stage.onkeydown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') step(-1);
    if (event.key === 'ArrowRight') step(1);
  };

  let swipe: PointerEvent | undefined;
  stage.onpointerdown = (event) => {
    if (event.pointerType !== 'touch' || !event.isPrimary || (event.target as Element).closest('button,a')) return;
    swipe = event;
  };
  stage.onpointercancel = () => (swipe = undefined);
  stage.onpointerup = (event) => {
    if (!swipe || swipe.pointerId !== event.pointerId) return;
    const dx = event.clientX - swipe.clientX;
    const dy = event.clientY - swipe.clientY;
    swipe = undefined;
    if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.5)) step(dx < 0 ? 1 : -1);
  };

  return {
    render(index: number, lang: 'zh' | 'en', version: string) {
      const zh = lang === 'zh';
      const [id, name, copy] = library[index];
      const { genre, feature } = copy[lang];
      active = index;
      if (stage.dataset.id !== id) {
        stage.dataset.id = id;
        stage.querySelector('#scenery')!.replaceChildren(backdrop(id));
        if (id === 'fps' && !logo.src) logo.src = import.meta.env.BASE_URL + 'scenes/fps.svg';
        stage.querySelector('strong')!.textContent = name;
        enter.href = '/' + id + '/';
        enter.dataset.launch = 'Carrick ' + name;
        meter.querySelector('b')!.textContent = number(index + 1);
        meter.style.setProperty('--progress', ((index + 1) / library.length) * 100 + '%');
      }
      stage.querySelector('.genre span')!.textContent = genre;
      stage.querySelector('.genre span + span')!.textContent = feature;
      descriptions.forEach((text, i) => {
        const blurb = library[i][2][lang].description;
        text.textContent = zh ? blurb.replace('。', '。\n') : blurb;
        text.classList.toggle('current', i === index);
      });
      const action = zh ? '进入游戏' : 'Play now';
      enter.querySelector('span')!.textContent = action;
      enter.setAttribute('aria-label', action + ' · Carrick ' + name);
      previous.title = zh ? '上一款游戏' : 'Previous game';
      next.title = zh ? '下一款游戏' : 'Next game';
      previous.setAttribute('aria-label', previous.title);
      next.setAttribute('aria-label', next.title);
      release.textContent = version;
    },
    updateVersion(index: number, version: string) {
      if (index === active) release.textContent = version;
    },
  };
}
