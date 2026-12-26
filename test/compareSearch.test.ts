import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { searchSides } from '../src/compareSearch.ts';
import type { SearchOptions, SideHits } from '../src/types.ts';
import { TestRepo } from './helpers.ts';

const options = (query: string, more: Partial<SearchOptions> = {}): SearchOptions => ({ query, scope: 'content', matchCase: false, wholeWord: false, ...more });

const brief = ({ presence, hits }: SideHits) => ({
  presence: presence && `${presence.lines} in ${presence.files}`,
  hits: hits.map((hit) => `${hit.commit.subject}: +${hit.added} -${hit.removed}`),
});

/** The common ancestor has the word twice; main removes it and side adds another. */
function diverged(t: TestContext): TestRepo {
  const repo = new TestRepo(t);
  repo.commit('start', { 'src/a.txt': 'needle\none\nneedle\n', 'same.txt': 'constant\n' });
  repo.run('switch', '-q', '-c', 'side');
  repo.commit('add', { 'b.txt': 'needle\n' });
  repo.commit('unrelated on side', { 'c.txt': 'c\n' });
  repo.run('switch', '-q', 'main');
  repo.commit('remove', { 'src/a.txt': 'one\n' });
  repo.commit('unrelated on main', { 'd.txt': 'd\n' });
  return repo;
}

test('counts the word on both sides and finds the commits that made the difference', async (t) => {
  const repo = diverged(t);
  const { a, b } = await searchSides(repo.git, options('needle'), 'main', 'side');
  assert.deepEqual(brief(a), { presence: '0 in 0', hits: ['remove: +0 -2'] });
  assert.deepEqual(brief(b), { presence: '3 in 2', hits: ['add: +1 -0'] });
});

test('finds no commits for a word that neither side changed', async (t) => {
  const repo = diverged(t);
  const { a, b } = await searchSides(repo.git, options('constant'), 'main', 'side');
  assert.deepEqual([brief(a), brief(b)], [{ presence: '1 in 1', hits: [] }, { presence: '1 in 1', hits: [] }]);
});

test('applies the filters to both the count and the commits', async (t) => {
  const repo = diverged(t);
  const { a, b } = await searchSides(repo.git, options('needle', { files: ['src/'] }), 'main', 'side');
  assert.deepEqual(brief(a), { presence: '0 in 0', hits: ['remove: +0 -2'] });
  assert.deepEqual(brief(b), { presence: '2 in 1', hits: [] });
});

test('searches messages without counting', async (t) => {
  const repo = diverged(t);
  const { a, b } = await searchSides(repo.git, options('unrelated', { scope: 'commit' }), 'main', 'side');
  assert.deepEqual([brief(a), brief(b)], [
    { presence: null, hits: ['unrelated on main: +0 -0'] },
    { presence: null, hits: ['unrelated on side: +0 -0'] },
  ]);
});

test('compares unrelated histories', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('first', { 'a.txt': 'needle\n' });
  repo.run('switch', '-q', '--orphan', 'other');
  repo.commit('second', { 'b.txt': 'nothing\n' });
  const { a, b } = await searchSides(repo.git, options('needle'), 'main', 'other');
  assert.deepEqual(brief(a), { presence: '1 in 1', hits: ['first: +1 -0'] });
  assert.deepEqual(brief(b), { presence: '0 in 0', hits: [] });
});
