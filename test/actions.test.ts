import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { abort, abortSequence, bringIn, bringInAll, checkoutCommit, commitMessages, continueSequence, createBranch, createTag, deleteBranch, deleteTag, isValidName, renameBranch, stoppedOperation, switchBranch, upstreamRemote, waitingSequence } from '../src/actions.ts';
import { loadRefs } from '../src/history.ts';
import { TestRepo } from './helpers.ts';

const current = (repo: TestRepo) => repo.run('branch', '--show-current');

function newRepo(t: TestContext): TestRepo {
  const repo = new TestRepo(t);
  repo.run('config', 'user.name', 'Ada');
  repo.run('config', 'user.email', 'ada@example.com');
  repo.run('config', 'commit.gpgSign', 'false');
  return repo;
}

async function ref(repo: TestRepo, id: string) {
  const found = (await loadRefs(repo.git)).find((ref) => ref.id === id);
  assert.ok(found, id);
  return found;
}

/** main and feature change the same line, main is checked out. */
function conflicting(t: TestContext) {
  const repo = newRepo(t);
  repo.commit('root', { 'a.txt': 'a\n', 'other.txt': 'x\n' });
  repo.run('switch', '-q', '-c', 'feature');
  const feature = repo.commit('feature', { 'a.txt': 'feature\n' });
  repo.run('switch', '-q', 'main');
  const main = repo.commit('main', { 'a.txt': 'main\n' });
  return { repo, feature, main };
}

test('switches to a branch even if a tag has the same name', async (t) => {
  const repo = newRepo(t);
  repo.commit('root');
  repo.run('branch', 'same');
  repo.commit('next');
  repo.run('tag', 'same');
  await switchBranch(repo.git, await ref(repo, 'refs/heads/same'));
  assert.equal(current(repo), 'same');
});

test('keeps uncommitted changes that are in the way of a switch', async (t) => {
  const { repo } = conflicting(t);
  repo.write({ 'a.txt': 'unsaved\n' });
  await assert.rejects(switchBranch(repo.git, await ref(repo, 'refs/heads/feature')), /would be overwritten/);
  await assert.rejects(createBranch(repo.git, 'new', 'feature'), /would be overwritten/);
  assert.equal(repo.run('branch', '--list', 'new'), '');
  assert.equal(current(repo), 'main');
  assert.equal(readFileSync(join(repo.root, 'a.txt'), 'utf8'), 'unsaved\n');
});

test('switches to a remote branch as a local one', async (t) => {
  const repo = newRepo(t);
  const hash = repo.commit('root');
  // The name of a remote may contain a slash.
  for (const remote of ['origin', 'team/fork']) {
    repo.run('remote', 'add', remote, repo.root);
    repo.run('update-ref', `refs/remotes/${remote}/feature/${remote === 'origin' ? 'x' : 'y'}`, hash);
  }
  await switchBranch(repo.git, await ref(repo, 'refs/remotes/origin/feature/x'));
  assert.equal(current(repo), 'feature/x');
  assert.equal(await upstreamRemote(repo.git, 'feature/x'), 'origin');
  await switchBranch(repo.git, await ref(repo, 'refs/remotes/team/fork/feature/y'));
  assert.equal(current(repo), 'feature/y');
  await switchBranch(repo.git, await ref(repo, 'refs/remotes/origin/feature/x'));
  assert.equal(current(repo), 'feature/x');
  assert.equal(await upstreamRemote(repo.git, 'main'), undefined);
});

test('checks out a commit', async (t) => {
  const repo = newRepo(t);
  const root = repo.commit('root');
  repo.commit('next');
  await checkoutCommit(repo.git, root);
  assert.equal(current(repo), '');
  assert.equal(repo.run('rev-parse', 'HEAD'), root);
});

test('creates branches and tags at an old commit', async (t) => {
  const repo = newRepo(t);
  const root = repo.commit('root');
  repo.commit('next');
  repo.run('config', 'tag.gpgSign', 'true');
  await createTag(repo.git, 'light', root);
  repo.run('config', 'tag.gpgSign', 'false');
  await createTag(repo.git, 'annotated', root, '# one');
  assert.equal(repo.run('cat-file', '-t', 'light'), 'commit');
  assert.equal(repo.run('cat-file', '-t', 'annotated'), 'tag');
  assert.equal(repo.run('tag', '-l', '--format=%(contents:subject)', 'annotated'), '# one');
  assert.equal(repo.run('rev-parse', 'annotated^{commit}'), root);
  await createBranch(repo.git, 'fix', root);
  assert.equal(current(repo), 'fix');
  assert.equal(repo.run('rev-parse', 'HEAD'), root);
  await deleteTag(repo.git, 'light');
  assert.equal(repo.run('tag'), 'annotated');
});

