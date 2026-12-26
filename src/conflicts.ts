import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { GitError, type Git, type RunOptions } from './git.ts';
import type { Conflict, ConflictCheck } from './types.ts';

/** Paths per call of Git, because the length of a command line is limited. */
const CHUNK = 100;

/** Finds out what would conflict if b were merged into a, both given as commit ids, without changing the repository. */
export async function checkConflicts(git: Git, a: string, b: string, signal?: AbortSignal): Promise<ConflictCheck> {
  const base = (await git.run(['merge-base', '--end-of-options', a, b], { okCodes: [1], signal })).trim();
  if (!base) return { state: 'unrelated', conflicts: [] };
  if (base === b) return { state: 'merged', conflicts: [] };
  if (base === a) return { state: 'clean', conflicts: [] };

  const objects = (await git.run(['rev-parse', '--path-format=absolute', '--git-path', 'objects'], { signal })).replace(/\r?\n$/, '');
  // Git stores the merged files as objects. They go to a folder of their own that is deleted afterwards.
  const scratch = await mkdtemp(join(tmpdir(), 'noosphere-merge-'));
  const inherited = process.env.GIT_ALTERNATE_OBJECT_DIRECTORIES;
  const env = {
    GIT_OBJECT_DIRECTORY: scratch,
    GIT_ALTERNATE_OBJECT_DIRECTORIES: [quoted(objects), ...(inherited ? [inherited] : [])].join(delimiter),
  };
  try {
    let output = '';
    const code = await git.stream(['merge-tree', '--write-tree', '-z', '--no-messages', a, b], (text) => (output += text), { okCodes: [1], signal, env });
    if (code === 0) return { state: 'clean', conflicts: [] };
    const [tree = '', ...entries] = output.split('\0');
    const conflicts = parseConflicts(entries, a, b);
    await countPlaces(git, tree, conflicts, { signal, env });
    return { state: 'conflicts', conflicts };
  } catch (error) {
    // An older Git does not know the option and explains the usage it knows.
    if (error instanceof GitError && error.stderr.includes('git merge-tree <base-tree>')) return { state: 'unsupported', conflicts: [] };
    throw error;
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** A path in quotes may contain the character that separates paths. */
const quoted = (path: string) => (path.includes(delimiter) || path.startsWith('"') ? `"${path.replace(/["\\]/g, '\\$&')}"` : path);

/** Reads "<mode> <id> <stage>\t<path>". Stage 1 is the common ancestor, 2 is a and 3 is b. */
function parseConflicts(entries: string[], a: string, b: string): Conflict[] {
  const stages = new Map<string, string>();
  for (const entry of entries) {
    const match = /^\d+ [0-9a-f]+ ([123])\t([^]+)$/.exec(entry);
    if (match) stages.set(match[2]!, (stages.get(match[2]!) ?? '') + match[1]);
  }
  const kinds: Record<string, Conflict['kind']> = { 123: 'bothChanged', 23: 'bothAdded', 13: 'deletedInA', 12: 'deletedInB' };
  return [...stages]
    // The old name of a file that both sides moved. The new names are listed as well.
    .filter(([, stage]) => stage !== '1' || stages.size === 1)
    .map(([path, stage]) => ({ path: withoutSide(path, a, b), kind: kinds[stage] ?? 'other', places: 0 }));
}

/** Where a file and a folder collide, Git adds the side to the name of the file. */
function withoutSide(path: string, ...sides: string[]): string {
  const side = sides.find((side) => path.endsWith(`~${side}`));
  return side ? path.slice(0, -side.length - 1) : path;
}

/** Counts the conflict markers that Git wrote into the merged text files. */
async function countPlaces(git: Git, tree: string, conflicts: Conflict[], options: RunOptions): Promise<void> {
  const byPath = new Map(conflicts.filter(({ kind }) => kind === 'bothChanged' || kind === 'bothAdded').map((conflict) => [conflict.path, conflict]));
  const paths = [...byPath.keys()];
  for (let i = 0; i < paths.length; i += CHUNK) {
    const args = ['grep', '-I', '-z', '-c', '--full-name', '-E', '^<{7} ', tree, '--', ...paths.slice(i, i + CHUNK)];
    for (const line of (await git.run(args, { ...options, okCodes: [1] })).matchAll(/([^\0]+)\0(\d+)\n/g)) {
      const conflict = byPath.get(line[1]!.slice(tree.length + 1));
      if (conflict) conflict.places = Number(line[2]);
    }
  }
}
