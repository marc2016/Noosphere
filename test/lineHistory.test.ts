import assert from 'node:assert/strict';
import { test } from 'node:test';
import { committedRange, fileHistory, hasFile } from '../src/lineHistory.ts';
import type { FileChange, LineRange } from '../src/types.ts';
import { TestRepo } from './helpers.ts';

async function history(repo: TestRepo, path: string, range?: LineRange, rev = 'HEAD'): Promise<FileChange[]> {
  const changes: FileChange[] = [];
  await fileHistory(repo.git, { rev, path, ...(range && { range }) }, (change) => changes.push(change));
  return changes;
}

const brief = (changes: FileChange[]) => changes.map(({ commit, status, lines }) => [commit.subject, status, ...lines.map((line) => `${line.sign}${line.line} ${line.text}`)].join('|'));
const numbers = (count: number, replace: Record<number, string> = {}) => Array.from({ length: count }, (_, i) => `${replace[i + 1] ?? i + 1}\n`).join('');

test('lists only changes to the selected lines, across renames and shifts', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': numbers(20) });
  repo.commit('elsewhere', { 'a.txt': numbers(20, { 18: 'x' }) });
  repo.commit('five', { 'a.txt': numbers(20, { 5: 'five', 18: 'x' }) });
  repo.commit('shift', { 'a.txt': `new\n${numbers(20, { 5: 'five', 18: 'x' })}` });
  repo.commit('rename', { 'a.txt': null, 'dir/b ü.txt': `new\n${numbers(20, { 5: 'five', 6: '-- six', 18: 'x' })}` });
  const changes = await history(repo, 'dir/b ü.txt', { start: 6, end: 7 });
  assert.deepEqual(brief(changes), ['rename|R|-7 6|+7 -- six', 'five|M|-5 5|+5 five', 'root|A|+5 5|+6 6']);
  assert.equal(changes[0]!.oldPath, 'a.txt');
  assert.equal(changes[1]!.path, 'a.txt');
});

test('lists every change of a file, also renames, deletions in it and merges', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': numbers(20), 'other.txt': 'x\n' });
  repo.commit('other', { 'other.txt': 'y\n' });
  repo.commit('rename', { 'a.txt': null, 'b.txt': numbers(20) });
  repo.run('switch', '-q', '-c', 'side');
  repo.commit('side', { 'b.txt': numbers(20, { 3: 'side' }) });
  repo.run('switch', '-q', 'main');
  repo.commit('main', { 'b.txt': numbers(19) });
  repo.run('merge', '-q', '--no-edit', 'side');
  assert.deepEqual(brief(await history(repo, 'b.txt')).map((line) => line.split('|').slice(0, 4).join('|')), [
    'main|M|-20 20',
    'side|M|-3 3|+3 side',
    'rename|R',
    'root|A|+1 1|+2 2',
  ]);
  const root = (await history(repo, 'b.txt')).at(-1)!;
  assert.deepEqual([root.path, root.added, root.lines.length], ['a.txt', 20, 20]);
});

test('names a merge whose lines come from both sides', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': numbers(20) });
  repo.run('switch', '-q', '-c', 'side');
  repo.commit('side', { 'a.txt': numbers(20, { 3: 'side' }) });
  repo.run('switch', '-q', 'main');
  repo.commit('main', { 'a.txt': numbers(20, { 15: 'main' }) });
  repo.run('merge', '-q', '--no-edit', 'side');
  assert.deepEqual(brief(await history(repo, 'a.txt', { start: 1, end: 20 })).map((line) => line.split('|').slice(0, 3).join('|')), [
    "Merge branch 'side'|M",
    'main|M|-15 15',
    'side|M|-3 3',
    'root|A|+1 1',
  ]);
  // Only one side changed these lines, so the merge has no part in them.
  assert.deepEqual((await history(repo, 'a.txt', { start: 1, end: 5 })).map((change) => change.commit.subject), ['side', 'root']);
});

