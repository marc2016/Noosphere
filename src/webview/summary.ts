import type { ChangedFile } from '../types.ts';

export interface Folder {
  /** Path without a slash at the end; empty for the top level. */
  path: string;
  files: ChangedFile[];
}

/** The files by folder, in the order of the files. The top level comes last. */
export function byFolder(files: readonly ChangedFile[]): Folder[] {
  const folders = new Map<string, Folder>();
  for (const file of files) {
    const [path] = splitPath(file.path);
    const folder = folders.get(path);
    if (folder) folder.files.push(file);
    else folders.set(path, { path, files: [file] });
  }
  const all = [...folders.values()];
  return [...all.filter(({ path }) => path), ...all.filter(({ path }) => !path)];
}

/** Folder and name of a file. */
export function splitPath(path: string): [folder: string, name: string] {
  const slash = path.lastIndexOf('/');
  return [path.slice(0, Math.max(slash, 0)), path.slice(slash + 1)];
}

/** Added and removed lines of all files. Binary files have none. */
export function totals(files: readonly ChangedFile[]): { added: number; removed: number } {
  return {
    added: files.reduce((sum, file) => sum + (file.added ?? 0), 0),
    removed: files.reduce((sum, file) => sum + (file.removed ?? 0), 0),
  };
}

/** The first letters of the first and the last word of a name. */
export function initials(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const letters = words.length > 1 ? [words[0]!, words.at(-1)!] : words;
  return letters.map((word) => String.fromCodePoint(word.codePointAt(0)!).toLocaleUpperCase()).join('');
}

const UNITS = [
  ['year', 365 * 86400],
  ['month', 30 * 86400],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
] as const;

/** How long ago a time is, in the largest unit that has passed completely. Both times are in seconds. */
export function timeAgo(date: number, now: number, language: string): string {
  // A clock may be a little ahead, so a commit from the future counts as new.
  const passed = Math.max(0, now - date);
  const [unit, length] = UNITS.find(([, length]) => passed >= length) ?? ['second', 1];
  // Without a full minute, "now" says it best.
  const format = new Intl.RelativeTimeFormat(language, { numeric: unit === 'second' ? 'auto' : 'always' });
  return format.format(unit === 'second' ? 0 : -Math.floor(passed / length), unit);
}
