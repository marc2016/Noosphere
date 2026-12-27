import type { Commit, Hit, MenuContext, Ref } from '../types.ts';
import { S, dayAndTime, h, highlight, minute } from './dom.ts';
import { GraphLayout, type GraphRow } from './graph.ts';
import { VirtualList } from './list.ts';
import { linked } from './tickets.ts';

const ROW_HEIGHT = 24;
const LANE_WIDTH = 14;
const MAX_LANES = 12;
/** Leaves room for the column's title. */
const MIN_WIDTH = 54;
const LANE_COLORS = 6;
const SVG = 'http://www.w3.org/2000/svg';

interface Row {
  commit: Commit;
  graph: GraphRow;
}

/** The commit graph of all branches. */
export class GraphView {
  readonly element: HTMLElement;
  private readonly list: VirtualList<Row>;
  private readonly head = h(
    'div',
    { className: 'graph-row graph-head' },
    h('span', { className: 'lanes' }, S.graph),
    h('span', { className: 'subject' }, S.description),
    h('span', { className: 'date' }, S.date),
    h('span', { className: 'author' }, S.author),
    h('span', { className: 'hash' }, S.commit),
  );
  private readonly empty = h('p', { className: 'placeholder', hidden: true });
  private rows: Row[] = [];
  private index = new Map<string, number>();
  private layout = new GraphLayout();
  private refs = new Map<string, Ref[]>();
  private lanes = 1;
  private hits: Map<string, Hit> | undefined;
  private pattern: RegExp | undefined;
  /** The commit the keyboard is on, and all selected ones from top to bottom. */
  private selected: string | undefined;
  private chosen = new Set<string>();
  private mergeChosen = false;
  /** Whether a branch is checked out, not only a commit. */
  onBranch = false;

  /** Several commits are given from top to bottom, so none stands before its descendants. */
  constructor(onSelect: (commit: Commit, clicked: boolean) => void, onSelectMany: (commits: Commit[]) => void) {
    this.list = new VirtualList(
      S.graph,
      ROW_HEIGHT,
      (row: Row) => this.renderRow(row),
      ({ commit }, clicked) => {
        this.setSelected([commit.hash], commit.hash);
        onSelect(commit, clicked);
      },
      (rows, active) => {
        const commits = rows.map(({ commit }) => commit);
        this.setSelected(commits.map(({ hash }) => hash), active.commit.hash);
        onSelectMany(commits);
      },
    );
    this.element = h('div', { className: 'view graph-view' }, this.empty, this.head, this.list.element);
    this.setMessage(S.loading);
  }

  get size(): number {
    return this.rows.length;
  }

  start(refs: Ref[]): void {
    this.onBranch = refs.some((ref) => ref.current && ref.kind === 'branch');
    this.refs = Map.groupBy(refs, (ref) => ref.hash);
    this.rows = [];
    this.index = new Map();
    this.layout = new GraphLayout();
    this.lanes = 1;
    this.list.setItems(this.rows);
    this.setMessage(S.loading);
  }

  add(commits: Commit[]): void {
    for (const commit of commits) {
      const graph = this.layout.add(commit);
      this.lanes = Math.max(this.lanes, graph.lanes);
      this.index.set(commit.hash, this.rows.length);
      this.rows.push({ commit, graph });
    }
    if (this.rows.length) this.setMessage('');
    this.element.style.setProperty('--graph-width', `${Math.max(MIN_WIDTH, Math.min(this.lanes, MAX_LANES) * LANE_WIDTH + 8)}px`);
    this.showSelection(false);
  }

  done(): void {
    if (!this.rows.length) this.setMessage(S.noCommits);
  }

  setMessage(message: string): void {
    this.empty.textContent = message;
    this.empty.hidden = !message;
    this.list.element.hidden = this.head.hidden = !!message;
  }

  commit(hash: string): Commit | undefined {
    const index = this.index.get(hash);
    return index === undefined ? undefined : this.rows[index]!.commit;
  }

