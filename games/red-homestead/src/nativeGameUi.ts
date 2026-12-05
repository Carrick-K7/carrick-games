// SPDX-License-Identifier: GPL-3.0-or-later
import type { NativeProfile } from './nativeResources.js';
export interface NativeUiActions {
  files(files: FileList): void; inputPresentationChanged(): void;
  profile(value: NativeProfile): void; mode(value: 'temporary' | 'persistent'): void;
  backup(file: File): void; configuration(file: File): void; select(id: string): void; refresh(): void;
  clear(): void; run(event: MouseEvent): void; stop(): void; resume(): void; export(): void; retry(): void;
}
export interface NativeUiState {
  open: boolean; hidden: boolean; busy: boolean; run: boolean; stop: boolean; resume: boolean; export: boolean;
  profile: NativeProfile | null; mode: 'temporary' | 'persistent'; selectedId: string | null; message: string; error: boolean;
}
let installationSequence = 0;
function installationId(document: Document): string {
  let id: string;
  do { id = `rh-native-installation-${++installationSequence}`; } while (document.getElementById(id));
  return id;
}
function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag); if (text !== undefined) node.textContent = text; return node;
}
/** Resource/session management only. The original EXE owns its menus, sidebar and gameplay controls. */
export class NativeGameUi {
  readonly layer = element('div');
  readonly installation = element('input');
  private readonly panel = element('section');
  private readonly status = element('p');
  private readonly abort = new AbortController();
  private readonly localized: Array<{ node: HTMLElement; en: string; zh: string }> = [];
  private readonly controls: HTMLElement[] = [];
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly profile = element('select');
  private readonly mode = element('select');
  private readonly homes = element('select');
  private readonly name = element('input');
  private readonly downloads = element('div');
  constructor(root: HTMLElement, private readonly actions: NativeUiActions) {
    this.layer.className = 'rh-native-ui'; this.layer.dataset.nativeUi = 'true';
    this.panel.className = 'rh-native-panel'; this.panel.setAttribute('aria-label', 'Native resources and homes');
    this.layer.append(this.panel); root.append(this.layer);
    this.panel.addEventListener('scroll', () => actions.inputPresentationChanged(), { passive: true, signal: this.abort.signal });
    const title = element('h1'); this.text(title, 'Local original RA2', '本地原版 RA2'); this.panel.append(title);
    const scope = element('p'), notice = element('span'), limits = element('span');
    // Attribution is visible in the local launcher, not drawn on top of the original game.
    notice.lang = 'en'; notice.textContent = 'EA has not endorsed and does not support this product.';
    this.text(limits, 'The single-house map is experimental, NOT a complete peaceful mode.', '单人场景仍在验证，不是完整和平模式。');
    scope.append(notice, ' ', limits); this.panel.append(scope);
    const files = this.installation; files.type = 'file'; files.multiple = true; files.required = true;
    files.id = installationId(root.ownerDocument); files.setAttribute('webkitdirectory', ''); files.dataset.nativeField = 'installation';
    files.addEventListener('change', () => { if (files.files) actions.files(files.files); }, { signal: this.abort.signal });
    this.field(files, 'Local installation folder (required; never uploaded)', '本地原版安装目录（必选，不上传）');
    this.profile.dataset.nativeField = 'profile';
    this.option(this.profile, 'original', 'Original · temporary diagnosis only', '原版 · 仅临时诊断');
    this.option(this.profile, 'experimental-isle-single-house', 'Experimental Isle single-house · not fully peaceful', '实验 Isle 单人场景 · 非全面和平');
    this.option(this.profile, 'experimental-isle-gi-grizzly-construction', 'Experimental construction · only GI/Grizzly weapon slots disabled; other weapons remain', '实验建设 · 仅关闭 GI/灰熊的武器槽，其他武器仍存在');
    this.option(this.profile, 'experimental-soviet-isle-construction', 'Experimental Soviet construction · choose Soviet in New Campaign', '实验苏军建设 · 原版 New Campaign 选 Soviet（苏军）');
    this.profile.addEventListener('change', () => actions.profile(this.profile.value as NativeProfile), { signal: this.abort.signal });
    this.field(this.profile, 'Profile', '场景');
    this.mode.dataset.nativeField = 'mode'; this.option(this.mode, 'temporary', 'Temporary · discarded on close', '临时 · 关闭后不保留');
    this.option(this.mode, 'persistent', 'Experimental home · native saves in this browser', '实验家园 · 原生存档保留在此浏览器');
    this.mode.addEventListener('change', () => actions.mode(this.mode.value as 'temporary' | 'persistent'), { signal: this.abort.signal });
    this.field(this.mode, 'Storage mode', '存储方式');
    this.name.type = 'text'; this.name.maxLength = 80; this.name.value = 'Native home'; this.name.dataset.nativeField = 'name'; this.field(this.name, 'Home label', '家园名称');
    this.homes.dataset.nativeField = 'home'; this.homes.append(new Option('—', ''));
    this.homes.addEventListener('change', () => { if (this.homes.value) actions.select(this.homes.value); }, { signal: this.abort.signal });
    this.field(this.homes, 'Existing native sessions (listing does not take write ownership)', '已有原生会话（列举不取得写入权）');
    this.button('refresh', 'List homes', '列出家园', actions.refresh);
    for (const kind of ['backup', 'configuration'] as const) {
      const input = element('input'); input.type = 'file'; input.accept = kind === 'backup' ? '.cgrsav' : '.json'; input.dataset.nativeField = kind;
      input.addEventListener('change', () => { const file = input.files?.[0]; if (file) actions[kind](file); }, { signal: this.abort.signal });
      this.field(input, kind === 'backup' ? 'Import native backup as a NEW copy' : 'Matching configuration metadata', kind === 'backup' ? '导入原生备份为新副本' : '匹配的配置元数据');
    }
    this.button('clear', 'Clear selected restore', '清除待恢复选择', actions.clear);
    const warning = element('p'); this.text(warning,
      'First use the ORIGINAL Save menu and see its success. Stop/flush is NOT Save and cannot prove a complete multi-write world. After mounting a restore, use the original Load menu. No cloud sync.',
      '请先在原版 Save 菜单保存并看到成功提示。Stop/flush 不是 Save，也不证明多笔写入已构成完整世界；挂载恢复后仍须使用原版 Load。没有云同步。'); this.panel.append(warning);
    const old = element('p'); this.text(old, '0.1 city saves remain untouched; they cannot become native SAV files. Original resources and derived maps are not included in backups.', '0.1 城市数据保持不动，不能转换为原生 SAV。备份不包含原始资源或派生地图。'); this.panel.append(old);
    this.button('run', 'Run original program', '运行原程序', event => actions.run(event));
    this.button('stop', 'Cancel / end session (does not Save)', '取消 / 结束会话（不会代为保存）', actions.stop);
    this.button('resume', 'Return to the same original program', '返回同一原程序', actions.resume);
    this.button('export', 'Export committed files + configuration after Stop', '停止后导出已提交文件及配置', actions.export);
    this.button('retry', 'Retry owned runtime assets', '重试本游戏运行工件', actions.retry);
    this.status.setAttribute('role', 'status'); this.status.setAttribute('aria-live', 'polite'); this.status.dataset.nativeStatus = 'true';
    this.panel.append(this.status, this.downloads);
  }
  private text(node: HTMLElement, en: string, zh: string) { this.localized.push({ node, en, zh }); node.textContent = en; }
  private option(select: HTMLSelectElement, value: string, en: string, zh: string) {
    const option = element('option'); option.value = value; this.text(option, en, zh); select.append(option);
  }
  private field(control: HTMLInputElement | HTMLSelectElement, en: string, zh: string) {
    const label = element('label'), title = element('span'); this.text(title, en, zh);
    if (control.id) label.htmlFor = control.id;
    label.append(title, control); this.panel.append(label); this.controls.push(control);
  }
  private button(id: string, en: string, zh: string, action: (event: MouseEvent) => void) {
    const button = element('button'); button.type = 'button'; button.dataset.nativeAction = id; this.text(button, en, zh);
    button.addEventListener('click', event => { event.stopPropagation(); action(event); }, { signal: this.abort.signal });
    this.buttons.set(id, button); this.panel.append(button);
  }
  language(zh: boolean) { for (const item of this.localized) item.node.textContent = zh ? item.zh : item.en; }
  theme(dark: boolean) { this.layer.dataset.nativeTheme = dark ? 'dark' : 'light'; }
  get label(): string { return this.name.value.trim() || 'Native home'; }
  setHomes(rows: readonly { sessionId: string; label: string; revision: number }[]) {
    const selected = this.homes.value; this.homes.replaceChildren(new Option('—', ''));
    for (const row of rows) this.homes.add(new Option(`${row.label} · r${row.revision}`, row.sessionId));
    this.homes.value = selected;
  }
  update(state: NativeUiState) {
    this.layer.hidden = state.hidden || !state.open; this.layer.inert = state.hidden;
    this.profile.value = state.profile ?? ''; this.mode.value = state.profile ? state.mode : ''; this.homes.value = state.selectedId ?? '';
    for (const control of this.controls) (control as HTMLInputElement).disabled = state.busy;
    this.mode.disabled = state.busy || state.profile === null;
    (this.mode.options[1] as HTMLOptionElement).disabled = state.profile === 'original' || state.profile === null;
    for (const [key, button] of this.buttons) button.disabled = key === 'run' ? !state.run : key === 'stop' ? !state.stop
      : key === 'resume' ? !state.resume : key === 'export' ? !state.export : state.busy;
    this.status.textContent = state.message; this.status.dataset.error = String(state.error);
  }
  downloadsReady(links: readonly { label: string; url: string; name: string }[]) {
    this.downloads.replaceChildren();
    for (const link of links) { const anchor = element('a', link.label); anchor.href = link.url; anchor.download = link.name; this.downloads.append(anchor); }
  }
  safeArea(area: { top: number; right: number; bottom: number; left: number }) {
    for (const [edge, value] of Object.entries(area)) this.layer.style.setProperty(`--native-safe-${edge}`, `${Math.max(0, value)}px`);
  }
  destroy() { this.abort.abort(); this.layer.remove(); }
}