test('leaves out a merge that only brought neighbouring changes to a file together', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': numbers(5) });
  repo.run('switch', '-q', '-c', 'side');
  repo.commit('side', { 'a.txt': numbers(5, { 3: 'side' }) });
  repo.run('switch', '-q', 'main');
  repo.commit('main', { 'a.txt': numbers(5, { 4: 'main' }) });
  repo.run('merge', '-q', '--no-commit', '-s', 'ours', 'side');
  repo.commit('merge', { 'a.txt': numbers(5, { 3: 'side', 4: 'main' }) });
  assert.deepEqual((await history(repo, 'a.txt')).map((change) => change.commit.subject), ['main', 'side', 'root']);
  repo.commit('later', { 'a.txt': numbers(5) });
  repo.run('switch', '-q', 'side');
  repo.run('merge', '-q', '--no-commit', '-s', 'ours', 'main');
  repo.commit('own change', { 'a.txt': numbers(5, { 1: 'merged' }) });
  assert.deepEqual(brief(await history(repo, 'a.txt'))[0], 'own change|M|-1 1|+1 merged');
});

test('handles binary files and settings of the user', async (t) => {
  const repo = new TestRepo(t);
  repo.run('config', 'diff.renames', 'false');
  repo.run('config', 'diff.noprefix', 'true');
  repo.run('config', 'diff.suppressBlankEmpty', 'true');
  repo.commit('root', { 'a.bin': Buffer.from([0, 1, 2]), 'a:1.txt': '1\n\n3\n' });
  repo.commit('change', { 'a.bin': Buffer.from([0, 1, 3]), 'a:1.txt': '1\n\nthree\n' });
  repo.commit('rename', { 'a:1.txt': null, 'c.txt': '1\n\nthree\n' });
  assert.deepEqual((await history(repo, 'a.bin')).map((change) => [change.status, change.binary]), [['M', true], ['A', true]]);
  assert.deepEqual(brief(await history(repo, 'c.txt', { start: 1, end: 3 })), ['change|M|-3 3|+3 three', 'root|A|+1 1|+2 |+3 3']);
});

test('can be cancelled', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': '1\n' });
  await assert.rejects(fileHistory(repo.git, { rev: 'HEAD', path: 'a.txt' }, () => {}, AbortSignal.abort()), { name: 'AbortError' });
});

test('finds lines of a changed text in the committed version', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': numbers(10) });
  const find = async (text: string, start: number, end = start) => {
    const range = await committedRange(repo.git, 'HEAD', 'a.txt', text, { start, end });
    return range && [range.start, range.end];
  };
  assert.deepEqual(await find(numbers(10), 3, 4), [3, 4]);
  assert.deepEqual(await find(`\uFEFF${numbers(10).replaceAll('\n', '\r\n')}`, 3, 4), [3, 4]);
  // The empty line at the end of an editor.
  assert.deepEqual(await find(numbers(10), 9, 11), [9, 10]);
  assert.equal(await find(numbers(10), 11), undefined);

  const inserted = `new\nnew\n${numbers(10)}`;
  assert.deepEqual(await find(inserted, 5, 6), [3, 4]);
  assert.deepEqual(await find(inserted, 1, 4), [1, 2]);
  assert.equal(await find(inserted, 1, 2), undefined);

  const removed = numbers(10).replace('2\n3\n', '');
  assert.deepEqual(await find(removed, 1), [1, 1]);
  assert.deepEqual(await find(removed, 2), [4, 4]);
  assert.deepEqual(await find(removed, 1, 2), [1, 4]);

  assert.deepEqual(await find(numbers(10, { 4: 'x', 5: 'y' }), 5), [5, 5]);
  assert.deepEqual(await find(numbers(10, { 4: 'x\ny\nz' }), 5, 7), [4, 5]);
  assert.equal(await find(`${numbers(10)}11\n12\n`, 11, 12), undefined);
});

test('knows whether a commit contains a file', async (t) => {
  const repo = new TestRepo(t);
  assert.equal(await hasFile(repo.git, 'HEAD', 'a.txt'), false);
  repo.commit('root', { 'a.txt': '' });
  assert.equal(await hasFile(repo.git, 'HEAD', 'a.txt'), true);
  assert.equal(await hasFile(repo.git, 'HEAD', 'b.txt'), false);
  assert.equal(await committedRange(repo.git, 'HEAD', 'a.txt', '', { start: 1, end: 1 }), undefined);
});
