import * as vscode from 'vscode';
import type { Git } from './git.ts';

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

/** Supplies old file versions to the diff editor. */
export class CommitContentProvider implements vscode.TextDocumentContentProvider {
  private readonly gitFor: (root: string) => Git;

  constructor(gitFor: (root: string) => Git) {
    this.gitFor = gitFor;
  }

  async provideTextDocumentContent(uri: vscode.Uri): Promise<string> {
    const { root, rev } = JSON.parse(uri.query) as Query;
    if (rev === null) return '';
    return this.gitFor(root).run(['cat-file', 'blob', `${rev}:${uri.path.slice(1)}`]);
  }
}
