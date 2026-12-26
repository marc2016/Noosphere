# Tasks

## 1. Git

- [x] 1.1 Add `src/state.ts` that reads branch, upstream, counts, stashes and remotes; verify with tests for ahead, behind, diverged, unpublished, detached, a missing upstream and an empty repository
- [x] 1.2 Add fast-forward, stash and pop to `src/actions.ts`; verify with tests including conflicts, untracked files and nothing to stash

## 2. View

- [x] 2.1 Fetch through VS Code's Git extension and add `src/toolbar.ts` with questions and messages, sharing the merge and push of `src/menu.ts`; verify that every new text is translated
- [x] 2.2 Add the bar to the webview with counts, reasons and the disabled state while an action runs; verify that `npm run check` passes
- [x] 2.3 Describe the bar in the README and raise the version to 0.4.0; verify with `npm run package`

## 3. Integration

- [x] 3.1 Try every button in a real editor (code-server) in English and German against a local bare repository
