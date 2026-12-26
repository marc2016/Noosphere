import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChangedFile } from '../src/types.ts';
import { byFolder, initials, splitPath, timeAgo, totals } from '../src/webview/summary.ts';

const file = (path: string, added: number | null = 1, removed: number | null = 0): ChangedFile => ({ path, status: 'M', added, removed });

test('files are grouped by folder, with the top level last', () => {
  const folders = byFolder(['README.md', 'src/a.ts', 'src/web/c.ts', 'src/z.ts', 'zoo/d.ts'].map((path) => file(path)));
  assert.deepEqual(
    folders.map(({ path, files }) => [path, files.map((f) => f.path)]),
    [
      ['src', ['src/a.ts', 'src/z.ts']],
      ['src/web', ['src/web/c.ts']],
      ['zoo', ['zoo/d.ts']],
      ['', ['README.md']],
    ],
  );
  assert.deepEqual(byFolder([]), []);
});

test('a path is split into folder and name', () => {
  assert.deepEqual(splitPath('a/b/c.ts'), ['a/b', 'c.ts']);
  assert.deepEqual(splitPath('c.ts'), ['', 'c.ts']);
});

test('binary files do not count towards the total', () => {
  assert.deepEqual(totals([file('a', 3, 1), file('b.png', null, null), file('c', 4, 2)]), { added: 7, removed: 3 });
});

test('initials come from the first and the last word', () => {
  assert.equal(initials('Ada Lange'), 'AL');
  assert.equal(initials('Ada Maria von Lange'), 'AL');
  assert.equal(initials('marc2016'), 'M');
  assert.equal(initials('Öznur (Extern)'), 'ÖE');
  assert.equal(initials('dependabot[bot]'), 'DB');
  assert.equal(initials('—'), '');
});

test('the age is given in the largest full unit', () => {
  const day = 86400;
  const ago = (passed: number, language = 'en') => timeAgo(1_000_000_000 - passed, 1_000_000_000, language);
  assert.equal(ago(-30), 'now');
  assert.equal(ago(59), 'now');
  assert.equal(ago(60), '1 minute ago');
  assert.equal(ago(3 * 3600 + 3599), '3 hours ago');
  assert.equal(ago(2 * day - 1), '1 day ago');
  assert.equal(ago(45 * day), '1 month ago');
  assert.equal(ago(364 * day), '12 months ago');
  assert.equal(ago(800 * day), '2 years ago');
  assert.equal(ago(2 * day, 'de'), 'vor 2 Tagen');
  assert.equal(ago(0, 'de'), 'jetzt');
});
