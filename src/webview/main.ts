import { CODE_PREFIX, isLimited, isSearchable, parseInput, type SearchInput } from '../input.ts';
import { matcher } from '../matcher.ts';
import type { Commit, CommitDetail, Containing, FromWebview, Hit, SearchFilters, SearchOptions, TicketRange, ToWebview, View } from '../types.ts';
import { CompareView } from './compareView.ts';
import { DetailView } from './detailView.ts';
import { S, day, format, h } from './dom.ts';
import { BranchFilter } from './branchFilter.ts';
import { setFileIcons } from './fileIcon.ts';
import { GraphView } from './graphView.ts';
import { HitsView } from './hitsView.ts';
import { hasJira, setJira, setNames } from './tickets.ts';
import { rangeContent } from './rangeView.ts';
import { selectionContent, type Selection } from './selectionView.ts';
import { SearchList } from './searchList.ts';
import { Toolbar } from './toolbar.ts';

declare function acquireVsCodeApi(): {
  postMessage(message: FromWebview): void;
};

const vscode = acquireVsCodeApi();
const send = (message: FromWebview) => vscode.postMessage(message);

let root: string | undefined;
/** A running refresh of the graph; the old one stays visible until it is done. */
let refresh: { start: Extract<ToWebview, { type: 'graphStart' }>; commits: Commit[] } | undefined;
let selected: { commit: Commit; detail?: CommitDetail; containing?: Containing } | undefined;
let search: { id: number; options: SearchOptions; pattern: RegExp; hits: Map<string, Hit>; running: boolean } | undefined;
let searches = 0;
/** The first commit of a list of tickets, while the second one is still missing. */
let rangeStart: Commit | undefined;
/** The tickets between two commits. Hidden while a commit was opened from the list. */
let range: { id: number; a: string; b: string; result?: TicketRange; error?: string; hidden: boolean } | undefined;
let ranges = 0;
/** Several selected commits, newest first, and for two of them the files that differ. */
let several: Selection | undefined;
let differences = 0;
let view: View = 'graph';

const graph = new GraphView((commit, clicked) => choose(commit, 'graph', clicked), (commits) => selectSeveral(commits));
const hits = new HitsView((hit, clicked) => choose(hit.commit, 'hits', clicked));
const compare = new CompareView(send, (commit, clicked) => choose(commit, 'compare', clicked), (a, b) => showRange(a, b), () => {
  renderDetail();
  updateSubmit();
});
const detail = new DetailView({
  send,
  hasCommit: (hash) => graph.commit(hash) !== undefined,
  refNames: (hash) => graph.refNames(hash),
  openCommit,
  close: () => deselect(),
  startRange: (commit) => {
    rangeStart = commit;
    renderDetail();
  },
  finishRange: (commit) => finishRange(commit),
  showRange: () => {
    if (range) range.hidden = false;
    renderDetail();
  },
});

// Toolbar

