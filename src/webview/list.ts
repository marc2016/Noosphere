import { h } from './dom.ts';

const OVERSCAN = 8;

/** A list that only renders the visible rows, with keyboard selection. */
export class VirtualList<T> {
  readonly element: HTMLElement;
  private readonly content: HTMLElement;
  private readonly rowHeight: number;
  private readonly renderRow: (item: T) => HTMLElement;
  private readonly onSelect: (item: T, clicked: boolean) => void;
  private readonly onSelectMany: ((items: T[], active: T) => void) | undefined;
  private items: readonly T[] = [];
  /** The row the keyboard is on. */
  private selected = -1;
  /** All selected rows. Only a list with onSelectMany can have more than one. */
  private chosen = new Set<number>();
  /** Where a selection with Shift starts. */
  private anchor = -1;
  private frame = 0;

  /** With onSelectMany, several rows can be selected. It gets them from top to bottom, and the one chosen last. */
  constructor(
    label: string,
    rowHeight: number,
    renderRow: (item: T) => HTMLElement,
    onSelect: (item: T, clicked: boolean) => void,
    onSelectMany?: (items: T[], active: T) => void,
  ) {
    this.rowHeight = rowHeight;
    this.renderRow = renderRow;
    this.onSelect = onSelect;
    this.onSelectMany = onSelectMany;
    this.content = h('div', { className: 'list-content' });
    this.element = h('div', { className: 'list', tabIndex: 0, role: 'listbox', ariaLabel: label }, this.content);
    if (onSelectMany) this.element.ariaMultiSelectable = 'true';
    this.element.addEventListener('scroll', () => this.update());
    this.element.addEventListener('keydown', (event) => this.onKey(event));
    this.content.addEventListener('click', (event) => {
      const target = event.target as Element;
      // VS Code opens links itself.
      if (target.closest('a')) return;
      const row = target.closest<HTMLElement>('.row');
      if (!row) return;
      const index = Number(row.dataset.index);
      if (this.onSelectMany && event.shiftKey) this.extend(index);
      else if (this.onSelectMany && isToggle(event)) this.toggle(index);
      else this.choose(index, true);
    });
    new ResizeObserver(() => this.update()).observe(this.element);
  }

  /** Shows the items. The array may grow later, followed by update(). */
  setItems(items: readonly T[]): void {
    this.items = items;
    this.selected = this.anchor = -1;
    this.chosen.clear();
    this.update();
  }

  select(index: number, reveal: boolean): void {
    this.selectMany(index < 0 ? [] : [index], index, reveal);
  }

  selectMany(indexes: number[], index: number, reveal: boolean): void {
    this.chosen = new Set(indexes);
    this.selected = this.anchor = index;
    if (reveal && index >= 0) this.reveal(index);
    this.update();
  }

  /** Scrolls to a row that is out of sight. */
  reveal(index: number): void {
    const top = index * this.rowHeight;
    const { scrollTop, clientHeight } = this.element;
    this.content.style.height = `${this.items.length * this.rowHeight}px`;
    if (top < scrollTop || top + this.rowHeight > scrollTop + clientHeight) {
      this.element.scrollTop = top - (clientHeight - this.rowHeight) / 2;
    }
  }

  /** Renders on the next frame, so that bursts of changes cost little. */
  update(): void {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  private render(): void {
    const { scrollTop, clientHeight } = this.element;
    this.content.style.height = `${this.items.length * this.rowHeight}px`;
    const start = Math.max(0, Math.floor(scrollTop / this.rowHeight) - OVERSCAN);
    const end = Math.min(this.items.length, Math.ceil((scrollTop + clientHeight) / this.rowHeight) + OVERSCAN);
    const rows: HTMLElement[] = [];
    this.element.removeAttribute('aria-activedescendant');
    for (let i = start; i < end; i++) {
      const row = this.renderRow(this.items[i]!);
      row.classList.add('row');
      row.dataset.index = String(i);
      row.role = 'option';
      row.ariaSelected = String(this.chosen.has(i));
      row.style.top = `${i * this.rowHeight}px`;
      row.style.height = `${this.rowHeight}px`;
      if (i === this.selected) {
        row.id = 'selected-row';
        this.element.setAttribute('aria-activedescendant', row.id);
      }
      rows.push(row);
    }
    this.content.replaceChildren(...rows);
  }

  private choose(index: number, clicked = false): void {
    const item = this.items[index];
    if (!item || (index === this.selected && this.chosen.size === 1)) return;
    this.scrollTo(index);
    this.chosen = new Set([index]);
    this.selected = this.anchor = index;
    this.update();
    this.onSelect(item, clicked);
  }

  /** Adds a row to the selection or takes it out. The last one stays. */
  private toggle(index: number): void {
    const chosen = new Set(this.chosen);
    if (!chosen.delete(index)) chosen.add(index);
    if (!chosen.size) return;
    this.anchor = index;
    this.chooseMany(chosen, chosen.has(index) ? index : Math.min(...chosen));
  }

  /** Selects everything from the row chosen before up to this one. */
  private extend(index: number): void {
    if (!this.items[index]) return;
    if (this.anchor < 0) this.anchor = index;
    const [from, to] = [Math.min(this.anchor, index), Math.max(this.anchor, index)];
    this.chooseMany(new Set(Array.from({ length: to - from + 1 }, (_, i) => from + i)), index);
  }

  private chooseMany(chosen: Set<number>, index: number): void {
    this.scrollTo(index);
    this.chosen = chosen;
    this.selected = index;
    this.update();
    const items = [...chosen].sort((a, b) => a - b).map((i) => this.items[i]!);
    if (items.length === 1) this.onSelect(items[0]!, false);
    else this.onSelectMany!(items, this.items[index]!);
  }

  /** Scrolls just as far as needed to see a row. */
  private scrollTo(index: number): void {
    const top = index * this.rowHeight;
    const { scrollTop, clientHeight } = this.element;
    if (top < scrollTop) this.element.scrollTop = top;
    else if (top + this.rowHeight > scrollTop + clientHeight) this.element.scrollTop = top + this.rowHeight - clientHeight;
  }

  private onKey(event: KeyboardEvent): void {
    const page = Math.max(1, Math.floor(this.element.clientHeight / this.rowHeight) - 1);
    const last = this.items.length - 1;
    const target: Record<string, number> = {
      ArrowUp: Math.max(0, this.selected - 1),
      ArrowDown: this.selected + 1,
      PageUp: Math.max(0, this.selected - page),
      PageDown: this.selected + page,
      Home: 0,
      End: last,
    };
    const index = target[event.key];
    if (index === undefined) return;
    event.preventDefault();
    if (this.onSelectMany && event.shiftKey) this.extend(Math.min(index, last));
    else this.choose(Math.min(index, last));
  }
}

const isMac = navigator.platform.startsWith('Mac');

/** On a Mac, a click with Ctrl is a right-click. */
const isToggle = (event: MouseEvent) => event.metaKey || (event.ctrlKey && !isMac);
