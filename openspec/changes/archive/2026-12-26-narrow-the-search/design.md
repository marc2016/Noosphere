# Design

## Context

See proposal.md for the motivation. Marc asked for the keywords to appear in a list.

## Decisions

- **Everything after `code:` stays literal**, so filters stand in front of it. In a search of messages they may stand anywhere.
- **Quotes hold a value with spaces**, such as `author:"Ben Vogt"`. The list adds them.
- **A path with a slash starts at the root; a name without one is found in every folder.** Only `*` and `?` are patterns, because brackets are common in file names. Upper and lower case do not matter.
- **Dates are compared with the author date**, which is the one shown. Git only filters by the committer date, which a rebase changes, so the extension does it. This does not make a search faster.
- **Author names ignore case on their own.** Git's option for that would also apply to the searched word, so the pattern spells out both cases.
- **`--full-history`**, because git otherwise leaves out branches whose changes to the chosen files a merge threw away.
- **No filter button.** The list opens on a click into the field and does the same.

## Risks / Trade-offs

- [A file moved into the chosen folder counts as added there] → That is what the limit means, and the result names it.
- [A message with a text such as `file:x` cannot be searched for as such] → Rare; the rest of the message still can.
