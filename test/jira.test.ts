import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findTickets, jiraSite } from '../src/jira.ts';

const keys = (text: string, projects: string[] = []) => findTickets(text, { url: 'https://jira.test', projects }).map(({ key }) => key);

test('reads the address of Jira', () => {
  const url = (address: unknown) => jiraSite(address, [])?.url;
  assert.equal(url('https://example.atlassian.net'), 'https://example.atlassian.net');
  assert.equal(url(' https://example.atlassian.net/ '), 'https://example.atlassian.net');
  assert.equal(url('https://example.atlassian.net/browse/ABC-1?filter=2'), 'https://example.atlassian.net');
  assert.equal(url('http://intranet:8080/jira/'), 'http://intranet:8080/jira');
  for (const address of ['', 'example.atlassian.net', 'javascript:alert(1)', 'command:noosphere.open', undefined, 5]) assert.equal(url(address), undefined);
});

test('reads the projects', () => {
  const projects = (value: unknown) => jiraSite('https://jira.test', value)?.projects;
  assert.deepEqual(projects([' ABC ', '', 7, 'xy']), ['ABC', 'xy']);
  assert.deepEqual(projects('ABC'), []);
  assert.deepEqual(projects(undefined), []);
});

test('finds tickets with their place and address', () => {
  assert.deepEqual(findTickets('Fix ABC-123: login', { url: 'https://jira.test', projects: [] }), [
    { key: 'ABC-123', url: 'https://jira.test/browse/ABC-123', start: 4, end: 11 },
  ]);
  assert.deepEqual(keys('[ABC-1] and (X2-34), ABC-1'), ['ABC-1', 'X2-34', 'ABC-1']);
  assert.deepEqual(keys('feature/ABC-12-login'), ['ABC-12']);
  assert.deepEqual(keys('feature-ABC-12_login'), ['ABC-12']);
});

test('leaves other texts alone', () => {
  assert.deepEqual(keys('abc-123 A-1 ABC- 123 ABC-x xABC-1 ABC-1x ÄABC-1'), []);
});

test('limits the links to the listed projects, in any case', () => {
  assert.deepEqual(keys('UTF-8 SHA-256 ABC-1', ['ABC']), ['ABC-1']);
  assert.deepEqual(keys('feature/abc-12-login', ['ABC']), ['ABC-12']);
  assert.deepEqual(keys('ABC-1 xy-2 ABCD-3', ['abc', 'XY']), ['ABC-1', 'XY-2']);
  assert.deepEqual(keys('MY_APP-4 a.b-5 axb-6', ['MY_APP', 'a.b']), ['MY_APP-4', 'A.B-5']);
});
