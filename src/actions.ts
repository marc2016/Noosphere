import { existsSync, readFileSync } from 'node:fs';
import { resolve as absolute } from 'node:path';
import { GitError, type Git } from './git.ts';
import type { Ref } from './types.ts';

/** Changes to a repository. Nothing here asks the user or needs VS Code. */

const HEADS = { merge: 'MERGE_HEAD', 'cherry-pick': 'CHERRY_PICK_HEAD', revert: 'REVERT_HEAD' };
export type Operation = keyof typeof HEADS;

/** A merge, cherry-pick or revert that waits for conflicts to be resolved. */
export interface Stopped {
  operation: Operation;
  /** The commit that is being brought in. */
  hash: string;
}

export type Outcome = { result: 'done' | 'unchanged' } | { result: 'conflict'; stopped: Stopped };

/** Switches to a branch. For a remote branch this is the local one of the same name, created if needed. */
export async function switchBranch(git: Git, ref: Ref): Promise<void> {
  if (ref.kind !== 'remote') {
    await git.run(['switch', '--no-guess', ref.name]);
    return;
  }
  const local = await localName(git, ref.name);
  if (await resolve(git, `refs/heads/${local}`)) await git.run(['switch', '--no-guess', local]);
  else await git.run(['switch', '-c', local, '--track', ref.id]);
}

/** "feature/x" for "origin/feature/x". The name of a remote may contain slashes too. */
async function localName(git: Git, name: string): Promise<string> {
  const remote = (await remotes(git)).filter((remote) => name.startsWith(`${remote}/`)).sort((a, b) => b.length - a.length)[0];
  return name.slice(remote === undefined ? name.indexOf('/') + 1 : remote.length + 1);
}

export async function remotes(git: Git): Promise<string[]> {
  return (await git.run(['remote'])).split('\n').filter(Boolean);
}

/** Checks out a commit without a branch. */
export async function checkoutCommit(git: Git, hash: string): Promise<void> {
  await git.run(['switch', '--detach', hash]);
}

/** Creates a branch and switches to it. */
export async function createBranch(git: Git, name: string, hash: string): Promise<void> {
  await git.run(['switch', '-c', name, hash]);
}

/** Without a message the tag is lightweight. */
export async function createTag(git: Git, name: string, hash: string, message = ''): Promise<void> {
  // Signing would turn a lightweight tag into one that needs a message.
  await git.run(['tag', ...(message ? ['-a', '--cleanup=whitespace', '-m', message] : ['--no-sign']), name, hash]);
}

export async function renameBranch(git: Git, from: string, to: string): Promise<void> {
  await git.run(['branch', '-m', from, to]);
}

/** Returns false, and keeps the branch, if it has unmerged commits and is not forced. */
export async function deleteBranch(git: Git, name: string, force = false): Promise<boolean> {
  try {
    await git.run(['branch', force ? '-D' : '-d', name]);
    return true;
  } catch (error) {
    if (!force && error instanceof GitError && error.message.includes('not fully merged')) return false;
    throw error;
  }
}

export async function deleteTag(git: Git, name: string): Promise<void> {
  await git.run(['tag', '-d', name]);
}

/** Whether Git accepts the name for a new branch or tag. */
export async function isValidName(git: Git, kind: 'branch' | 'tag', name: string): Promise<boolean> {
  if (name.startsWith('-') || name === 'HEAD') return false;
  return (await git.stream(['check-ref-format', `refs/${kind === 'branch' ? 'heads' : 'tags'}/${name}`], () => {}, { okCodes: [1] })) === 0;
}

/** Remote and state of a branch's upstream, or undefined without one. */
export async function upstreamRemote(git: Git, branch: string): Promise<string | undefined> {
  const list = await git.run(['for-each-ref', '--format=%(refname)%00%(upstream:remotename)', `refs/heads/${branch}`]);
  // The pattern also matches branches below a folder of that name.
  const line = list.split('\n').find((line) => line.startsWith(`refs/heads/${branch}\0`));
  return line?.split('\0')[1] || undefined;
}

/** The messages of several commits, in the given order. */
export async function commitMessages(git: Git, hashes: string[]): Promise<string[]> {
  const text = await git.run(['log', '--no-walk=unsorted', '-z', '--format=%B', '--stdin'], { input: hashes.join('\n') });
  return text.split('\0').slice(0, hashes.length).map((message) => message.trimEnd());
}

export async function commitMessage(git: Git, hash: string): Promise<string> {
  return (await git.run(['show', '-s', '--format=%B', '--end-of-options', hash])).trimEnd();
}

/** The operation that waits for the user in this repository, if any. */
export async function stoppedOperation(git: Git): Promise<Stopped | undefined> {
  for (const [operation, head] of Object.entries(HEADS) as [Operation, string][]) {
    const hash = await resolve(git, head);
    if (hash) return { operation, hash };
  }
  return undefined;
}

/**
 * Merges a ref into the checked-out branch, or applies or reverts a commit on it.
 * No other operation may be waiting, so that aborting undoes only this one.
 */
