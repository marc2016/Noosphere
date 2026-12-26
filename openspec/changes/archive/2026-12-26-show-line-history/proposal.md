# Show the history of selected lines in the sidebar

Issue: #14

## Why

The word search shows when a word came or went, but not what happened to a piece of code in between. Git can follow lines through the history, but only on the command line.

## What Changes

- **History of These Lines** in the editor's context menu lists every commit that changed the selected lines. Without a selection, the entry is **History of This File**.
- The list is a section of its own in the Source Control sidebar. It appears with the first history and can be closed.
- Below each commit stands what it changed in those lines. A click opens the diff of the file at that place.
- Uncommitted changes, also unsaved ones, are taken into account when the lines are looked up.
- Commits appear while Git is still searching, and the search can be stopped.

Not part of this change: a history of the lines on other branches, a history from the Explorer, limiting the list by author or time.

## Capabilities

### New Capabilities

- `line-history`: The commits that changed selected lines or a file, listed in the sidebar.

### Modified Capabilities

None.

## Impact

- New modules for the history and for the sidebar view, a small page of its own for the view, texts in both languages, README and tests.
- Reading of patches moves out of `src/search.ts` into `src/patch.ts`, because both use it.
- No new dependencies. The version rises to 0.5.0, so the merge publishes a release.
