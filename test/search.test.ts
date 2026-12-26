import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseInput } from '../src/matcher.ts';
import { parsePath } from '../src/patch.ts';
import { findPresence, searchHistory } from '../src/search.ts';
import type { Hit, SearchOptions } from '../src/types.ts';
import { TestRepo } from './helpers.ts';

async function find(repo: TestRepo, query: string, options: Partial<SearchOptions> = {}): Promise<Hit[]> {
  const hits: Hit[] = [];
  await searchHistory(repo.git, { query, scope: 'content', matchCase: false, wholeWord: false, ...options }, (hit) => hits.push(hit));
  return hits;
}

const brief = (hits: Hit[]) => hits.map((hit) => `${hit.commit.subject}: ${hit.kind} +${hit.added} -${hit.removed}`);

test('reports when a word was added and removed, newest first', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('start', { 'a.txt': 'one\n' });
  repo.commit('add', { 'a.txt': 'one\nneedle and needle\n' });
  repo.commit('edit around it', { 'a.txt': 'one\nneedle or needle\n' });
  repo.commit('partly', { 'a.txt': 'one\nneedle\n' });
  repo.commit('gone', { 'a.txt': 'one\n' });
  const hits = await find(repo, 'needle');
  assert.deepEqual(brief(hits), ['gone: removed +0 -1', 'partly: removed +1 -2', 'add: added +2 -0']);
  assert.deepEqual(hits[2]!.files, [{ path: 'a.txt', added: 2, removed: 0, lines: [{ sign: '+', line: 2, target: 2, text: 'needle and needle' }] }]);
});

test('covers the first commit, unmerged branches and deleted files', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': 'needle\n' });
  repo.run('switch', '-q', '-c', 'side');
  repo.commit('on side', { 'b.txt': 'needle\n' });
  repo.run('switch', '-q', 'main');
  repo.commit('delete', { 'a.txt': null });
  assert.deepEqual(brief(await find(repo, 'needle')).sort(), ['delete: removed +0 -1', 'on side: added +1 -0', 'root: added +1 -0']);
});

test('tells moves between files from additions, and ignores renames', async (t) => {
  const repo = new TestRepo(t);
  const filler = Array.from({ length: 20 }, (_, i) => `line ${i}\n`).join('');
  repo.commit('add', { 'a.txt': `${filler}needle\n`, 'b.txt': 'b\n' });
  repo.commit('rename', { 'a.txt': null, 'c.txt': `${filler}needle\n` });
  repo.commit('move', { 'c.txt': filler, 'b.txt': 'b\nneedle\n' });
  assert.deepEqual(brief(await find(repo, 'needle')), ['move: moved +1 -1', 'add: added +1 -0']);
});

test('matches case and whole words, also with umlauts', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('compound', { 'a.txt': 'Änderungen\n' });
  repo.commit('word', { 'a.txt': 'Änderungen\neine Änderung.\n' });
  repo.commit('extended', { 'a.txt': 'Änderungen\neine Änderungsliste.\n' });
  assert.deepEqual(brief(await find(repo, 'änderung')), ['word: added +1 -0', 'compound: added +1 -0']);
  assert.deepEqual(brief(await find(repo, 'änderung', { matchCase: true })), []);
  assert.deepEqual(brief(await find(repo, 'änderung', { wholeWord: true })), ['extended: removed +0 -1', 'word: added +1 -0']);
});

test('takes special characters literally', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('decoy', { 'a.txt': 'fooXbar\n--- a/x\n' });
  repo.commit('real', { 'a.txt': 'fooXbar\n--- a/x\n-- foo.bar(*) [x] $1\n' });
  repo.commit('gone', { 'a.txt': 'fooXbar\n--- a/x\n' });
  for (const wholeWord of [false, true]) {
    assert.deepEqual(brief(await find(repo, 'foo.bar(*) [x] $1', { wholeWord })), ['gone: removed +0 -1', 'real: added +1 -0']);
  }
  assert.deepEqual(brief(await find(repo, '-- foo')), ['gone: removed +0 -1', 'real: added +1 -0']);
});

test('reports a merge only for what the merge itself changed', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': 'middle\n' });
  repo.run('switch', '-q', '-c', 'side');
  repo.commit('side', { 'b.txt': 'needle\n' });
  repo.run('switch', '-q', 'main');
  repo.commit('main', { 'c.txt': 'c\n' });
  repo.run('merge', '-q', '--no-ff', '-m', 'clean merge', 'side');
  assert.deepEqual(brief(await find(repo, 'needle')), ['side: added +1 -0']);

  repo.run('switch', '-q', '-c', 'other');
  repo.commit('other', { 'a.txt': 'theirs\n' });
  repo.run('switch', '-q', 'main');
  repo.commit('ours', { 'a.txt': 'ours\n' });
  assert.throws(() => repo.run('merge', '-q', 'other'));
  repo.commit('evil merge', { 'a.txt': 'ours needle\n' });
  assert.deepEqual(brief(await find(repo, 'needle')), ['evil merge: added +1 -0', 'side: added +1 -0']);
});

