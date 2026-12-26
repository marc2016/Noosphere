import type { Containing } from '../types.ts';
import { S, format, h, icon } from './dom.ts';

const BRANCH = 'M4.5 5.2v5.6M11.5 6.7c0 2.6-7 1.6-7 4M6.2 3.5a1.7 1.7 0 1 1-3.4 0a1.7 1.7 0 1 1 3.4 0M6.2 12.5a1.7 1.7 0 1 1-3.4 0a1.7 1.7 0 1 1 3.4 0M13.2 5a1.7 1.7 0 1 1-3.4 0a1.7 1.7 0 1 1 3.4 0';
const TAG = 'M2 2h5.5l6 6L8 13.5l-6-6zM5.8 5a.8.8 0 1 1-1.6 0a.8.8 0 1 1 1.6 0';
/** Branches that are visible without asking for more. */
const VISIBLE = 3;

type Kind = 'branch' | 'remote' | 'tag';

/** The first tag and the branches that contain the commit. */
export class ContainingView {
  readonly element = h('div', { className: 'containing' });
  private hash = '';
  private containing: Containing | undefined;
  private expanded = false;

  /** Without data, it is still being loaded. */
  update(hash: string, containing: Containing | undefined): void {
    if (hash !== this.hash) this.expanded = false;
    this.hash = hash;
    this.containing = containing;
    this.render();
  }

  private render(): void {
    if (!this.containing) {
      this.element.replaceChildren(row(TAG, '…'), row(BRANCH, '…'));
      return;
    }
    const { current, branches, remotes, tags } = this.containing;
    const [first, ...laterTags] = tags;
    const kind: Kind = branches.length ? 'branch' : 'remote';
    const names = branches.length ? branches : remotes;
    const otherRemotes = branches.length ? remotes : [];
    const more = Math.max(0, names.length - VISIBLE) + otherRemotes.length + laterTags.length;
    const toggle = (text: string) => h('button', { type: 'button', className: 'link', ariaExpanded: String(this.expanded), onclick: () => this.toggle() }, text);
    const group = (title: string, kind: Kind, names: string[]) => (names.length ? [h('h4', {}, title), chips(kind, names)] : []);
    const shown = this.expanded ? names : names.slice(0, VISIBLE);
    this.element.replaceChildren(
      first ? row(TAG, `${S.firstIn} `, chip('tag', first)) : row(TAG, S.noTag),
      row(
        BRANCH,
        names.length ? chips(kind, shown, current, !this.expanded && more > 0 && toggle(format(S.moreRefs, more))) : S.onNoBranch,
        // Without a branch there may still be more tags.
        !names.length && !this.expanded && more > 0 && toggle(format(S.moreRefs, more)),
        ...(this.expanded ? [...group(S.remotes, 'remote', otherRemotes), ...group(S.moreTags, 'tag', laterTags), h('p', {}, toggle(S.showLess))] : []),
      ),
    );
  }

  private toggle(): void {
    this.expanded = !this.expanded;
    this.render();
    this.element.querySelector('button')?.focus();
  }
}

type Content = Node | string | false;
const row = (path: string, ...content: Content[]) => h('div', { className: 'containing-row' }, icon(path), h('div', {}, ...content));
const chip = (kind: Kind, name: string, current = false) => h('span', { className: `ref ref-${kind}${current ? ' current' : ''}`, title: name }, name);
const chips = (kind: Kind, names: string[], current?: string, more: Content = false) => h('div', { className: 'chips' }, ...names.map((name) => chip(kind, name, name === current)), more);
