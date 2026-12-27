import type { ChangedFile, Commit, CommitsAction, FromWebview } from '../types.ts';
import { S, day, format, h } from './dom.ts';
import { compactFileList } from './files.ts';
import { totals } from './summary.ts';
import { hasJira } from './tickets.ts';

export interface Selection {
  /** Tells apart the answers for different selections. */
  id: number;
  /** Newest first. */
  commits: Commit[];
  /** Only for two commits. Missing until they are loaded. */
  files?: ChangedFile[] | undefined;
  error?: string | undefined;
}

/** More would slow the pane down, and nobody reads them. */
const MAX_COMMITS = 200;

interface Callbacks {
  send(message: FromWebview): void;
  openCommit(hash: string): void;
  /** Lists the tickets between two commits. */
  showTickets(a: string, b: string): void;
  /** Whether a branch is checked out that commits can be added to. */
  onBranch: boolean;
  close(): void;
}

/** Several selected commits and what can be done with them, for the side pane. */
export function selectionContent({ commits, files, error }: Selection, { send, openCommit, showTickets, onBranch, close }: Callbacks): (Node | string)[] {
  const merge = commits.some(({ parents }) => parents.length > 1);
  const problem = merge ? S.noMerges : onBranch ? '' : S.noBranch;
  const action = (text: string, action: CommitsAction, problem = '') =>
    h('button', { type: 'button', className: 'secondary', title: problem, disabled: !!problem, onclick: () => send({ type: 'commitsAction', action, hashes: commits.map(({ hash }) => hash) }) }, text);
  const [to, from] = commits as [Commit, Commit];
  const isPair = commits.length === 2;
  return [
    h('div', { className: 'detail-head' }, h('h2', { role: 'status' }, format(S.selectedCommits, commits.length)), h('button', { type: 'button', className: 'icon', title: S.close, ariaLabel: S.close, onclick: close }, '✕')),
    h(
      'div',
      { className: 'selected-commits' },
      ...commits.slice(0, MAX_COMMITS).map(({ hash, subject, date }) =>
        h(
          'button',
          { type: 'button', title: subject, onclick: () => openCommit(hash) },
          h('span', { className: 'hash' }, hash.slice(0, 7)),
          h('span', { className: 'subject' }, subject),
          h('span', { className: 'date' }, day(date)),
        ),
      ),
    ),
    ...(commits.length > MAX_COMMITS ? [h('p', { className: 'meta' }, format(S.moreRefs, commits.length - MAX_COMMITS))] : []),
    h(
      'div',
      { className: 'selected-actions' },
      action(S.cherryPick, 'cherryPickAll', problem),
      action(S.revert, 'revertAll', problem),
      action(S.copyHashes, 'copyHashes'),
      action(S.copyMessages, 'copyMessages'),
      isPair && hasJira() && h('button', { type: 'button', className: 'secondary', onclick: () => showTickets(from.hash, to.hash) }, S.ticketsBetween),
    ),
    ...(isPair ? difference(from, to, files, error, send) : [h('p', { className: 'meta' }, S.compareTwo)]),
  ];
}

/** The files that differ between the older and the newer commit. */
function difference(from: Commit, to: Commit, files: ChangedFile[] | undefined, error: string | undefined, send: Callbacks['send']): HTMLElement[] {
  const { added, removed } = totals(files ?? []);
  const open = ({ path, oldPath, status }: ChangedFile) => send({ type: 'openDiff', from: from.hash, to: to.hash, path, status, ...(oldPath && { oldPath }) });
  return [
    h(
      'div',
      { className: 'files-head' },
      h('h3', {}, S.difference),
      ...(files
        ? [
            h('span', { className: 'count' }, files.length.toLocaleString(document.documentElement.lang)),
            h('span', { className: 'plus' }, `+${added}`),
            h('span', { className: 'minus' }, `−${removed}`),
          ]
        : []),
    ),
    h('p', { className: 'meta' }, format(S.differenceHint, from.hash.slice(0, 7), to.hash.slice(0, 7))),
    files ? compactFileList(files, open, true, new Set()) : h('p', { className: 'placeholder', role: 'status' }, error ?? S.loading),
  ];
}
