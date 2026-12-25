import type { ChangedFile } from '../types.ts';
import { S, format, h } from './dom.ts';

const MAX_FILES = 1000;

/** Changed files with their status and line counts. A click opens the diff. */
export function fileList(files: ChangedFile[], onOpen: (file: ChangedFile) => void): HTMLElement {
  if (!files.length) return h('p', { className: 'placeholder' }, S.noFiles);
  return h(
    'div',
    { className: 'files' },
    ...files.slice(0, MAX_FILES).map((file) =>
      h(
        'button',
        { type: 'button', className: 'file', title: file.oldPath ? `${file.oldPath} → ${file.path}` : file.path, onclick: () => onOpen(file) },
        h('span', { className: `status status-${file.status}` }, file.status),
        h('span', { className: 'path' }, file.path),
        file.added !== null && h('span', { className: 'plus' }, `+${file.added}`),
        file.removed !== null && h('span', { className: 'minus' }, `−${file.removed}`),
      ),
    ),
    files.length > MAX_FILES && h('p', { className: 'placeholder' }, format(S.moreFiles, files.length - MAX_FILES)),
  );
}
