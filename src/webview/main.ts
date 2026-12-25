import { matcher } from '../matcher.ts';
import type { Commit, CommitDetail, FromWebview, Hit, SearchOptions, ToWebview, View } from '../types.ts';
import { CompareView } from './compareView.ts';
import { DetailView } from './detailView.ts';
import { S, format, h } from './dom.ts';
import { GraphView } from './graphView.ts';
import { HitsView } from './hitsView.ts';

declare function acquireVsCodeApi(): {
  postMessage(message: FromWebview): void;
};

const vscode = acquireVsCodeApi();
const send = (message: FromWebview) => vscode.postMessage(message);

let root: string | undefined;
/** A running refresh of the graph; the old one stays visible until it is done. */
let refresh: { start: Extract<ToWebview, { type: 'graphStart' }>; commits: Commit[] } | undefined;
let selected: { commit: Commit; detail?: CommitDetail } | undefined;
let search: { id: number; options: SearchOptions; pattern: RegExp; hits: Map<string, Hit>; running: boolean } | undefined;
let searches = 0;

const graph = new GraphView((commit) => select(commit, 'graph'));
const hits = new HitsView((hit) => select(hit.commit, 'hits'));
const compare = new CompareView(send, (commit) => select(commit, 'compare'));
const detail = new DetailView({
  send,
  hasCommit: (hash) => graph.commit(hash) !== undefined,
  openCommit: (hash) => {
    const commit = graph.commit(hash);
    if (commit) select(commit);
  },
});

// Toolbar

const views: Record<View, { element: HTMLElement; tab: HTMLButtonElement }> = {
  graph: { element: graph.element, tab: tab('graph', S.graph) },
  hits: { element: hits.element, tab: tab('hits', S.hits) },
  compare: { element: compare.element, tab: tab('compare', S.compare) },
};
const repoSelect = h('select', { ariaLabel: S.repository, title: S.repository, hidden: true, onchange: () => send({ type: 'selectRepo', root: repoSelect.value }) });
const query = h('input', { type: 'search', placeholder: S.searchPlaceholder, ariaLabel: S.searchPlaceholder, spellcheck: false });
const matchCase = toggle('Aa', S.matchCase);
const wholeWord = toggle('ab', S.wholeWord);
wholeWord.classList.add('whole-word');
const scope = h(
  'select',
  { ariaLabel: S.scope, title: S.scope, onchange: () => rerun() },
  h('option', { value: 'content' }, S.scopeContent),
  h('option', { value: 'message' }, S.scopeMessage),
);
const submit = h('button', { type: 'submit' }, S.search);
const form = h('form', { role: 'search' }, query, matchCase, wholeWord, scope, submit);
const notice = h('div', { className: 'notice', role: 'status', hidden: true });
const errorBar = h('div', { className: 'notice error', role: 'alert', hidden: true });

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (search?.running && submit.textContent === S.cancel && query.value === search.options.query) stopSearch();
  else startSearch();
});
query.addEventListener('input', () => {
  updateSubmit();
  if (!query.value) clearSearch();
});

document.body.append(
  h(
    'header',
    {},
    h('div', { className: 'tabs', role: 'tablist' }, views.graph.tab, views.hits.tab, views.compare.tab),
    form,
    repoSelect,
    h('button', { type: 'button', className: 'icon', title: S.refresh, ariaLabel: S.refresh, onclick: () => send({ type: 'refresh' }) }, '⟳'),
  ),
  errorBar,
  notice,
  h('main', {}, h('div', { className: 'views' }, graph.element, hits.element, compare.element), splitter(), detail.element),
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
  const bar = h('div', { className: 'splitter', role: 'separator', title: S.resizeDetail });
  bar.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    bar.setPointerCapture(event.pointerId);
    const start = detail.element.offsetWidth + event.clientX;
    bar.onpointermove = ({ clientX }) => detail.element.style.setProperty('width', `${Math.max(180, start - clientX)}px`);
    bar.onlostpointercapture = () => (bar.onpointermove = null);
  });
  return bar;
}

