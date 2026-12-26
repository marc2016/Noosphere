/** Reads the names of tickets from Jira. Free of VS Code, so that it can be tested. */

export interface Login {
  /** Only for Jira Cloud. A server knows the user from the token. */
  email?: string;
  token: string;
}

export interface Connection extends Login {
  /** Where the requests go to. */
  api: string;
}

/** Jira does not accept the login. */
export class LoginError extends Error {}

const GATEWAY = 'https://api.atlassian.com/ex/jira';
const TIMEOUT = 15_000;
/** Jira Cloud answers for at most this many tickets at once. */
const BATCH = 100;

/** The id of the site if it is Jira Cloud, and null for a server of one's own. */
export async function cloudId(url: string): Promise<string | null> {
  try {
    const response = await fetch(`${new URL(url).origin}/_edge/tenant_info`, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
    const info = response.ok ? ((await response.json()) as { cloudId?: unknown } | null) : null;
    return typeof info?.cloudId === 'string' ? info.cloudId : null;
  } catch (error) {
    // Anything but JSON comes from a server.
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

/** Finds out where the login works. Throws a LoginError if it does not. */
export async function connect(url: string, cloud: string | null, login: Login, gateway = GATEWAY): Promise<Connection> {
  const site = { ...login, api: url };
  if (cloud === null) {
    await request(site, '/rest/api/2/myself');
    return site;
  }
  try {
    await request(site, '/rest/api/3/myself');
    return site;
  } catch (error) {
    if (!(error instanceof LoginError)) throw error;
  }
  // A token with scopes only works here. This request needs no other scope than reading tickets does.
  const scoped = { ...login, api: `${gateway}/${encodeURIComponent(cloud)}` };
  await request(scoped, '/rest/api/3/project/search?maxResults=1');
  return scoped;
}

/** The names of the tickets. One that does not exist or may not be seen is missing. */
export async function loadNames(connection: Connection, keys: string[]): Promise<Record<string, string>> {
  const names: Record<string, string> = {};
  for (let i = 0; i < keys.length; i += BATCH) {
    const batch = keys.slice(i, i + BATCH);
    const { issues } = (await (connection.email
      ? request(connection, '/rest/api/3/issue/bulkfetch', { issueIdsOrKeys: batch, fields: ['summary'] })
      : // Without validateQuery: false, a single unknown ticket makes the whole search fail.
        request(connection, '/rest/api/2/search', { jql: `issuekey in (${batch.map((key) => JSON.stringify(key)).join(',')})`, fields: ['summary'], maxResults: BATCH, validateQuery: false }))) as {
      issues?: { key: string; fields?: { summary?: string } }[];
    };
    for (const { key, fields } of issues ?? []) if (fields?.summary) names[key] = fields.summary;
  }
  return names;
}

async function request({ api, email, token }: Connection, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(api + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: email ? `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}` : `Bearer ${token}`,
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    // A redirect leads to a login page, and the token must not go anywhere else.
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if ([401, 403, 404].includes(response.status) || (response.status >= 300 && response.status < 400)) throw new LoginError(`HTTP ${response.status}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}
