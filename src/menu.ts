import * as vscode from 'vscode';
import * as actions from './actions.ts';
import type { Git } from './git.ts';
import { loadRefs } from './history.ts';
import type { Repositories } from './repositories.ts';
import type { MenuContext, Ref } from './types.ts';

/** Entries of the graph's context menu. Each is a command "noosphere.graph.<action>". */
export const MENU_ACTIONS = [
  'switch', 'checkoutTag', 'checkoutCommit', 'createBranch', 'createTag',
  'merge', 'cherryPick', 'revert',
  'renameBranch', 'pushBranch', 'deleteBranch', 'pushTag', 'deleteTag',
  'copyName', 'copyHash', 'copyMessage',
] as const;
export type MenuAction = (typeof MENU_ACTIONS)[number];

/** Asks what is needed, runs the action and reports the result. Throws Git's reason if it is refused. */
export async function runMenuAction(action: MenuAction, { hash, ref: id }: MenuContext, repositories: Repositories, root: string, refresh: () => void): Promise<void> {
  const git = repositories.git(root);
  // The graph may be out of date, so the repository decides what the id stands for.
  const refs = await loadRefs(git);
  const target = (): Ref => {
    const ref = refs.find((ref) => ref.id === id);
    if (!ref) throw new Error(vscode.l10n.t('This branch or tag no longer exists.'));
    return ref;
  };
  const short = hash.slice(0, 7);
  const change = async <T>(run: () => Promise<T>): Promise<T> => {
    try {
      return await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: 'Noosphere' }, run);
    } finally {
      refresh();
    }
  };

  switch (action) {
    case 'switch': {
      const ref = target();
      return change(() => actions.switchBranch(git, ref));
    }
    case 'checkoutTag': {
      const ref = target();
      return change(() => actions.checkoutCommit(git, ref.hash));
    }
    case 'checkoutCommit':
      return change(() => actions.checkoutCommit(git, hash));

    case 'createBranch': {
      const name = await askName(git, refs, 'branch', vscode.l10n.t('Create branch at {0} and switch to it', short));
      if (name) await change(() => actions.createBranch(git, name, hash));
      return;
    }
    case 'createTag': {
      const title = vscode.l10n.t('Create tag at {0}', short);
      const name = await askName(git, refs, 'tag', title);
      if (!name) return;
      const message = await vscode.window.showInputBox({ title, prompt: vscode.l10n.t('Message of the tag. Leave it empty for a tag without one.'), ignoreFocusOut: true });
      if (message !== undefined) await change(() => actions.createTag(git, name, hash, message.trim()));
      return;
    }
    case 'renameBranch': {
      const { name } = target();
      const next = await askName(git, refs, 'branch', vscode.l10n.t('Rename branch {0}', name), name);
      if (next && next !== name) await change(() => actions.renameBranch(git, name, next));
      return;
    }

    case 'merge': {
      const ref = target();
      const branch = currentBranch(refs);
      if (await confirm(vscode.l10n.t('Merge {0} into {1}?', ref.name, branch), vscode.l10n.t('Merge'))) await bringIn('merge', ref.id);
      return;
    }
    case 'cherryPick':
      if (await confirm(vscode.l10n.t('Apply commit {0} to {1}?', short, currentBranch(refs)), vscode.l10n.t('Cherry-Pick'))) await bringIn('cherry-pick', hash);
      return;
    case 'revert':
      if (await confirm(vscode.l10n.t('Revert commit {0} on {1}?', short, currentBranch(refs)), vscode.l10n.t('Revert'), vscode.l10n.t('This adds a commit that undoes its changes.'))) await bringIn('revert', hash);
      return;

    case 'deleteBranch': {
      const { name } = target();
      const remove = vscode.l10n.t('Delete');
      if (!(await confirm(vscode.l10n.t('Delete branch {0}?', name), remove, vscode.l10n.t('Only the local branch is deleted, not one on a remote.')))) return;
      if (await change(() => actions.deleteBranch(git, name))) return;
      if (await confirm(vscode.l10n.t('Branch {0} is not fully merged. Delete it anyway?', name), remove, vscode.l10n.t('Commits that are only on this branch may be lost.'))) {
        await change(() => actions.deleteBranch(git, name, true));
      }
      return;
    }
    case 'deleteTag': {
      const { name } = target();
      if (await confirm(vscode.l10n.t('Delete tag {0}?', name), vscode.l10n.t('Delete'), vscode.l10n.t('Only the local tag is deleted, not one on a remote.'))) await change(() => actions.deleteTag(git, name));
      return;
    }

    case 'pushBranch':
    case 'pushTag': {
      const ref = target();
      const upstream = ref.kind === 'branch' ? await actions.upstreamRemote(git, ref.name) : undefined;
      const remote = await askRemote(git, ref.name, upstream);
      if (!remote || !(await confirm(vscode.l10n.t('Push {0} to {1}?', ref.name, remote), vscode.l10n.t('Push')))) return;
      const title = vscode.l10n.t('Pushing {0} to {1}…', ref.name, remote);
      await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title }, () => repositories.push(root, remote, ref.id, ref.kind === 'branch' && !upstream));
      refresh();
      void vscode.window.showInformationMessage(vscode.l10n.t('{0} was pushed to {1}.', ref.name, remote));
      return;
    }

    case 'copyName':
      return copy(target().name);
    case 'copyHash':
      return copy(hash);
    case 'copyMessage':
      return copy(await actions.commitMessage(git, hash));
  }

  async function bringIn(operation: actions.Operation, revision: string): Promise<void> {
    if (await actions.stoppedOperation(git)) throw new Error(vscode.l10n.t('A merge, cherry-pick or revert is still in progress. Finish or abort it first.'));
    const outcome = await change(() => actions.bringIn(git, operation, revision));
    if (outcome.result === 'unchanged') void vscode.window.showInformationMessage(vscode.l10n.t('Nothing to do: the current branch already has this state.'));
    if (outcome.result !== 'conflict') return;
    const open = vscode.l10n.t('Open Source Control');
    const undo = vscode.l10n.t('Abort');
    const choice = await vscode.window.showWarningMessage(vscode.l10n.t('There are conflicts. Resolve them in the Source Control view and commit, or abort to go back to the state before.'), open, undo);
    if (choice === open) await vscode.commands.executeCommand('workbench.view.scm');
    if (choice === undo && !(await change(() => actions.abort(git, outcome.stopped)))) throw new Error(vscode.l10n.t('There is nothing to abort any more.'));
  }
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

async function confirm(message: string, action: string, detail?: string): Promise<boolean> {
  return (await vscode.window.showWarningMessage(message, { modal: true, ...(detail && { detail }) }, action)) === action;
}

async function copy(text: string): Promise<void> {
  await vscode.env.clipboard.writeText(text);
}
