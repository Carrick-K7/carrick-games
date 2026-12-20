import { frameLabels, recentLimit, type FrameInfo } from './archive';

export const star =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.7 3 6.1 6.8 1-4.9 4.8 1.1 6.7-6-3.1-6 3.1 1.1-6.7-4.9-4.8 6.8-1z"/></svg>';
export const starLabel = (favorite: boolean, zh: boolean) =>
  favorite ? (zh ? '取消收藏' : 'Remove from favorites') : zh ? '收藏本局' : 'Add to favorites';

export class Library {
  readonly root = document.createElement('section');
  private recent = true;
  private entries: FrameInfo[] = [];
  private zh = false;
  private error = false;

  constructor(
    back: () => void,
    private actions: { open(entry: FrameInfo): void; favorite(entry: FrameInfo): void },
  ) {
    const root = this.root;
    root.className = 'snk-library';
    root.hidden = true;
    root.innerHTML = `
      <button class="snk-back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg><span></span></button>
      <h2></h2>
      <div class="snk-segment"><button data-filter="recent"></button><button data-filter="stars"></button></div>
      <div class="snk-saved"></div>
      <p role="status"></p>`;
    root.querySelector<HTMLButtonElement>('.snk-back')!.onclick = back;
    root.querySelectorAll('button[data-filter]').forEach((button) => {
      button.addEventListener('click', () => {
        this.recent = button.getAttribute('data-filter') === 'recent';
        this.render(this.entries, this.zh, this.error);
      });
    });
  }
  render(entries: FrameInfo[], zh: boolean, error: boolean) {
    this.entries = entries;
    this.zh = zh;
    this.error = error;
    const root = this.root;
    const active = document.activeElement as HTMLElement | null;
    const focusId = active?.parentElement?.dataset.frameId;
    root.querySelector('.snk-back span')!.textContent = zh ? '开始页' : 'Home';
    root.querySelector('h2')!.textContent = zh ? '历史对局' : 'My matches';
    const stars = entries.filter((f) => f.favorite);
    const tabs = root.querySelectorAll('button[data-filter]');
    tabs[0].textContent = zh ? '全部' : 'All';
    tabs[1].textContent = (zh ? '收藏' : 'Favorites') + ' · ' + stars.length;
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(this.recent === (i === 0))));
    const list = root.querySelector<HTMLElement>('.snk-saved')!;
    list.replaceChildren();
    const shown = this.recent ? entries : stars;
    for (const f of shown) {
      const row = document.createElement('div');
      row.dataset.frameId = f.id;
      row.innerHTML =
        `<button class="snk-open"><span></span><strong></strong><time></time><small></small></button><button class="snk-star">` +
        star +
        '</button>';
      const info = frameLabels(f, zh);
      row.querySelector('span')!.textContent = info.mode + ' · ' + info.frame;
      row.querySelector('strong')!.textContent = info.result;
      row.querySelector('time')!.textContent = info.date;
      row.querySelector('small')!.textContent = info.shots;
      const open = row.querySelector('button')!;
      open.onclick = () => this.actions.open(f);
      const save = row.querySelector<HTMLButtonElement>('.snk-star')!;
      save.setAttribute('aria-pressed', String(f.favorite));
      save.setAttribute('aria-label', (save.title = starLabel(f.favorite, zh)));
      save.onclick = () => this.actions.favorite(f);
      list.append(row);
      if (focusId === f.id) (active?.classList.contains('snk-star') ? save : open).focus({ preventScroll: true });
    }
    if (focusId && !root.contains(document.activeElement)) (tabs[this.recent ? 0 : 1] as HTMLElement).focus();
    if (!shown.length && !error) {
      const hint = document.createElement('p');
      hint.textContent = this.recent
        ? zh
          ? '打完第一杆，就能在这里回看。'
          : 'Play a shot to start your history.'
        : zh
          ? '点亮对局旁的星标，即可在这里回看。'
          : 'Select the star beside a match to keep it here.';
      list.append(hint);
    }
    root.querySelector('[role=status]')!.textContent = error
      ? zh
        ? '无法读写本机回放，请检查浏览器存储空间。'
        : 'Unable to access recordings. Check browser storage.'
      : zh
        ? '本浏览器保留最近 ' + recentLimit + ' 局，收藏的对局另行保留。'
        : 'This browser keeps your last ' + recentLimit + ' matches plus favorites.';
  }
}
