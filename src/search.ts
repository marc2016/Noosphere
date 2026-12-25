import { Git, splitter } from './git.ts';
import { ALL_REFS, COMMIT_FORMAT, parseCommit, recordReader } from './history.ts';
import { matcher } from './matcher.ts';
import type { Commit, Hit, HitFile, HitLine, Presence, SearchOptions } from './types.ts';

const MAX_LINES_PER_FILE = 20;
const MAX_FILES_PER_HIT = 100;
const SNIPPET_LENGTH = 240;

/** Starts a commit in the output. No line of a diff can begin with it. */
const COMMIT_MARK = '\x01';

/**
 * Finds the commits, by default on any branch, that changed how often a word
 * occurs, newest first. Lines that were only edited around it are no hits.
 */
export async function searchHistory(
  git: Git,
  options: SearchOptions,
  onHit: (hit: Hit) => void,
  signal?: AbortSignal,
  revisions: string[] = ALL_REFS,
): Promise<void> {
  const search = options.scope === 'commit' ? searchCommits : searchContent;
  return search(git, options, onHit, signal, revisions);
}

type Search = (git: Git, options: SearchOptions, onHit: (hit: Hit) => void, signal: AbortSignal | undefined, revisions: string[]) => Promise<void>;

const searchCommits: Search = async (git, options, onHit, signal, revisions) => {
  const pattern = matcher(options);
  const reader = recordReader(6, (fields) => {
    const commit = parseCommit(fields);
    const isMatch = [fields[5]!, commit.author].some((text) => text.search(pattern) >= 0) || isIdPrefix(options.query, commit.hash);
    if (isMatch) onHit({ commit, kind: 'commit', added: 0, removed: 0, files: [] });
  });
  await git.stream(['log', ...revisions, '-z', `--format=${COMMIT_FORMAT}%x00%B`], reader.write, { signal });
};

const isIdPrefix = (query: string, hash: string) => /^[0-9a-f]{4,}$/i.test(query) && hash.startsWith(query.toLowerCase());

const searchContent: Search = async (git, options, onHit, signal, revisions) => {
  // -S only looks at files whose number of occurrences changed. It knows no
  // word boundaries, and "foo" becoming "foobar" leaves its count unchanged,
  // so whole words use -G, which reports every changed line with the text.
  const pick = options.wholeWord ? `-G${options.query.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}` : `-S${options.query}`;
  const parser = new HitParser(matcher(options), onHit);
  const lines = splitter('\n', (line) => parser.line(line));
  await git.stream(
    [
      'log',
      ...revisions,
      pick,
      ...(options.matchCase ? [] : ['-i']),
      `--format=${COMMIT_MARK}${COMMIT_FORMAT}`,
      '--patch',
      // Shows merges only where the result differs from every parent.
      '--cc',
      '--unified=0',
      '-M',
      '--no-ext-diff',
      '--no-textconv',
      '--submodule=short',
      '--src-prefix=a/',
      '--dst-prefix=b/',
    ],
    lines.write,
    { signal },
  );
  lines.end();
  parser.end();
};

/** Reads `git log --patch --cc --unified=0` and counts the matches per file. */
class HitParser {
  private readonly pattern: RegExp;
  private readonly onHit: (hit: Hit) => void;
  private commit: Commit | undefined;
  private files: HitFile[] = [];
  private file: HitFile | undefined;
  private inHunk = false;
  /** Number of parents the current hunk is compared with. */
  private parents = 1;
  private oldLine = 0;
  private newLine = 0;

  constructor(pattern: RegExp, onHit: (hit: Hit) => void) {
    this.pattern = pattern;
    this.onHit = onHit;
  }

  line(line: string): void {
    if (line.startsWith(COMMIT_MARK)) {
      this.end();
      this.commit = parseCommit(line.slice(1).split('\0'));
    } else if (line.startsWith('diff --')) {
      this.finishFile();
      this.file = { path: '', added: 0, removed: 0, lines: [] };
    } else if (line.startsWith('@@')) {
      this.startHunk(line);
    } else if (this.inHunk) {
      this.hunkLine(line);
    } else if (this.file) {
      this.fileHeader(line, this.file);
    }
  }

  end(): void {
    this.finishFile();
    const { commit, files } = this;
    this.commit = undefined;
    this.files = [];
    if (!commit || !files.length) return;
    const sum = (key: 'added' | 'removed') => files.reduce((total, file) => total + file[key], 0);
    // Binary files have no count, so they only decide when nothing else does.
    const added = sum('added') || files.filter((f) => f.binary === 'added').length;
    const removed = sum('removed') || files.filter((f) => f.binary === 'removed').length;
    const kind = added > removed ? 'added' : removed > added ? 'removed' : 'moved';
    this.onHit({ commit, kind, added: sum('added'), removed: sum('removed'), files: files.slice(0, MAX_FILES_PER_HIT) });
  }

