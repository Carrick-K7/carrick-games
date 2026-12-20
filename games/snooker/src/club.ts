import type { Mode } from './engine';
import type { Preferences } from './preferences';
import type { FrameInfo } from './archive';
import { Library } from './library';

type ClubActions = {
  start(mode: Mode | 'resume'): void;
  watch(kind: 'frame' | 'classic'): void;
  browse(): void;
  open(entry: FrameInfo): void;
  favorite(entry: FrameInfo): void;
  change(setting: Partial<Preferences>): void;
};
type ClubState = {
  entries: FrameInfo[];
  archiveError: boolean;
  zh: boolean;
  dark: boolean;
  lobby: boolean;
  resume: boolean;
  shots: number;
  practice: boolean;
  replay: boolean;
  paceLocked: boolean;
  pending: boolean;
};
const rack =
  '<svg viewBox="0 0 40 36" aria-hidden="true"><circle cx="20" cy="6" r="5"/><circle cx="13" cy="18" r="5"/><circle cx="27" cy="18" r="5"/><circle cx="6" cy="30" r="5"/><circle cx="20" cy="30" r="5"/><circle cx="34" cy="30" r="5"/></svg>';
const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>';
const rewind = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5v6h6M3 11a9 9 0 1 1 2 7M12 8v5l3 2"/></svg>';
const menuIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h12"/></svg>';

// The host still owns the dialogs, language, focus, pause and navigation.
// Only Snooker's standalone entry adds this start screen and the table controls.
export class Club {
  private lobby = document.createElement('section');
  private options = document.createElement('section');
  private library: Library;
  private entry: HTMLElement;
  private tools = document.createElement('div');
  private help: HTMLButtonElement;
  private locale = document.createElement('button');
  private brand: HTMLAnchorElement;
  private title: HTMLElement;
  private refresh: ((state: ClubState) => void)[] = [];

  constructor(
    private app: HTMLElement,
    photo: string,
    private prefs: Preferences,
    actions: ClubActions,
  ) {
    const lobby = this.lobby;
    lobby.className = 'snk-lobby';
    lobby.setAttribute('aria-labelledby', 'snk-title');
    lobby.innerHTML = `
      <img class="snk-photo" alt="" loading="lazy" decoding="async" fetchpriority="high">
      <div class="snk-entry">
        <div class="snk-sign"></div>
        <h1 id="snk-title" lang="en">Snooker</h1>
        <div class="snk-camera"></div>
        <div class="snk-start">
          <button data-start="resume" hidden><span></span>${arrow}</button>
          <button data-watch="frame" hidden>${rewind}<span></span></button>
          <button data-start="ai"><span></span>${arrow}</button>
          <button data-start="practice"><span></span>${arrow}</button>
        </div>
        <div class="snk-films">
          <button data-library>${rewind}<span></span><small></small></button>
          <button data-watch="classic">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="m10 8 6 4-6 4z" fill="currentColor"/></svg>
            <span></span><small></small>
          </button>
        </div>
      </div>`;
    lobby.querySelector('img')!.src = photo;
    app.querySelector('#canvasWrapper')!.append(lobby);
    this.entry = lobby.querySelector<HTMLElement>('.snk-entry')!;
    this.library = new Library(() => this.back(), actions);
    lobby.append(this.library.root);
    lobby.querySelector<HTMLButtonElement>('[data-library]')!.onclick = () => {
      this.entry.hidden = true;
      this.library.root.hidden = false;
      lobby.classList.add('browsing');
      this.library.root.querySelector('button')!.focus();
      actions.browse();
    };
    const menu = app.querySelector<HTMLElement>('#overflowMenu')!;
    const trigger = app.querySelector('#overflowBtn')!;
    trigger.innerHTML = menuIcon;
    this.brand = app.querySelector<HTMLAnchorElement>('#siteBrand')!;
    this.brand.innerHTML = rack + ' CARRICK';
    lobby.querySelector('.snk-sign')!.append(this.brand);
    this.help = app.querySelector<HTMLButtonElement>('#helpBtn')!;
    this.help.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 2.9c-1 .5-1 1.1-1 2M12 17h.01"/></svg><span></span>';
    this.tools.className = 'snk-tools';
    this.locale.className = 'snk-locale';
    this.locale.onclick = () =>
      menu
        .querySelector<HTMLButtonElement>(
          document.documentElement.lang.startsWith('zh') ? '[data-lang=en]' : '[data-lang=zh]',
        )!
        .click();
    this.tools.append(this.locale, this.help);
    lobby.append(this.tools);
    const heading = menu.querySelector<HTMLElement>('#gameMenuTitle')!;
    heading.innerHTML = rack + '<span></span>';
    this.title = heading.querySelector('span')!;
    const options = this.options;
    options.className = 'snk-options';
    const body = menu.querySelector('.menu-body')!;
    body.prepend(options);
    const language = menu.querySelector('#languageMenuLabel')!.parentElement!;
    language.classList.add('snk-language');
    body.prepend(language);
    const guide = document.createElement('button');
    guide.className = 'snk-guide';
    guide.innerHTML = this.help.innerHTML;
    guide.onclick = () => this.help.click();
    language.append(guide);
    this.refresh.push(({ zh }) => {
      guide.querySelector('span')!.textContent = this.help.querySelector('span')!.textContent = zh
        ? '操作指南'
        : 'Controls';
      this.locale.textContent = zh ? 'English' : '中文';
      this.locale.lang = zh ? 'en' : 'zh-CN';
    });
    // Keep the portal link outside the match commands.
    body.append(menu.querySelector('.menu-game-switch')!);
    lobby.querySelectorAll<HTMLButtonElement>('[data-start]').forEach((button) => {
      button.onclick = () => actions.start(button.dataset.start as Mode | 'resume');
    });
    lobby.querySelectorAll<HTMLButtonElement>('[data-watch]').forEach((button) => {
      button.onclick = () => actions.watch(button.dataset.watch as 'frame' | 'classic');
    });

    const group = <K extends keyof Preferences>(
      key: K,
      label: [string, string],
      choices: [Preferences[K], string, string][],
      parent: Element = options,
    ) => {
      const row = document.createElement('div');
      row.className = 'snk-row';
      row.dataset.setting = key;
      row.setAttribute('role', 'group');
      row.innerHTML = '<span></span><div class="snk-segment"></div>';
      parent.append(row);
      const caption = row.querySelector('span')!;
      this.refresh.push(({ zh, practice, replay, paceLocked }) => {
        row.hidden = (replay && !['view', 'venue', 'sound'].includes(key)) || (key === 'difficulty' && practice);
        const locked = key === 'pace' && paceLocked;
        caption.textContent = label[Number(zh)] + (locked ? (zh ? ' · 本局锁定' : ' · Locked') : '');
        row.setAttribute('aria-label', caption.textContent);
      });
      for (const [value, en, cn] of choices) {
        const button = document.createElement('button');
        row.lastElementChild!.append(button);
        button.dataset.value = String(value);
        button.onclick = () => actions.change({ [key]: value });
        this.refresh.push(({ zh, pending, paceLocked }) => {
          const active = this.prefs[key] === value;
          button.textContent = zh ? cn : en;
          button.setAttribute('aria-pressed', String(active));
          button.disabled = pending || (key === 'pace' && paceLocked);
          if (parent === options && !button.disabled && !active) button.dataset.actionId = 'snooker-' + key;
          else delete button.dataset.actionId;
        });
      }
    };
    const cameras = (parent: Element) =>
      group(
        'view',
        ['Camera', '机位'],
        [
          ['smart', '3D Smart', '3D 智能'],
          ['table', '3D Table', '3D 全桌'],
          ['2d', '2D Top', '2D 俯视'],
        ],
        parent,
      );
    cameras(lobby.querySelector('.snk-camera')!);
    cameras(options);
    group(
      'venue',
      ['Venue', '场地'],
      [
        ['masters', 'Tournament arena', '比赛场馆'],
        ['club', 'Private room', '私人包间'],
      ],
    );
    group(
      'difficulty',
      ['Opponent', '电脑水平'],
      [
        ['easy', 'Easy', '休闲'],
        ['club', 'Club', '俱乐部'],
        ['expert', 'Expert', '高手'],
      ],
    );
    group(
      'pace',
      ['Cloth speed', '台速'],
      [
        ['standard', 'Standard', '标准'],
        ['fast', 'Fast', '快速'],
      ],
    );
    group(
      'guideLength',
      ['Aiming guide', '引导线'],
      [
        [0, 'Off', '关闭'],
        [35, 'Short', '短'],
        [100, 'Long', '长'],
        [500, 'Extra', '超长'],
      ],
    );
    group(
      'sound',
      ['Table sounds', '球桌音效'],
      [
        [true, 'On', '开启'],
        [false, 'Off', '关闭'],
      ],
    );
  }

