import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSearchable, parseInput } from '../src/matcher.ts';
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

test('reads filters in front of code: and leaves the rest literal', () => {
  assert.deepEqual(parseInput('file:src/ Author:"Ben Vogt" code:a file:b "c"'), { scope: 'content', query: 'a file:b "c"', files: ['src/'], authors: ['Ben Vogt'] });
  assert.deepEqual(parseInput('file:*.ts file:*.js'), { scope: 'commit', query: '', files: ['*.ts', '*.js'] });
  assert.deepEqual(parseInput('fix  the author:Ben login'), { scope: 'commit', query: 'fix  the login', authors: ['Ben'] });
  assert.deepEqual(parseInput('fix code:x'), { scope: 'commit', query: 'fix code:x' });
  assert.deepEqual(parseInput('author: profile:x'), { scope: 'commit', query: 'profile:x' });
});

test('reads years, months and days', () => {
  const seconds = (...date: [number, number, number]) => new Date(...date).getTime() / 1000;
  const period = (text: string) => {
    const { since, until } = parseInput(`since:${text} until:${text}`);
    return [since, until];
  };
  assert.deepEqual(period('2025'), [seconds(2025, 0, 1), seconds(2026, 0, 1)]);
  assert.deepEqual(period('2025-12'), [seconds(2025, 11, 1), seconds(2026, 0, 1)]);
  assert.deepEqual(period('2024-02-29'), [seconds(2024, 1, 29), seconds(2024, 2, 1)]);
  for (const text of ['2025-02-29', '2025-13', '2025-0', 'yesterday']) assert.equal(parseInput(`since:${text}`).invalid, text);
});

test('knows when there is something to search for', () => {
  for (const text of ['x', 'code:x', 'author:Ben', 'until:2025']) assert.ok(isSearchable(parseInput(text)), text);
  for (const text of ['', 'code:', 'file:src/ code:', 'author:', 'since:soon x']) assert.ok(!isSearchable(parseInput(text)), text);
});

test('can be limited to files', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('add', { 'src/a.ts': 'needle\n', 'src/deep/B.TS': 'needle\n', 'lib/src/c.js': 'needle\n', 'src/[id].ts': 'needle\n', 'src/i.ts': 'needle\n' });
  const paths = async (...files: string[]) => (await find(repo, 'needle', { files })).flatMap((hit) => hit.files.map((file) => file.path)).sort();
  assert.deepEqual(await paths('src/deep/'), ['src/deep/B.TS']);
  assert.deepEqual(await paths('src/deep'), ['src/deep/B.TS']);
  assert.deepEqual(await paths('./src/a.ts'), ['src/a.ts']);
  assert.deepEqual(await paths('src\\a.ts'), ['src/a.ts']);
  assert.deepEqual(await paths('src/*.ts'), ['src/[id].ts', 'src/a.ts', 'src/i.ts']);
  assert.deepEqual(await paths('*.ts'), ['src/[id].ts', 'src/a.ts', 'src/deep/B.TS', 'src/i.ts']);
  assert.deepEqual(await paths('src/[id].ts'), ['src/[id].ts']);
  assert.deepEqual(await paths('src').then((all) => all.length), 5);
  assert.deepEqual(await paths('c.js', 'a.ts'), ['lib/src/c.js', 'src/a.ts']);
  assert.deepEqual(await paths('nowhere/'), []);
  const presence = (files: string[]) => findPresence(repo.git, { query: 'needle', scope: 'content', matchCase: false, wholeWord: false, files });
  assert.deepEqual(await presence(['*.js']), { files: 1, lines: 1 });
  assert.deepEqual(await presence(['nowhere/']), { files: 0, lines: 0 });
});

test('counts only the chosen files when a word moves out of them', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('add', { 'src/a.txt': 'one\nneedle\n', 'lib/b.txt': 'two\n' });
  repo.commit('move', { 'src/a.txt': 'one\n', 'lib/b.txt': 'two\nneedle\n' });
  assert.deepEqual(brief(await find(repo, 'needle', { files: ['src/'] })), ['move: removed +0 -1', 'add: added +1 -0']);
});

test('finds a change in chosen files that a merge threw away', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('root', { 'a.txt': 'a\n' });
  repo.run('switch', '-q', '-c', 'side');
  repo.commit('on side', { 'a.txt': 'needle\n' });
  repo.run('switch', '-q', 'main');
  repo.commit('on main', { 'b.txt': 'b\n' });
  repo.run('merge', '-q', '-s', 'ours', '-m', 'merge', 'side');
  repo.run('branch', '-D', 'side');
  assert.deepEqual(brief(await find(repo, 'needle', { files: ['a.txt'] })), ['on side: added +1 -0']);
  const commits = await find(repo, '', { scope: 'commit', files: ['a.txt'] });
  assert.ok(commits.some((hit) => hit.commit.subject === 'on side'));
});

test('can be limited to authors, in any case', async (t) => {
  const repo = new TestRepo(t);
  const by = (author: string, message: string, text: string) => {
    repo.write({ 'a.txt': text });
    repo.run('add', '-A');
    repo.run('commit', '-q', `--author=${author}`, '-m', message);
  };
  by('Jörg Öz <joerg@example.com>', 'one', 'needle\n');
  by('Ben (Vogt) <ben@example.com>', 'two', 'needle needle\n');
  repo.run('config', 'grep.patternType', 'fixed');
  const subjects = async (authors: string[], options: Partial<SearchOptions> = {}) => (await find(repo, 'needle', { authors, ...options })).map((hit) => hit.commit.subject);
  assert.deepEqual(await subjects(['jÖRG ö']), ['one']);
  assert.deepEqual(await subjects(['ben (v'], { matchCase: true }), ['two']);
  assert.deepEqual(await subjects(['BEN@example'], { wholeWord: true }), ['two']);
  assert.deepEqual(await subjects(['ben', 'jörg']), ['two', 'one']);
  assert.deepEqual(await subjects(['b.n']), []);
  assert.deepEqual((await find(repo, '', { scope: 'commit', authors: ['ben'] })).map((hit) => hit.commit.subject), ['two']);
});

test('can be limited to a period of the author date', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('one', { 'a.txt': 'needle\n' });
  repo.commit('two', { 'a.txt': 'needle needle\n' });
  repo.commit('three', { 'a.txt': 'needle needle needle\n' });
  const [, two] = await find(repo, 'needle');
  const { date } = two!.commit;
  // Rewriting a commit only changes the committer date.
  repo.run('commit', '-q', '--amend', '--no-edit');
  assert.deepEqual(brief(await find(repo, 'needle', { since: date, until: date + 1 })), ['two: added +2 -1']);
  assert.deepEqual((await find(repo, '', { scope: 'commit', until: date })).map((hit) => hit.commit.subject), ['one']);
});
