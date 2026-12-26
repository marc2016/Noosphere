import type { ChangedFile, Commit, Comparison, ConflictCheck, FromWebview, Ref, RefKind } from '../types.ts';
import { CompareSearch } from './compareSearch.ts';
import { S, day, dayAndTime, format, h } from './dom.ts';
import { ConflictView } from './conflictView.ts';
import { fileList } from './files.ts';
import { hitBadge } from './graphView.ts';
import { VirtualList } from './list.ts';
import { hasJira, linked } from './tickets.ts';

type Mode = 'base' | 'direct';

/** Commits and files in which two branches or tags differ, or only the files. */
export class CompareView {
  readonly element: HTMLElement;
  readonly search: CompareSearch;
  private readonly send: (message: FromWebview) => void;
  private readonly sideA = h('select', { ariaLabel: S.base, onchange: () => this.run() });
  private readonly sideB = h('select', { ariaLabel: S.compareWith, onchange: () => this.run() });
  private readonly status = h('p', { className: 'placeholder', role: 'status' });
  private readonly tickets = h('button', { type: 'button', className: 'primary', hidden: true }, S.compareTickets);
  private readonly result = h('div', { className: 'compare-result', hidden: true });
  private readonly listA: VirtualList<Commit>;
  private readonly listB: VirtualList<Commit>;
  private readonly commits = h('div', { className: 'compare-commits' });
  private readonly titleA = h('h3');
  private readonly titleB = h('h3');
  private readonly equalA = h('p', { className: 'meta', hidden: true });
  private readonly equalB = h('p', { className: 'meta', hidden: true });
  private readonly emptyA = h('p', { className: 'placeholder' }, S.noneOnlyIn);
  private readonly emptyB = h('p', { className: 'placeholder' }, S.noneOnlyIn);
  private readonly mode = h('select', { ariaLabel: S.filesView, onchange: () => this.chooseMode() });
  private readonly note = h('p', { className: 'meta' });
  private readonly files = h('div', { className: 'compare-files' });
  private readonly conflicts = new ConflictView();
  private readonly merge = h('div', {}, this.conflicts.element);
  private refs = new Map<string, Ref>();
  private comparison: Comparison | undefined;
  /** Commits that make the same change on both sides, each with its counterpart. */
  private equal: Record<string, string> = {};
  private selected: string | undefined;
  private request = 0;
  private stale = true;
  private visible = false;
  private filesOnly = false;
  /** The files view answers "what is different", the comparison "what did the branch do". */
  private readonly modes: { all: Mode; filesOnly: Mode } = { all: 'base', filesOnly: 'direct' };

  constructor(
    send: (message: FromWebview) => void,
    onSelect: (commit: Commit, clicked: boolean) => void,
    showTickets: (a: string, b: string) => void,
    onSearchChange: () => void,
  ) {
    this.send = send;
    this.search = new CompareSearch(send, () => [this.name(this.sideA), this.name(this.sideB)], () => {
      this.renderCommits();
      onSearchChange();
    });
    this.listA = new VirtualList(S.base, 24, (commit: Commit) => this.commitRow(commit, this.sideB), (commit: Commit, clicked) => {
      this.choose(commit, this.listB, this.search.filter(this.comparison!.onlyB));
      onSelect(commit, clicked);
    });
    this.listB = new VirtualList(S.compareWith, 24, (commit: Commit) => this.commitRow(commit, this.sideA), (commit: Commit, clicked) => {
      this.choose(commit, this.listA, this.search.filter(this.comparison!.onlyA));
      onSelect(commit, clicked);
    });
    this.commits.append(
      h('section', {}, this.titleA, this.equalA, this.emptyA, this.listA.element),
      h('section', {}, this.titleB, this.equalB, this.emptyB, this.listB.element),
    );
    this.result.append(
      this.search.element,
      this.commits,
      h('div', { className: 'compare-mode' }, this.mode, this.note),
      this.files,
    );
    const swap = h('button', { type: 'button', className: 'icon', title: S.swap, ariaLabel: S.swap }, '⇄');
    swap.addEventListener('click', () => {
      [this.sideA.value, this.sideB.value] = [this.sideB.value, this.sideA.value];
      this.run();
    });
    this.tickets.addEventListener('click', () => {
      if (this.comparison) showTickets(this.comparison.a, this.comparison.b);
    });
    this.element = h(
      'div',
      { className: 'view' },
      h('div', { className: 'compare-bar' }, h('label', {}, S.base, this.sideA), swap, h('label', {}, S.compareWith, this.sideB), this.tickets),
      this.merge,
      this.status,
      this.result,
    );
  }

