# Keep dates and authors apart

Issue: #6

## Why

The date column was sized for German dates. English ones are longer and run into the author.

## What Changes

- The date column is wider, and a date that still does not fit is shortened with an ellipsis. The tooltip has the full date.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `commit-graph`: texts stay within their column.

## Impact

- `src/webview/style.css`.
