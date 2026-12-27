# Design

## Context

See proposal.md for the motivation. The list of the graph is also used for the hits and the comparison, which keep a single selection.

## Decisions

- **Only a list that is told so has several selected rows.** The other lists behave as before.
- **On a Mac, Cmd takes the place of Ctrl**, because a click with Ctrl is a right-click there.
- **The order of the graph decides what is older.** The graph never shows a commit above its descendants, so the lower one of two commits is the start of the comparison, cherry-picks go from bottom to top and reverts from top to bottom.
- **The ids of the selection stand once on the list, not on every row.** VS Code merges the contexts of nested elements for the context menu.
- **Git's own sequence applies the commits.** `git cherry-pick` and `git revert` with several commits can go on and undo all of them, which single calls could not. Because committing in VS Code does not go on with the rest, the message about a conflict offers to continue. If the message was closed, the next such action shows it again.
- **Commits that change nothing are skipped**, as the action for a single commit reports them as already done.
- **If Git refuses a commit, everything is undone**, so that no half-finished sequence stays behind.

## Risks / Trade-offs

- [Commits made by hand during the sequence] → Git then keeps the branch when aborting, and a message says so.
- [A merge in the selection] → Cherry-pick and revert are not offered, as for a single merge.
