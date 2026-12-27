# Select several commits in the graph

Issue: #32

## Why

The graph knows only one selected commit. Whoever wants to compare two commits or bring several to another branch has to repeat every step for each of them.

## What Changes

- Several commits can be selected in the graph, with Ctrl or Cmd and a click, with Shift and a click, and with Shift and the arrow keys.
- The panel on the right lists the selected commits. For exactly two, it shows the files that differ between them and leads to the Jira tickets between them.
- All selected commits can be cherry-picked, reverted, and their IDs or messages copied, from the panel and the context menu.

Not part of this change: squashing or reordering commits, the combined changes of three or more commits, and a selection of several commits outside the graph.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `commit-graph`: several commits can be selected, and two can be compared.
- `graph-actions`: actions for all selected commits.
- `jira-links`: the tickets between two selected commits.

## Impact

- The list, the graph and the side pane of the webview, new context menu entries and Git actions, texts in both languages, README and tests.
- No new dependencies. The version rises to 0.13.0, so the merge publishes a release.
