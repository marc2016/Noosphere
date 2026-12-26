# Narrow the search by file, author and date

Issue: #21

## Why

In large repositories a search finds too many commits, and nobody wants to memorise keywords to get fewer.

## What Changes

- The search field accepts `file:`, `author:`, `since:` and `until:` in front of `code:`, alone or together, and also for a search of commit messages.
- A list at the search field offers all keywords with an explanation and an example. After `author:` it offers the authors of the repository.
- The result says which files, authors and dates it is limited to.

Not part of this change: excluding files or authors, a separate filter button.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `history-search`: Filters and the list at the search field.

## Impact

- `src/matcher.ts`, `src/search.ts`, a new `src/filters.ts`, the search field and the hits, texts in both languages, README and tests.
- No new dependencies. The version rises to 0.9.0, because #19 and #20 have announced 0.7.0 and 0.8.0.
