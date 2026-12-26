# Offer recent searches at the search field

Issue: #22

## Why

A search that was made before has to be typed again, which is tedious once it has filters.

## What Changes

- The list at the search field of #21 also offers the last searches. Picking one runs it again.
- Single searches or all of them can be removed from the list.

Not part of this change: naming or pinning searches, sharing them between computers.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `history-search`: Recent searches.

## Impact

- The search field, the panel, texts in both languages, README and tests. Released together with #21 as 0.9.0.
