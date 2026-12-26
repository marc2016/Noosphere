# Tasks

## 1. Git

- [x] 1.1 Move the reading of patches from `src/search.ts` to `src/patch.ts`; verify that the tests of the search still pass
- [x] 1.2 Add `src/lineHistory.ts` for lines and files; verify with tests for renames, merges, binary files, odd file names and settings of the user
- [x] 1.3 Find the lines of a changed text in the last commit; verify with tests for added, removed and replaced lines and Windows line breaks

## 2. View

- [x] 2.1 Add the commands and the section in the sidebar with its list; verify that every new text is translated and that `npm run check` passes
- [x] 2.2 Open the diff from a commit and from a line, sharing the code with the panel
- [x] 2.3 Describe the history in the README and raise the version to 0.5.0; verify with `npm run package`

## 3. Integration

- [x] 3.1 Try it in a real editor (code-server) in English and German, with unsaved changes, a renamed file, a merge and a large repository
