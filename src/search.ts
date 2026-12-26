import { Git } from './git.ts';
import { ALL_REFS, COMMIT_FORMAT, parseCommit, recordReader } from './history.ts';
import { matcher } from './matcher.ts';
import { PATCH_ARGS, PatchReader, snippet, type PatchFile } from './patch.ts';
import type { Commit, Hit, HitFile, HitLine, Presence, SearchOptions } from './types.ts';

const MAX_LINES_PER_FILE = 20;
const MAX_FILES_PER_HIT = 100;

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
  await git.stream(
    [
      'log',
      ...revisions,
      pick,
      ...(options.matchCase ? [] : ['-i']),
      ...PATCH_ARGS,
      // Shows merges only where the result differs from every parent.
      '--cc',
    ],
    parser.write,
    { signal },
  );
  parser.end();
};

/** Counts the matches per file of each commit. */
class HitParser {
  private readonly pattern: RegExp;
  private readonly onHit: (hit: Hit) => void;
  private files: HitFile[] = [];
  private readonly counts = new Map<PatchFile, HitFile>();
  private readonly reader = new PatchReader({
    line: (file, line) => this.count(file, line),
    fileEnd: (file) => this.finishFile(file),
    commitEnd: (commit) => this.finishCommit(commit),
  });
  readonly write = this.reader.write;

  constructor(pattern: RegExp, onHit: (hit: Hit) => void) {
    this.pattern = pattern;
    this.onHit = onHit;
  }

  end(): void {
    this.reader.end();
  }

  private finishCommit(commit: Commit): void {
    const { files } = this;
    this.files = [];
    if (!files.length) return;
    const sum = (key: 'added' | 'removed') => files.reduce((total, file) => total + file[key], 0);
    // Binary files have no count, so they only decide when nothing else does.
    const added = sum('added') || files.filter((f) => f.binary === 'added').length;
    const removed = sum('removed') || files.filter((f) => f.binary === 'removed').length;
    const kind = added > removed ? 'added' : removed > added ? 'removed' : 'moved';
    this.onHit({ commit, kind, added: sum('added'), removed: sum('removed'), files: files.slice(0, MAX_FILES_PER_HIT) });
  }

  private finishFile(source: PatchFile): void {
    const { from, to, binary } = source;
    const file = this.counts.get(source) ?? { path: '', added: 0, removed: 0, lines: [] };
    this.counts.clear();
    if (!binary && file.added === file.removed) return;
    file.path = to ?? from ?? '';
    if (from && to && from !== to) file.oldPath = from;
    if (binary) file.binary = !from ? 'added' : !to ? 'removed' : 'changed';
    this.files.push(file);
  }

  private count(source: PatchFile, { sign, line, target, text }: HitLine): void {
    let matches = 0;
    let first = 0;
    for (const match of text.matchAll(this.pattern)) {
      if (!matches++) first = match.index;
    }
    if (!matches) return;
    let file = this.counts.get(source);
    if (!file) this.counts.set(source, (file = { path: '', added: 0, removed: 0, lines: [] }));
    if (sign === '+') file.added += matches;
    else file.removed += matches;
    if (file.lines.length < MAX_LINES_PER_FILE) file.lines.push({ sign, line, target, text: snippet(text, first) });
  }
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
