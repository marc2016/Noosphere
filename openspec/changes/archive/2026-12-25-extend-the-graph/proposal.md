# Extend the graph

Issue: #4

## Why

Version 0.1.0 has a graph, but not the view people know from other Git tools: it opens only from small buttons, always shows every branch, and a search leads away from it. Seeing only the files that differ between two branches is not possible either.

## What Changes

- A section "Noosphere" in the Source Control view with buttons that open the graph and the other views.
- The graph has columns for description, date, author and commit ID, and can be limited to chosen branches. The filter also applies to the search.
- One search field: plain text looks at message, author and commit ID, `code:` at file contents. It replaces the choice between contents and messages. A search started in the graph stays there, dims other commits and steps through the hits.
- The commit details open on the right when a commit is selected, can be closed, and also show the committer.
- A view "Files" that shows only the files that differ between two branches.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `commit-graph`: entry in the Source Control view, columns, branch filter, details with committer.
- `history-search`: `code:` prefix, search within the graph, branch filter.
- `branch-comparison`: files-only view.

## Impact

- `src/`, `src/webview/`, the manifest, both languages and the tests. No new dependencies.
