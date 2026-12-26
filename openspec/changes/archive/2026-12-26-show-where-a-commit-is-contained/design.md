# Design

## Context

See proposal.md for the motivation. The commit details are being rebuilt in #19; this change adds a block to them, below the tickets and above the files.

## Decisions

- **One `git for-each-ref --contains` for branches, remote branches and tags.** It is asked separately from the details, because it can take long in a large repository. Message and files do not wait for it.
- **Selecting another commit stops the running query**, so that stepping through the graph does not pile up Git processes.
- **The first tag is the one whose commit is the oldest**, not the one created first, because an old version may have been tagged late. Tags at the same commit are ordered by their creation.
- **Two lines at first.** The first tag and up to three branches are visible, everything else opens on request.
- **The branch filter does not apply.** The question is where the commit has arrived, not what the graph shows.

## Risks / Trade-offs

- [Commit dates can be wrong] → With a wrong clock, a later tag may be named first. Sorting by ancestry would need a query per pair of tags.
- [Remote branches are only as new as the last fetch] → As everywhere else in the view.
