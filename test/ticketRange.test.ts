import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ticketsBetween } from '../src/ticketRange.ts';
import { TestRepo } from './helpers.ts';

const site = { url: 'https://jira.test', projects: [] };

async function between(repo: TestRepo, a: string, b: string) {
  const { tickets, ...rest } = await ticketsBetween(repo.git, site, a, b);
  return { ...rest, tickets: Object.fromEntries(tickets.map(({ key, commits }) => [key, commits.map(({ subject }) => subject)])) };
}

test('lists the tickets after the older commit, in either order', async (t) => {
  const repo = new TestRepo(t);
  const from = repo.commit('ABC-1 start');
  repo.commit('ABC-10 ten\n\nSee ABC-2 and ABC-2.');
  repo.commit('no ticket');
  const to = repo.commit('ABC-2 two');
  repo.commit('ABC-3 later');
  const expected = { from, to, diverged: false, commits: 3, without: 1, tickets: { 'ABC-2': ['ABC-2 two', 'ABC-10 ten'], 'ABC-10': ['ABC-10 ten'] } };
  const result = await between(repo, from, to);
  assert.deepEqual(result, expected);
  assert.deepEqual(Object.keys(result.tickets), ['ABC-2', 'ABC-10']);
  assert.deepEqual(await between(repo, to, from), expected);
  assert.equal((await ticketsBetween(repo.git, site, from, to)).tickets[0]!.url, 'https://jira.test/browse/ABC-2');
});

test('shows the second of two diverged commits', async (t) => {
  const repo = new TestRepo(t);
  repo.commit('ABC-1 root');
  repo.run('switch', '-q', '-c', 'side');
  const side = repo.commit('ABC-2 side');
  repo.run('switch', '-q', 'main');
  const main = repo.commit('ABC-3 main');
  assert.deepEqual(await between(repo, side, main), { from: side, to: main, diverged: true, commits: 1, without: 0, tickets: { 'ABC-3': ['ABC-3 main'] } });
  assert.deepEqual((await between(repo, main, side)).tickets, { 'ABC-2': ['ABC-2 side'] });
});

test('includes merged branches and the names of branches', async (t) => {
  const repo = new TestRepo(t);
  const root = repo.commit('root');
  repo.run('switch', '-q', '-c', 'feature/ABC-7-export');
  repo.commit('export');
  repo.run('switch', '-q', 'main');
  repo.run('merge', '-q', '--no-ff', '-m', 'Merge ABC-8', 'feature/ABC-7-export');
  assert.deepEqual(await between(repo, root, repo.run('rev-parse', 'HEAD')), {
    from: root, to: repo.run('rev-parse', 'HEAD'), diverged: false, commits: 2, without: 0, tickets: { 'ABC-7': ['export'], 'ABC-8': ['Merge ABC-8'] },
  });
});

test('handles the same commit and unrelated histories', async (t) => {
  const repo = new TestRepo(t);
  const root = repo.commit('ABC-1 root');
  assert.deepEqual(await between(repo, root, root), { from: root, to: root, diverged: false, commits: 0, without: 0, tickets: {} });
  repo.run('switch', '-q', '--orphan', 'other');
  const other = repo.commit('ABC-2 other');
  const result = await between(repo, root, other);
  assert.equal(result.diverged, true);
  assert.deepEqual(result.tickets, { 'ABC-2': ['ABC-2 other'] });
});