test('handles unusual paths, line ends, long lines and binary files', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('add', {
    'mit leer/ä "q".txt': 'x\r\nneedle\r\n',
    'min.js': `${'x'.repeat(5000)}needle${'y'.repeat(5000)}`,
    'blob.bin': Buffer.from('\0\x01needle\0'),
  });
  const [hit] = await find(repo, 'needle');
  const file = (path: string) => hit!.files.find((f) => f.path === path)!;
  assert.equal(hit!.files.length, 3);
  assert.equal(file('mit leer/ä "q".txt').lines[0]!.text, 'needle');
  assert.ok(file('min.js').lines[0]!.text.length < 300 && file('min.js').lines[0]!.text.includes('needle'));
  assert.equal(file('blob.bin').binary, 'added');
});

test('is not disturbed by the git configuration', async (t) => {
  const repo = new TestRepo(t);
  repo.run('config', 'diff.noprefix', 'true');
  repo.run('config', 'diff.external', 'false');
  repo.run('config', 'color.ui', 'always');
  repo.run('config', 'log.showRoot', 'false');
  repo.run('config', 'log.date', 'relative');
  repo.commit('add', { 'dir/a.txt': 'needle\n' });
  const [hit] = await find(repo, 'needle');
  assert.equal(hit?.files[0]?.path, 'dir/a.txt');
});

test('searches message, author and commit id', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('first\n\nmentions the Needle here');
  const hash = repo.commit('needles');
  const subjects = async (options: Partial<SearchOptions>) => (await find(repo, 'needle', { scope: 'commit', ...options })).map((hit) => hit.commit.subject);
  assert.deepEqual(await subjects({}), ['needles', 'first']);
  assert.deepEqual(await subjects({ wholeWord: true }), ['first']);
  assert.deepEqual(await subjects({ matchCase: true }), ['needles']);
  assert.deepEqual(brief(await find(repo, 'ada', { scope: 'commit' })).length, 2);
  assert.deepEqual((await find(repo, hash.slice(0, 7), { scope: 'commit' })).map((hit) => hit.commit.hash), [hash]);
});

test('can be limited to some branches', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': 'needle\n' });
  repo.run('switch', '-q', '-c', 'side');
  repo.commit('on side', { 'b.txt': 'needle\n' });
  const hits: Hit[] = [];
  const options: SearchOptions = { query: 'needle', scope: 'content', matchCase: false, wholeWord: false };
  await searchHistory(repo.git, options, (hit) => hits.push(hit), undefined, ['refs/heads/main']);
  assert.deepEqual(brief(hits), ['root: added +1 -0']);
});

test('can be cancelled', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('add', { 'a.txt': 'needle\n' });
  const run = new AbortController();
  const search = searchHistory(repo.git, { query: 'needle', scope: 'content', matchCase: false, wholeWord: false }, () => assert.fail(), run.signal);
  run.abort();
  await assert.rejects(search, { name: 'AbortError' });
});

test('counts the word in the checked-out commit', async (t) => {
  const repo = new TestRepo(t);
  const options: SearchOptions = { query: 'needle', scope: 'content', matchCase: false, wholeWord: false };
  assert.equal(await findPresence(repo.git, options), null);
  repo.commit('add', { 'a.txt': 'needle\nneedle\n', 'b.txt': 'Needles\n' });
  assert.deepEqual(await findPresence(repo.git, options), { files: 2, lines: 3 });
  assert.deepEqual(await findPresence(repo.git, { ...options, wholeWord: true }), { files: 1, lines: 2 });
  assert.deepEqual(await findPresence(repo.git, { ...options, query: 'nothing' }), { files: 0, lines: 0 });
});

test('unquotes paths of diff headers', () => {
  assert.equal(parsePath('/dev/null'), undefined);
  assert.equal(parsePath('b/with space.txt\t'), 'with space.txt');
  assert.equal(parsePath('"b/tab\\tquote\\"back\\\\.txt"'), 'tab\tquote"back\\.txt');
});

test('reads the code: prefix', () => {
  assert.deepEqual(parseInput(' fix login '), { scope: 'commit', query: 'fix login' });
  assert.deepEqual(parseInput('Code: foo bar '), { scope: 'content', query: 'foo bar' });
  assert.deepEqual(parseInput('code:'), { scope: 'content', query: '' });
  assert.deepEqual(parseInput('encode:x'), { scope: 'commit', query: 'encode:x' });
});
