import { basename } from 'node:path';
import * as vscode from 'vscode';
import { Git } from './git.ts';
import type { Repo } from './types.ts';

/** The part of the built-in Git extension's API that is used here. */
interface GitApi {
  readonly state: 'uninitialized' | 'initialized';
  readonly onDidChangeState: vscode.Event<unknown>;
  readonly git: { readonly path: string };
  readonly repositories: ApiRepository[];
  readonly onDidOpenRepository: vscode.Event<ApiRepository>;
  readonly onDidCloseRepository: vscode.Event<ApiRepository>;
  getRepository(uri: vscode.Uri): ApiRepository | null;
}

interface ApiRepository {
  readonly rootUri: vscode.Uri;
  readonly state: { readonly onDidChange: vscode.Event<void> };
  fetch(options: { remote?: string; all?: boolean }): Promise<void>;
  push(remoteName: string, branchName: string, setUpstream: boolean): Promise<void>;
}

/** The repositories that VS Code's own Git extension has found. */
export class Repositories implements vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  private readonly activity = new vscode.EventEmitter<string>();
  private readonly watchers = new Map<string, vscode.Disposable>();
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly api: GitApi;

  /** Fires when a repository is opened or closed. */
  readonly onDidChange = this.changed.event;
  /** Fires with the root of a repository in which anything happened. */
  readonly onDidActivity = this.activity.event;

  private constructor(api: GitApi) {
    this.api = api;
    api.repositories.forEach((repo) => this.watch(repo));
    this.subscriptions.push(
      this.changed,
      this.activity,
      api.onDidChangeState(() => this.changed.fire()),
      api.onDidOpenRepository((repo) => {
        this.watch(repo);
        this.changed.fire();
      }),
      api.onDidCloseRepository((repo) => {
        const root = repo.rootUri.fsPath;
        this.watchers.get(root)?.dispose();
        this.watchers.delete(root);
        this.changed.fire();
      }),
    );
  }

  static async create(): Promise<Repositories> {
    const extension = vscode.extensions.getExtension<{ getAPI(version: 1): GitApi }>('vscode.git');
    if (!extension) throw new Error(vscode.l10n.t('The built-in Git extension is disabled.'));
    return new Repositories((await extension.activate()).getAPI(1));
  }

  list(): Repo[] {
    return this.api.repositories.map(({ rootUri }) => ({ root: rootUri.fsPath, name: basename(rootUri.fsPath) }));
  }

  rootOf(uri: vscode.Uri): string | undefined {
    return this.api.getRepository(uri)?.rootUri.fsPath;
  }

  git(root: string): Git {
    if (!this.api.repositories.some((repo) => repo.rootUri.fsPath === root)) throw new Error(vscode.l10n.t('Unknown repository: {0}', root));
    return new Git(root, this.api.git.path);
  }

  /** Fetches from one remote, or from all. */
  async fetch(root: string, remote?: string): Promise<void> {
    await this.transfer(root, (repo) => repo.fetch(remote ? { remote } : { all: true }));
  }

  /** Pushes a ref to the same name. */
  async push(root: string, remote: string, id: string, setUpstream: boolean): Promise<void> {
    await this.transfer(root, (repo) => repo.push(remote, `${id}:${id}`, setUpstream));
  }

  /** VS Code's Git extension talks to remotes, because it can ask for credentials. */
  private async transfer(root: string, run: (repo: ApiRepository) => Promise<void>): Promise<void> {
    const repo = this.api.repositories.find((repo) => repo.rootUri.fsPath === root);
    if (!repo) throw new Error(vscode.l10n.t('Unknown repository: {0}', root));
    try {
      await run(repo);
    } catch (error) {
      // The message only says that Git failed, the reason is in its output.
      const { stderr } = error as { stderr?: string };
      throw stderr?.trim() ? new Error(stderr.trim()) : error;
    }
  }

  private watch(repo: ApiRepository): void {
    const root = repo.rootUri.fsPath;
    this.watchers.get(root)?.dispose();
    this.watchers.set(root, repo.state.onDidChange(() => this.activity.fire(root)));
  }

  dispose(): void {
    vscode.Disposable.from(...this.subscriptions, ...this.watchers.values()).dispose();
  }
}
