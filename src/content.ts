import { basename } from 'node:path';
import * as vscode from 'vscode';
import type { Git } from './git.ts';
import type { DiffRequest } from './types.ts';

export const SCHEME = 'noosphere';

interface Query {
  root: string;
  /** null stands for a file that does not exist on this side. */
  rev: string | null;
}

/** Address of a file as it was in one commit. */
export function fileUri(root: string, path: string, rev: string | null): vscode.Uri {
  const query: Query = { root, rev };
  return vscode.Uri.from({ scheme: SCHEME, path: `/${path}`, query: JSON.stringify(query) });
}

/** The file, commit and repository that an address made by fileUri stands for. */
export function parseFileUri(uri: vscode.Uri): Query & { path: string } {
  return { ...(JSON.parse(uri.query) as Query), path: uri.path.slice(1) };
}

/** Opens VS Code's diff editor for a file in two commits. */
export async function openDiff(root: string, { from, to, path, oldPath, status, line, labels }: DiffRequest, preserveFocus = false): Promise<void> {
  const left = fileUri(root, oldPath ?? path, status === 'A' ? null : from);
  const right = fileUri(root, path, status === 'D' ? null : to);
  const title = `${basename(path)} (${(labels ?? [from.slice(0, 7), to.slice(0, 7)]).join(' ↔ ')})`;
  const options: vscode.TextDocumentShowOptions = { preview: true, preserveFocus };
  if (line) options.selection = new vscode.Range(line - 1, 0, line - 1, 0);
  await vscode.commands.executeCommand('vscode.diff', left, right, title, options);
}

/** Supplies old file versions to the diff editor. */
export class CommitContentProvider implements vscode.TextDocumentContentProvider {
  private readonly gitFor: (root: string) => Git;

  constructor(gitFor: (root: string) => Git) {
    this.gitFor = gitFor;
  }

  async provideTextDocumentContent(uri: vscode.Uri): Promise<string> {
    const { root, rev, path } = parseFileUri(uri);
    if (rev === null) return '';
    return this.gitFor(root).run(['cat-file', 'blob', `${rev}:${path}`]);
  }
}
