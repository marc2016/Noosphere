# Tasks

## 1. Actions

- [ ] 1.1 Add `src/actions.ts` with switch, check out, create, rename, delete, merge, cherry-pick, revert and abort; verify with tests against temporary repositories, including conflicts, uncommitted changes, unmerged branches and a branch and tag of the same name
- [ ] 1.2 Add the name check; verify with tests for invalid and used names

## 2. Menu

- [ ] 2.1 Put the context data on rows, badges and the list; verify in the editor that each target gets its own entries, also by keyboard
- [ ] 2.2 Add commands, menu entries and `when` clauses with titles in `package.nls.json` and `package.nls.de.json`; verify that the palette does not list them
- [ ] 2.3 Add `src/menu.ts` with inputs, confirmations, messages and the abort offer, with German texts in the bundle; verify that `npm run check` passes and every new text has a translation
- [ ] 2.4 Push through VS Code's Git extension with a choice of remote; verify against a local bare repository
- [ ] 2.5 Describe the menu in the README and raise the version to 0.3.0; verify with `npm run package`

## 3. Integration

- [ ] 3.1 Try every entry in a real editor (code-server) in English and German; verify that the graph shows the result without a manual refresh
