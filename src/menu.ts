import * as vscode from 'vscode';
import * as actions from './actions.ts';
import type { Git } from './git.ts';
import { loadRefs } from './history.ts';
import type { Repositories } from './repositories.ts';
import type { MenuContext, Ref } from './types.ts';

/** Entries of the graph's context menu. Each is a command "noosphere.graph.<action>". */
export const MENU_ACTIONS = [
  'switch', 'checkoutTag', 'checkoutCommit', 'createBranch', 'createTag',
  'merge', 'cherryPick', 'revert', 'cherryPickAll', 'revertAll',
  'renameBranch', 'pushBranch', 'deleteBranch', 'pushTag', 'deleteTag',
  'copyName', 'copyHash', 'copyMessage', 'copyHashes', 'copyMessages',
] as const;
export type MenuAction = (typeof MENU_ACTIONS)[number];

/** The repository an action works on. */
export interface Place {
  repositories: Repositories;
  root: string;
  git: Git;
  /** Called after every change. */
  refresh: () => void;
}

/** Asks what is needed, runs the action and reports the result. Throws Git's reason if it is refused. */
export async function runMenuAction(action: MenuAction, { hash, hashes = [hash], ref: id }: Pick<MenuContext, 'hash' | 'hashes' | 'ref'>, place: Place): Promise<void> {
  const { git } = place;
  // The graph may be out of date, so the repository decides what the id stands for.
  const refs = await loadRefs(git);
  const target = (): Ref => {
    const ref = refs.find((ref) => ref.id === id);
    if (!ref) throw new Error(vscode.l10n.t('This branch or tag no longer exists.'));
    return ref;
  };
  const short = hash.slice(0, 7);

  switch (action) {
    case 'switch': {
      const ref = target();
      return change(place, () => actions.switchBranch(git, ref));
    }
    case 'checkoutTag': {
      const ref = target();
      return change(place, () => actions.checkoutCommit(git, ref.hash));
    }
    case 'checkoutCommit':
      return change(place, () => actions.checkoutCommit(git, hash));

    case 'createBranch':
      return createBranch(place, refs, hash);
    case 'createTag': {
      const title = vscode.l10n.t('Create tag at {0}', short);
      const name = await askName(git, refs, 'tag', title);
      if (!name) return;
      const message = await vscode.window.showInputBox({ title, prompt: vscode.l10n.t('Message of the tag. Leave it empty for a tag without one.'), ignoreFocusOut: true });
      if (message !== undefined) await change(place, () => actions.createTag(git, name, hash, message.trim()));
      return;
    }
    case 'renameBranch': {
      const { name } = target();
      const next = await askName(git, refs, 'branch', vscode.l10n.t('Rename branch {0}', name), name);
      if (next && next !== name) await change(place, () => actions.renameBranch(git, name, next));
      return;
    }

    case 'merge': {
      const ref = target();
      const branch = currentBranch(refs);
      if (await confirm(vscode.l10n.t('Merge {0} into {1}?', ref.name, branch), vscode.l10n.t('Merge'))) await bringIn(place, 'merge', ref.id);
      return;
    }
    case 'cherryPick':
      if (await confirm(vscode.l10n.t('Apply commit {0} to {1}?', short, currentBranch(refs)), vscode.l10n.t('Cherry-Pick'))) await bringIn(place, 'cherry-pick', hash);
      return;
    case 'revert':
      if (await confirm(vscode.l10n.t('Revert commit {0} on {1}?', short, currentBranch(refs)), vscode.l10n.t('Revert'), vscode.l10n.t('This adds a commit that undoes its changes.'))) await bringIn(place, 'revert', hash);
      return;
    // The commits come newest first. They are applied in the order they were made and reverted in the opposite one.
    case 'cherryPickAll':
      if (await confirm(vscode.l10n.t('Apply {0} commits to {1}?', hashes.length, currentBranch(refs)), vscode.l10n.t('Cherry-Pick'), vscode.l10n.t('The oldest comes first.'))) await bringInAll(place, 'cherry-pick', hashes.toReversed());
      return;
    case 'revertAll':
      if (await confirm(vscode.l10n.t('Revert {0} commits on {1}?', hashes.length, currentBranch(refs)), vscode.l10n.t('Revert'), vscode.l10n.t('For each of them, this adds a commit that undoes its changes. The newest comes first.'))) await bringInAll(place, 'revert', hashes);
      return;

    case 'deleteBranch': {
      const { name } = target();
      const remove = vscode.l10n.t('Delete');
      if (!(await confirm(vscode.l10n.t('Delete branch {0}?', name), remove, vscode.l10n.t('Only the local branch is deleted, not one on a remote.')))) return;
      if (await change(place, () => actions.deleteBranch(git, name))) return;
      if (await confirm(vscode.l10n.t('Branch {0} is not fully merged. Delete it anyway?', name), remove, vscode.l10n.t('Commits that are only on this branch may be lost.'))) {
        await change(place, () => actions.deleteBranch(git, name, true));
      }
      return;
    }
    case 'deleteTag': {
      const { name } = target();
      if (await confirm(vscode.l10n.t('Delete tag {0}?', name), vscode.l10n.t('Delete'), vscode.l10n.t('Only the local tag is deleted, not one on a remote.'))) await change(place, () => actions.deleteTag(git, name));
      return;
    }

    case 'pushBranch':
    case 'pushTag':
      return push(place, target());

    case 'copyName':
      return copy(target().name);
    case 'copyHash':
      return copy(hash);
    case 'copyMessage':
      return copy(await actions.commitMessage(git, hash));
    case 'copyHashes':
      return copy(hashes.join('\n'));
    case 'copyMessages':
      return copy((await actions.commitMessages(git, hashes)).join('\n\n'));
  }
}

