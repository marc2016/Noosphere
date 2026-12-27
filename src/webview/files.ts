import type { ChangedFile } from '../types.ts';
import { S, format, h, icon } from './dom.ts';
import { fileIcon } from './fileIcon.ts';
import { byFolder, splitPath } from './summary.ts';

const MAX_FILES = 1000;

/** Changed files with their status and line counts. A click opens the diff. */
export function fileList(files: ChangedFile[], onOpen: (file: ChangedFile) => void): HTMLElement {
  if (!files.length) return h('p', { className: 'placeholder' }, S.noFiles);
  return h(
    'div',
    { className: 'files' },
    ...files.slice(0, MAX_FILES).map((file) => fileRow(file, [file.path], onOpen)),
    moreFiles(files),
  );
}

/** The same files without repeated folders: the name first, in groups or with its folder behind it. */
export function compactFileList(files: ChangedFile[], onOpen: (file: ChangedFile) => void, grouped: boolean, closed: Set<string>): HTMLElement {
  if (!files.length) return h('p', { className: 'placeholder' }, S.noFiles);
  const shown = files.slice(0, MAX_FILES);
  if (!grouped) {
    const label = (path: string) => {
      const [folder, name] = splitPath(path);
      return folder ? [name, ' ', h('span', { className: 'folder-name' }, folder)] : [name];
    };
    return h('div', { className: 'files compact' }, ...shown.map((file) => fileRow(file, label(file.path), onOpen, true)), moreFiles(files));
  }
  const group = (path: string, files: ChangedFile[]) => {
    const rows = h('div', { className: 'folder-files', hidden: closed.has(path) }, ...files.map((file) => fileRow(file, [splitPath(file.path)[1]], onOpen, true)));
    const head = h('button', { type: 'button', className: 'folder', title: path || S.topLevel, ariaExpanded: String(!rows.hidden) }, icon('M6 4l4 4-4 4'), h('span', { className: 'path' }, path || S.topLevel));
    head.addEventListener('click', () => {
      rows.hidden = !rows.hidden;
      head.ariaExpanded = String(!rows.hidden);
      if (rows.hidden) closed.add(path);
      else closed.delete(path);
    });
    return [head, rows];
  };
  return h('div', { className: 'files compact' }, ...byFolder(shown).flatMap(({ path, files }) => group(path, files)), moreFiles(files));
}

/** One file. A count of zero says nothing new, so a compact row leaves it out. */
function fileRow(file: ChangedFile, label: (Node | string)[], onOpen: (file: ChangedFile) => void, compact = false): HTMLElement {
  const shows = (count: number | null) => (compact ? !!count : count !== null);
  return h(
    'button',
    { type: 'button', className: 'file', title: file.oldPath ? `${file.oldPath} → ${file.path}` : file.path, onclick: () => onOpen(file) },
    h('span', { className: `status status-${file.status}` }, file.status),
    fileIcon(file.path),
    h('span', { className: 'path' }, ...label),
    shows(file.added) && h('span', { className: 'plus' }, `+${file.added}`),
    shows(file.removed) && h('span', { className: 'minus' }, `−${file.removed}`),
  );
}

const moreFiles = (files: ChangedFile[]) => files.length > MAX_FILES && h('p', { className: 'placeholder' }, format(S.moreFiles, files.length - MAX_FILES));
