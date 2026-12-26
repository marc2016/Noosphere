import assert from 'node:assert/strict';
import { test } from 'node:test';
import { availableKeywords, complete, insertAuthor, insertKeyword, KEYWORDS, type Edit, type Keyword } from '../src/input.ts';
import { forget, remember } from '../src/recent.ts';

/** The caret is written as "|". */
const read = (text: string) => [text.replace('|', ''), text.indexOf('|')] as const;
const show = ({ text, caret }: Edit) => `${text.slice(0, caret)}|${text.slice(caret)}`;

test('offers the keywords that fit the typed text', () => {
  const offered = (text: string) => complete(...read(text));
  assert.deepEqual(offered('|'), { keywords: [...KEYWORDS] });
  assert.deepEqual(offered('Au|'), { keywords: ['author:'] });
  assert.deepEqual(offered('fix |'), { keywords: [...KEYWORDS] });
  assert.deepEqual(offered('fix|'), { keywords: [] });
  assert.deepEqual(offered('file:sr|'), { keywords: [] });
  assert.deepEqual(offered('code:fi|'), { keywords: [] });
  assert.deepEqual(offered('since:2026 s|'), { keywords: [] });
  assert.deepEqual(availableKeywords('file:a since:2026 code:x'), ['file:', 'author:', 'until:']);
});

test('offers authors after author:', () => {
  const offered = (text: string) => complete(...read(text));
  assert.deepEqual(offered('author:|'), { author: '' });
  assert.deepEqual(offered('author:be| code:x'), { author: 'be' });
  assert.deepEqual(offered('author:"Ben V|'), { author: 'Ben V' });
});

test('puts a picked keyword where it works', () => {
  const pick = (text: string, keyword: Keyword) => show(insertKeyword(...read(text), keyword));
  assert.equal(pick('|', 'file:'), 'file:|');
  assert.equal(pick('fi|', 'file:'), 'file:|');
  assert.equal(pick('code:a  b|', 'author:'), 'author:| code:a  b');
  assert.equal(pick('file:src/ code:x|', 'since:'), 'file:src/ since:| code:x');
  assert.equal(pick('fix login|', 'author:'), 'fix login author:|');
  assert.equal(pick('fix| login', 'author:'), 'fix author:| login');
  assert.equal(pick('fix login|', 'code:'), 'code:fix login|');
  assert.equal(pick('discount file:src/ co|', 'code:'), 'file:src/ code:discount|');
});

test('completes an author', () => {
  const pick = (text: string, name: string) => show(insertAuthor(...read(text), name));
  assert.equal(pick('author:b|', 'Ben Vogt'), 'author:"Ben Vogt" |');
  assert.equal(pick('file:a author:"Ben V| code:x', 'ada'), 'file:a author:ada |');
  assert.equal(pick('author:| code:x', 'ada'), 'author:ada |code:x');
  assert.equal(pick('author:|', 'Ben "Benny" Vogtmann'), 'author:Vogtmann |');
});

test('keeps the last ten searches, each once', () => {
  const search = (text: string, matchCase = false) => ({ text, matchCase, wholeWord: false });
  let list = Array.from({ length: 12 }, (_, i) => String(i)).reduce((all, text) => remember(all, search(text)), [] as ReturnType<typeof search>[]);
  assert.deepEqual(list.map(({ text }) => text), ['11', '10', '9', '8', '7', '6', '5', '4', '3', '2']);
  list = remember(list, search('5', true));
  assert.deepEqual([list.length, list[0]], [10, search('5', true)]);
  assert.ok(!forget(list, '5').some(({ text }) => text === '5'));
});
