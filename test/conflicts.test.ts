import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkConflicts } from '../src/conflicts.ts';
import { Git } from '../src/git.ts';
import { TestRepo } from './helpers.ts';

const lines = (...changed: [number, string][]) => Array.from({ length: 30 }, (_, i) => changed.find(([line]) => line === i)?.[1] ?? `line ${i}`).join('\n') + '\n';

/** Commits the files on main and on the branch "side", which start from the same commit. */
function diverge(t: ConstructorParameters<typeof TestRepo>[0], base: Files, a: Files, b: Files) {
  const repo = new TestRepo(t);
  repo.commit('base', base);
  repo.run('switch', '-q', '-c', 'side');
  const side = repo.commit('side', b);
  repo.run('switch', '-q', 'main');
  return { repo, side, main: repo.commit('main', a) };
}
type Files = Record<string, string | Buffer | null>;

test('names the files that would conflict, why, and in how many places', async (t) => {
  const { repo, main, side } = diverge(
    t,
    { 'both ä.txt': lines(), 'gone-in-a.txt': 'x\n', 'gone-in-b.txt': 'x\n', 'fine.txt': lines(), 'image.bin': Buffer.from([0, 1]) },
    { 'both ä.txt': lines([2, 'A'], [20, 'A']), 'gone-in-a.txt': null, 'gone-in-b.txt': 'a\n', 'fine.txt': lines([2, 'A']), 'image.bin': Buffer.from([0, 2]), 'new.txt': 'a\n' },
    { 'both ä.txt': lines([2, 'B'], [20, 'B']), 'gone-in-a.txt': 'b\n', 'gone-in-b.txt': null, 'fine.txt': lines([20, 'B']), 'image.bin': Buffer.from([0, 3]), 'new.txt': 'b\n' },
  );
  const { state, conflicts } = await checkConflicts(repo.git, main, side);
  assert.equal(state, 'conflicts');
  assert.deepEqual(conflicts, [
    { path: 'both ä.txt', kind: 'bothChanged', places: 2 },
    { path: 'gone-in-a.txt', kind: 'deletedInA', places: 0 },
    { path: 'gone-in-b.txt', kind: 'deletedInB', places: 0 },
    { path: 'image.bin', kind: 'bothChanged', places: 0 },
    { path: 'new.txt', kind: 'bothAdded', places: 1 },
  ]);
});

test('leaves the repository, the working directory and the temporary folder as they were', async (t) => {
  const { repo, main, side } = diverge(t, { 'a.txt': 'x\n' }, { 'a.txt': 'a\n' }, { 'a.txt': 'b\n' });
  repo.write({ 'a.txt': 'not committed\n' });
  const files = () => readdirSync(repo.root, { recursive: true }).sort();
  const scratch = () => readdirSync(tmpdir()).filter((name) => name.startsWith('noosphere-merge-'));
  const before = [files(), repo.run('status', '--porcelain'), scratch()];
  assert.equal((await checkConflicts(repo.git, main, side)).conflicts.length, 1);
  assert.deepEqual([files(), repo.run('status', '--porcelain'), scratch()], before);
});

test('tells a clean merge, a fast-forward and a merged branch apart', async (t) => {
  const { repo, main, side } = diverge(t, { 'a.txt': 'x\n' }, { 'b.txt': 'a\n' }, { 'c.txt': 'b\n' });
  const base = repo.run('merge-base', main, side);
  assert.deepEqual(await checkConflicts(repo.git, main, side), { state: 'clean', conflicts: [] });
  assert.equal((await checkConflicts(repo.git, base, side)).state, 'clean');
  assert.equal((await checkConflicts(repo.git, main, base)).state, 'merged');
});

test('follows a file that one side moved', async (t) => {
  const { repo, main, side } = diverge(t, { 'old.txt': lines() }, { 'old.txt': lines([5, 'A']) }, { 'old.txt': null, 'new.txt': lines([5, 'B']) });
  assert.deepEqual((await checkConflicts(repo.git, main, side)).conflicts, [{ path: 'new.txt', kind: 'bothChanged', places: 1 }]);
});

test('names a file that collides with a folder as it is called in the repository', async (t) => {
  const { repo, main, side } = diverge(t, { 'a.txt': 'x\n' }, { docs: 'a file\n' }, { 'docs/index.md': 'a folder\n' });
  assert.deepEqual((await checkConflicts(repo.git, main, side)).conflicts, [{ path: 'docs', kind: 'other', places: 0 }]);
});

test('does not check branches without a common ancestor', async (t) => {
  const repo = new TestRepo(t);
  const main = repo.commit('root', { 'a.txt': 'a\n' });
  repo.run('switch', '-q', '--orphan', 'other');
  assert.equal((await checkConflicts(repo.git, main, repo.commit('other root', { 'a.txt': 'b\n' }))).state, 'unrelated');
});

test('works in a linked working tree', async (t) => {
  const { repo, main, side } = diverge(t, { 'a.txt': 'x\n' }, { 'a.txt': 'a\n' }, { 'a.txt': 'b\n' });
  repo.run('worktree', 'add', '-q', '--detach', 'linked');
  assert.equal((await checkConflicts(new Git(join(repo.root, 'linked')), main, side)).conflicts.length, 1);
});