  /** Everyone who wrote a commit in the graph, with the number of commits, most first. */
  authors(): [string, number][] {
    const counts = new Map<string, number>();
    for (const { commit } of this.rows) counts.set(commit.author, (counts.get(commit.author) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  }

  /** Names of the branches and tags at a commit. */
  refNames(hash: string): string[] {
    return (this.refs.get(hash) ?? []).map((ref) => ref.name);
  }

  /** Draws the visible rows again. */
  update(): void {
    this.list.update();
  }

  select(hash: string | undefined, reveal: boolean): void {
    this.setSelected(hash === undefined ? [] : [hash], hash);
    this.showSelection(reveal);
  }

  /** Shows the selection in the list, as far as the graph contains it. */
  showSelection(reveal: boolean): void {
    this.setSelected([...this.chosen], this.selected);
    const rows = [...this.chosen].flatMap((hash) => this.index.get(hash) ?? []);
    this.list.selectMany(rows, this.index.get(this.selected ?? '') ?? -1, reveal);
  }

  /** The keyboard opens the context menu on the list, so the list stands for the selected commit. */
  private setSelected(hashes: string[], active: string | undefined): void {
    this.chosen = new Set(hashes);
    this.selected = active;
    this.mergeChosen = hashes.some((hash) => (this.commit(hash)?.parents.length ?? 0) > 1);
    const commit = this.commit(active ?? '');
    setContext(this.list.element, { preventDefaultContextMenuItems: true, ...(hashes.length > 1 && { hashes }), ...(commit && this.commitContext(commit)) });
  }

  /** A right-click on one of several selected commits is about all of them. Their ids come from the list. */
  private commitContext({ hash, parents }: Commit): MenuContext {
    if (this.chosen.size > 1 && this.chosen.has(hash)) return { noosphereTarget: 'commits', hash, merge: this.mergeChosen, onBranch: this.onBranch };
    return { noosphereTarget: 'commit', hash, merge: parents.length > 1, onBranch: this.onBranch };
  }

  /** Position of the selected commit among the hits, from 1, and their number. */
  hitPosition(): { at: number; count: number } {
    const rows = this.hitRows();
    return { at: rows.indexOf(this.index.get(this.selected ?? '') ?? -1) + 1, count: rows.length };
  }

  /** The hit below (1) or above (-1) the selected commit, starting over at the end. */
  nextHit(direction: 1 | -1): Commit | undefined {
    const rows = this.hitRows();
    const current = this.index.get(this.selected ?? '') ?? -1;
    const row = direction > 0 ? (rows.find((i) => i > current) ?? rows[0]) : (rows.findLast((i) => i < current) ?? rows.at(-1));
    return row === undefined ? undefined : this.rows[row]!.commit;
  }

  private hitRows(): number[] {
    return [...(this.hits?.keys() ?? [])].flatMap((hash) => this.index.get(hash) ?? []).sort((a, b) => a - b);
  }

  /** Marks the hits of a search and dims all other commits. */
  setHits(hits: Map<string, Hit> | undefined, pattern?: RegExp): void {
    this.hits = hits;
    this.pattern = pattern;
    this.list.update();
  }

  private renderRow({ commit, graph }: Row): HTMLElement {
    const hit = this.hits?.get(commit.hash);
    const pattern = hit?.kind === 'commit' ? this.pattern : undefined;
    const refs = this.refs.get(commit.hash) ?? [];
    const row = h(
      'div',
      { className: `graph-row${this.hits && !hit ? ' dimmed' : ''}` },
      drawLanes(graph),
      hit && hitBadge(hit),
      ...refs.map((ref) => refBadge(ref, graph.color)),
      h('span', { className: 'subject', title: commit.subject }, ...linked(commit.subject, pattern)),
      h('span', { className: 'date', title: dayAndTime(commit.date) }, minute(commit.date)),
      h('span', { className: 'author', title: commit.author }, ...(pattern ? highlight(commit.author, pattern) : [commit.author])),
      h('span', { className: 'hash' }, commit.hash.slice(0, 7)),
    );
    setContext(row, this.commitContext(commit));
    return row;
  }
}

/** Name of a branch or tag, in the color of its line. */
function refBadge(ref: Ref, color: number): HTMLElement {
  const badge = h('span', { className: `ref ref-${ref.kind} lane-${color % LANE_COLORS}${ref.current ? ' current' : ''}`, title: ref.name }, ...linked(ref.name));
  // A detached HEAD is not a target of its own, so the menu of the commit opens.
  if (ref.kind !== 'head') setContext(badge, { noosphereTarget: ref.kind, ref: ref.id, current: ref.current });
  return badge;
}

/** Tells VS Code what a right-click here is about. Inner elements win over outer ones. */
function setContext(element: HTMLElement, context: Partial<MenuContext> & { preventDefaultContextMenuItems?: boolean }): void {
  element.dataset.vscodeContext = JSON.stringify(context);
}

/** "+2 −1": how often the word was added and removed. */
export function hitBadge(hit: Hit): HTMLElement {
  const badge = h('span', { className: `hit-badge ${hit.kind}` });
  if (hit.added) badge.append(h('span', { className: 'plus' }, `+${hit.added}`));
  if (hit.removed) badge.append(h('span', { className: 'minus' }, `−${hit.removed}`));
  if (!badge.hasChildNodes()) badge.append('●');
  badge.title = { added: S.added, removed: S.removed, moved: S.movedHint, commit: S.scopeCommit }[hit.kind];
  return badge;
}

function drawLanes({ lane, color, segments }: GraphRow): Element {
  const svg = document.createElementNS(SVG, 'svg');
  svg.classList.add('lanes');
  svg.setAttribute('height', String(ROW_HEIGHT));
  svg.setAttribute('aria-hidden', 'true');
  const x = (index: number) => index * LANE_WIDTH + 10;
  const middle = ROW_HEIGHT / 2;
  for (const segment of segments) {
    const [y1, y2] = { upper: [0, middle], lower: [middle, ROW_HEIGHT], full: [0, ROW_HEIGHT] }[segment.part] as [number, number];
    const [x1, x2] = [x(segment.from), x(segment.to)];
    const path = document.createElementNS(SVG, 'path');
    // The curve is vertical at the row's edge, so it joins the next row smoothly.
    const curve = segment.part === 'upper' ? `C${x1} ${y2} ${x1} ${y2} ${x2} ${y2}` : `C${x2} ${y1} ${x2} ${y1} ${x2} ${y2}`;
    path.setAttribute('d', `M${x1} ${y1}${x1 === x2 ? `V${y2}` : curve}`);
    path.setAttribute('class', `lane lane-${segment.color % LANE_COLORS}`);
    svg.append(path);
  }
  const dot = document.createElementNS(SVG, 'circle');
  dot.setAttribute('cx', String(x(lane)));
  dot.setAttribute('cy', String(middle));
  dot.setAttribute('r', '4');
  dot.setAttribute('class', `dot lane-${color % LANE_COLORS}`);
  svg.append(dot);
  return svg;
}
