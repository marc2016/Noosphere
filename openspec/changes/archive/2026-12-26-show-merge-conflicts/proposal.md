# Show merge conflicts in the branch comparison

Issue: #27

## Why

Whether two branches can be merged without conflicts only turns out during the merge, when the working directory is already in the middle of it.

## What Changes

- The comparison says whether the second side could be merged into the base without conflicts.
- Otherwise it lists the files that would conflict, why, and in how many places. Selecting a file opens the difference between the two sides.
- The check changes neither the repository nor the working directory.

Not part of this change: resolving conflicts, starting the merge, and a preview of the merged file.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `branch-comparison`: the comparison names the files that would conflict in a merge.

## Impact

- New modules for the check and its section in the comparison, a message between the two, texts in both languages, README and tests.
- Needs Git 2.38 or newer; with an older one the rest of the comparison works as before. No new dependencies. The version rises to 0.12.0, so the merge publishes a release.
