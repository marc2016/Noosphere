import * as vscode from 'vscode';
import { searchSides } from './compareSearch.ts';
import { openDiff } from './content.ts';
import { checkConflicts } from './conflicts.ts';
import { loadContaining } from './contains.ts';
import { iconRoots, loadFileIcons, onDidChangeFileIcons } from './fileIcons.ts';
import type { Git } from './git.ts';
import { findEqual } from './equal.ts';
import { ALL_REFS, compare, diffFiles, isShallow, loadCommits, loadDetail, loadRefs } from './history.ts';
import type { JiraSite } from './jira.ts';
import { siteOf, type JiraAccount } from './jiraAccount.ts';
import { runMenuAction, type MenuAction, type Place } from './menu.ts';
import { loadPage } from './page.ts';
import { forget, remember } from './recent.ts';
import type { Repositories } from './repositories.ts';
import { findPresence, searchHistory } from './search.ts';
import { loadState } from './state.ts';
import { ticketsBetween } from './ticketRange.ts';
import { runToolbarAction } from './toolbar.ts';
import type { FromWebview, Hit, MenuContext, RecentSearch, Ref, SearchOptions, ToolbarAction, ToWebview, View } from './types.ts';

const REFRESH_DELAY = 500;
const HIT_INTERVAL = 100;
const RECENT_KEY = 'recentSearches';

export interface ShowRequest {
  view: View;
  search?: string;
  root?: string;
}

/** The Noosphere editor tab. */
export class Panel implements vscode.Disposable {
  private readonly panel: vscode.WebviewPanel;
  private readonly repositories: Repositories;
  private readonly account: JiraAccount;
  /** Keeps the recent searches of the workspace. */
  private readonly storage: vscode.Memento;
  private readonly subscriptions: vscode.Disposable[] = [];
  private root: string | undefined;
  private ready = false;
  private pendingShow: ShowRequest | undefined;
  private graphRun: AbortController | undefined;
  private searchRun: AbortController | undefined;
  private sidesRun: AbortController | undefined;
  private containingRun: AbortController | undefined;
  private conflictsRun: AbortController | undefined;
  private equalRun: AbortController | undefined;
  private refreshTimer: NodeJS.Timeout | undefined;
  /** Ids of the branches to show and search. Empty for everything. */
  private filter: string[] = [];
  /** State of all refs when the graph was loaded. */
  private loadedRefs = '';
  /** State that the bar at the top shows, and the number of the last time it was read. */
  private shownState = '';
  private stateRun = 0;
  private iconRun = 0;
  private busy = false;

