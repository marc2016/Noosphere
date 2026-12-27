import type { Conflict, ConflictCheck } from '../types.ts';
import { S, format, h, icon } from './dom.ts';
import { fileIcon } from './fileIcon.ts';

const CHECK = 'M3 8.5l3.2 3.2L13 5';
const WARNING = 'M8 2.2L14.4 13.5H1.6zM8 6.5v3.2M8 11.6v.2';

/** Says whether one side could be merged into the other, and which files would conflict. */
export class ConflictView {
  readonly element = h('section', { className: 'conflicts', role: 'status', hidden: true });

  clear(): void {
    this.element.hidden = true;
  }

  /** Shows a text instead of a result. */
  say(text: string): void {
    this.element.className = 'conflicts';
    this.element.replaceChildren(h('div', { className: 'conflicts-head meta' }, text));
    this.element.hidden = false;
  }

  /** The second side, named b, is the one that would be merged into a. */
  show(check: ConflictCheck, a: string, b: string, onOpen: (conflict: Conflict) => void): void {
    const { state, conflicts } = check;
    // The comparison itself says that there is no common ancestor.
    if (state === 'unrelated') return this.clear();
    if (state === 'unsupported') return this.say(S.mergeUnsupported);
    const isConflict = state === 'conflicts';
    const text = {
      clean: format(S.mergeClean, b, a),
      merged: format(S.mergeDone, a, b),
      conflicts: conflicts.length === 1 ? format(S.mergeConflict, b, a) : format(S.mergeConflicts, b, a, conflicts.length),
    }[state];
    this.element.className = `conflicts ${isConflict ? 'found' : 'fine'}`;
    this.element.replaceChildren(
      h('div', { className: 'conflicts-head' }, icon(isConflict ? WARNING : CHECK), h('span', {}, text)),
      ...(isConflict
        ? [
            h(
              'div',
              { className: 'files' },
              ...conflicts.map((conflict) =>
                h(
                  'button',
                  { type: 'button', className: 'file', title: conflict.path, onclick: () => onOpen(conflict) },
                  fileIcon(conflict.path),
                  h('span', { className: 'path' }, conflict.path),
                  h('span', { className: 'reason' }, reason(conflict, a, b)),
                ),
              ),
            ),
          ]
        : []),
    );
    this.element.hidden = false;
  }
}

function reason({ kind, places }: Conflict, a: string, b: string): string {
  switch (kind) {
    case 'deletedInA':
      return format(S.conflictDeleted, a, b);
    case 'deletedInB':
      return format(S.conflictDeleted, b, a);
    case 'other':
      return S.conflictOther;
    default: {
      const how = kind === 'bothAdded' ? S.conflictAdded : S.conflictChanged;
      return places ? `${how}, ${places === 1 ? S.onePlace : format(S.places, places)}` : how;
    }
  }
}