export async function bringIn(git: Git, operation: Operation, revision: string): Promise<Outcome> {
  const before = await resolve(git, 'HEAD');
  // The message of a merge repeats the name, so it gets the shortest one that is not ambiguous.
  const name = operation === 'merge' ? (await git.run(['rev-parse', '--abbrev-ref=strict', revision])).trim() || revision : revision;
  try {
    await git.run([operation, ...(operation === 'cherry-pick' ? [] : ['--no-edit']), name]);
  } catch (error) {
    const stopped = await stoppedOperation(git);
    if (stopped && (await git.run(['ls-files', '--unmerged']))) return { result: 'conflict', stopped };
    // The changes are already there, so there is nothing to commit. A cherry-pick then stops,
    // while a revert ends and says so on stdout only.
    const nothingStaged = (await git.stream(['diff', '--cached', '--quiet'], () => {}, { okCodes: [1] })) === 0;
    const empty = nothingStaged && (operation === 'cherry-pick' ? stopped : operation === 'revert' && error instanceof GitError && !error.stderr.trim());
    if (stopped) await git.run([operation, '--abort']);
    if (empty) return { result: 'unchanged' };
    throw error;
  }
  return { result: (await resolve(git, 'HEAD')) === before ? 'unchanged' : 'done' };
}

export type SequenceOperation = Exclude<Operation, 'merge'>;

/** Without an editor, because Git would otherwise ask for the message of a commit that had conflicts. */
const NO_EDITOR = { env: { GIT_EDITOR: 'true' } };

/**
 * Applies or reverts several commits in the given order. No other operation may be waiting.
 * Commits whose changes are already there are skipped. If Git refuses one, all are undone.
 */
export function bringInAll(git: Git, operation: SequenceOperation, hashes: string[]): Promise<Outcome> {
  return runSequence(git, operation, [...(operation === 'revert' ? ['--no-edit'] : []), ...hashes]);
}

/** Goes on after the conflicts were resolved, whether the result was committed or only staged. */
export async function continueSequence(git: Git, operation: SequenceOperation): Promise<Outcome> {
  return (await unmerged(git)) ? { result: 'conflict', stopped: { operation, hash: '' } } : runSequence(git, operation, ['--continue']);
}

async function runSequence(git: Git, operation: SequenceOperation, args: string[]): Promise<Outcome> {
  const before = await resolve(git, 'HEAD');
  for (let next = args; ; next = ['--skip']) {
    try {
      await git.run([operation, ...next], NO_EDITOR);
      return { result: (await resolve(git, 'HEAD')) === before ? 'unchanged' : 'done' };
    } catch (error) {
      const stopped = await stoppedOperation(git);
      if (await unmerged(git)) return { result: 'conflict', stopped: stopped ?? { operation, hash: '' } };
      const waiting = !!(await waitingSequence(git));
      const nothingStaged = (await git.stream(['diff', '--cached', '--quiet'], () => {}, { okCodes: [1] })) === 0;
      if (waiting && nothingStaged && (stopped || (error instanceof GitError && !error.stderr.trim()))) continue;
      if (waiting) await git.run([operation, '--abort']);
      throw error;
    }
  }
}

/** The cherry-pick or revert of several commits that is not finished, even if no conflict is open. */
export async function waitingSequence(git: Git): Promise<SequenceOperation | undefined> {
  const todo = await sequencerFile(git, 'todo');
  if (!existsSync(todo)) return undefined;
  return readFileSync(todo, 'utf8').startsWith('revert') ? 'revert' : 'cherry-pick';
}

/** Undoes all commits of the sequence. Returns false if Git kept them, because others were made in between. */
export async function abortSequence(git: Git, operation: SequenceOperation): Promise<boolean> {
  const before = readFileSync(await sequencerFile(git, 'head'), 'utf8').trim();
  await git.run([operation, '--abort']);
  return (await resolve(git, 'HEAD')) === before;
}

async function sequencerFile(git: Git, name: string): Promise<string> {
  return absolute(git.root, (await git.run(['rev-parse', '--git-path', `sequencer/${name}`])).trim());
}

const unmerged = async (git: Git) => !!(await git.run(['ls-files', '--unmerged']));

/** Restores the state before. Returns false if the operation is no longer waiting. */
export async function abort(git: Git, stopped: Stopped): Promise<boolean> {
  const now = await stoppedOperation(git);
  if (now?.operation !== stopped.operation || now.hash !== stopped.hash) return false;
  await git.run([stopped.operation, '--abort']);
  return true;
}

/** The commit a name stands for, or an empty string. */
async function resolve(git: Git, name: string): Promise<string> {
  return (await git.run(['rev-parse', '--verify', '--quiet', name], { okCodes: [1] })).trim();
}

/** Moves the checked-out branch forward. Fails if it has commits of its own. */
export async function fastForward(git: Git, revision: string): Promise<void> {
  await git.run(['merge', '--ff-only', revision]);
}

/** Puts all uncommitted changes aside, with untracked files. Returns false if there are none. */
export async function stash(git: Git): Promise<boolean> {
  const before = await resolve(git, 'refs/stash');
  // Git removes the untracked files with a pathspec of its own, which must not be taken literally.
  await git.run(['--no-literal-pathspecs', 'stash', 'push', '--include-untracked']);
  return (await resolve(git, 'refs/stash')) !== before;
}

/** Brings the latest stash back. Returns false, and keeps the stash, if there are conflicts. */
export async function popStash(git: Git): Promise<boolean> {
  const unmerged = () => git.run(['ls-files', '--unmerged']);
  const before = await unmerged();
  try {
    await git.run(['stash', 'pop']);
    return true;
  } catch (error) {
    if (!before && (await unmerged())) return false;
    throw error;
  }
}
