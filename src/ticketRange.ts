import type { Git } from './git.ts';
import { COMMIT_FIELDS, COMMIT_FORMAT, loadRefs, parseCommit, recordReader } from './history.ts';
import { findTickets, type JiraSite } from './jira.ts';
import type { TicketRange } from './types.ts';

/** The tickets of the commits that one of the two commits contains and the other does not. */
export async function ticketsBetween(git: Git, site: JiraSite, a: string, b: string): Promise<TicketRange> {
  const base = (await git.run(['merge-base', '--end-of-options', a, b], { okCodes: [1] })).trim();
  // If a contains b, then b is where the range starts.
  const [from, to] = base === b ? [b, a] : [a, b];
  const names = Map.groupBy(await loadRefs(git), (ref) => ref.hash);
  const tickets = new Map<string, TicketRange['tickets'][number]>();
  let commits = 0;
  let without = 0;
  const reader = recordReader(COMMIT_FIELDS + 1, ([message = '', ...fields]) => {
    const commit = parseCommit(fields);
    const texts = [message, ...(names.get(commit.hash) ?? []).map((ref) => ref.name)];
    const found = new Map(texts.flatMap((text) => findTickets(text, site)).map(({ key, url }) => [key, url]));
    commits++;
    if (!found.size) without++;
    for (const [key, url] of found) {
      const ticket = tickets.get(key);
      if (ticket) ticket.commits.push(commit);
      else tickets.set(key, { key, url, commits: [commit] });
    }
  });
  await git.stream(['log', '-z', `--format=%B%x00${COMMIT_FORMAT}`, '--end-of-options', `${from}..${to}`], reader.write);
  return {
    from,
    to,
    diverged: base !== from,
    commits,
    without,
    tickets: [...tickets.values()].sort((x, y) => x.key.localeCompare(y.key, 'en', { numeric: true })),
  };
}
