import type { Hit, HitKind, Presence } from '../types.ts';
import { S, day, dayAndTime, format, h, highlight } from './dom.ts';
import { fileIcon } from './fileIcon.ts';
import { hitBadge } from './graphView.ts';
import { VirtualList } from './list.ts';
import { linked } from './tickets.ts';

type Filter = 'all' | HitKind;

/** Search results: when a word was added and when it disappeared. */
export class HitsView {
  readonly element: HTMLElement;
  private readonly status = h('p', { className: 'placeholder', role: 'status' }, S.hitsIntro);
  private readonly summary = h('div', { className: 'summary', hidden: true });
  private readonly filters = h('div', { className: 'filters', hidden: true });
  private readonly list: VirtualList<Hit>;
  private readonly onSelect: (hit: Hit, clicked: boolean) => void;
  private pattern = /(?!)/g;
  private query = '';
  private content = true;
  private hits: Hit[] = [];
  private visible: Hit[] = [];
  private filter: Filter = 'all';

  constructor(onSelect: (hit: Hit, clicked: boolean) => void) {
    this.onSelect = onSelect;
    this.list = new VirtualList(S.hits, 46, (hit: Hit) => this.renderRow(hit), onSelect);
    this.list.element.hidden = true;
    this.element = h('div', { className: 'view' }, this.summary, this.filters, this.status, this.list.element);
  }

  start(query: string, pattern: RegExp, content: boolean): void {
    Object.assign(this, { query, pattern, content, hits: [], filter: 'all' });
    this.summary.hidden = this.filters.hidden = this.list.element.hidden = true;
    this.applyFilter();
    this.setStatus(format(S.searching, 0));
  }

  reset(): void {
    this.start('', /(?!)/g, true);
    this.setStatus(S.hitsIntro);
  }

  add(hits: Hit[]): void {
    this.hits.push(...hits);
    for (const hit of hits) if (this.filter === 'all' || hit.kind === this.filter) this.visible.push(hit);
    this.list.element.hidden = false;
    this.list.update();
    this.setStatus(format(S.searching, this.hits.length));
    this.renderFilters();
  }

  /** "filtered" is for the branch filter, "limited" for filters in the search itself. */
  done(presence: Presence | null, filtered: boolean, limited: boolean): void {
    const note = filtered ? S.filterActive : '';
    this.setStatus(this.hits.length ? note : filtered || limited ? `${S.noHitsShort}. ${note}` : format(S.noHits, this.query));
    if (!this.content || !this.hits.length) return;
    // Newest first, so the first match of a kind is its latest one.
    const removed = this.hits.find((hit) => hit.kind === 'removed');
    const added = this.hits.filter((hit) => hit.kind === 'added');
    this.summary.replaceChildren(
      this.fact(S.firstAdded, added.at(-1)),
      this.fact(S.lastAdded, added[0]),
      this.fact(S.lastRemoved, removed),
      presence
        ? h('div', { className: 'fact' }, h('span', { className: 'label' }, S.today), h('strong', {}, presence.files ? format(S.present, presence.lines, presence.files) : S.absent))
        : '',
    );
    this.summary.hidden = false;
  }

  /** The search ended early; what was found stays visible. */
  stop(message: string): void {
    this.setStatus(message || (this.hits.length ? '' : S.hitsIntro));
  }

  select(hash: string | undefined): void {
    this.list.select(this.visible.findIndex((hit) => hit.commit.hash === hash), false);
  }

  /** Draws the visible rows again. */
  update(): void {
    this.list.update();
  }

  private setStatus(text: string): void {
    this.status.textContent = text;
    this.status.hidden = !text;
  }

  private fact(label: string, hit: Hit | undefined): HTMLElement {
    if (!hit) return h('div', { className: 'fact' }, h('span', { className: 'label' }, label), h('strong', {}, S.never));
    const { commit } = hit;
    return h(
      'button',
      { className: 'fact', type: 'button', title: `${dayAndTime(commit.date)}\n${commit.subject}`, onclick: () => this.reveal(hit) },
      h('span', { className: 'label' }, label),
      h('strong', {}, day(commit.date)),
      h('span', { className: 'label' }, commit.author),
    );
  }

  private reveal(hit: Hit): void {
    if (!this.visible.includes(hit)) {
      this.filter = 'all';
      this.applyFilter();
      this.renderFilters();
    }
    this.onSelect(hit, true);
    this.list.select(this.visible.indexOf(hit), true);
  }

  private applyFilter(): void {
    this.visible = this.filter === 'all' ? [...this.hits] : this.hits.filter((hit) => hit.kind === this.filter);
    this.list.setItems(this.visible);
  }

  private renderFilters(): void {
    this.filters.hidden = !this.content;
    const names = { all: S.all, added: S.added, removed: S.removed, moved: S.moved };
    this.filters.replaceChildren(
      ...(Object.keys(names) as (keyof typeof names)[]).map((filter) => {
        const count = filter === 'all' ? this.hits.length : this.hits.filter((hit) => hit.kind === filter).length;
        return h(
          'button',
          {
            type: 'button',
            className: 'chip',
            ariaPressed: String(filter === this.filter),
            disabled: !count,
            onclick: () => {
              this.filter = filter;
              this.applyFilter();
              this.renderFilters();
            },
          },
          `${names[filter]} ${count}`,
        );
      }),
    );
  }

  private renderRow(hit: Hit): HTMLElement {
    const { commit } = hit;
    const file = hit.files[0];
    const line = file?.lines[0];
    return h(
      'div',
      { className: 'hit-row' },
      h(
        'div',
        { className: 'hit-title' },
        hitBadge(hit),
        h('span', { className: 'subject' }, ...linked(commit.subject, hit.kind === 'commit' ? this.pattern : undefined)),
        h('span', { className: 'author' }, ...(hit.kind === 'commit' ? highlight(commit.author, this.pattern) : [commit.author])),
        h('span', { className: 'date', title: dayAndTime(commit.date) }, day(commit.date)),
      ),
      h(
        'div',
        { className: 'hit-preview' },
        file && fileIcon(file.path),
        file && h('span', { className: 'path', title: file.path }, file.path),
        line ? h('code', { className: line.sign === '+' ? 'plus' : 'minus' }, ...highlight(line.text.trim(), this.pattern)) : file?.binary && S.binary,
        hit.files.length > 1 && h('span', { className: 'more' }, format(S.moreFiles, hit.files.length - 1)),
      ),
    );
  }
}
