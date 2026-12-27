# Show file icons in the lists of files

Issue: #34

## Why

Lists of files show only names, so it takes reading to tell a stylesheet from a test or a configuration. Everywhere else in VS Code an icon shows the type at a glance.

## What Changes

- Every file that Noosphere lists carries an icon for its type: in the commit details, the search results, the comparison, the files view and the list of merge conflicts.
- The icons are those of the file icon theme chosen in VS Code, so they match the Explorer. Another theme takes effect at once.
- If file icons are switched off in VS Code, Noosphere shows none either.

Not part of this change: icons for folders, and an icon set or a setting of its own.

## Capabilities

### New Capabilities

- `file-icons`: files are listed with the icons of the chosen theme.

### Modified Capabilities

None.

## Impact

- New modules that read the theme and find the icon of a file, a message to the view, the lists of files, README and tests.
- The view may load pictures and fonts from extensions that bring file icons. No new dependencies and no new texts. The version rises to 0.14.0, so the merge publishes a release; 0.13.0 is taken by #32.