const views: Record<View, { element: HTMLElement; tab: HTMLButtonElement }> = {
  graph: { element: graph.element, tab: tab('graph', S.graph) },
  hits: { element: hits.element, tab: tab('hits', S.hits) },
  compare: { element: compare.element, tab: tab('compare', S.compare) },
  files: { element: compare.element, tab: tab('files', S.files) },
};
const repoSelect = h('select', { ariaLabel: S.repository, title: S.repository, hidden: true, onchange: () => send({ type: 'selectRepo', root: repoSelect.value }) });
const query = h('input', { type: 'search', placeholder: S.searchPlaceholder, ariaLabel: S.searchPlaceholder, spellcheck: false });
const matchCase = toggle('Aa', S.matchCase);
const wholeWord = toggle('ab', S.wholeWord);
wholeWord.classList.add('whole-word');
const submit = h('button', { type: 'submit' }, S.search);
const previousHit = h('button', { type: 'button', className: 'icon', title: S.previousHit, ariaLabel: S.previousHit, onclick: () => jump(-1) }, '↑');
const nextHit = h('button', { type: 'button', className: 'icon', title: S.nextHit, ariaLabel: S.nextHit, onclick: () => jump(1) }, '↓');
const hitCounter = h('span', { role: 'status' });
const hitNavigation = h('div', { className: 'hit-navigation', hidden: true }, hitCounter, previousHit, nextHit);
const filter = new BranchFilter((refs) => {
  send({ type: 'filter', refs });
  rerun();
});
const toolbar = new Toolbar((action) => send({ type: 'action', action }));
const searchList = new SearchList(query, {
  authors: () => graph.authors(),
  edited: () => queryChanged(),
  search: ({ text, ...options }) => {
    query.value = text;
    matchCase.ariaPressed = String(options.matchCase);
    wholeWord.ariaPressed = String(options.wholeWord);
    startSearch();
  },
  forget: (text) => send({ type: 'forget', text }),
});
const form = h('form', { role: 'search' }, h('div', { className: 'search-field' }, query, searchList.element), matchCase, wholeWord, submit);
const detailSplitter = splitter();
const notice = h('div', { className: 'notice', role: 'status', hidden: true });
/** Says what the search is limited to, or why it did not start. */
const limits = h('div', { className: 'notice', role: 'status', hidden: true });
const errorBar = h('div', { className: 'notice error', role: 'alert', hidden: true });

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const shown = shownSearch();
  if (shown?.running && sameOptions(shown.options, readOptions())) {
    if (view === 'compare') compare.search.clear();
    else stopSearch();
  }
  else if (view === 'graph' && search && !search.running && sameOptions(search.options, readOptions())) jump(1);
  else startSearch();
});
query.addEventListener('input', () => queryChanged());

document.body.append(
  toolbar.element,
  h(
    'header',
    {},
    h('div', { className: 'tabs', role: 'tablist' }, views.graph.tab, views.hits.tab, views.compare.tab, views.files.tab),
    filter.element,
    form,
    hitNavigation,
    repoSelect,
    h('button', { type: 'button', className: 'icon', title: S.refresh, ariaLabel: S.refresh, onclick: () => send({ type: 'refresh' }) }, '⟳'),
  ),
  errorBar,
  notice,
  limits,
  h('main', {}, h('div', { className: 'views' }, graph.element, hits.element, compare.element), detailSplitter, detail.element),
);
showView('graph');

function tab(view: View, label: string): HTMLButtonElement {
  return h('button', { type: 'button', className: 'tab', role: 'tab', onclick: () => showView(view) }, label);
}

function toggle(label: string, title: string): HTMLButtonElement {
  const button = h('button', { type: 'button', className: 'icon toggle', title, ariaLabel: title, ariaPressed: 'false' }, label);
  button.addEventListener('click', () => {
    button.ariaPressed = String(button.ariaPressed !== 'true');
    rerun();
  });
  return button;
}

function splitter(): HTMLElement {
  const bar = h('div', { className: 'splitter', hidden: true, role: 'separator', title: S.resizeDetail });
  bar.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    bar.setPointerCapture(event.pointerId);
    const start = detail.element.offsetWidth + event.clientX;
    bar.onpointermove = ({ clientX }) => detail.element.style.setProperty('width', `${Math.max(180, start - clientX)}px`);
    bar.onlostpointercapture = () => (bar.onpointermove = null);
  });
  return bar;
}

function showView(next: View): void {
  view = next;
  for (const [name, { element, tab }] of Object.entries(views)) {
    element.hidden = element !== views[view].element;
    tab.ariaSelected = String(name === view);
  }
  const isComparison = view === 'compare' || view === 'files';
  compare.setVisible(isComparison, view === 'files');
  renderDetail();
  if (view === 'graph') graph.showSelection(true);
  filter.element.hidden = isComparison;
  renderLimits();
  updateSubmit();
}

// Selected commit

function openCommit(hash: string): void {
  const commit = graph.commit(hash);
  if (commit) select(commit);
}

