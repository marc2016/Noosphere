import type { Commit, Hit, Ref } from '../types.ts';
import { S, day, dayAndTime, h } from './dom.ts';
import { GraphLayout, type GraphRow } from './graph.ts';
import { VirtualList } from './list.ts';

const ROW_HEIGHT = 24;
const LANE_WIDTH = 14;
const MAX_LANES = 12;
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
  private readonly empty = h('p', { className: 'placeholder', hidden: true });
  private rows: Row[] = [];
  private index = new Map<string, number>();
  private layout = new GraphLayout();
  private refs = new Map<string, Ref[]>();
  private lanes = 1;
  private hits: Map<string, Hit> | undefined;
  private selected: string | undefined;

  constructor(onSelect: (commit: Commit) => void) {
    this.list = new VirtualList(S.graph, ROW_HEIGHT, (row: Row) => this.renderRow(row), ({ commit }) => onSelect(commit));
    this.element = h('div', { className: 'view' }, this.empty, this.list.element);
    this.setMessage(S.loading);
  }

  get size(): number {
    return this.rows.length;
  }

  start(refs: Ref[]): void {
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
    this.list.element.style.setProperty('--graph-width', `${Math.min(this.lanes, MAX_LANES) * LANE_WIDTH + 8}px`);
    this.select(this.selected, false);
  }

  done(): void {
    if (!this.rows.length) this.setMessage(S.noCommits);
  }

  setMessage(message: string): void {
    this.empty.textContent = message;
    this.empty.hidden = !message;
    this.list.element.hidden = !!message;
  }

  commit(hash: string): Commit | undefined {
    const index = this.index.get(hash);
    return index === undefined ? undefined : this.rows[index]!.commit;
  }

  select(hash: string | undefined, reveal: boolean): void {
    this.selected = hash;
    this.list.select(this.index.get(hash ?? '') ?? -1, reveal);
  }

  /** Marks the hits of a search and dims all other commits. */
  setHits(hits: Map<string, Hit> | undefined): void {
    this.hits = hits;
    this.list.update();
  }

  private renderRow({ commit, graph }: Row): HTMLElement {
    const hit = this.hits?.get(commit.hash);
    const refs = this.refs.get(commit.hash) ?? [];
    return h(
      'div',
      { className: `graph-row${this.hits && !hit ? ' dimmed' : ''}` },
      drawLanes(graph),
      hit && hitBadge(hit),
      ...refs.map(refBadge),
      h('span', { className: 'subject', title: commit.subject }, commit.subject),
      h('span', { className: 'author' }, commit.author),
      h('span', { className: 'date', title: dayAndTime(commit.date) }, day(commit.date)),
    );
  }
}

export function refBadge(ref: Ref): HTMLElement {
  return h('span', { className: `ref ref-${ref.kind}${ref.current ? ' current' : ''}`, title: ref.name }, ref.name);
}

/** "+2 −1": how often the word was added and removed. */
export function hitBadge(hit: Hit): HTMLElement {
  const badge = h('span', { className: `hit-badge ${hit.kind}` });
  if (hit.kind === 'message') badge.append('✉');
  if (hit.added) badge.append(h('span', { className: 'plus' }, `+${hit.added}`));
  if (hit.removed) badge.append(h('span', { className: 'minus' }, `−${hit.removed}`));
  if (!badge.hasChildNodes()) badge.append('●');
  badge.title = { added: S.added, removed: S.removed, moved: S.movedHint, message: S.scopeMessage }[hit.kind];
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