test('checks names', async (t) => {
  const repo = newRepo(t);
  for (const name of ['fix', 'feature/x', 'v1.0', 'ümlaut']) assert.equal(await isValidName(repo.git, 'branch', name), true, name);
  for (const name of ['', '-x', 'a b', 'a..b', 'a~1', '@{-1}', 'x.lock', '/x', 'HEAD']) assert.equal(await isValidName(repo.git, 'tag', name), false, name);
});

test('renames and deletes branches, unmerged ones only by force', async (t) => {
  const { repo } = conflicting(t);
  await renameBranch(repo.git, 'feature', 'renamed');
  assert.equal(await deleteBranch(repo.git, 'renamed'), false);
  assert.notEqual(repo.run('branch', '--list', 'renamed'), '');
  assert.equal(await deleteBranch(repo.git, 'renamed', true), true);
  repo.run('branch', 'merged');
  assert.equal(await deleteBranch(repo.git, 'merged'), true);
  assert.equal(repo.run('branch', '--format=%(refname:short)'), 'main');
  await assert.rejects(deleteBranch(repo.git, 'main'));
});

test('merges a branch', async (t) => {
  const repo = newRepo(t);
  repo.commit('root');
  repo.run('switch', '-q', '-c', 'feature');
  repo.commit('feature', { 'f.txt': 'f\n' });
  repo.run('switch', '-q', 'main');
  repo.commit('main', { 'm.txt': 'm\n' });
  repo.run('branch', 'other', 'feature');
  repo.run('tag', 'other', 'main');
  assert.deepEqual(await bringIn(repo.git, 'merge', 'refs/heads/feature'), { result: 'done' });
  assert.equal(repo.run('log', '-1', '--format=%s'), "Merge branch 'feature'");
  repo.run('reset', '-q', '--hard', 'HEAD^');
  // A tag of the same name must not be merged instead.
  assert.deepEqual(await bringIn(repo.git, 'merge', 'refs/heads/other'), { result: 'done' });
  assert.deepEqual(await bringIn(repo.git, 'merge', 'refs/heads/feature'), { result: 'unchanged' });
});

for (const operation of ['merge', 'cherry-pick', 'revert'] as const) {
  test(`stops a ${operation} at a conflict and aborts it`, async (t) => {
    const { repo, feature, main } = conflicting(t);
    repo.write({ 'other.txt': 'unsaved\n' });
    const outcome = await bringIn(repo.git, operation, feature);
    assert.deepEqual(outcome, { result: 'conflict', stopped: { operation, hash: feature } });
    assert.equal(await abort(repo.git, { operation, hash: main }), false);
    assert.equal(await abort(repo.git, { operation, hash: feature }), true);
    assert.equal(await stoppedOperation(repo.git), undefined);
    assert.equal(repo.run('rev-parse', 'HEAD'), main);
    assert.equal(readFileSync(join(repo.root, 'a.txt'), 'utf8'), 'main\n');
    assert.equal(readFileSync(join(repo.root, 'other.txt'), 'utf8'), 'unsaved\n');
    assert.equal(await abort(repo.git, { operation, hash: feature }), false);
  });
}

test('applies and reverts a commit, and notices when there is nothing to do', async (t) => {
  const repo = newRepo(t);
  repo.commit('root', { 'a.txt': 'a\n' });
  repo.run('switch', '-q', '-c', 'feature');
  const hash = repo.commit('feature', { 'f.txt': 'f\n' });
  repo.run('switch', '-q', 'main');
  repo.commit('main');
  repo.write({ 'a.txt': 'unsaved\n' });
  assert.deepEqual(await bringIn(repo.git, 'cherry-pick', hash), { result: 'done' });
  assert.deepEqual(await bringIn(repo.git, 'cherry-pick', hash), { result: 'unchanged' });
  assert.deepEqual(await bringIn(repo.git, 'revert', hash), { result: 'done' });
  assert.deepEqual(await bringIn(repo.git, 'revert', hash), { result: 'unchanged' });
  assert.equal(await stoppedOperation(repo.git), undefined);
  assert.equal(readFileSync(join(repo.root, 'a.txt'), 'utf8'), 'unsaved\n');
});

test('explains why a merge was refused', async (t) => {
  const { repo } = conflicting(t);
  repo.write({ 'a.txt': 'unsaved\n' });
  await assert.rejects(bringIn(repo.git, 'merge', 'refs/heads/feature'), /would be overwritten/);
  await assert.rejects(bringIn(repo.git, 'cherry-pick', 'feature'), /would be overwritten/);
  assert.equal(readFileSync(join(repo.root, 'a.txt'), 'utf8'), 'unsaved\n');
});

