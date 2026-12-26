import { Git, splitter } from './git.ts';
import type { ChangedFile, Commit, CommitDetail, Comparison, Ref } from './types.ts';

/** Every branch, remote branch, tag and HEAD. The stash is not history. */
export const ALL_REFS = ['--exclude=refs/stash', '--all'];

/** NUL-separated fields, read back by parseCommit. */
export const COMMIT_FORMAT = '%H%x00%P%x00%an%x00%at%x00%s';
export const COMMIT_FIELDS = 5;

export function parseCommit(fields: string[]): Commit {
  const [hash = '', parents = '', author = '', date = '0', subject = ''] = fields;
  return { hash, parents: parents ? parents.split(' ') : [], author, date: Number(date), subject };
}

/** Collects every `size` NUL-separated fields into one record. */
export function recordReader(size: number, onRecord: (fields: string[]) => void) {
  let fields: string[] = [];
  return splitter('\0', (field) => {
    fields.push(field);
    if (fields.length === size) {
      onRecord(fields);
      fields = [];
    }
  });
}

export async function loadCommits(git: Git, limit: number, onBatch: (commits: Commit[]) => void, signal?: AbortSignal, revisions: string[] = ALL_REFS): Promise<{ truncated: boolean }> {
  let count = 0;
  let batch: Commit[] = [];
  const reader = recordReader(COMMIT_FIELDS, (fields) => {
    if (++count <= limit) batch.push(parseCommit(fields));
  });
  const flush = () => {
    if (batch.length) onBatch(batch);
    batch = [];
  };
  await git.stream(
    ['log', ...revisions, '--date-order', '-z', `--max-count=${limit + 1}`, `--format=${COMMIT_FORMAT}`],
    (text) => {
      reader.write(text);
      if (batch.length >= 1000) flush();
    },
    { signal },
  );
  flush();
  return { truncated: count > limit };
}

export async function loadRefs(git: Git): Promise<Ref[]> {
  const [head, headName, list] = await Promise.all([
    git.run(['rev-parse', '--verify', '--quiet', 'HEAD'], { okCodes: [1] }),
    git.run(['symbolic-ref', '--quiet', 'HEAD'], { okCodes: [1] }),
    git.run(['for-each-ref', '--format=%(refname)%00%(objectname)%00%(*objectname)%00%(symref)', 'refs/heads', 'refs/remotes', 'refs/tags']),
  ]);
  const current = headName.trim();
  const refs: Ref[] = [];
  if (!current && head) refs.push({ kind: 'head', id: 'HEAD', name: 'HEAD', hash: head.trim(), current: true });
  for (const line of list.split('\n')) {
    const [id = '', hash = '', peeled = '', symref = ''] = line.split('\0');
    const match = /^refs\/(heads|remotes|tags)\/(.+)$/.exec(id);
    // origin/HEAD only repeats another remote branch.
    if (!match || symref) continue;
    const kind = match[1] === 'heads' ? 'branch' : match[1] === 'remotes' ? 'remote' : 'tag';
    refs.push({ kind, id, name: match[2]!, hash: peeled || hash, current: id === current });
  }
  return refs;
}

export async function isShallow(git: Git): Promise<boolean> {
  return (await git.run(['rev-parse', '--is-shallow-repository'])).trim() === 'true';
}

/** Files that differ between two trees. */
export async function diffFiles(git: Git, from: string, to: string): Promise<ChangedFile[]> {
  const diff = (format: string) => git.run(['diff', '--no-ext-diff', '--no-textconv', '-M', '-z', format, '--end-of-options', from, to]);
  const [statuses, stats] = await Promise.all([diff('--name-status'), diff('--numstat')]);
  return parseChangedFiles(statuses, stats);
}

export function parseChangedFiles(statuses: string, stats: string): ChangedFile[] {
  const counts = new Map<string, [number | null, number | null]>();
  const stat = stats.split('\0');
  for (let i = 0; i < stat.length - 1; i++) {
    const [added = '', removed = '', ...rest] = stat[i]!.split('\t');
    let path = rest.join('\t');
    // A rename has an empty path here, followed by the old and the new path.
    if (!path) {
      path = stat[i + 2] ?? '';
      i += 2;
    }
    counts.set(path, [added === '-' ? null : Number(added), removed === '-' ? null : Number(removed)]);
  }
  const files: ChangedFile[] = [];
  const status = statuses.split('\0');
  for (let i = 0; i + 1 < status.length; ) {
    const letter = status[i++]!.charAt(0);
    const first = status[i++]!;
    const renamed = letter === 'R' || letter === 'C';
    const path = renamed ? status[i++]! : first;
    const [added, removed] = counts.get(path) ?? [null, null];
    files.push({ status: letter, path, ...(renamed && { oldPath: first }), added, removed });
  }
  return files;
}

/** Message and changed files of a commit. Merges are compared with their first parent. */
export async function loadDetail(git: Git, hash: string): Promise<CommitDetail> {
  const info = await git.run(['show', '-s', '--format=%P%x00%ae%x00%cn%x00%ce%x00%ct%x00%B', '--end-of-options', hash]);
  const [parents = '', email = '', committer = '', committerEmail = '', committerDate = '0', message = ''] = info.split('\0');
  const base = parents.split(' ')[0] || (await emptyTree(git));
  const files = await diffFiles(git, base, hash);
  return { hash, email, committer, committerEmail, committerDate: Number(committerDate), message: message.trimEnd(), base, files };
}

/** The empty tree's id depends on the repository's hash algorithm. */
async function emptyTree(git: Git): Promise<string> {
  const format = (await git.run(['rev-parse', '--show-object-format'])).trim();
  return format === 'sha256'
    ? '6ef19b41225c5369f1c104d45d8d85efa9b057b53b14b4b9b939dd74decc5321'
    : '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
}

/** Compares two commits, given by their ids. */
export async function compare(git: Git, a: string, b: string): Promise<Comparison> {
  const onlyA: Commit[] = [];
  const onlyB: Commit[] = [];
  const reader = recordReader(COMMIT_FIELDS + 1, ([side, ...fields]) => {
    (side === '<' ? onlyA : onlyB).push(parseCommit(fields));
  });
  const [base] = await Promise.all([
    git.run(['merge-base', '--end-of-options', a, b], { okCodes: [1] }),
    git.stream(['log', '-z', '--left-right', `--format=%m%x00${COMMIT_FORMAT}`, '--end-of-options', `${a}...${b}`], reader.write),
  ]);
  const mergeBase = base.trim() || null;
  const [filesDirect, filesSinceBase] = await Promise.all([
    diffFiles(git, a, b),
    mergeBase ? diffFiles(git, mergeBase, b) : [],
  ]);
  return { a, b, mergeBase, onlyA, onlyB, filesSinceBase, filesDirect };
}
