import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Git } from './git.ts';
import { PATCH_ARGS, PatchReader, snippet } from './patch.ts';
import type { FileChange, LineRange } from './types.ts';

const MAX_LINES_PER_COMMIT = 20;

/**
 * Finds the commits that changed some lines of a file, or the whole file
 * without a range, newest first and across renames. The range counts in the
 * version of the file in `rev`.
 */
export async function fileHistory(
  git: Git,
  { rev, path, range }: { rev: string; path: string; range?: LineRange },
  onChange: (change: FileChange) => void,
  signal?: AbortSignal,
): Promise<void> {
  /** For commits in which Git does not name the file. */
  let lastPath = path;
  let change: Omit<FileChange, 'commit'> | undefined;
  const empty = (): Omit<FileChange, 'commit'> => ({ path: lastPath, status: 'M', binary: false, added: 0, removed: 0, lines: [] });
  const reader = new PatchReader({
    line(_, line) {
      change ??= empty();
      if (line.sign === '+') change.added++;
      else change.removed++;
      if (change.lines.length < MAX_LINES_PER_COMMIT) change.lines.push({ ...line, text: snippet(line.text) });
    },
    fileEnd({ from, to, binary }) {
      change ??= empty();
      change.binary = binary;
      if (!from && !to) return;
      change.path = to ?? from!;
      change.status = !from ? 'A' : !to ? 'D' : from === to ? 'M' : 'R';
      if (change.status === 'R') change.oldPath = from;
      lastPath = from ?? lastPath;
    },
    commitEnd(commit) {
      const found = change ?? empty();
      // A merge may only have brought together changes from both sides. For
      // lines, Git lists it without a diff. The file it has not changed itself.
      const isQuiet = commit.parents.length > 1 && !found.added && !found.removed && !found.binary && !found.oldPath;
      if (range || (change && !isQuiet)) onChange({ commit, ...found });
      change = undefined;
    },
  });
  const target = range
    ? ['-M', `-L${range.start},${range.end}:${path}`, '--end-of-options', rev]
    : ['--follow', '--cc', '--end-of-options', rev, '--', path];
  await git.stream(['log', '--date-order', ...PATCH_ARGS, ...target], reader.write, { signal });
  reader.end();
}

/** Whether a commit contains the file. */
export async function hasFile(git: Git, rev: string, path: string): Promise<boolean> {
  return (await git.run(['rev-parse', '--verify', '--quiet', '--end-of-options', `${rev}:${path}`], { okCodes: [1, 128] })) !== '';
}

/**
 * Finds lines of a text, such as an editor with unsaved changes, in the
 * committed version of the file. Returns undefined if they are all new.
 */
export async function committedRange(git: Git, rev: string, path: string, text: string, range: LineRange): Promise<LineRange | undefined> {
  const committed = normalize(await git.run(['cat-file', 'blob', `${rev}:${path}`]));
  const current = normalize(text);
  const hunks = committed === current ? [] : await diffTexts(git, committed, current);
  const lines = committed.split('\n').length - (committed.endsWith('\n') || !committed ? 1 : 0);
  const { start, end } = mapRange(hunks, range);
  // The empty line after the last line break is none for Git.
  const last = Math.min(end, lines);
  return start > last ? undefined : { start, end: last };
}

/** Line breaks and byte order marks are no changes: Git and VS Code convert them. */
const normalize = (text: string) => text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

interface Hunk {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
}

async function diffTexts(git: Git, from: string, to: string): Promise<Hunk[]> {
  const folder = await mkdtemp(join(tmpdir(), 'noosphere-'));
  try {
    const files = [join(folder, 'committed'), join(folder, 'current')] as const;
    await Promise.all([writeFile(files[0], from), writeFile(files[1], to)]);
    const diff = await git.run(['diff', '--no-index', '--no-ext-diff', '--no-textconv', '--text', '--unified=0', '--', ...files], { okCodes: [1] });
    return [...diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map(([, oldStart, oldCount = '1', newStart, newCount = '1']) => ({
      oldStart: Number(oldStart),
      oldCount: Number(oldCount),
      newStart: Number(newStart),
      newCount: Number(newCount),
    }));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** Range in the old text. It is empty (start > end) if all lines are new. */
function mapRange(hunks: Hunk[], { start, end }: LineRange): LineRange {
  const map = (line: number, edge: 'start' | 'end'): number => {
    let shift = 0;
    for (const { oldStart, oldCount, newStart, newCount } of hunks) {
      // Without lines on one side, the position names the line before.
      const oldFirst = oldCount ? oldStart : oldStart + 1;
      const newFirst = newCount ? newStart : newStart + 1;
      if (line < newFirst) break;
      if (line < newFirst + newCount) {
        // Lines were replaced. With as many as before, each has a counterpart.
        if (oldCount === newCount) return oldFirst + line - newFirst;
        return edge === 'start' ? oldFirst : oldFirst + oldCount - 1;
      }
      shift = oldFirst + oldCount - (newFirst + newCount);
    }
    return line + shift;
  };
  return { start: map(start, 'start'), end: map(end, 'end') };
}
