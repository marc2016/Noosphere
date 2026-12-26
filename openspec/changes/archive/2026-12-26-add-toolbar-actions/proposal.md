# Add fetch, pull and push to the top of the view

Issue: #12

## Why

The graph shows the state of a repository, but not whether it is up to date, and bringing it up to date needs another tool. The context menu of #10 left out fetch and pull on purpose, because they belong to the repository and not to a commit.

## What Changes

- A bar at the top of the view shows the checked-out branch and its upstream.
- **Fetch** gets the news of all remotes.
- **Pull** fetches and brings the upstream's commits into the checked-out branch. The button shows how many are waiting.
- **Push** pushes the checked-out branch. The button shows how many commits the remote does not have.
- **Branch** creates a branch at the checked-out commit and switches to it.
- **Stash** puts uncommitted changes aside, **Pop** brings the latest ones back. The button shows how many stashes there are.
- A button that cannot work is disabled and says why.

Not part of this change: rebase, force push, pruning, a list of stashes, committing.

## Capabilities

### New Capabilities

- `toolbar-actions`: Git actions on the whole repository at the top of the view.

### Modified Capabilities

None.

## Impact

- The panel, the webview's header, two new modules for the state and the actions, texts in both languages, README and tests.
- No new dependencies. The version rises to 0.4.0, so the merge publishes a release.
