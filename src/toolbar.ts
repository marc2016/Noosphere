import * as vscode from 'vscode';
import * as actions from './actions.ts';
import { loadRefs } from './history.ts';
import { bringIn, change, confirm, createBranch, openSourceControl, push, type Place } from './menu.ts';
import { loadState } from './state.ts';
import type { ToolbarAction } from './types.ts';

const MESSAGE_TIME = 5000;

/** Runs a button of the bar at the top. Throws Git's reason if it is refused. */
export async function runToolbarAction(action: ToolbarAction, place: Place): Promise<void> {
  const { git } = place;
  switch (action) {
    case 'fetch':
      await fetch(place);
      return done(vscode.l10n.t('Fetch finished.'));
    case 'pull':
      return pull(place);
    case 'push': {
      const ref = (await loadRefs(git)).find((ref) => ref.current && ref.kind === 'branch');
      if (!ref) throw new Error(vscode.l10n.t('No branch is checked out.'));
      return push(place, ref);
    }
    case 'branch': {
      const refs = await loadRefs(git);
      const head = refs.find((ref) => ref.current);
      if (!head) throw new Error(vscode.l10n.t('This repository has no commits yet.'));
      return createBranch(place, refs, head.hash);
    }
    case 'stash':
      return done((await change(place, () => actions.stash(git))) ? vscode.l10n.t('The changes were stashed.') : vscode.l10n.t('There are no changes to stash.'));
    case 'popStash': {
      if (await change(place, () => actions.popStash(git))) return done(vscode.l10n.t('The stashed changes are back.'));
      const open = vscode.l10n.t('Open Source Control');
      // Not awaited, because the message may stay open for long.
      void vscode.window.showWarningMessage(vscode.l10n.t('The stash conflicts with the current state. Resolve the conflicts in the Source Control view. The stash was kept.'), open).then((choice) => (choice === open ? openSourceControl() : undefined));
      return;
    }
  }
}

async function fetch({ repositories, root, refresh }: Place, remote?: string): Promise<void> {
  const title = remote ? vscode.l10n.t('Fetching from {0}…', remote) : vscode.l10n.t('Fetching…');
  try {
    await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title }, () => repositories.fetch(root, remote));
  } finally {
    refresh();
  }
}

/** Fetches and then merges on our own, so that a conflict can be aborted. */
async function pull(place: Place): Promise<void> {
  const { git } = place;
  const before = await loadState(git);
  if (!before.branch) throw new Error(vscode.l10n.t('No branch is checked out.'));
  if (!before.upstream) throw new Error(vscode.l10n.t('This branch has no upstream to pull from.'));
  // Without a remote the upstream is another local branch.
  if (before.upstream.remote) await fetch(place, before.upstream.remote);

  const { branch, upstream, incoming, diverged } = await loadState(git);
  if (branch !== before.branch || upstream?.id !== before.upstream.id) throw new Error(vscode.l10n.t('The branch or its upstream changed in the meantime, so nothing was pulled.'));
  if (!incoming) return done(vscode.l10n.t('{0} is up to date.', branch));
  if (!diverged) {
    await change(place, () => actions.fastForward(git, upstream.id));
    return done(vscode.l10n.t('{0} is now at the state of {1}.', branch, upstream.name));
  }
  const question = vscode.l10n.t('Merge {0} into {1}?', upstream.name, branch);
  if (await confirm(question, vscode.l10n.t('Merge'), vscode.l10n.t('Both have new commits, so this adds a merge commit.'))) await bringIn(place, 'merge', upstream.id);
}

function done(message: string): void {
  vscode.window.setStatusBarMessage(message, MESSAGE_TIME);
}