function showView(view: View): void {
  for (const [name, { element, tab }] of Object.entries(views)) {
    element.hidden = name !== view;
    tab.ariaSelected = String(name === view);
  }
  compare.setVisible(view === 'compare');
  if (view === 'graph') graph.select(selected?.commit.hash, true);
}

// Selected commit

function select(commit: Commit, source?: View): void {
  selected = { commit };
  if (source !== 'graph') graph.select(commit.hash, true);
  if (source !== 'hits') hits.select(commit.hash);
  detail.element.scrollTop = 0;
  renderDetail();
  send({ type: 'detail', hash: commit.hash });
}

function renderDetail(): void {
  if (selected) detail.render(selected.commit, selected.detail, search?.hits.get(selected.commit.hash), search?.pattern);
  else detail.clear();
}

// Search

function startSearch(): void {
  if (!query.value.trim() || !root) return;
  const options: SearchOptions = {
    query: query.value,
    scope: scope.value as SearchOptions['scope'],
    matchCase: matchCase.ariaPressed === 'true',
    wholeWord: wholeWord.ariaPressed === 'true',
  };
  search = { id: ++searches, options, pattern: matcher(options), hits: new Map(), running: true };
  hits.start(options.query, search.pattern, options.scope === 'content');
  graph.setHits(search.hits);
  renderDetail();
  updateSubmit();
  showView('hits');
  send({ type: 'search', id: search.id, options });
}

/** Repeats the search after an option was changed. */
function rerun(): void {
  if (search) startSearch();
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
  hits.reset();
  graph.setHits(undefined);
  views.hits.tab.textContent = S.hits;
  renderDetail();
  updateSubmit();
}

function updateSubmit(): void {
  submit.textContent = search?.running && query.value === search.options.query ? S.cancel : S.search;
}

// Messages from the extension

function applyGraphStart(message: Extract<ToWebview, { type: 'graphStart' }>): void {
  graph.start(message.refs);
  compare.setRefs(message.refs);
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
        refresh = selected = undefined;
        clearSearch();
        applyGraphStart({ type: 'graphStart', root: '', refs: [], shallow: false });
      }
      if (!root) graph.setMessage(S.noRepo);
      return;
    case 'graphStart':
      errorBar.hidden = true;
      refresh = undefined;
      if (graph.size) refresh = { start: message, commits: [] };
      else applyGraphStart(message);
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
      if (message.truncated && notice.hidden) setNotice(format(S.truncated, graph.size));
      return;
    case 'show':
      showView(message.view);
      if (message.search !== undefined) {
        query.value = message.search;
        startSearch();
      } else if (message.view === 'hits') {
        query.focus();
        query.select();
      }
      return;
    case 'hits':
      if (message.id !== search?.id || !search.running) return;
      for (const hit of message.hits) search.hits.set(hit.commit.hash, hit);
      hits.add(message.hits);
      views.hits.tab.textContent = `${S.hits} (${search.hits.size})`;
      graph.setHits(search.hits);
      return;
    case 'searchDone':
      if (message.id !== search?.id || !search.running) return;
      search.running = false;
      views.hits.tab.textContent = `${S.hits} (${search.hits.size})`;
      if (message.error) hits.stop(message.error);
      else hits.done(message.presence);
      renderDetail();
      updateSubmit();
      return;
    case 'detail':
      if (message.detail.hash !== selected?.commit.hash) return;
      selected.detail = message.detail;
      renderDetail();
      return;
    case 'comparison':
      compare.show(message.id, message.comparison, message.error);
      return;
    case 'error':
      errorBar.textContent = message.message;
      errorBar.hidden = false;
      return;
  }
}

window.addEventListener('message', (event: MessageEvent<ToWebview>) => receive(event.data));
send({ type: 'ready' });