/** Three commits on "feature" that main does not have. The second conflicts with main if asked for. */
function several(t: TestContext, conflict: boolean) {
  const repo = newRepo(t);
  repo.commit('base', { 'a.txt': 'base\n' });
  repo.run('switch', '-q', '-c', 'feature');
  const hashes = [repo.commit('one', { 'b.txt': 'one\n' }), repo.commit('two\n\nbody', { 'a.txt': 'two\n' }), repo.commit('three', { 'c.txt': 'three\n' })];
  repo.run('switch', '-q', 'main');
  const main = repo.commit('main', conflict ? { 'a.txt': 'main\n' } : { 'd.txt': 'main\n' });
  const subjects = () => repo.run('log', '--reverse', '--format=%s', `${main}..HEAD`).split('\n').filter(Boolean);
  return { repo, hashes, main, subjects };
}

test('applies and reverts several commits in the given order', async (t) => {
  const { repo, hashes, main, subjects } = several(t, false);
  assert.deepEqual(await bringInAll(repo.git, 'cherry-pick', hashes), { result: 'done' });
  assert.deepEqual(subjects(), ['one', 'two', 'three']);
  assert.deepEqual(await bringInAll(repo.git, 'cherry-pick', hashes), { result: 'unchanged' });
  const applied = repo.run('log', '--format=%H', `${main}..HEAD`).split('\n');
  assert.deepEqual(await bringInAll(repo.git, 'revert', applied), { result: 'done' });
  assert.equal(repo.run('diff', main, 'HEAD'), '');
  assert.deepEqual(await bringInAll(repo.git, 'revert', applied), { result: 'unchanged' });
  assert.equal(await waitingSequence(repo.git), undefined);
});

for (const operation of ['cherry-pick', 'revert'] as const) {
  test(`skips a commit whose ${operation} changes nothing`, async (t) => {
    const { repo, hashes, subjects } = several(t, false);
    await bringInAll(repo.git, 'cherry-pick', operation === 'revert' ? hashes : [hashes[1]!]);
    if (operation === 'revert') await bringInAll(repo.git, 'revert', [hashes[1]!]);
    const before = subjects().length;
    assert.deepEqual(await bringInAll(repo.git, operation, operation === 'revert' ? hashes.toReversed() : hashes), { result: 'done' });
    assert.equal(subjects().length, before + 2);
    assert.equal(await waitingSequence(repo.git), undefined);
  });
}

for (const committed of [false, true]) {
  test(`goes on after a conflict that was ${committed ? 'committed' : 'staged'}`, async (t) => {
    const { repo, hashes, subjects } = several(t, true);
    assert.deepEqual(await bringInAll(repo.git, 'cherry-pick', hashes), { result: 'conflict', stopped: { operation: 'cherry-pick', hash: hashes[1] } });
    assert.equal((await continueSequence(repo.git, 'cherry-pick')).result, 'conflict');
    repo.write({ 'a.txt': 'both\n' });
    repo.run('add', 'a.txt');
    if (committed) repo.run('commit', '-q', '--no-edit');
    assert.equal(await waitingSequence(repo.git), 'cherry-pick');
    assert.deepEqual(await continueSequence(repo.git, 'cherry-pick'), { result: 'done' });
    assert.deepEqual(subjects(), ['one', 'two', 'three']);
    assert.equal(await waitingSequence(repo.git), undefined);
  });
}

test('aborts several commits at a conflict', async (t) => {
  const { repo, hashes, main } = several(t, true);
  repo.write({ 'other.txt': 'unsaved\n' });
  await bringInAll(repo.git, 'cherry-pick', hashes);
  assert.equal(await abortSequence(repo.git, 'cherry-pick'), true);
  assert.equal(repo.run('rev-parse', 'HEAD'), main);
  assert.equal(readFileSync(join(repo.root, 'other.txt'), 'utf8'), 'unsaved\n');

  await bringInAll(repo.git, 'cherry-pick', hashes);
  repo.write({ 'a.txt': 'both\n' });
  repo.run('commit', '-qam', 'by hand');
  assert.equal(await abortSequence(repo.git, 'cherry-pick'), false);
  assert.equal(await waitingSequence(repo.git), undefined);
});

test('undoes all commits if Git refuses one', async (t) => {
  const { repo, hashes, main } = several(t, false);
  repo.write({ 'a.txt': 'unsaved\n' });
  await assert.rejects(bringInAll(repo.git, 'cherry-pick', hashes), /would be overwritten/);
  assert.equal(repo.run('rev-parse', 'HEAD'), main);
  assert.equal(await waitingSequence(repo.git), undefined);
  assert.equal(readFileSync(join(repo.root, 'a.txt'), 'utf8'), 'unsaved\n');
});

test('reads several messages in the given order', async (t) => {
  const { repo, hashes } = several(t, false);
  assert.deepEqual(await commitMessages(repo.git, hashes), ['one', 'two\n\nbody', 'three']);
  assert.deepEqual(await commitMessages(repo.git, hashes.toReversed()), ['three', 'two\n\nbody', 'one']);
});