  private finishFile(): void {
    const { file } = this;
    this.file = undefined;
    this.inHunk = false;
    if (file && (file.binary || file.added !== file.removed)) this.files.push(file);
  }

  private fileHeader(line: string, file: HitFile): void {
    const binary = /^Binary files (.+) and (.+) differ$/.exec(line);
    if (binary) {
      const from = parsePath(binary[1]!);
      const to = parsePath(binary[2]!);
      file.binary = !from ? 'added' : !to ? 'removed' : 'changed';
      setPaths(file, from, to);
    } else if (line.startsWith('--- ')) {
      setPaths(file, parsePath(line.slice(4)), undefined);
    } else if (line.startsWith('+++ ')) {
      setPaths(file, file.path || undefined, parsePath(line.slice(4)));
    }
  }

  private startHunk(line: string): void {
    this.inHunk = true;
    this.parents = /^@+/.exec(line)![0].length - 1;
    this.oldLine = Number(/ -(\d+)/.exec(line)?.[1] ?? 0);
    this.newLine = Number(/ \+(\d+)/.exec(line)?.[1] ?? 0);
  }

  private hunkLine(line: string): void {
    if (line.startsWith('\\')) return;
    // A merge has one column per parent. Only lines that differ from all of
    // them were changed by the merge itself.
    const columns = line.slice(0, this.parents);
    const removed = columns.includes('-');
    const inFirstParent = columns[0] !== '+' && (!removed || columns[0] === '-');
    if (columns === '+'.repeat(this.parents)) this.count('+', this.newLine, line.slice(this.parents));
    else if (columns === '-'.repeat(this.parents)) this.count('-', this.oldLine, line.slice(this.parents));
    if (!removed) this.newLine++;
    if (inFirstParent) this.oldLine++;
  }

  private count(sign: HitLine['sign'], line: number, text: string): void {
    const file = this.file;
    if (!file) return;
    let matches = 0;
    let first = 0;
    for (const match of text.matchAll(this.pattern)) {
      if (!matches++) first = match.index;
    }
    if (!matches) return;
    if (sign === '+') file.added += matches;
    else file.removed += matches;
    if (file.lines.length < MAX_LINES_PER_FILE) file.lines.push({ sign, line, target: this.newLine, text: snippet(text, first) });
  }
}

function setPaths(file: HitFile, from: string | undefined, to: string | undefined): void {
  file.path = to ?? from ?? '';
  if (from && to && from !== to) file.oldPath = from;
}

/** Path from a diff header, or undefined for /dev/null. */
export function parsePath(raw: string): string | undefined {
  let path = raw.replace(/\t$/, '');
  if (path === '/dev/null') return undefined;
  if (path.startsWith('"')) {
    const escapes: Record<string, string> = { a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r' };
    path = path.slice(1, -1).replace(/\\([0-7]{3}|.)/g, (_, code: string) =>
      code.length === 3 ? String.fromCharCode(parseInt(code, 8)) : (escapes[code] ?? code),
    );
  }
  return path.slice(2);
}

/** Keeps long lines, such as minified code, short around the match. */
function snippet(text: string, match: number): string {
  const line = text.replace(/\r$/, '');
  if (line.length <= SNIPPET_LENGTH) return line;
  const start = Math.max(0, Math.min(match - 60, line.length - SNIPPET_LENGTH));
  const end = start + SNIPPET_LENGTH;
  return (start ? '…' : '') + line.slice(start, end) + (end < line.length ? '…' : '');
}

/** How often the word occurs in the checked-out commit, or null without one. */
export async function findPresence(git: Git, options: SearchOptions, signal?: AbortSignal): Promise<Presence | null> {
  const head = await git.run(['rev-parse', '--verify', '--quiet', 'HEAD'], { okCodes: [1], signal });
  if (!head) return null;
  const flags = ['--fixed-strings', ...(options.matchCase ? [] : ['-i']), ...(options.wholeWord ? ['-w'] : [])];
  const output = await git.run(['grep', '--count', '-z', ...flags, '-e', options.query, head.trim()], { okCodes: [1], signal });
  const counts = output.split('\n').filter(Boolean).map((line) => Number(line.slice(line.lastIndexOf('\0') + 1)));
  return { files: counts.length, lines: counts.reduce((a, b) => a + b, 0) };
}
