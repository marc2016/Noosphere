import type { FileChange, FromHistory, HitLine, ToHistory } from '../types.ts';
import { S, day, dayAndTime, format, h } from './dom.ts';

declare function acquireVsCodeApi(): {
  postMessage(message: FromHistory): void;
};

const vscode = acquireVsCodeApi();

const where = h('span', { className: 'where' });
const count = h('span', { role: 'status' });
const head = h('p', { className: 'head' }, where, count);
const list = h('div', { className: 'changes' });
const note = h('p', { className: 'note', hidden: true });
document.body.append(head, list, note);

let ofLines = true;
let total = 0;
let selected: HTMLElement | undefined;

window.addEventListener('message', ({ data }: MessageEvent<ToHistory>) => {
  switch (data.type) {
    case 'start':
      ({ ofLines } = data);
      total = 0;
      selected = undefined;
      where.textContent = data.title;
      where.title = data.path;
      list.replaceChildren();
      note.hidden = true;
      setCount(S.loading);
      window.scrollTo(0, 0);
      return;
    case 'changes':
      list.append(...data.changes.map((change) => entry(change, total++)));
      if (total) setCount(total === 1 ? S.oneCommit : format(S.hitCount, total));
      return;
    case 'done':
      if (!total) setCount(S.noChanges);
      note.textContent = data.note;
      note.hidden = !data.note;
      return;
  }
});

/** Arrow keys go from commit to commit. */
list.addEventListener('keydown', (event) => {
  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  const entries = [...list.children];
  const at = entries.indexOf((event.target as HTMLElement).closest('.change')!);
  entries[at + step]?.querySelector<HTMLElement>('.commit')?.focus();
  event.preventDefault();
});

vscode.postMessage({ type: 'ready' });

function setCount(text: string): void {
  count.textContent = ` · ${text}`;
}

function entry(change: FileChange, index: number): HTMLElement {
  const { commit, lines } = change;
  const open = (line: number | undefined) => {
    selected?.classList.remove('selected');
    selected = element;
    element.classList.add('selected');
    vscode.postMessage({ type: 'open', index, ...(line && { line }) });
  };
  const indent = Math.min(...lines.filter(({ text }) => text.trim()).map(({ text }) => text.search(/\S/)));
  const hidden = change.added + change.removed - lines.length;
  const element: HTMLElement = h(
    'div',
    { className: 'change', onclick: () => open(lines[0]?.target) },
    h(
      'button',
      { type: 'button', className: 'commit', title: `${commit.subject}\n${commit.author}, ${dayAndTime(commit.date)}\n${commit.hash.slice(0, 10)}` },
      h('span', { className: 'subject' }, commit.subject),
      h('span', { className: 'meta' }, `${day(commit.date)} · ${commit.author}`),
    ),
    change.oldPath && h('p', { className: 'meta' }, format(S.renamedFrom, change.oldPath)),
    ...lines.map((line) => lineButton(line, indent, open)),
    hidden > 0 && h('p', { className: 'meta' }, format(S.moreLines, hidden)),
    !lines.length && !change.oldPath && h('p', { className: 'meta' }, change.binary ? S.binary : ofLines && commit.parents.length > 1 ? S.mergedLines : S.noTextChange),
  );
  return element;
}

function lineButton({ sign, text, target }: HitLine, indent: number, open: (line: number) => void): HTMLElement {
  return h(
    'button',
    {
      type: 'button',
      tabIndex: -1,
      className: `line ${sign === '+' ? 'added' : 'removed'}`,
      onclick: (event) => {
        event.stopPropagation();
        open(target);
      },
    },
    `${sign === '+' ? '+' : '−'} ${text.slice(Number.isFinite(indent) ? indent : 0)}`,
  );
}