  get browsing() {
    return !this.library.root.hidden;
  }
  back() {
    if (!this.browsing) return;
    this.entry.hidden = false;
    this.library.root.hidden = true;
    this.lobby.classList.remove('browsing');
    this.entry.querySelector<HTMLButtonElement>('[data-library]')!.focus({ preventScroll: true });
  }
  render(state: ClubState) {
    const { zh, lobby, resume, shots } = state;
    this.app.classList.toggle('snk-light', !state.dark);
    this.title.textContent = zh ? '斯诺克设置' : 'Snooker settings';
    this.lobby.hidden = !lobby;
    for (const fn of this.refresh) fn(state);
    if (!lobby) return;
    if (this.browsing) this.library.render(state.entries, zh, state.archiveError);
    const button = (selector: string, text: string, detail?: string) => {
      const el = this.lobby.querySelector<HTMLButtonElement>(selector)!;
      el.querySelector('span')!.textContent = text;
      if (detail) el.querySelector('small')!.textContent = detail;
      return el;
    };
    button('[data-start="resume"]', zh ? '继续本局' : 'Resume').hidden = !resume;
    button('[data-start="ai"]', zh ? '人机对战' : 'Play CPU');
    button('[data-start="practice"]', zh ? '自由练习' : 'Practice');
    button('[data-watch="classic"]', zh ? '经典对局' : 'Classic match', zh ? '1997 世锦赛 · 147' : '1997 Worlds · 147');
    button('[data-library]', zh ? '历史对局' : 'My matches', zh ? '最近与收藏' : 'History & favorites');
    const current = button('[data-watch="frame"]', zh ? '本局回放' : 'Frame replay');
    current.disabled = current.hidden = !shots;
  }

  dispose() {
    this.app.querySelector('.header-actions')?.prepend(this.brand, this.help);
    this.app.querySelector('.snk-guide')?.remove();
    const language = this.app.querySelector('.snk-language');
    if (language) {
      language.classList.remove('snk-language');
      this.app.querySelector('[data-menu-group=page]')?.prepend(language);
    }
    this.lobby.remove();
    this.options.remove();
  }
}
