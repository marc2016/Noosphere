# Design

## Context

See proposal.md for the motivation. `searchHistory` already accepts revisions, and `findPresence` counts a word in the checked-out commit. #26 and #27 change the same view at the same time.

## Goals / Non-Goals

**Goals:** reuse the search field, its filters and its engine; keep the overlap with #26 and #27 small.

**Non-Goals:** a second search field, a new way of counting.

## Decisions

- **One search per side with `<side> ^<other side>`**, so that each hit is known to belong to a side. Both run at once and end together when cancelled. The alternative, one search over `a...b`, would need the side read from another output format.
- **`findPresence` takes the commit to count in**, instead of always the checked-out one.
- **Own message and own files** (`src/compareSearch.ts`, `src/webview/compareSearch.ts`). The compared commits are sent as ids, so a branch that moves meanwhile does not mix two states.
- **The band with the counts stands between the choice of sides and the lists**, below the section of #27. The lists filter the commits they already have, so equal commits of #26 keep their marking.
- **The search in the graph and in the hits stays as it is.** Only the tab that is open decides what a new search covers.

## Risks / Trade-offs

- [Filters by author or date hide the commit that made the difference] → The line that names the limits is shown in the comparison as well, and "no commit changed it" is only said without such filters.
- [A merge that only takes over a change is no hit] → Same as in the history search: the commit that made the change is listed.
