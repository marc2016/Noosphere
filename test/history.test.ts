import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, loadCommits, loadDetail, loadRefs } from '../src/history.ts';
import type { Commit } from '../src/types.ts';
import { TestRepo } from './helpers.ts';

async function commits(repo: TestRepo, limit = 100) {
  const list: Commit[] = [];
  const { truncated } = await loadCommits(repo.git, limit, (batch) => list.push(...batch));
  return { list, truncated };
}

test('loads an empty repository', async (t) => {
  const repo = new TestRepo(t);
  assert.deepEqual(await commits(repo), { list: [], truncated: false });
  assert.deepEqual(await loadRefs(repo.git), []);
});

test('loads the commits of all branches without the stash', async (t) => {
  const repo = new TestRepo(t);
  const root = repo.commit('root', { 'a.txt': 'a\n' });
  repo.run('switch', '-q', '-c', 'side');
  const side = repo.commit('side');
  repo.run('switch', '-q', 'main');
  repo.write({ 'a.txt': 'changed\n' });
  repo.run('stash');
  const { list } = await commits(repo);
  assert.deepEqual(list.map(({ hash, parents, subject, author }) => ({ hash, parents, subject, author })), [
    { hash: side, parents: [root], subject: 'side', author: 'Ada' },
    { hash: root, parents: [], subject: 'root', author: 'Ada' },
  ]);
  const limited = await commits(repo, 1);
  assert.equal(limited.list.length, 1);
  assert.equal(limited.truncated, true);
  const filtered: Commit[] = [];
  await loadCommits(repo.git, 100, (batch) => filtered.push(...batch), undefined, ['refs/heads/main']);
  assert.deepEqual(filtered.map((commit) => commit.subject), ['root']);
});

test('loads refs, peels tags and shows a detached HEAD', async (t) => {
  const repo = new TestRepo(t);
  const hash = repo.commit('root');
  repo.run('tag', '-a', 'v1', '-m', 'one');
  assert.deepEqual(await loadRefs(repo.git), [
    { kind: 'branch', id: 'refs/heads/main', name: 'main', hash, current: true },
    { kind: 'tag', id: 'refs/tags/v1', name: 'v1', hash, current: false },
  ]);
  repo.run('checkout', '-q', '--detach');
  assert.deepEqual((await loadRefs(repo.git)).filter((ref) => ref.current).map((ref) => ref.id), ['HEAD']);
});

test('lists the changed files of a commit', async (t) => {
  const repo = new TestRepo(t);
  const root = repo.commit('root', { 'old name.txt': 'a\nb\nc\nd\n', 'gone.txt': 'x\n', 'c.txt': '1\n' });
  assert.deepEqual((await loadDetail(repo.git, root)).files.map((f) => f.status), ['A', 'A', 'A']);
  const hash = repo.commit('change\n\nbody text', {
    'old name.txt': null,
    'new.txt': 'a\nb\nc\nd\ne\n',
    'gone.txt': null,
    'c.txt': '2\n',
    'bin': Buffer.from([0, 1, 2]),
  });
  const detail = await loadDetail(repo.git, hash);
  assert.equal(detail.message, 'change\n\nbody text');
  assert.equal(detail.base, root);
  assert.equal(detail.committer, 'Ada');
  assert.equal(detail.committerEmail, 'ada@example.com');
  assert.equal(detail.committerDate, 1_700_000_000 + 2 * 86_400);
  assert.deepEqual(detail.files, [
    { status: 'A', path: 'bin', added: null, removed: null },
    { status: 'M', path: 'c.txt', added: 1, removed: 1 },
    { status: 'D', path: 'gone.txt', added: 0, removed: 1 },
    { status: 'R', path: 'new.txt', oldPath: 'old name.txt', added: 1, removed: 0 },
  ]);
});

test('compares two branches', async (t) => {
  const repo = new TestRepo(t);
  const base = repo.commit('root', { 'a.txt': 'a\n' });
  repo.run('switch', '-q', '-c', 'feature');
  const b = repo.commit('feature work', { 'f.txt': 'f\n' });
  repo.run('switch', '-q', 'main');
  const a = repo.commit('main work', { 'm.txt': 'm\n' });
  const result = await compare(repo.git, a, b);
  assert.equal(result.mergeBase, base);
  assert.deepEqual(result.onlyA.map((c) => c.subject), ['main work']);
  assert.deepEqual(result.onlyB.map((c) => c.subject), ['feature work']);
  assert.deepEqual(result.filesSinceBase.map((f) => f.status + f.path), ['Af.txt']);
  assert.deepEqual(result.filesDirect.map((f) => f.status + f.path), ['Af.txt', 'Dm.txt']);

  repo.run('switch', '-q', '--orphan', 'unrelated');
  const c = repo.commit('unrelated');
  assert.equal((await compare(repo.git, a, c)).mergeBase, null);
});
