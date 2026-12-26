import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fastForward, popStash, stash } from '../src/actions.ts';
import { loadState } from '../src/state.ts';
import { TestRepo } from './helpers.ts';

/** A repository with one commit on main. */
function newRepo(t: TestContext): TestRepo {
  const repo = new TestRepo(t);
  repo.run('config', 'user.name', 'Ada');
  repo.run('config', 'user.email', 'ada@example.com');
  repo.run('config', 'commit.gpgSign', 'false');
  repo.commit('root', { 'a.txt': 'a\n' });
  return repo;
}

/** main is on origin, which is a second repository. */
function withRemote(t: TestContext) {
  const repo = newRepo(t);
  const origin = new TestRepo(t);
  origin.run('config', 'receive.denyCurrentBranch', 'ignore');
  repo.run('remote', 'add', 'origin', origin.root);
  repo.run('push', '-q', '-u', 'origin', 'main');
  origin.run('reset', '-q', '--hard');
  return { repo, origin };
}

const read = (repo: TestRepo, path: string) => readFileSync(join(repo.root, path), 'utf8');

test('counts the commits on both sides', async (t) => {
  const { repo, origin } = withRemote(t);
  const upstream = { id: 'refs/remotes/origin/main', name: 'origin/main', remote: 'origin' };
  assert.deepEqual(await loadState(repo.git), { hasCommits: true, hasRemote: true, branch: 'main', upstream, incoming: 0, diverged: false, outgoing: 0, stashes: 0 });
  origin.commit('theirs 1');
  origin.commit('theirs 2');
  repo.run('fetch', '-q');
  let state = await loadState(repo.git);
  assert.deepEqual([state.incoming, state.outgoing, state.diverged], [2, 0, false]);
  repo.commit('ours');
  state = await loadState(repo.git);
  assert.deepEqual([state.incoming, state.outgoing, state.diverged], [2, 1, true]);
});

test('counts for a push what the branch of the same name lacks', async (t) => {
  const { repo } = withRemote(t);
  repo.run('switch', '-q', '-c', 'feature', 'origin/main');
  repo.commit('ours');
  let state = await loadState(repo.git);
  assert.equal(state.upstream?.name, 'origin/main');
  assert.equal(state.outgoing, null);
  repo.run('push', '-q', 'origin', 'feature');
  state = await loadState(repo.git);
  assert.equal(state.outgoing, 0);
});

test('knows a branch without an upstream', async (t) => {
  const { repo } = withRemote(t);
  repo.run('branch', 'new/below');
  repo.run('switch', '-q', '-c', 'other');
  let state = await loadState(repo.git);
  assert.equal(state.upstream, undefined);
  assert.equal(state.outgoing, null);
  // With several remotes it is not clear where a push would go.
  repo.run('remote', 'add', 'fork', repo.root);
  state = await loadState(repo.git);
  assert.equal(state.outgoing, undefined);
  // The upstream was deleted on the remote.
  repo.run('switch', '-q', 'main');
  repo.run('update-ref', '-d', 'refs/remotes/origin/main');
  state = await loadState(repo.git);
  assert.equal(state.upstream, undefined);
  assert.equal(state.outgoing, null);
});

test('counts against an upstream that is a local branch', async (t) => {
  const repo = newRepo(t);
  repo.run('switch', '-q', '-c', 'feature', '--track', 'main');
  repo.run('switch', '-q', 'main');
  repo.commit('next');
  repo.run('switch', '-q', 'feature');
  const state = await loadState(repo.git);
  assert.deepEqual(state.upstream, { id: 'refs/heads/main', name: 'main' });
  assert.equal(state.incoming, 1);
  assert.equal(state.hasRemote, false);
});

test('reads a detached HEAD and an empty repository', async (t) => {
  const repo = newRepo(t);
  repo.run('switch', '-q', '--detach');
  assert.deepEqual(await loadState(repo.git), { hasCommits: true, hasRemote: false, incoming: 0, diverged: false, stashes: 0 });
  const empty = new TestRepo(t);
  assert.deepEqual(await loadState(empty.git), { hasCommits: false, hasRemote: false, branch: 'main', incoming: 0, diverged: false, stashes: 0 });
});

test('fast-forwards, but never over changes or own commits', async (t) => {
  const { repo, origin } = withRemote(t);
  const theirs = origin.commit('theirs', { 'a.txt': 'theirs\n' });
  repo.run('fetch', '-q');
  repo.write({ 'a.txt': 'unsaved\n' });
  await assert.rejects(fastForward(repo.git, 'refs/remotes/origin/main'), /would be overwritten/);
  assert.equal(read(repo, 'a.txt'), 'unsaved\n');
  repo.run('restore', 'a.txt');
  await fastForward(repo.git, 'refs/remotes/origin/main');
  assert.equal(repo.run('rev-parse', 'HEAD'), theirs);
  const ours = repo.commit('ours');
  origin.commit('more');
  repo.run('fetch', '-q');
  await assert.rejects(fastForward(repo.git, 'refs/remotes/origin/main'));
  assert.equal(repo.run('rev-parse', 'HEAD'), ours);
});

test('stashes changes with untracked files and brings them back', async (t) => {
  const repo = newRepo(t);
  assert.equal(await stash(repo.git), false);
  repo.write({ 'a.txt': 'changed\n', 'new.txt': 'new\n' });
  assert.equal(await stash(repo.git), true);
  assert.equal(repo.run('status', '--porcelain'), '');
  assert.equal(existsSync(join(repo.root, 'new.txt')), false);
  assert.equal((await loadState(repo.git)).stashes, 1);
  assert.equal(await popStash(repo.git), true);
  assert.equal(read(repo, 'a.txt'), 'changed\n');
  assert.equal(read(repo, 'new.txt'), 'new\n');
  assert.equal((await loadState(repo.git)).stashes, 0);
});

test('keeps a stash that conflicts or is refused', async (t) => {
  const repo = newRepo(t);
  repo.write({ 'a.txt': 'stashed\n' });
  await stash(repo.git);
  repo.write({ 'a.txt': 'unsaved\n' });
  await assert.rejects(popStash(repo.git), /would be overwritten/);
  assert.equal(read(repo, 'a.txt'), 'unsaved\n');
  repo.commit('other', { 'a.txt': 'other\n' });
  assert.equal(await popStash(repo.git), false);
  assert.equal((await loadState(repo.git)).stashes, 1);
});
