import { availableKeywords, complete, insertAuthor, insertKeyword, type Edit, type Keyword } from '../input.ts';
import type { RecentSearch } from '../types.ts';
import { S, h, highlight } from './dom.ts';

const MAX_AUTHORS = 8;

interface Handlers {
  /** Authors by the number of their commits, most first. */
  authors(): [name: string, commits: number][];
  /** The text of the field was changed by a pick. */
  edited(): void;
  search(search: RecentSearch): void;
  /** Removes one recent search, or all of them. */
  forget(text?: string): void;
}

interface Option {
  element: HTMLElement;
  pick(): void;
  remove?(): void;
}

const KEYWORD_TEXTS: Record<Keyword, [hint: string, example: string]> = {
  'code:': [S.codeHint, S.codeExample],
  'file:': [S.fileHint, 'file:src/'],
  'author:': [S.authorHint, 'author:Ben'],
  'since:': [S.sinceHint, 'since:2026-01'],
  'until:': [S.untilHint, 'until:2026'],
};

/** The list at the search field: keywords, authors and recent searches. */
export class SearchList {
  readonly element = h('div', { id: 'search-list', className: 'search-list', role: 'listbox', ariaLabel: S.suggestions, hidden: true });
  private readonly input: HTMLInputElement;
  private readonly handlers: Handlers;
  private recent: RecentSearch[] = [];
  private options: Option[] = [];
  private active = -1;
  /** Whether the list was opened on purpose and shows everything, not only what fits the typed text. */
  private full = false;

  constructor(input: HTMLInputElement, handlers: Handlers) {
    this.input = input;
    this.handlers = handlers;
    input.autocomplete = 'off';
    input.role = 'combobox';
    input.ariaAutoComplete = 'list';
    input.setAttribute('aria-controls', this.element.id);
    input.addEventListener('click', () => this.open());
    input.addEventListener('input', () => this.show(!input.value.trim()));
    input.addEventListener('keydown', (event) => this.key(event));
    input.addEventListener('blur', () => this.close());
    // The field keeps the focus, so that typing goes on after a pick.
    this.element.addEventListener('pointerdown', (event) => event.preventDefault());
    this.close();
  }

  setRecent(searches: RecentSearch[]): void {
    this.recent = searches;
    if (!this.element.hidden) this.show(this.full);
  }

  /** Shows what can be added at any time, and the recent searches. */
  open(): void {
    // At "author:" the names are of more use.
    this.show('keywords' in complete(this.input.value, this.caret));
  }

  close(): void {
    this.element.hidden = true;
    this.input.ariaExpanded = 'false';
    this.setActive(-1);
  }

  private get caret(): number {
    return this.input.selectionStart ?? this.input.value.length;
  }

  private show(full: boolean): void {
    this.full = full;
    this.options = [];
    const { value } = this.input;
    const completion = complete(value, this.caret);
    const content: HTMLElement[] = [];
    if (full || 'keywords' in completion) {
      const keywords = full || !('keywords' in completion) ? availableKeywords(value) : completion.keywords;
      if (keywords.length) content.push(this.group(S.narrow, keywords.map((keyword) => this.keyword(keyword))));
    } else {
      const names = this.authors(completion.author);
      if (names.length) content.push(this.group(S.authors, names));
    }
    const recent = full ? this.recent.filter(({ text }) => text !== value.trim()) : [];
    if (recent.length) {
      const clear = h('button', { type: 'button', className: 'link', tabIndex: -1, onclick: () => this.handlers.forget() }, S.forgetAll);
      content.push(this.group(S.recent, recent.map((search) => this.recentSearch(search)), clear));
    }
    this.element.replaceChildren(...content);
    this.element.hidden = !content.length;
    this.input.ariaExpanded = String(!this.element.hidden);
    this.setActive(-1);
  }

  private group(title: string, options: Option[], extra?: HTMLElement): HTMLElement {
    this.options.push(...options);
    return h('div', { role: 'group', ariaLabel: title }, h('div', { className: 'group-title' }, h('span', {}, title), extra), ...options.map(({ element }) => element));
  }

  private option(children: (Node | string | false)[], pick: () => void, remove?: () => void): Option {
    const element = h('div', { className: 'option', role: 'option', ariaSelected: 'false', onclick: pick }, ...children);
    const option: Option = { element, pick, ...(remove && { remove }) };
    element.addEventListener('pointermove', () => this.setActive(this.options.indexOf(option)));
    return option;
  }

  private keyword(keyword: Keyword): Option {
    const [hint, example] = KEYWORD_TEXTS[keyword];
    return this.option([h('b', { className: 'keyword' }, keyword), h('span', {}, hint), h('span', { className: 'label' }, example)], () =>
      this.edit(insertKeyword(this.input.value, this.caret, keyword)),
    );
  }

  private authors(text: string): Option[] {
    const pattern = new RegExp(text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&') || '(?!)', 'giu');
    const names = this.handlers.authors().filter(([name]) => !text || name.search(pattern) >= 0);
    // Names that start with the text come first.
    const starts = ([name]: [string, number]) => name.toLowerCase().startsWith(text.toLowerCase());
    return [...names.filter(starts), ...names.filter((name) => !starts(name))]
      .slice(0, MAX_AUTHORS)
      .map(([name, commits]) =>
        this.option(
          [h('span', {}, ...highlight(name, pattern).map((part) => part || '')), h('span', { className: 'label' }, commits.toLocaleString(document.documentElement.lang))],
          () => this.edit(insertAuthor(this.input.value, this.caret, name)),
        ),
      );
  }

  private recentSearch(search: RecentSearch): Option {
    const remove = () => this.handlers.forget(search.text);
    const button = h('button', { type: 'button', className: 'icon', tabIndex: -1, title: S.forget, ariaLabel: S.forget }, '✕');
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      remove();
    });
    return this.option(
      [
        h('span', { className: 'recent-text', title: search.text }, search.text),
        search.matchCase && h('span', { className: 'label', title: S.matchCase }, 'Aa'),
        search.wholeWord && h('span', { className: 'label whole-word', title: S.wholeWord }, 'ab'),
        button,
      ],
      () => {
        this.close();
        this.handlers.search(search);
      },
      remove,
    );
  }

  private edit({ text, caret }: Edit): void {
    this.input.value = text;
    this.input.focus();
    this.input.setSelectionRange(caret, caret);
    this.handlers.edited();
    // Offers the names after "author:". Otherwise it is time to type.
    if ('author' in complete(text, caret)) this.show(false);
    else this.close();
  }

  private setActive(index: number): void {
    this.active = index;
    for (const [i, { element }] of this.options.entries()) {
      element.ariaSelected = String(i === index);
      element.id = i === index ? 'search-list-active' : '';
    }
    if (index < 0) this.input.removeAttribute('aria-activedescendant');
    else this.input.setAttribute('aria-activedescendant', 'search-list-active');
  }

  private key(event: KeyboardEvent): void {
    if (event.isComposing) return;
    const { key } = event;
    if (this.element.hidden) {
      if (key !== 'ArrowDown') return;
      this.open();
    }
    const option = this.options[this.active];
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      // Between the last and the first option, no option is active and Enter searches.
      const count = this.options.length + 1;
      this.setActive(((this.active + 1 + (key === 'ArrowDown' ? 1 : count - 1)) % count) - 1);
      this.options[this.active]?.element.scrollIntoView({ block: 'nearest' });
    } else if (key === 'Escape') this.close();
    else if (key === 'Enter' && option) option.pick();
    else if (key === 'Delete' && option?.remove) option.remove();
    else return;
    event.preventDefault();
  }
}