/** Shows progress while a change runs and refreshes afterwards, even if it failed. */
export async function change<T>({ refresh }: Place, run: () => Promise<T>): Promise<T> {
  try {
    return await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: 'Noosphere' }, run);
  } finally {
    refresh();
  }
}

/** Asks for a name, creates the branch and switches to it. */
export async function createBranch(place: Place, refs: Ref[], hash: string): Promise<void> {
  const name = await askName(place.git, refs, 'branch', vscode.l10n.t('Create branch at {0} and switch to it', hash.slice(0, 7)));
  if (name) await change(place, () => actions.createBranch(place.git, name, hash));
}

/** Pushes a branch or tag to the same name after a confirmation. */
export async function push({ git, repositories, root, refresh }: Place, ref: Ref): Promise<void> {
  const upstream = ref.kind === 'branch' ? await actions.upstreamRemote(git, ref.name) : undefined;
  const remote = await askRemote(git, ref.name, upstream);
  if (!remote || !(await confirm(vscode.l10n.t('Push {0} to {1}?', ref.name, remote), vscode.l10n.t('Push')))) return;
  const title = vscode.l10n.t('Pushing {0} to {1}…', ref.name, remote);
  await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title }, () => repositories.push(root, remote, ref.id, ref.kind === 'branch' && !upstream));
  refresh();
  void vscode.window.showInformationMessage(vscode.l10n.t('{0} was pushed to {1}.', ref.name, remote));
}

export async function bringIn(place: Place, operation: actions.Operation, revision: string): Promise<void> {
  const { git } = place;
  if (await actions.stoppedOperation(git)) throw new Error(vscode.l10n.t('A merge, cherry-pick or revert is still in progress. Finish or abort it first.'));
  const outcome = await change(place, () => actions.bringIn(git, operation, revision));
  if (outcome.result === 'unchanged') void vscode.window.showInformationMessage(vscode.l10n.t('Nothing to do: the current branch already has this state.'));
  // Not awaited, because the message may stay open for long.
  if (outcome.result === 'conflict') void offerAbort(place, outcome.stopped).catch((error: Error) => vscode.window.showErrorMessage(error.message));
}

async function bringInAll(place: Place, operation: actions.SequenceOperation, hashes: string[]): Promise<void> {
  const { git } = place;
  const waiting = await actions.waitingSequence(git);
  // Whoever closed the message of a stopped sequence gets it back here.
  if (waiting) return offerContinue(place, waiting);
  if (await actions.stoppedOperation(git)) throw new Error(vscode.l10n.t('A merge, cherry-pick or revert is still in progress. Finish or abort it first.'));
  report(place, operation, await change(place, () => actions.bringInAll(git, operation, hashes)));
}

