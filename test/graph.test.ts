import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GraphLayout, type GraphRow } from '../src/webview/graph.ts';

/** Lays out commits written as "hash parent parent". */
const layout = (...commits: string[]): GraphRow[] => {
  const graph = new GraphLayout();
  return commits.map((text) => {
    const [hash = '', ...parents] = text.split(' ');
    return graph.add({ hash, parents, author: '', date: 0, subject: '' });
  });
};

/** Every line that leaves a row at the bottom must continue in the next one. */
function assertConnected(rows: GraphRow[]): void {
  const ends = (row: GraphRow | undefined, side: 'top' | 'bottom') => {
    const parts = row?.segments.filter((s) => s.part !== (side === 'top' ? 'lower' : 'upper')) ?? [];
    return [...new Set(parts.map((s) => `${side === 'top' ? s.from : s.to}`))].sort();
  };
  rows.forEach((row, i) => assert.deepEqual(ends(row, 'bottom'), ends(rows[i + 1], 'top'), `after row ${i}`));
}

test('keeps a linear history in one lane', () => {
  const rows = layout('c b', 'b a', 'a');
  assert.deepEqual(rows.map((r) => r.lane), [0, 0, 0]);
  assert.equal(new Set(rows.map((r) => r.color)).size, 1);
  assertConnected(rows);
});

test('opens a lane for a merged branch and closes it again', () => {
  const rows = layout('m a b', 'b r', 'a r', 'r');
  assert.deepEqual(rows.map((r) => r.lane), [0, 1, 0, 0]);
  assert.deepEqual(rows.map((r) => r.lanes), [2, 2, 2, 2]);
  assertConnected(rows);
});

test('handles several tips, criss-cross and octopus merges and several roots', () => {
  const rows = layout('x p', 'y q', 'p a b', 'q b a', 'o a b c', 'a r', 'b r', 'c', 'r', 's');
  assertConnected(rows);
  assert.equal(rows.at(-1)!.lane, 0);
});
