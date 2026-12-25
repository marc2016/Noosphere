import type { Ref } from '../types.ts';
import { S, format, h } from './dom.ts';

const APPLY_DELAY = 250;

/** Menu that limits the graph and the search to some branches. */
export class BranchFilter {
  readonly element: HTMLElement;
  private readonly onChange: (refs: string[]) => void;
  private readonly button = h('button', { type: 'button', title: S.filterTitle, ariaHasPopup: 'dialog', onclick: () => this.toggle() });
  private readonly find = h('input', { type: 'search', placeholder: S.filterFind, ariaLabel: S.filterFind, oninput: () => this.renderOptions() });
  private readonly options = h('div', { className: 'filter-options' });
  private readonly reset = h('button', { type: 'button', className: 'link', onclick: () => this.change(() => this.chosen.clear()) }, S.filterReset);
  private readonly menu = h('div', { className: 'filter-menu', role: 'dialog', ariaLabel: S.filterTitle, hidden: true }, this.find, this.options, this.reset);
  private branches: Ref[] = [];
  private chosen = new Set<string>();
  private timer: number | undefined;

  constructor(onChange: (refs: string[]) => void) {
    this.onChange = onChange;
    this.element = h('div', { className: 'filter' }, this.button, this.menu);
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || this.menu.hidden) return;
      this.toggle(false);
      this.button.focus();
    });
    for (const type of ['pointerdown', 'focusin']) {
      document.addEventListener(type, (event) => {
        if (!this.element.contains(event.target as Node)) this.toggle(false);
      });
    }
    // A click into the editor around the webview does not arrive here.
    window.addEventListener('blur', () => this.toggle(false));
    this.renderButton();
  }

  get active(): boolean {
    return this.chosen.size > 0;
  }

  setRefs(refs: Ref[], chosen: string[]): void {
    this.branches = refs.filter((ref) => ref.kind !== 'tag');
    // A choice that has not been sent yet is newer than the one reported.
    if (this.timer === undefined) this.chosen = new Set(chosen);
    this.renderButton();
    this.renderOptions();
  }

  private toggle(open = this.menu.hidden): void {
    this.menu.hidden = !open;
    this.button.ariaExpanded = String(open);
    if (!open) return;
    this.find.value = '';
    this.renderOptions();
    this.find.focus();
  }

  private change(edit: () => void): void {
    edit();
    this.renderButton();
    this.renderOptions();
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.onChange([...this.chosen]);
    }, APPLY_DELAY);
  }

  private renderButton(): void {
    const { size } = this.chosen;
    const only = size === 1 ? this.branches.find((ref) => this.chosen.has(ref.id))?.name : undefined;
    this.button.textContent = `${only ?? (size ? format(S.filterCount, size) : S.filterAll)} ▾`;
    this.element.classList.toggle('active', size > 0);
    this.reset.disabled = !size;
  }

  private renderOptions(): void {
    // The checkbox in use is replaced below and must keep the focus.
    const focused = (document.activeElement as HTMLElement | null)?.dataset.ref;
    const text = this.find.value.toLowerCase();
    const group = (title: string, isRemote: boolean) => {
      const refs = this.branches.filter((ref) => (ref.kind === 'remote') === isRemote && ref.name.toLowerCase().includes(text));
      return refs.length ? [h('h3', {}, title), ...refs.map((ref) => this.option(ref))] : [];
    };
    const { scrollTop } = this.options;
    this.options.replaceChildren(...group(S.branches, false), ...group(S.remotes, true));
    this.options.scrollTop = scrollTop;
    if (focused) [...this.options.querySelectorAll('input')].find((input) => input.dataset.ref === focused)?.focus();
  }

  private option(ref: Ref): HTMLElement {
    const box = h('input', { type: 'checkbox', checked: this.chosen.has(ref.id) });
    box.dataset.ref = ref.id;
    box.addEventListener('change', () =>
      this.change(() => {
        if (box.checked) this.chosen.add(ref.id);
        else this.chosen.delete(ref.id);
      }),
    );
    return h('label', {}, box, ref.name);
  }
}
