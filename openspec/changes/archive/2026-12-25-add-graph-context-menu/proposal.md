# Add a context menu to the graph

Issue: #10

## Why

The graph shows the history but offers nothing to do with it. Switching a branch or tagging the commit that was just found needs another tool or the terminal.

## What Changes

- A right-click in the graph opens a context menu. It fits what is under the pointer: a commit, a branch, a remote branch or a tag.
- **Commit:** create a branch or a tag here, check out the commit, cherry-pick, revert, copy the ID or the message.
- **Branch:** switch to it, merge it into the current branch, rename, push, delete, copy the name.
- **Remote branch:** switch to it as a local branch, merge it into the current branch, copy the name.
- **Tag:** check it out, push, delete, copy the name.
- Steps that lose something or leave the computer (delete, push) ask first. Merge, cherry-pick and revert ask first as well, because they change the current branch.
- Conflicts and refusals by Git are explained, and a merge, cherry-pick or revert that stopped at a conflict can be aborted.

Not part of this change: reset, rebase, force push, deleting on a remote, fetch and pull.

## Capabilities

### New Capabilities

- `graph-actions`: Git actions on the commits, branches and tags of the graph.

### Modified Capabilities

None.

## Impact

- The manifest (commands and menus), the panel, the graph view, a new module for the actions, texts in both languages, README and tests.
- Noosphere changes repositories for the first time. Until now it only read them.
- No new dependencies. The version rises to 0.3.0, so the merge publishes a release.