  constructor(extensionUri: vscode.Uri, repositories: Repositories, account: JiraAccount, storage: vscode.Memento, onDispose: () => void) {
    this.repositories = repositories;
    this.account = account;
    this.storage = storage;
    this.panel = vscode.window.createWebviewPanel('noosphere', 'Noosphere', vscode.ViewColumn.Active, {
      retainContextWhenHidden: true,
    });
    this.panel.iconPath = vscode.Uri.joinPath(extensionUri, 'media', 'icon.svg');
    loadPage(this.panel.webview, extensionUri, 'webview', iconRoots());
    this.subscriptions.push(
      this.panel.webview.onDidReceiveMessage((message: FromWebview) => {
        this.handle(message).catch((error) => this.reportError(error));
      }),
      this.panel.onDidDispose(() => {
        this.dispose();
        onDispose();
      }),
      repositories.onDidChange(() => this.sendRepos()),
      account.onDidChange(() => void this.sendJira()),
      onDidChangeFileIcons(() => void this.sendFileIcons()),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration('noosphere.jira')) void this.sendJira();
      }),
      repositories.onDidActivity((root) => {
        if (root === this.root) this.scheduleRefresh();
      }),
    );
  }

  show(request: ShowRequest): void {
    this.panel.reveal();
    if (!this.ready) {
      this.pendingShow = request;
      return;
    }
    if (request.root && request.root !== this.root) this.selectRepo(request.root);
    this.post({ type: 'show', view: request.view, ...(request.search !== undefined && { search: request.search }) });
  }

  /** The repository on display. */
  get currentRoot(): string | undefined {
    return this.root;
  }

  /** Runs an entry of the graph's context menu. */
  async runAction(action: MenuAction, context: MenuContext): Promise<void> {
    await this.act((place) => runMenuAction(action, context, place));
  }

  /** Runs a button of the bar at the top, one at a time. */
  private async runToolbarAction(action: ToolbarAction): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.post({ type: 'busy', action });
    await this.act((place) => runToolbarAction(action, place));
    this.busy = false;
    this.post({ type: 'busy', action: null });
  }

  private async act(run: (place: Place) => Promise<void>): Promise<void> {
    const { root } = this;
    if (!root) return;
    const refresh = () => {
      if (root === this.root) this.scheduleRefresh();
    };
    try {
      await run({ repositories: this.repositories, root, git: this.repositories.git(root), refresh });
    } catch (error) {
      void vscode.window.showErrorMessage(messageOf(error));
    }
  }

  private post(message: ToWebview): void {
    void this.panel.webview.postMessage(message);
  }

  private reportError(error: unknown): void {
    if (isAbort(error)) return;
    this.post({ type: 'error', message: messageOf(error) });
  }

  private get git(): Git {
    if (!this.root) throw new Error(vscode.l10n.t('No Git repository is open.'));
    return this.repositories.git(this.root);
  }

  private get revisions(): string[] {
    return this.filter.length ? this.filter : ALL_REFS;
  }

  private async handle(message: FromWebview): Promise<void> {
    switch (message.type) {
      case 'ready': {
        this.ready = true;
        const request = this.pendingShow;
        this.pendingShow = undefined;
        this.root = request?.root;
        void this.sendFileIcons();
        this.sendRepos(true);
        this.post({ type: 'recent', searches: this.recent });
        if (request) this.show(request);
        return;
      }
      case 'selectRepo':
        return this.selectRepo(message.root);
      case 'refresh':
        return this.loadGraph();
      case 'action':
        return this.runToolbarAction(message.action);
      case 'filter':
        this.filter = message.refs;
        return this.loadGraph();
      case 'search':
        this.remember(message.text, message.options);
        return this.search(message.id, message.options);
      case 'forget':
        this.setRecent(message.text === undefined ? [] : forget(this.recent, message.text));
        return;
      case 'cancelSearch':
        this.searchRun?.abort();
        return;
      case 'detail':
        this.post({ type: 'detail', detail: await loadDetail(this.git, message.hash) });
        return;
      case 'containing': {
        this.containingRun?.abort();
        const run = (this.containingRun = new AbortController());
        this.post({ type: 'containing', containing: await loadContaining(this.git, message.hash, run.signal) });
        return;
      }
      case 'compare': {
        this.equalRun?.abort();
        const run = (this.equalRun = new AbortController());
        const { git } = this;
        try {
          this.post({ type: 'comparison', id: message.id, comparison: await compare(git, message.a, message.b) });
        } catch (error) {
          this.post({ type: 'comparison', id: message.id, error: messageOf(error) });
          return;
        }
        // Reads the changes of many commits, so the lists do not wait for it.
        if (!run.signal.aborted) this.post({ type: 'equal', id: message.id, equal: await findEqual(git, message.a, message.b, run.signal) });
        return;
      }
      case 'searchSides':
        if (message.text !== undefined) this.remember(message.text, message.options);
        return this.searchSides(message.id, message.options, message.a, message.b);
      case 'cancelSides':
        this.sidesRun?.abort();
        return;
      case 'conflicts': {
        this.conflictsRun?.abort();
        const run = (this.conflictsRun = new AbortController());
        try {
          this.post({ type: 'conflicts', id: message.id, check: await checkConflicts(this.git, message.a, message.b, run.signal) });
        } catch (error) {
          if (!isAbort(error)) this.post({ type: 'conflicts', id: message.id, error: messageOf(error) });
        }
        return;
      }
      case 'difference':
        try {
          this.post({ type: 'difference', id: message.id, files: await diffFiles(this.git, message.from, message.to) });
        } catch (error) {
          this.post({ type: 'difference', id: message.id, error: messageOf(error) });
        }
        return;
      case 'commitsAction':
        return this.act((place) => runMenuAction(message.action, { hash: message.hashes[0]!, hashes: message.hashes }, place));
      case 'tickets':
        try {
          const site = this.jira;
          if (site) this.post({ type: 'tickets', id: message.id, range: await ticketsBetween(this.git, site, message.a, message.b) });
        } catch (error) {
          this.post({ type: 'tickets', id: message.id, error: messageOf(error) });
        }
        return;
      case 'connectJira':
        return this.account.connect(this.jira);
      case 'names': {
        const site = this.jira;
        if (!site) return;
        try {
          this.post({ type: 'names', url: site.url, names: await this.account.names(site, message.keys) });
        } catch (error) {
          this.post({ type: 'names', url: site.url, names: {}, error: messageOf(error) });
        }
        return;
      }
      case 'openDiff':
        return openDiff(this.git.root, message);
      case 'copy':
        await vscode.env.clipboard.writeText(message.text);
        return;
    }
  }

  private sendRepos(reload = false): void {
    if (!this.ready) return;
    const repos = this.repositories.list();
    const current = repos.find((repo) => repo.root === this.root) ?? repos[0];
    this.post({ type: 'repos', repos, current: current?.root ?? null });
    if (current && (reload || current.root !== this.root)) this.selectRepo(current.root);
    else this.root = current?.root;
  }

  private selectRepo(root: string): void {
    this.searchRun?.abort();
    this.sidesRun?.abort();
    this.containingRun?.abort();
    this.conflictsRun?.abort();
    this.equalRun?.abort();
    this.root = root;
    this.filter = [];
    this.post({ type: 'repos', repos: this.repositories.list(), current: root });
    void this.sendJira();
    this.shownState = '';
    this.loadGraph().catch((error) => this.reportError(error));
  }

  private get jira(): JiraSite | null {
    return this.root ? siteOf(this.root) : null;
  }

  private async sendJira(): Promise<void> {
    const { root, jira: site } = this;
    const connected = !!site && (await this.account.isConnected(site));
    if (root === this.root) this.post({ type: 'jira', site, connected });
  }

  private async sendFileIcons(): Promise<void> {
    if (!this.ready) return;
    const { webview } = this.panel;
    const allowed = webview.options.localResourceRoots ?? [];
    const missing = iconRoots().filter((root) => !allowed.some((other) => String(other) === String(root)));
    if (missing.length) {
      // Icons installed since the tab was opened. New options load the page again, which then asks for everything.
      webview.options = { ...webview.options, localResourceRoots: [...allowed, ...missing] };
      return;
    }
    const run = ++this.iconRun;
    const icons = await loadFileIcons(webview);
    if (run === this.iconRun) this.post({ type: 'fileIcons', icons });
  }

  private async sendState(): Promise<void> {
    const run = ++this.stateRun;
    const state = await loadState(this.git);
    if (run !== this.stateRun || JSON.stringify(state) === this.shownState) return;
    this.shownState = JSON.stringify(state);
    this.post({ type: 'state', state });
  }

  private async loadGraph(): Promise<void> {
    this.graphRun?.abort();
    const run = (this.graphRun = new AbortController());
    const { git } = this;
    this.sendState().catch((error) => this.reportError(error));
    const [refs, shallow] = await Promise.all([loadRefs(git), isShallow(git)]);
    if (run.signal.aborted) return;
    this.loadedRefs = fingerprint(refs);
    // A filtered branch may have been deleted since.
    this.filter = this.filter.filter((id) => refs.some((ref) => ref.id === id));
    this.post({ type: 'graphStart', root: git.root, refs, filter: this.filter, shallow });
    const limit = vscode.workspace.getConfiguration('noosphere').get('maxGraphCommits', 50_000);
    const { truncated } = await loadCommits(git, limit, (commits) => this.post({ type: 'commits', commits }), run.signal, this.revisions);
    if (!run.signal.aborted) this.post({ type: 'graphDone', truncated });
  }

  /** VS Code reports every edit, so the graph is only reloaded when a ref moved. */
  private scheduleRefresh(): void {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(async () => {
      try {
        if (!this.ready) return;
        if (fingerprint(await loadRefs(this.git)) !== this.loadedRefs) await this.loadGraph();
        else await this.sendState();
      } catch (error) {
        this.reportError(error);
      }
    }, REFRESH_DELAY);
  }

  private get recent(): RecentSearch[] {
    return this.storage.get(RECENT_KEY, []);
  }

  private remember(text: string, { matchCase, wholeWord }: SearchOptions): void {
    this.setRecent(remember(this.recent, { text, matchCase, wholeWord }));
  }

  private setRecent(searches: RecentSearch[]): void {
    void this.storage.update(RECENT_KEY, searches);
    this.post({ type: 'recent', searches });
  }

  private async search(id: number, options: SearchOptions): Promise<void> {
    this.searchRun?.abort();
    const run = (this.searchRun = new AbortController());
    let hits: Hit[] = [];
    const flush = () => {
      if (hits.length && !run.signal.aborted) this.post({ type: 'hits', id, hits });
      hits = [];
    };
    const timer = setInterval(flush, HIT_INTERVAL);
    try {
      const { git } = this;
      const [presence] = await Promise.all([
        options.scope === 'content' ? findPresence(git, options, run.signal) : null,
        searchHistory(git, options, (hit) => hits.push(hit), run.signal, this.revisions),
      ]);
      flush();
      this.post({ type: 'searchDone', id, presence });
    } catch (error) {
      // After a cancelled search the webview has already moved on.
      if (!isAbort(error)) this.post({ type: 'searchDone', id, presence: null, error: messageOf(error) });
    } finally {
      clearInterval(timer);
      run.abort();
    }
  }

  private async searchSides(id: number, options: SearchOptions, a: string, b: string): Promise<void> {
    this.sidesRun?.abort();
    const run = (this.sidesRun = new AbortController());
    try {
      this.post({ type: 'sides', id, result: await searchSides(this.git, options, a, b, run.signal) });
    } catch (error) {
      if (!isAbort(error)) this.post({ type: 'sides', id, error: messageOf(error) });
    } finally {
      // If one side failed, the other one is still running.
      run.abort();
    }
  }

  dispose(): void {
    clearTimeout(this.refreshTimer);
    this.graphRun?.abort();
    this.containingRun?.abort();
    this.conflictsRun?.abort();
    this.equalRun?.abort();
    this.searchRun?.abort();
    this.sidesRun?.abort();
    vscode.Disposable.from(...this.subscriptions).dispose();
  }
}

const fingerprint = (refs: Ref[]) => JSON.stringify(refs);
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
export const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';
