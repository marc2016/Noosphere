import type { Git } from './git.ts';
import type { Containing } from './types.ts';

/** The branches and tags whose history includes a commit, the checked-out branch first and the oldest tag first. */
export async function loadContaining(git: Git, hash: string, signal?: AbortSignal): Promise<Containing> {
  // A tag with a message has its commit in the fields with an asterisk.
  const format = ['refname', 'HEAD', 'symref', 'committerdate:unix', '*committerdate:unix', 'creatordate:unix'].map((field) => `%(${field})`).join('%00');
  const list = await git.run(['for-each-ref', `--contains=${hash}`, `--format=${format}`, 'refs/heads', 'refs/remotes', 'refs/tags'], { signal });
  let current: string | undefined;
  const branches: string[] = [];
  const remotes: string[] = [];
  const tags: { name: string; commit: number; created: number }[] = [];
  for (const line of list.split('\n')) {
    const [id = '', head, symref, own, peeled, created] = line.split('\0');
    const match = /^refs\/(heads|remotes|tags)\/(.+)$/.exec(id);
    // origin/HEAD only repeats another remote branch.
    if (!match || symref) continue;
    const name = match[2]!;
    if (match[1] === 'tags') tags.push({ name, commit: Number(peeled || own || created), created: Number(created) });
    else if (match[1] === 'remotes') remotes.push(name);
    else if (head === '*') branches.unshift((current = name));
    else branches.push(name);
  }
  // By the date of the tagged commit, because an old version may have been tagged late.
  tags.sort((a, b) => a.commit - b.commit || a.created - b.created);
  return { hash, ...(current && { current }), branches, remotes, tags: tags.map((tag) => tag.name) };
}
