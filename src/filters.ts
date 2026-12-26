import type { Commit, SearchFilters } from './types.ts';

/** Arguments of `git log` that limit it to the chosen authors. */
export function authorArgs({ authors = [] }: SearchFilters): string[] {
  if (!authors.length) return [];
  // Names are compared as they are shown, without the mailmap.
  return ['--no-mailmap', '--extended-regexp', ...authors.map((author) => `--author=${anyCase(author)}`)];
}

/** Arguments that limit a command to the chosen files. They come last and need the option "pathspecs". */
export function pathArgs({ files = [] }: SearchFilters): string[] {
  return files.length ? ['--', ...files.flatMap(pathspecs)] : [];
}

/** Compares the author date, which is the one that is shown. Git itself only filters by the committer date. */
export function inPeriod({ date }: Commit, { since = -Infinity, until = Infinity }: SearchFilters): boolean {
  return date >= since && date < until;
}

/**
 * A regular expression for a text in upper or lower case. Git's own option for
 * this would also apply to the searched word.
 */
function anyCase(text: string): string {
  return Array.from(text, (char) => {
    const [lower, upper] = [char.toLowerCase(), char.toUpperCase()];
    if (lower !== upper) return `(${lower}|${upper})`;
    return char.replace(/[\\^$.*+?()[\]{}|]/, '\\$&');
  }).join('');
}

/** With a slash, a path starts at the root of the repository. Without one, the name is found in every folder. */
function pathspecs(file: string): string[] {
  const path = file.replace(/\\/g, '/').replace(/^\.?\/+/, '');
  const name = path.replace(/\/+$/, '');
  if (!name) return [':(top)'];
  // Only * and ? are patterns. Brackets are common in file names, such as [id].ts.
  const glob = (path.includes('/') ? '' : '**/') + name.replace(/[[\]]/g, '\\$&');
  const inside = `:(top,glob,icase)${glob}/**`;
  return path.endsWith('/') ? [inside] : [`:(top,glob,icase)${glob}`, inside];
}
