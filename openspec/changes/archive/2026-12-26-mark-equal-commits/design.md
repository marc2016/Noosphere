# Design

## Context

See proposal.md for the motivation. The word search in the comparison and the preview of merge conflicts are built at the same time and change the same view.

## Decisions

- **Git decides what is equal.** `git rev-list --cherry-mark` finds the candidates, comparing the changes without line numbers and whitespace. `git patch-id` then pairs them, because the first command tells neither the side nor the counterpart.
- **Asked after the comparison, in a message of its own.** Git has to read the changes of many commits, so the lists do not wait for it. A new comparison stops the running query.
- **The commits stay in their list**, so that the history of each branch remains complete and in order. A section of their own was the alternative.
- **Empty commits and merges are never equal**, as they have no change of their own to compare.
- **The same change several times on one side**, after a revert, pairs each one as far as possible. All of them are marked.

## Risks / Trade-offs

- [A cherry-pick with resolved conflicts is a different change] → It still counts as a difference, which is the safe side.
- [A change that was reverted on the other side is still marked] → The mark says that the commit exists there, not that its effect does. The list of files shows the actual difference.
