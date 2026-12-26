import { remotes } from './actions.ts';
import type { Git } from './git.ts';
import type { RepoState } from './types.ts';

/** Where the checked-out branch stands compared with its remote. */
export async function loadState(git: Git): Promise<RepoState> {
  const [head, commit, remoteNames, stashes] = await Promise.all([
    git.run(['symbolic-ref', '--quiet', 'HEAD'], { okCodes: [1] }),
    git.run(['rev-parse', '--verify', '--quiet', 'HEAD'], { okCodes: [1] }),
    remotes(git),
    countStashes(git),
  ]);
  const id = head.trim();
  const state: RepoState = { hasCommits: !!commit.trim(), hasRemote: remoteNames.length > 0, incoming: 0, diverged: false, stashes };
  if (!id.startsWith('refs/heads/')) return state;
  state.branch = id.slice('refs/heads/'.length);
  if (!state.hasCommits) return state;

  const list = await git.run(['for-each-ref', '--format=%(refname)%00%(upstream)%00%(upstream:short)%00%(upstream:remotename)', id]);
  // The pattern also matches branches below a folder of that name.
  const [, upstream = '', name = '', upstreamRemote = ''] = list.split('\n').find((line) => line.startsWith(`${id}\0`))?.split('\0') ?? [];
  if (upstream && (await exists(git, upstream))) {
    const [ahead, behind] = await count(git, id, upstream);
    state.upstream = { id: upstream, name, ...(remoteNames.includes(upstreamRemote) && { remote: upstreamRemote }) };
    state.incoming = behind;
    state.diverged = ahead > 0 && behind > 0;
  }
  // A push goes to the same name, which the upstream need not have.
  const remote = remoteNames.includes(upstreamRemote) ? upstreamRemote : remoteNames.length === 1 ? remoteNames[0] : undefined;
  if (remote) {
    const target = `refs/remotes/${remote}/${state.branch}`;
    state.outgoing = (await exists(git, target)) ? (await count(git, id, target))[0] : null;
  }
  return state;
}

async function exists(git: Git, id: string): Promise<boolean> {
  return (await git.stream(['show-ref', '--verify', '--quiet', id], () => {}, { okCodes: [1] })) === 0;
}

/** Commits that only the first and only the second one has. */
async function count(git: Git, a: string, b: string): Promise<[number, number]> {
  const [left = 0, right = 0] = (await git.run(['rev-list', '--left-right', '--count', `${a}...${b}`, '--'])).trim().split('\t').map(Number);
  return [left, right];
}

async function countStashes(git: Git): Promise<number> {
  return (await git.run(['stash', 'list', '--format=%H'])).split('\n').filter(Boolean).length;
}
