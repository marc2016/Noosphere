# Mark equal commits in the comparison

Issue: #26

## Why

A commit that was taken over by cherry-pick has a different ID on each branch. The comparison lists it on both sides as if the other side lacked it, so the branches look further apart than they are.

## What Changes

- Commits whose change also exists on the other side stay in the lists, but are greyed out and marked with `=`.
- They no longer count towards the number in the heading. A line below it tells how many there are.
- Selecting one also highlights its counterpart on the other side.

Not part of this change: commits that were squashed together or changed while they were taken over, and the list of files.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `branch-comparison`: commits that make the same change on both sides are recognized.

## Impact

- A new module for the Git queries, the panel, the comparison view, texts in both languages, README and tests.
- No new dependencies. The version rises to 0.10.0, so the merge publishes a release.
