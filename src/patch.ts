import { splitter } from './git.ts';
import { COMMIT_FORMAT, parseCommit } from './history.ts';
import type { Commit, HitLine } from './types.ts';

const SNIPPET_LENGTH = 240;

/** Starts a commit in the output. No line of a diff can begin with it. */
const COMMIT_MARK = '\x01';

/** Options of `git log` for the output that PatchReader reads. */
export const PATCH_ARGS = [
  `--format=${COMMIT_MARK}${COMMIT_FORMAT}`,
  '--patch',
  '--unified=0',
  '-M',
  '--no-ext-diff',
  '--no-textconv',
  '--submodule=short',
  '--src-prefix=a/',
  '--dst-prefix=b/',
];

export interface PatchFile {
  /** Path before and after the commit, undefined where the file does not exist. */
  from?: string;
  to?: string;
  binary: boolean;
}

interface PatchHandler {
  /** A line that was added or removed. Its text is complete. */
  line(file: PatchFile, line: HitLine): void;
  fileEnd(file: PatchFile): void;
  commitEnd(commit: Commit): void;
}

/** Reads the commits and changed lines of `git log` with PATCH_ARGS, also with --cc. */
export class PatchReader {
  private readonly handler: PatchHandler;
  private readonly lines = splitter('\n', (line) => this.line(line));
  readonly write = this.lines.write;
  private commit: Commit | undefined;
  private file: PatchFile | undefined;
  private inHunk = false;
  /** Number of parents the current hunk is compared with. */
  private parents = 1;
  private oldLine = 0;
  private newLine = 0;

  constructor(handler: PatchHandler) {
    this.handler = handler;
  }

  end(): void {
    this.lines.end();
    this.finishCommit();
  }

  private line(line: string): void {
    if (line.startsWith(COMMIT_MARK)) {
      this.finishCommit();
      this.commit = parseCommit(line.slice(1).split('\0'));
    } else if (line.startsWith('diff --')) {
      this.finishFile();
      this.file = { binary: false };
    } else if (line.startsWith('@@')) {
      this.startHunk(line);
    } else if (this.inHunk) {
      this.hunkLine(line);
    } else if (this.file) {
      fileHeader(line, this.file);
    }
  }

  private finishCommit(): void {
    this.finishFile();
    if (this.commit) this.handler.commitEnd(this.commit);
    this.commit = undefined;
  }

  private finishFile(): void {
    if (this.file) this.handler.fileEnd(this.file);
    this.file = undefined;
    this.inHunk = false;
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
    if (columns === '+'.repeat(this.parents)) this.report('+', this.newLine, line);
    else if (columns === '-'.repeat(this.parents)) this.report('-', this.oldLine, line);
    if (!removed) this.newLine++;
    if (inFirstParent) this.oldLine++;
  }

  private report(sign: HitLine['sign'], line: number, text: string): void {
    if (this.file) this.handler.line(this.file, { sign, line, target: this.newLine, text: text.slice(this.parents) });
  }
}

function fileHeader(line: string, file: PatchFile): void {
  const binary = /^Binary files (.+) and (.+) differ$/.exec(line);
  if (binary) {
    file.binary = true;
    file.from = parsePath(binary[1]!);
    file.to = parsePath(binary[2]!);
  } else if (line.startsWith('--- ')) {
    file.from = parsePath(line.slice(4));
  } else if (line.startsWith('+++ ')) {
    file.to = parsePath(line.slice(4));
  } else if (line.startsWith('rename from ')) {
    // A rename without other changes has no other line with the paths.
    file.from = unquote(line.slice(12));
  } else if (line.startsWith('rename to ')) {
    file.to = unquote(line.slice(10));
  }
}

/** Path from a diff header, or undefined for /dev/null. */
export function parsePath(raw: string): string | undefined {
  const path = raw.replace(/\t$/, '');
  return path === '/dev/null' ? undefined : unquote(path).slice(2);
}

function unquote(path: string): string {
  if (!path.startsWith('"')) return path;
  const escapes: Record<string, string> = { a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r' };
  return path.slice(1, -1).replace(/\\([0-7]{3}|.)/g, (_, code: string) =>
    code.length === 3 ? String.fromCharCode(parseInt(code, 8)) : (escapes[code] ?? code),
  );
}

/** Keeps long lines, such as minified code, short around a place in them. */
export function snippet(text: string, around = 0): string {
  const line = text.replace(/\r$/, '');
  if (line.length <= SNIPPET_LENGTH) return line;
  const start = Math.max(0, Math.min(around - 60, line.length - SNIPPET_LENGTH));
  const end = start + SNIPPET_LENGTH;
  return (start ? '…' : '') + line.slice(start, end) + (end < line.length ? '…' : '');
}
