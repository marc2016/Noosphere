import assert from 'node:assert/strict';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { cloudId, connect, loadNames, LoginError } from '../src/jiraClient.ts';

interface Answer {
  status?: number;
  body?: unknown;
  location?: string;
}

/** A server that answers like Jira and remembers what it was asked. */
async function fakeJira(t: TestContext, answer: (path: string, body: any, request: IncomingMessage) => Answer | undefined) {
  const requests: { path: string; auth: string | undefined; body: any }[] = [];
  const server = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    const body = text ? JSON.parse(text) : undefined;
    requests.push({ path: request.url!, auth: request.headers.authorization, body });
    const { status = 200, body: result, location } = answer(request.url!, body, request) ?? { status: 404 };
    response.writeHead(status, location ? { location } : {}).end(typeof result === 'string' ? result : JSON.stringify(result ?? {}));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests };
}

const basic = `Basic ${Buffer.from('ada@example.com:secret').toString('base64')}`;
const login = { email: 'ada@example.com', token: 'secret' };

test('tells Jira Cloud from a server', async (t) => {
  const cloud = await fakeJira(t, (path) => (path === '/_edge/tenant_info' ? { body: { cloudId: 'c1' } } : undefined));
  assert.equal(await cloudId(cloud.url), 'c1');
  assert.equal(await cloudId((await fakeJira(t, () => undefined)).url), null);
  assert.equal(await cloudId(`${(await fakeJira(t, () => ({ body: '<html>' }))).url}/jira`), null);
  await assert.rejects(cloudId('http://127.0.0.1:1'));
});

test('connects to Jira Cloud, with scopes through the gateway', async (t) => {
  const site = await fakeJira(t, (path) => (path === '/rest/api/3/myself' ? { body: {} } : undefined));
  assert.deepEqual(await connect(site.url, 'c1', login), { ...login, api: site.url });
  assert.equal(site.requests[0]!.auth, basic);

  const refusing = await fakeJira(t, () => ({ status: 401 }));
  const gateway = await fakeJira(t, (path) => (path.startsWith('/c1/rest/api/3/project/search') ? { body: {} } : undefined));
  assert.deepEqual(await connect(refusing.url, 'c1', login, gateway.url), { ...login, api: `${gateway.url}/c1` });
  await assert.rejects(connect(refusing.url, 'c1', login, refusing.url), LoginError);
});

test('connects to a server and does not follow redirects', async (t) => {
  const server = await fakeJira(t, (path) => (path === '/jira/rest/api/2/myself' ? { body: {} } : undefined));
  assert.deepEqual(await connect(`${server.url}/jira`, null, { token: 'pat' }), { token: 'pat', api: `${server.url}/jira` });
  assert.equal(server.requests[0]!.auth, 'Bearer pat');
  const other = await fakeJira(t, () => ({ body: {} }));
  const redirecting = await fakeJira(t, () => ({ status: 302, location: other.url }));
  await assert.rejects(connect(redirecting.url, null, { token: 'pat' }), LoginError);
  assert.equal(other.requests.length, 0);
});

test('loads names from Jira Cloud in batches and leaves out unknown tickets', async (t) => {
  const { url, requests } = await fakeJira(t, (_, body) => ({
    body: { issues: body.issueIdsOrKeys.filter((key: string) => key !== 'UTF-8').map((key: string) => ({ key, fields: { summary: `Name of ${key}` } })), issueErrors: [] },
  }));
  const keys = ['UTF-8', ...Array.from({ length: 120 }, (_, i) => `ABC-${i + 1}`)];
  const names = await loadNames({ ...login, api: url }, keys);
  assert.equal(Object.keys(names).length, 120);
  assert.equal(names['ABC-120'], 'Name of ABC-120');
  assert.deepEqual(requests.map(({ path, body }) => [path, body.issueIdsOrKeys.length]), [['/rest/api/3/issue/bulkfetch', 100], ['/rest/api/3/issue/bulkfetch', 21]]);
});

test('loads names from a server', async (t) => {
  const { url, requests } = await fakeJira(t, () => ({ body: { issues: [{ key: 'ABC-1', fields: { summary: 'Login' } }] } }));
  assert.deepEqual(await loadNames({ token: 'pat', api: url }, ['ABC-1', 'UTF-8']), { 'ABC-1': 'Login' });
  assert.deepEqual(requests[0], {
    path: '/rest/api/2/search',
    auth: 'Bearer pat',
    body: { jql: 'issuekey in ("ABC-1","UTF-8")', fields: ['summary'], maxResults: 100, validateQuery: false },
  });
});

test('reports an expired token and other failures', async (t) => {
  const expired = await fakeJira(t, () => ({ status: 401 }));
  await assert.rejects(loadNames({ token: 'pat', api: expired.url }, ['ABC-1']), LoginError);
  const broken = await fakeJira(t, () => ({ status: 500 }));
  await assert.rejects(loadNames({ token: 'pat', api: broken.url }, ['ABC-1']), /HTTP 500/);
});
