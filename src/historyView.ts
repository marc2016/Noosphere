import { realpath } from 'node:fs/promises';
import { basename, isAbsolute, relative, sep } from 'node:path';
import * as vscode from 'vscode';
import { openDiff, parseFileUri, SCHEME } from './content.ts';
import type { Git } from './git.ts';
import { isShallow } from './history.ts';
import { committedRange, fileHistory, hasFile } from './lineHistory.ts';
import { isAbort, messageOf } from './panel.ts';
import { loadPage } from './page.ts';
import type { Repositories } from './repositories.ts';
import { webviewStrings } from './strings.ts';
import type { FileChange, FromHistory, LineRange, ToHistory } from './types.ts';

const POST_INTERVAL = 100;

/** The file version whose history is asked for. */
interface Source {
  git: Git;
  /** Commit id. */
  rev: string;
  path: string;
}

/** The section in the sidebar with the history of lines or of a file. */
export class HistoryView implements vscode.WebviewViewProvider, vscode.Disposable {
  private readonly extensionUri: vscode.Uri;
  private readonly repositories: Repositories;
  private view: vscode.WebviewView | undefined;
  private ready = false;
  private run: AbortController | undefined;
  /** What the view shows, kept for when VS Code creates it anew. */
  private shown: { git: Git; start: Extract<ToHistory, { type: 'start' }>; changes: FileChange[]; sent: number; note?: string } | undefined;

  constructor(extensionUri: vscode.Uri, repositories: Repositories) {
    this.extensionUri = extensionUri;
    this.repositories = repositories;
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.ready = false;
    view.webview.onDidReceiveMessage((message: FromHistory) => {
      this.handle(message).catch(showError);
    });
    view.onDidDispose(() => {
      if (this.view !== view) return;
      this.view = undefined;
      this.ready = false;
    });
    loadPage(view.webview, this.extensionUri, 'history');
    this.updateTitle();
  }