/** A commit was selected in a list. A click also answers the question for the second commit of a range. */
function choose(commit: Commit, source: View, clicked: boolean): void {
  select(commit, source);
  if (clicked) finishRange(commit);
}

function select(commit: Commit, source?: View): void {
  selected = { commit };
  several = undefined;
  if (range) range.hidden = true;
  if (source !== 'graph') graph.select(commit.hash, true);
  if (source !== 'hits') hits.select(commit.hash);
  detail.element.scrollTop = 0;
  renderDetail();
  updateNavigation();
  send({ type: 'detail', hash: commit.hash });
  send({ type: 'containing', hash: commit.hash });
}

/** Several commits were selected in the graph. */
function selectSeveral(commits: Commit[]): void {
  selected = rangeStart = range = undefined;
  several = { id: ++differences, commits };
  hits.select(undefined);
  compare.clearSelection();
  detail.element.scrollTop = 0;
  renderDetail();
  updateNavigation();
  const [to, from, ...more] = commits;
  if (from && to && !more.length) send({ type: 'difference', id: several.id, from: from.hash, to: to.hash });
}

function deselect(): void {
  selected = several = rangeStart = range = undefined;
  graph.select(undefined, false);
  hits.select(undefined);
  compare.clearSelection();
  renderDetail();
  updateNavigation();
}

/** Lists the tickets between the commit chosen before and this one. */
function finishRange(commit: Commit): void {
  if (rangeStart && rangeStart.hash !== commit.hash) showRange(rangeStart.hash, commit.hash);
}

function showRange(a: string, b: string): void {
  rangeStart = undefined;
  range = { id: ++ranges, a, b, hidden: false };
  detail.element.scrollTop = 0;
  renderDetail();
  send({ type: 'tickets', id: range.id, a, b });
}

function renderDetail(): void {
  if (range && !range.hidden && view !== 'files') {
    const { result, error } = range;
    const swap = () => result && showRange(result.to, result.from);
    const close = () => {
      if (!several) return deselect();
      range = undefined;
      renderDetail();
    };
    detail.show(rangeContent(result, error, { send, openCommit, hasCommit: (hash) => graph.commit(hash) !== undefined, close, swap }));
  } else if (several && view !== 'files') {
    detail.show(selectionContent(several, { send, openCommit, showTickets: showRange, onBranch: graph.onBranch, close: () => deselect() }));
  } else if (selected && view !== 'files') {
    const { hash } = selected.commit;
    const hit = view === 'compare' ? compare.search.hit(hash) : search?.hits.get(hash);
    detail.render(selected.commit, selected.detail, selected.containing, hit, shownSearch()?.pattern, { start: rangeStart, open: !!range });
  } else detail.clear();
  detailSplitter.hidden = detail.element.hidden;
}

// Search

/** The comparison has a search of its own. The graph and the hits share one. */
function shownSearch(): { options: SearchOptions; pattern: RegExp; running: boolean } | undefined {
  return view === 'compare' ? compare.search.current : search;
}

function readOptions(): SearchInput & SearchOptions {
  return {
    ...parseInput(query.value),
    matchCase: matchCase.ariaPressed === 'true',
    wholeWord: wholeWord.ariaPressed === 'true',
  };
}

function sameOptions(a: SearchOptions, b: SearchOptions): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Searches in the graph or the comparison if it is open, and otherwise in the list of hits. */
function startSearch(): void {
  const options = readOptions();
  searchList.close();
  if (options.invalid !== undefined) clearSearch();
  renderLimits(options.invalid);
  if (!isSearchable(options) || !root) return;
  if (view === 'compare') {
    compare.search.start(options, query.value.trim());
    renderLimits();
    return;
  }
  search = { id: ++searches, options, pattern: matcher(options), hits: new Map(), running: true };
  hits.start(options.query, search.pattern, options.scope === 'content');
  graph.setHits(search.hits, search.pattern);
  views.hits.tab.textContent = S.hits;
  renderDetail();
  updateSubmit();
  showView(view === 'graph' ? 'graph' : 'hits');
  send({ type: 'search', id: search.id, options, text: query.value.trim() });
}

