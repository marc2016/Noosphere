import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContaining } from '../src/contains.ts';
import { TestRepo } from './helpers.ts';

test('finds the branches that contain a commit, the checked-out one first', async (t) => {
  const repo = new TestRepo(t);
  const root = repo.commit('root');
  repo.run('branch', 'a-old');
  const second = repo.commit('second');
  repo.run('switch', '-q', '-c', 'side');
  const side = repo.commit('side');
  repo.run('switch', '-q', 'main');
  assert.deepEqual(await loadContaining(repo.git, root), { hash: root, current: 'main', branches: ['main', 'a-old', 'side'], remotes: [], tags: [] });
  assert.deepEqual((await loadContaining(repo.git, second)).branches, ['main', 'side']);
  assert.deepEqual((await loadContaining(repo.git, side)).branches, ['side']);
});

test('lists remote branches without the alias for the default one', async (t) => {
  const repo = new TestRepo(t);
  const hash = repo.commit('root');
  repo.run('update-ref', 'refs/remotes/origin/main', hash);
  repo.run('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  const local = repo.commit('not pushed');
  assert.deepEqual((await loadContaining(repo.git, hash)).remotes, ['origin/main']);
  assert.deepEqual((await loadContaining(repo.git, local)).remotes, []);
});

test('puts the tag of the oldest version first, even if it was created late', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('before');
  repo.run('tag', 'v0');
  const change = repo.commit('change');
  repo.commit('first release');
  const released = repo.run('rev-parse', 'HEAD');
  repo.commit('second release');
  repo.run('tag', 'a-second');
  repo.commit('third release');
  repo.run('tag', '-a', 'b-third', '-m', 'three');
  repo.commit('later');
  repo.run('tag', '-a', 'z-first', '-m', 'one', released);
  assert.deepEqual((await loadContaining(repo.git, change)).tags, ['z-first', 'a-second', 'b-third']);
});

test('copes with a commit on no branch and with a tag that is not a commit', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': 'a\n' });
  repo.run('tag', 'a-file', repo.run('rev-parse', 'HEAD:a.txt'));
  repo.run('checkout', '-q', '--detach');
  const hash = repo.commit('detached');
  assert.deepEqual(await loadContaining(repo.git, hash), { hash, branches: [], remotes: [], tags: [] });
});
