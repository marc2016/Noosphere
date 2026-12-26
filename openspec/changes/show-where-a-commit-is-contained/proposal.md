# Show which branches and tags contain a commit

Issue: #20

## Why

The commit details show what a commit changed, but not where it has arrived. Whether a fix is on a release branch, or since which version a searched word has been there, needs another tool.

## What Changes

- The commit details name the first tag that contains the commit.
- They list the branches that contain it, the checked-out one first. Further branches, remote branches and tags open on request.
- A commit that is in no tag or on no branch says so.

Not part of this change: finding commits that were taken over by cherry-pick, and the same information in the list of hits.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `commit-graph`: the commit details say which branches and tags contain the commit.

## Impact

- A new module for the Git query, the panel, the commit details, texts in both languages, README and tests.
- Builds on the new commit details of #19. No new dependencies. The version rises to 0.8.0, so the merge publishes a release.