function report(place: Place, operation: actions.SequenceOperation, { result }: actions.Outcome): void {
  if (result === 'unchanged') void vscode.window.showInformationMessage(vscode.l10n.t('Nothing to do: the current branch already has this state.'));
  // Not awaited, because the message may stay open for long.
  if (result === 'conflict') void offerContinue(place, operation).catch((error: Error) => vscode.window.showErrorMessage(error.message));
}

/** Several commits wait for one of them. Git only goes on with the rest when it is told to. */
async function offerContinue(place: Place, operation: actions.SequenceOperation): Promise<void> {
  const { git } = place;
  const goOn = vscode.l10n.t('Continue');
  const open = vscode.l10n.t('Open Source Control');
  const undo = vscode.l10n.t('Abort');
  const ask = () => vscode.window.showWarningMessage(vscode.l10n.t('Not all of the selected commits are done, because one of them has conflicts. Resolve and stage them in the Source Control view, then continue with the rest. Aborting goes back to the state before the first one.'), goOn, open, undo);
  let choice = await ask();
  while (choice === open) {
    await openSourceControl();
    choice = await ask();
  }
  if (!choice) return;
  if ((await actions.waitingSequence(git)) !== operation) throw new Error(vscode.l10n.t(choice === goOn ? 'There is nothing to continue any more.' : 'There is nothing to abort any more.'));
  if (choice === goOn) report(place, operation, await change(place, () => actions.continueSequence(git, operation)));
  else if (!(await change(place, () => actions.abortSequence(git, operation)))) void vscode.window.showWarningMessage(vscode.l10n.t('Stopped, but the commits made so far are still there, because the branch has changed in the meantime.'));
}

async function offerAbort(place: Place, stopped: actions.Stopped): Promise<void> {
  const open = vscode.l10n.t('Open Source Control');
  const undo = vscode.l10n.t('Abort');
  const choice = await vscode.window.showWarningMessage(vscode.l10n.t('There are conflicts. Resolve them in the Source Control view and commit, or abort to go back to the state before.'), open, undo);
  if (choice === open) await openSourceControl();
  if (choice === undo && !(await change(place, () => actions.abort(place.git, stopped)))) throw new Error(vscode.l10n.t('There is nothing to abort any more.'));
}

export async function openSourceControl(): Promise<void> {
  await vscode.commands.executeCommand('workbench.view.scm');
}

function currentBranch(refs: Ref[]): string {
  const branch = refs.find((ref) => ref.current && ref.kind === 'branch');
  if (!branch) throw new Error(vscode.l10n.t('No branch is checked out.'));
  return branch.name;
}

/** Asks for the name of a branch or tag. An existing name may only be the given one. */
function askName(git: Git, refs: Ref[], kind: 'branch' | 'tag', title: string, value = ''): Thenable<string | undefined> {
  const taken = new Set(refs.filter((ref) => ref.kind === kind && ref.name !== value).map((ref) => ref.name));
  return vscode.window.showInputBox({
    title,
    value,
    prompt: kind === 'branch' ? vscode.l10n.t('Name of the branch') : vscode.l10n.t('Name of the tag'),
    ignoreFocusOut: true,
    validateInput: async (name) => {
      if (taken.has(name)) return vscode.l10n.t('{0} already exists.', name);
      if (!name) return vscode.l10n.t('Enter a name.');
      return (await actions.isValidName(git, kind, name)) ? undefined : vscode.l10n.t('Git does not allow this name.');
    },
  });
}

/** The only remote, or the one the user chooses. The branch's own remote comes first. */
async function askRemote(git: Git, name: string, upstream: string | undefined): Promise<string | undefined> {
  const remotes = await actions.remotes(git);
  if (!remotes.length) throw new Error(vscode.l10n.t('This repository has no remote.'));
  if (remotes.length === 1) return remotes[0];
  remotes.sort((a, b) => Number(b === upstream) - Number(a === upstream));
  return vscode.window.showQuickPick(remotes, { title: vscode.l10n.t('Push {0} to which remote?', name) });
}

export async function confirm(message: string, action: string, detail?: string): Promise<boolean> {
  return (await vscode.window.showWarningMessage(message, { modal: true, ...(detail && { detail }) }, action)) === action;
}

async function copy(text: string): Promise<void> {
  await vscode.env.clipboard.writeText(text);
}
