# Search for a word in the comparison

Issue: #28

## Why

When a word exists on one branch and not on the other, finding out why takes several steps today, because a search leaves the comparison and covers the whole history.

## What Changes

- A search started in the comparison stays there and covers the two chosen sides.
- With `code:`, the comparison says for each side in how many lines and files the word occurs.
- The two lists of commits show only the commits that added or removed the word, with the number of occurrences. Selecting one shows the lines in the details.
- If no commit on either side changed the word, the comparison says so.
- Without `code:`, the lists show only the commits whose message, author or ID matches.

Not part of this change: a search in the view *Files*, and narrowing the list of files below the commits.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `branch-comparison`: Search within the two chosen sides.

## Impact

- `src/search.ts`, `src/panel.ts`, the comparison and the search field in `src/webview/`, texts in both languages, README and tests.
- No new dependencies. The version rises to 0.11.0; #26 has announced 0.10.0 and #27 has announced 0.12.0, and both also change the comparison.