  setVisible(visible: boolean, filesOnly: boolean): void {
    this.visible = visible;
    this.filesOnly = filesOnly;
    this.commits.hidden = this.merge.hidden = filesOnly;
    this.search.element.classList.toggle('files-only', filesOnly);
    this.renderTickets();
    this.renderFiles();
    if (visible && this.stale) this.run();
  }

  clearSelection(): void {
    this.selected = undefined;
    this.listA.select(-1, false);
    this.listB.select(-1, false);
  }

  setRefs(refs: Ref[]): void {
    const before = [this.sideA.value, this.sideB.value];
    this.refs = new Map(refs.map((ref) => [ref.id, ref]));
    const { a, b } = defaults(refs);
    [this.sideA, this.sideB].forEach((select, i) => {
      select.replaceChildren(
        group(S.branches, refs, ['head', 'branch']),
        group(S.remotes, refs, ['remote']),
        group(S.tags, refs, ['tag']),
      );
      const wanted = this.refs.has(before[i]!) ? before[i] : i ? b : a;
      if (wanted) select.value = wanted;
    });
    this.stale = true;
    if (this.visible) this.run();
  }

  show(id: number, comparison: Comparison | undefined, error: string | undefined): void {
    if (id !== this.request) return;
    this.comparison = comparison;
    this.status.textContent = error ?? '';
    this.status.hidden = !error;
    this.result.hidden = !comparison;
    this.renderTickets();
    if (!comparison) return;
    this.equal = {};
    this.selected = undefined;
    const { mergeBase } = comparison;
    this.renderCommits();
    this.search.setComparison(comparison);
    this.mode.replaceChildren(
      h('option', { value: 'base', disabled: !mergeBase }, format(S.sinceBase, this.name(this.sideB))),
      h('option', { value: 'direct' }, S.direct),
    );
    this.note.textContent = mergeBase ? format(S.commonAncestor, mergeBase.slice(0, 7)) : S.noMergeBase;
    this.renderFiles();
  }

  showConflicts(id: number, check: ConflictCheck | undefined, error: string | undefined): void {
    const a = this.refs.get(this.sideA.value);
    const b = this.refs.get(this.sideB.value);
    if (id !== this.request || !a || !b) return;
    if (!check) return this.conflicts.say(error ?? '');
    this.conflicts.show(check, a.name, b.name, ({ path, kind }) => {
      // The direct difference also knows the other name of a file that one side moved.
      const file = this.comparison?.filesDirect.find((file) => file.path === path || file.oldPath === path);
      const status = kind === 'deletedInA' ? 'A' : kind === 'deletedInB' ? 'D' : 'M';
      this.openDiff(a.hash, b.hash, [a.name, b.name], file ?? { path, status });
    });
  }

  /** Marks the commits that make the same change on both sides. They are found after the comparison. */
  showEqual(id: number, equal: Record<string, string>): void {
    if (id !== this.request || !this.comparison) return;
    this.equal = equal;
    this.update();
  }

  /** Draws everything that can hold a ticket again. */
  update(): void {
    this.renderTickets();
    this.listA.update();
    this.listB.update();
    if (this.comparison) this.renderTitles(this.comparison);
  }

  /** The files alone say nothing about tickets. */
  private renderTickets(): void {
    this.tickets.hidden = this.filesOnly || !this.comparison || !hasJira();
  }

  /** Fills both lists with all commits, or with those that the search found. */
  private renderCommits(): void {
    if (!this.comparison) return;
    const { onlyA, onlyB } = this.comparison;
    this.renderTitles(this.comparison);
    const fill = (list: VirtualList<Commit>, empty: HTMLElement, all: Commit[]) => {
      const found = this.search.filter(all);
      empty.hidden = !(list.element.hidden = !found.length);
      empty.textContent = all.length ? S.noHitsShort : S.noneOnlyIn;
      list.setItems(found);
      list.select(found.findIndex(({ hash }) => hash === this.selected), false);
    };
    fill(this.listA, this.emptyA, onlyA);
    fill(this.listB, this.emptyB, onlyB);
  }

  private renderTitles({ onlyA, onlyB }: Comparison): void {
    const render = (title: HTMLElement, note: HTMLElement, commits: Commit[], side: HTMLSelectElement, other: HTMLSelectElement) => {
      const count = (some: Commit[]) => some.filter(({ hash }) => !this.equal[hash]).length;
      const found = this.search.filter(commits);
      const equal = found.length - count(found);
      const text = this.search.current?.result
        ? format(S.onlyInFound, this.name(side), count(found), count(commits))
        : format(S.onlyIn, this.name(side), count(commits));
      title.replaceChildren(...linked(text));
      note.hidden = !equal;
      note.replaceChildren(h('span', { className: 'equal-mark' }, '='), ' ', ...linked(format(S.equalIn, equal, this.name(other))));
    };
    render(this.titleA, this.equalA, onlyA, this.sideA, this.sideB);
    render(this.titleB, this.equalB, onlyB, this.sideB, this.sideA);
  }

