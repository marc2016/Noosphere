import { h } from './dom.ts';

const OVERSCAN = 8;

/** A list that only renders the visible rows, with keyboard selection. */
export class VirtualList<T> {
  readonly element: HTMLElement;
  private readonly content: HTMLElement;
  private readonly rowHeight: number;
  private readonly renderRow: (item: T) => HTMLElement;
  private readonly onSelect: (item: T, clicked: boolean) => void;
  private items: readonly T[] = [];
  private selected = -1;
  private frame = 0;

  constructor(label: string, rowHeight: number, renderRow: (item: T) => HTMLElement, onSelect: (item: T, clicked: boolean) => void) {
    this.rowHeight = rowHeight;
    this.renderRow = renderRow;
    this.onSelect = onSelect;
    this.content = h('div', { className: 'list-content' });
    this.element = h('div', { className: 'list', tabIndex: 0, role: 'listbox', ariaLabel: label }, this.content);
    this.element.addEventListener('scroll', () => this.update());
    this.element.addEventListener('keydown', (event) => this.onKey(event));
    this.content.addEventListener('click', (event) => {
      const target = event.target as Element;
      // VS Code opens links itself.
      if (target.closest('a')) return;
      const row = target.closest<HTMLElement>('.row');
      if (row) this.choose(Number(row.dataset.index), true);
    });
    new ResizeObserver(() => this.update()).observe(this.element);
  }

  /** Shows the items. The array may grow later, followed by update(). */
  setItems(items: readonly T[]): void {
    this.items = items;
    this.selected = -1;
    this.update();
  }

  select(index: number, reveal: boolean): void {
    this.selected = index;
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
      row.ariaSelected = String(i === this.selected);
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
    if (!item || index === this.selected) return;
    const top = index * this.rowHeight;
    const { scrollTop, clientHeight } = this.element;
    if (top < scrollTop) this.element.scrollTop = top;
    else if (top + this.rowHeight > scrollTop + clientHeight) this.element.scrollTop = top + this.rowHeight - clientHeight;
    this.selected = index;
    this.update();
    this.onSelect(item, clicked);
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
    this.choose(Math.min(index, last));
  }
}
