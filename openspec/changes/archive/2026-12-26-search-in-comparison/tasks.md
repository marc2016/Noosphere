# Tasks

## 1. Search

- [x] 1.1 Count a word in any commit and search each side on its own; verify with tests for a word added on one side, removed on the other, unchanged, unrelated histories and the filters
- [x] 1.2 Pass the search and its result between extension and view, and cancel an outdated one; verify with `npm run check`

## 2. View

- [x] 2.1 Keep a search in the comparison and show the counts of both sides; verify that `npm run check` passes and every text is translated
- [x] 2.2 Show only matching commits with their numbers, and the matching lines in the details; bring all commits back when the search is cleared
- [x] 2.3 Describe the search in the README and raise the version to 0.11.0; verify with `npm run package`

## 3. Integration

- [x] 3.1 Bring in `main` with #26 and try the search in a real editor (code-server), including changing sides, clearing and cancelling