function queryChanged(): void {
  const { query, invalid, ...options } = readOptions();
  // An unfinished filter leaves the hits of the last search in place.
  if (!query && invalid === undefined && !isLimited(options)) clearSearch();
  updateSubmit();
  renderLimits();
}

function renderLimits(invalidDate?: string): void {
  const shown = view === 'files' ? undefined : shownSearch();
  const isError = invalidDate !== undefined;
  limits.classList.toggle('error', isError);
  limits.hidden = view === 'files' || !(isError || (shown && isLimited(shown.options)));
  if (limits.hidden) return;
  // The values are marked, so that they stand out in the translated sentence.
  const text = isError ? format(S.badDate, `\0${invalidDate}\0`) : format(S.limitedTo, describeLimits(shown!.options));
  limits.replaceChildren(...text.split('\0').map((part, i) => (i % 2 ? h('strong', {}, part) : part)));
}

/** The filters in words, with \0 around the values. */
function describeLimits({ files, authors, since, until }: SearchFilters): string {
  const list = (type: 'conjunction' | 'disjunction', items: string[]) => new Intl.ListFormat(document.documentElement.lang, { type }).format(items);
  const marked = (items: string[]) => list('disjunction', items.map((item) => `\0${item}\0`));
  const parts: string[] = [];
  if (files) parts.push(marked(files));
  if (authors) parts.push(format(S.commitsBy, marked(authors)));
  const from = since !== undefined && `\0${day(since)}\0`;
  const to = until !== undefined && `\0${day(until - 1)}\0`;
  if (from && to) parts.push(format(S.periodBetween, from, to));
  else if (from) parts.push(format(S.periodFrom, from));
  else if (to) parts.push(format(S.periodUntil, to));
  return list('conjunction', parts);
}

/** Repeats the search after an option was changed. */
function rerun(): void {
  if (shownSearch()) startSearch();
}

/** Goes to the next hit in the graph. */
function jump(direction: 1 | -1): void {
  const commit = graph.nextHit(direction);
  if (commit) select(commit);
}

function updateNavigation(): void {
  hitNavigation.hidden = view !== 'graph' || !search;
  if (hitNavigation.hidden) return;
  const { at, count } = graph.hitPosition();
  hitCounter.textContent = search!.running ? `${count} …` : count ? `${at || '–'} / ${count}` : S.noHitsShort;
  previousHit.disabled = nextHit.disabled = !count;
}

function stopSearch(message = ''): void {
  if (!search) return;
  search.running = false;
  send({ type: 'cancelSearch' });
  hits.stop(message);
  updateSubmit();
}

function clearSearch(): void {
  if (search?.running) send({ type: 'cancelSearch' });
  search = undefined;
  compare.search.clear();
  renderLimits();
  hits.reset();
  graph.setHits(undefined);
  views.hits.tab.textContent = S.hits;
  renderDetail();
  updateSubmit();
}

function updateSubmit(): void {
  updateNavigation();
  const shown = shownSearch();
  submit.textContent = shown?.running && sameOptions(shown.options, readOptions()) ? S.cancel : S.search;
}

// Messages from the extension

function applyGraphStart(message: Extract<ToWebview, { type: 'graphStart' }>): void {
  graph.start(message.refs);
  compare.setRefs(message.refs);
  filter.setRefs(message.refs, message.filter);
  setNotice(message.shallow ? S.shallow : '');
}

function setNotice(text: string): void {
  notice.textContent = text;
  notice.hidden = !text;
}

