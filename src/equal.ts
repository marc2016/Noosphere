import type { Git } from './git.ts';

/** Commits that make the same change on both sides, such as cherry-picks. Each one leads to its counterpart. */
export async function findEqual(git: Git, a: string, b: string, signal?: AbortSignal): Promise<Record<string, string>> {
  const list = async (...mark: string[]) =>
    (await git.run(['rev-list', '--no-merges', '--left-right', ...mark, '--end-of-options', `${a}...${b}`], { signal })).split('\n').filter(Boolean);
  const candidates = (await list('--cherry-mark')).filter((line) => line.startsWith('=')).map((line) => line.slice(1));
  if (!candidates.length) return {};
  // Git marks equal commits, but tells neither their side nor what they are equal to.
  const onA = new Set((await list()).filter((line) => line.startsWith('<')).map((line) => line.slice(1)));
  const patches = await git.run(['diff-tree', '--stdin', '--root', '-p', '--full-index', '--no-ext-diff', '--no-textconv'], { signal, input: `${candidates.join('\n')}\n` });
  const ids = await git.run(['patch-id', '--stable'], { signal, input: patches });
  const changes = new Map<string, { a: string[]; b: string[] }>();
  for (const line of ids.split('\n')) {
    const [id, hash] = line.split(' ');
    if (!id || !hash) continue;
    const change = changes.get(id) ?? { a: [], b: [] };
    change[onA.has(hash) ? 'a' : 'b'].push(hash);
    changes.set(id, change);
  }
  const equal: Record<string, string> = {};
  for (const { a, b } of changes.values()) {
    // The same change can be made several times on a side, if it was reverted in between.
    if (!a.length || !b.length) continue;
    a.forEach((hash, i) => (equal[hash] = b[Math.min(i, b.length - 1)]!));
    b.forEach((hash, i) => (equal[hash] = a[Math.min(i, a.length - 1)]!));
  }
  return equal;
}