  /** Selects a commit in one list and points to its counterpart in the other. */
  private choose(commit: Commit, otherList: VirtualList<Commit>, others: Commit[]): void {
    this.selected = commit.hash;
    otherList.select(-1, false);
    const counterpart = this.equal[commit.hash];
    const index = others.findIndex(({ hash }) => hash === counterpart);
    if (index >= 0) otherList.reveal(index);
  }

  private commitRow(commit: Commit, other: HTMLSelectElement): HTMLElement {
    const hit = this.search.hit(commit.hash);
    const pattern = hit?.kind === 'commit' ? this.search.current?.pattern : undefined;
    const counterpart = this.equal[commit.hash];
    const label = counterpart && format(S.equalTo, counterpart.slice(0, 7), this.name(other));
    const pointedTo = !!this.selected && this.equal[this.selected] === commit.hash;
    return h(
      'div',
      { className: `graph-row${counterpart ? ' equal' : ''}${pointedTo ? ' counterpart' : ''}` },
      hit && hit.kind !== 'commit' && hitBadge(hit),
      h('span', { className: 'subject', title: commit.subject }, ...linked(commit.subject, pattern)),
      label && h('span', { className: 'equal-mark', role: 'img', title: label, ariaLabel: label }, '='),
      h('span', { className: 'author' }, commit.author),
      h('span', { className: 'date', title: dayAndTime(commit.date) }, day(commit.date)),
    );
  }

  private name(select: HTMLSelectElement): string {
    return this.refs.get(select.value)?.name ?? '';
  }

  private run(): void {
    const a = this.refs.get(this.sideA.value);
    const b = this.refs.get(this.sideB.value);
    this.stale = false;
    this.request++;
    this.result.hidden = true;
    this.conflicts.clear();
    this.comparison = undefined;
    this.search.setComparison(undefined);
    this.renderTickets();
    this.status.hidden = false;
    this.status.textContent = a && b ? S.loading : S.noCommits;
    if (!a || !b) return;
    this.send({ type: 'compare', id: this.request, a: a.hash, b: b.hash });
    if (a === b) return;
    this.conflicts.say(S.checkingMerge);
    this.send({ type: 'conflicts', id: this.request, a: a.hash, b: b.hash });
  }

  private chooseMode(): void {
    this.modes[this.filesOnly ? 'filesOnly' : 'all'] = this.mode.value as Mode;
    this.renderFiles();
  }

  private openDiff(from: string, to: string, labels: [string, string], { path, oldPath, status }: Pick<ChangedFile, 'path' | 'oldPath' | 'status'>): void {
    this.send({ type: 'openDiff', from, to, path, status, labels, ...(oldPath && { oldPath }) });
  }

  private renderFiles(): void {
    const { comparison } = this;
    if (!comparison) return;
    const direct = !comparison.mergeBase || this.modes[this.filesOnly ? 'filesOnly' : 'all'] === 'direct';
    this.mode.value = direct ? 'direct' : 'base';
    const from = direct ? comparison.a : comparison.mergeBase!;
    const labels: [string, string] = [direct ? this.name(this.sideA) : from.slice(0, 7), this.name(this.sideB)];
    const open = (file: ChangedFile) => this.openDiff(from, comparison.b, labels, file);
    this.files.replaceChildren(fileList(direct ? comparison.filesDirect : comparison.filesSinceBase, open));
  }
}

/** The main branch as base, against the checked-out or else the first other branch. */
function defaults(refs: Ref[]): { a?: string; b?: string } {
  const current = refs.find((ref) => ref.current) ?? refs[0];
  const others = refs.filter((ref) => ref !== current && ref.kind !== 'tag');
  const isMain = (ref: Ref | undefined) => !!ref && /^(.+\/)?(main|master)$/.test(ref.name);
  if (isMain(current)) return { a: current?.id, b: (others.find((ref) => !isMain(ref)) ?? others[0] ?? current)?.id };
  return { a: (others.find(isMain) ?? others[0] ?? current)?.id, b: current?.id };
}

function group(label: string, refs: Ref[], kinds: RefKind[]): HTMLElement | string {
  const options = refs.filter((ref) => kinds.includes(ref.kind)).map((ref) => h('option', { value: ref.id }, ref.name));
  return options.length ? h('optgroup', { label }, ...options) : '';
}
