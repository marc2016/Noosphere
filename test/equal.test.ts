import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findEqual } from '../src/equal.ts';
import { TestRepo } from './helpers.ts';

test('pairs commits that were taken over by cherry-pick', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': 'a\n' });
  repo.run('switch', '-q', '-c', 'feature');
  const fix = repo.commit('fix', { 'fix.txt': 'ä\n' });
  const icon = repo.commit('icon', { icon: Buffer.from([0, 1, 2]) });
  const other = repo.commit('other', { 'b.txt': 'b\n' });
  repo.run('switch', '-q', 'main');
  repo.commit('same subject', { 'c.txt': 'c\n' });
  repo.run('cherry-pick', icon);
  const pickedIcon = repo.run('rev-parse', 'HEAD');
  repo.run('cherry-pick', fix);
  repo.run('commit', '-q', '--amend', '-m', 'reworded');
  const pickedFix = repo.run('rev-parse', 'HEAD');
  assert.deepEqual(await findEqual(repo.git, 'main', 'feature'), { [pickedFix]: fix, [pickedIcon]: icon, [fix]: pickedFix, [icon]: pickedIcon });
  assert.deepEqual(await findEqual(repo.git, 'main', other), await findEqual(repo.git, other, 'main'));
});

test('does not pair different changes, empty commits or merges', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': 'a\n', bin: Buffer.from([0, 1]) });
  repo.run('switch', '-q', '-c', 'feature');
  repo.commit('empty');
  repo.commit('change', { 'a.txt': 'b\n' });
  repo.commit('binary', { bin: Buffer.from([0, 2]) });
  repo.run('switch', '-q', 'main');
  repo.commit('empty');
  repo.commit('change', { 'a.txt': 'c\n' });
  repo.commit('binary', { bin: Buffer.from([0, 3]) });
  assert.deepEqual(await findEqual(repo.git, 'main', 'feature'), {});
});

test('pairs a change that was made again after a revert', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': 'a\n' });
  repo.run('switch', '-q', '-c', 'feature');
  const once = repo.commit('fix', { 'a.txt': 'b\n' });
  repo.run('switch', '-q', 'main');
  repo.commit('unrelated', { 'c.txt': 'c\n' });
  const first = repo.commit('fix', { 'a.txt': 'b\n' });
  const revert = repo.commit('revert', { 'a.txt': 'a\n' });
  const again = repo.commit('fix again', { 'a.txt': 'b\n' });
  const equal = await findEqual(repo.git, 'main', 'feature');
  assert.equal(equal[first], once);
  assert.equal(equal[again], once);
  assert.equal(equal[once], again);
  assert.equal(equal[revert], undefined);
});

test('finds nothing if a side has no commits of its own, and compares unrelated histories', async (t) => {
  const repo = new TestRepo(t);
  const root = repo.commit('root', { 'a.txt': 'a\n' });
  const next = repo.commit('next', { 'b.txt': 'b\n' });
  assert.deepEqual(await findEqual(repo.git, root, next), {});
  repo.run('switch', '-q', '--orphan', 'unrelated');
  const copy = repo.commit('copy', { 'a.txt': 'a\n' });
  assert.deepEqual(await findEqual(repo.git, root, copy), { [root]: copy, [copy]: root });
});