  /** Shows the history of the selected lines, or of the file in the active editor. */
  async show(ofLines: boolean): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    try {
      if (!editor) throw new Notice(vscode.l10n.t('Open a file to see its history.'));
      const { document, selection } = editor;
      const range = ofLines ? selectedLines(selection) : undefined;
      const text = document.getText();
      const source = await this.locate(document.uri);
      const committed = range && (await committedRange(source.git, source.rev, source.path, text, range));
      if (range && !committed) throw new Notice(vscode.l10n.t('The selected lines are not committed yet.'));
      const isOld = document.uri.scheme === SCHEME;
      const name = `${basename(source.path)}${isOld ? ` (${source.rev.slice(0, 7)})` : ''}`;
      await this.load(source, committed, { type: 'start', title: titleOf(name, range), path: source.path, ofLines });
    } catch (error) {
      if (error instanceof Notice) void vscode.window.showInformationMessage(error.message);
      else showError(error);
    }
  }

  stop(): void {
    this.run?.abort();
  }

  close(): void {
    this.stop();
    this.shown = undefined;
    setContext('noosphere.history', false);
  }

  private async locate(uri: vscode.Uri): Promise<Source> {
    if (uri.scheme === SCHEME) {
      const { root, rev, path } = parseFileUri(uri);
      if (!rev) throw new Notice(vscode.l10n.t('Open a file to see its history.'));
      return { git: this.repositories.git(root), rev, path };
    }
    if (uri.scheme !== 'file') throw new Notice(vscode.l10n.t('Open a file to see its history.'));
    const root = this.repositories.rootOf(uri);
    if (!root) throw new Notice(vscode.l10n.t('This file is not in a Git repository.'));
    const git = this.repositories.git(root);
    const path = await pathInside(root, uri.fsPath);
    const rev = (await git.run(['rev-parse', '--verify', '--quiet', 'HEAD'], { okCodes: [1] })).trim();
    if (!rev || !(await hasFile(git, rev, path))) throw new Notice(vscode.l10n.t('{0} is not committed yet.', basename(path)));
    return { git, rev, path };
  }

  private async load({ git, rev, path }: Source, range: LineRange | undefined, start: Extract<ToHistory, { type: 'start' }>): Promise<void> {
    this.stop();
    const run = (this.run = new AbortController());
    const shown = (this.shown = { git, start, changes: [] as FileChange[], sent: 0, note: undefined as string | undefined });
    this.post(start);
    this.updateTitle();
    setContext('noosphere.historyRunning', true);
    await setContext('noosphere.history', true);
    await vscode.commands.executeCommand('noosphere.history.focus');

    const timer = setInterval(() => this.shown === shown && this.sendChanges(), POST_INTERVAL);
    let note = '';
    try {
      const [shallow] = await Promise.all([isShallow(git), fileHistory(git, { rev, path, ...(range && { range }) }, (change) => shown.changes.push(change), run.signal)]);
      if (shallow) note = webviewStrings().shallow;
    } catch (error) {
      note = isAbort(error) ? vscode.l10n.t('Stopped, so older commits may be missing.') : messageOf(error);
    } finally {
      clearInterval(timer);
    }
    // Another history may have been started since.
    if (this.run === run) setContext('noosphere.historyRunning', false);
    if (this.shown !== shown) return;
    this.sendChanges();
    shown.note = note;
    this.post({ type: 'done', note });
  }

  private async handle(message: FromHistory): Promise<void> {
    const { shown } = this;
    if (message.type === 'ready') {
      this.ready = true;
      if (!shown) return;
      this.post(shown.start);
      shown.sent = 0;
      this.sendChanges();
      if (shown.note !== undefined) this.post({ type: 'done', note: shown.note });
      return;
    }
    const change = shown?.changes[message.index];
    if (!shown || !change) return;
    const { commit, path, oldPath, status } = change;
    const from = commit.parents[0];
    // The first parent of a merge may lack the file.
    const isNew = !from || status === 'A' || !(await hasFile(shown.git, from, oldPath ?? path));
    await openDiff(
      shown.git.root,
      {
        from: from ?? '',
        to: commit.hash,
        path,
        ...(oldPath && { oldPath }),
        status: isNew ? 'A' : status,
        ...(message.line && { line: message.line }),
        labels: [isNew ? '∅' : from.slice(0, 7), commit.hash.slice(0, 7)],
      },
      true,
    );
  }

  private sendChanges(): void {
    const { shown } = this;
    if (!shown || !this.ready || shown.sent === shown.changes.length) return;
    this.post({ type: 'changes', changes: shown.changes.slice(shown.sent) });
    shown.sent = shown.changes.length;
  }

  private updateTitle(): void {
    if (this.view && this.shown) this.view.title = this.shown.start.ofLines ? vscode.l10n.t('Line History') : vscode.l10n.t('File History');
  }

  private post(message: ToHistory): void {
    if (this.ready) void this.view?.webview.postMessage(message);
  }

  dispose(): void {
    this.stop();
  }
}

/** Tells the user why there is nothing to show. */
class Notice extends Error {}

const showError = (error: unknown) => void vscode.window.showErrorMessage(messageOf(error));
const setContext = (key: string, value: boolean) => vscode.commands.executeCommand('setContext', key, value);

function selectedLines({ start, end }: vscode.Selection): LineRange {
  // A selection up to the start of a line does not include that line.
  const last = end.line > start.line && end.character === 0 ? end.line - 1 : end.line;
  return { start: start.line + 1, end: last + 1 };
}

function titleOf(name: string, range: LineRange | undefined): string {
  if (!range) return name;
  if (range.start === range.end) return vscode.l10n.t('{0}, line {1}', name, range.start);
  return vscode.l10n.t('{0}, lines {1}–{2}', name, range.start, range.end);
}

/** Path of a file in its repository, as Git writes it. */
async function pathInside(root: string, file: string): Promise<string> {
  let path = relative(root, file);
  // The folder may have been opened through a symbolic link.
  if (path.startsWith('..') || isAbsolute(path)) path = relative(await realpath(root), await realpath(file));
  return path.split(sep).join('/');
}
