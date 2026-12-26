# Make the commit details easier to scan

Issue: #19

## Why

The commit details show message, tickets, people, dates, ids and files with the same weight. A long message pushes the changed files, which are what one mostly looks for, far down, and every file repeats its folder.

## What Changes

- The panel starts with a compact header: title, author, how long ago, the short commit id with a copy button.
- Full dates, addresses, committer, full id and parents move behind *More details*. Once opened, they stay open for the next commits.
- A long message is cut to two lines, with a button that shows all of it.
- Each ticket gets a line of its own with its name.
- The changed files are grouped by folder, with the total of added and removed lines above. A button switches to a plain list.
- The start of the list of tickets between two commits moves into a menu, together with copying the message.

Not part of this change: the comparison, its file list and the history of lines.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `commit-graph`: what the commit details show at once, what on request, and how the files are arranged.
- `jira-links`: the list of tickets between two commits starts from the menu of the commit details.

## Impact

- The details view, its styles, texts in both languages, README and tests. No new dependencies and no new requests to Git or Jira. Released as 0.7.0.