function receive(message: ToWebview): void {
  switch (message.type) {
    case 'repos':
      repoSelect.replaceChildren(...message.repos.map((repo) => h('option', { value: repo.root, title: repo.root }, repo.name)));
      repoSelect.hidden = message.repos.length < 2;
      if (message.current) repoSelect.value = message.current;
      if (message.current !== (root ?? null)) {
        root = message.current ?? undefined;
        refresh = selected = several = rangeStart = range = undefined;
        toolbar.setState(undefined);
        clearSearch();
        applyGraphStart({ type: 'graphStart', root: '', refs: [], filter: [], shallow: false });
      }
      if (!root) graph.setMessage(S.noRepo);
      return;
    case 'graphStart':
      errorBar.hidden = true;
      refresh = undefined;
      if (graph.size) refresh = { start: message, commits: [] };
      else applyGraphStart(message);
      return;
    case 'state':
      toolbar.setState(message.state);
      return;
    case 'jira':
      setJira(message.site, message.connected);
      for (const part of [graph, hits, compare]) part.update();
      toolbar.render();
      if (!hasJira()) rangeStart = range = undefined;
      if (range) showRange(range.a, range.b);
      renderDetail();
      return;
    case 'fileIcons':
      setFileIcons(message.icons);
      return;
    case 'busy':
      toolbar.setBusy(message.action);
      return;
    case 'commits':
      if (refresh) refresh.commits.push(...message.commits);
      else graph.add(message.commits);
      return;
    case 'graphDone':
      if (refresh) {
        applyGraphStart(refresh.start);
        graph.add(refresh.commits);
        refresh = undefined;
      }
      graph.done();
      // A branch or tag may have moved.
      if (selected) send({ type: 'containing', hash: selected.commit.hash });
      updateNavigation();
      if (message.truncated && notice.hidden) setNotice(format(S.truncated, graph.size));
      return;
    case 'show':
      showView(message.view);
      if (message.search !== undefined) {
        query.value = CODE_PREFIX + message.search;
        startSearch();
      } else if (message.view === 'hits') {
        query.value ||= CODE_PREFIX;
        query.focus();
        searchList.open();
      }
      return;
    case 'recent':
      searchList.setRecent(message.searches);
      return;
    case 'hits':
      if (message.id !== search?.id || !search.running) return;
      for (const hit of message.hits) search.hits.set(hit.commit.hash, hit);
      hits.add(message.hits);
      views.hits.tab.textContent = `${S.hits} (${search.hits.size})`;
      graph.setHits(search.hits, search.pattern);
      updateNavigation();
      return;
    case 'searchDone':
      if (message.id !== search?.id || !search.running) return;
      search.running = false;
      views.hits.tab.textContent = `${S.hits} (${search.hits.size})`;
      if (message.error) {
        hits.stop(message.error);
        if (view === 'graph') receive({ type: 'error', message: message.error });
      } else {
        hits.done(message.presence, filter.active, isLimited(search.options));
        if (view === 'graph' && !graph.hitPosition().at) jump(1);
      }
      renderDetail();
      updateSubmit();
      return;
    case 'detail':
      if (message.detail.hash !== selected?.commit.hash) return;
      selected.detail = message.detail;
      renderDetail();
      return;
    case 'containing':
      if (message.containing.hash !== selected?.commit.hash) return;
      selected.containing = message.containing;
      renderDetail();
      return;
    case 'names':
      setNames(message.url, message.names, message.error);
      renderDetail();
      return;
    case 'tickets':
      if (message.id !== range?.id) return;
      range.result = message.range;
      range.error = message.error;
      renderDetail();
      return;
    case 'difference':
      if (message.id !== several?.id) return;
      several.files = message.files;
      several.error = message.error;
      renderDetail();
      return;
    case 'comparison':
      compare.show(message.id, message.comparison, message.error);
      return;
    case 'conflicts':
      compare.showConflicts(message.id, message.check, message.error);
      return;
    case 'sides':
      compare.search.show(message.id, message.result, message.error);
      return;
    case 'equal':
      compare.showEqual(message.id, message.equal);
      return;
    case 'error':
      errorBar.textContent = message.message;
      errorBar.hidden = false;
      return;
  }
}

window.addEventListener('message', (event: MessageEvent<ToWebview>) => receive(event.data));
send({ type: 'ready' });
