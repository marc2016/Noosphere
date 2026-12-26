import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';

export class GitError extends Error {
  /** What Git wrote to stderr. */
  readonly stderr: string;

  constructor(message: string, stderr = '') {
    super(message);
    this.stderr = stderr;
  }
}

/** Settings of the user that would change the output we parse. */
const CONFIG = ['core.quotePath=false', 'color.ui=false', 'log.showSignature=false', 'log.showRoot=true', 'diff.interHunkContext=0'];

/** A UTF-8 locale is needed for case-insensitive matching of non-ASCII letters. */
const LOCALE = process.platform === 'darwin' ? 'en_US.UTF-8' : 'C.UTF-8';

export interface RunOptions {
  signal?: AbortSignal;
  /** Exit codes other than 0 that are not a failure. */
  okCodes?: number[];
  /** Reads paths as pathspecs with magic such as ":(glob)" instead of literally. */
  pathspecs?: boolean;
  /** Additional environment variables. */
  env?: Record<string, string>;
  /** Text for stdin. */
  input?: string;
}

/** Runs git in one repository. */
export class Git {
  readonly root: string;
  private readonly binary: string;

  constructor(root: string, binary = 'git') {
    this.root = root;
    this.binary = binary;
  }

  /** Streams stdout, decoded as UTF-8. Aborting stops git and rejects. */
  stream(args: string[], onText: (text: string) => void, { signal, okCodes = [], pathspecs = false, input, env = {} }: RunOptions = {}): Promise<number> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.binary, [...CONFIG.flatMap((c) => ['-c', c]), ...args], {
        cwd: this.root,
        env: { ...process.env, LC_ALL: LOCALE, GIT_OPTIONAL_LOCKS: '0', GIT_PAGER: 'cat', GIT_LITERAL_PATHSPECS: pathspecs ? '0' : '1', ...env },
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        signal,
      });
      // Git may stop reading early; its exit code tells whether that was a failure.
      child.stdin.on('error', () => {}).end(input);
      const decoder = new StringDecoder('utf8');
      let stderr = '';
      child.stdout.on('data', (chunk: Buffer) => {
        if (signal?.aborted) return;
        try {
          onText(decoder.write(chunk));
        } catch (error) {
          child.kill();
          reject(error);
        }
      });
      child.stderr.on('data', (chunk: Buffer) => {
        if (stderr.length < 10_000) stderr += chunk.toString();
      });
      child.on('error', reject);
      child.on('close', (code) => {
        if (signal?.aborted) reject(signal.reason);
        else if (code === 0 || (code !== null && okCodes.includes(code))) resolve(code);
        else reject(new GitError(stderr.trim() || `git ${args[0]} failed (${code})`, stderr));
      });
    });
  }

  async run(args: string[], options?: RunOptions): Promise<string> {
    const parts: string[] = [];
    await this.stream(args, (text) => parts.push(text), options);
    return parts.join('');
  }
}

/** Splits streamed text at a separator and passes on each complete piece. */
export function splitter(separator: string, onPiece: (piece: string) => void): { write(text: string): void; end(): void } {
  let pending: string[] = [];
  return {
    write(text) {
      let start = 0;
      for (let at = text.indexOf(separator); at >= 0; at = text.indexOf(separator, start)) {
        const piece = text.slice(start, at);
        if (pending.length) {
          pending.push(piece);
          onPiece(pending.join(''));
          pending = [];
        } else {
          onPiece(piece);
        }
        start = at + separator.length;
      }
      if (start < text.length) pending.push(text.slice(start));
    },
    end() {
      if (pending.length) onPiece(pending.join(''));
      pending = [];
    },
  };
}
