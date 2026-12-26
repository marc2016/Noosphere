import { isLimited } from '../input.ts';
import { matcher } from '../matcher.ts';
import type { Commit, Comparison, FromWebview, Hit, Presence, SearchOptions, SidesResult } from '../types.ts';
import { S, format, h } from './dom.ts';

interface Search {
  options: SearchOptions;
  pattern: RegExp;
  running: boolean;
  /** What was typed, until it is sent for the first time and kept as a recent search. */
  text?: string;
  result?: SidesResult;
  error?: string;
}

/** A search within the two sides of a comparison: how often the word occurs on each, and the commits that changed it. */
export class CompareSearch {
  readonly element = h('div', { className: 'compare-search', role: 'status', hidden: true });
  private readonly send: (message: FromWebview) => void;
  private readonly names: () => [string, string];
  private readonly onChange: () => void;
  private search: Search | undefined;
  private comparison: Comparison | undefined;
  private request = 0;
  private hits = new Map<string, Hit>();

  constructor(send: (message: FromWebview) => void, names: () => [string, string], onChange: () => void) {
    this.send = send;
    this.names = names;
    this.onChange = onChange;
  }

  /** The search on display, also while it still waits for the comparison. */
  get current(): Readonly<Search> | undefined {
    return this.search;
  }

  start(options: SearchOptions, text: string): void {
    this.search = { options, pattern: matcher(options), running: true, text };
    this.run();
    this.changed();
  }

  /** Ends a running search. */
  cancel(): void {
    if (!this.search?.running) return;
    this.abort();
    this.search = undefined;
    this.changed();
  }

  clear(): void {
    if (!this.search) return;
    this.abort();
    this.search = undefined;
    this.changed();
  }

  /** Repeats the search for a new pair. Without one, it waits. */
  setComparison(comparison: Comparison | undefined): void {
    this.comparison = comparison;
    if (!this.search) return;
    this.abort();
    this.search.running = true;
    this.run();
    this.changed();
  }

  show(id: number, result: SidesResult | undefined, error: string | undefined): void {
    if (id !== this.request || !this.search?.running) return;
    Object.assign(this.search, { running: false, result, error });
    this.changed();
  }

  /** What the search found in a commit. */
  hit(hash: string): Hit | undefined {
    return this.hits.get(hash);
  }

  /** The commits to list: those that were found, or all without a finished search. */
  filter(commits: Commit[]): Commit[] {
    return this.search?.result ? commits.filter(({ hash }) => this.hits.has(hash)) : commits;
  }

  private run(): void {
    const { search, comparison } = this;
    if (!search) return;
    this.request++;
    search.result = search.error = undefined;
    if (!comparison) return;
    const { options, text } = search;
    this.send({ type: 'searchSides', id: this.request, options, a: comparison.a, b: comparison.b, ...(text !== undefined && { text }) });
    delete search.text;
  }

  private abort(): void {
    if (this.search?.running) this.send({ type: 'cancelSides' });
  }

  private changed(): void {
    const { a, b } = this.search?.result ?? {};
    this.hits = new Map([...(a?.hits ?? []), ...(b?.hits ?? [])].map((hit) => [hit.commit.hash, hit]));
    this.render();
    this.onChange();
  }

  private render(): void {
    const { search } = this;
    const { result } = search ?? {};
    const note = this.note();
    const [nameA, nameB] = this.names();
    this.element.replaceChildren(
      result && search?.options.scope === 'content' ? h('div', { className: 'sides' }, side(nameA, result.a.presence), side(nameB, result.b.presence)) : '',
      note ? h('p', { className: 'placeholder' }, note) : '',
    );
    this.element.hidden = !this.element.textContent;
  }

  private note(): string {
    if (!this.search) return '';
    const { running, error, options, result } = this.search;
    if (running) return S.searchingSides;
    if (error) return error;
    if (this.hits.size || !result) return '';
    // With a filter, or with different counts, another commit may well have changed the word.
    const { files, authors, since, until } = options;
    const isEqual = JSON.stringify(result.a.presence) === JSON.stringify(result.b.presence);
    return options.scope === 'content' && isEqual && !isLimited({ files, authors, since, until }) ? S.unchangedOnSides : S.noHitsShort;
  }
}

function side(name: string, presence: Presence | null): HTMLElement {
  return h('div', { className: 'fact' }, h('span', { className: 'label', title: name }, format(S.inSide, name)), h('strong', {}, occurrences(presence)));
}

function occurrences(presence: Presence | null): string {
  if (!presence?.files) return S.absentOnSide;
  const { lines, files } = presence;
  return format(S.occurrences, lines === 1 ? S.oneLine : format(S.lineCount, lines), files === 1 ? S.oneFile : format(S.fileCount, files));
}
