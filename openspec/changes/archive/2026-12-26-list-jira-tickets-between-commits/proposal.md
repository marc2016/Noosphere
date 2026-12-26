# List the Jira tickets between two commits

Issue: #18

## Why

For release notes or a test plan one needs to know which tickets were worked on between two commits. Reading every message by hand takes long and misses some.

## What Changes

- The commit details get a button that asks for a second commit and then lists the tickets between the two, each with its commits.
- The comparison gets the same button for the two chosen branches or tags.
- Each ticket is a link. Once the user has connected to Jira, it also shows the name of the ticket, here and in the commit details.
- A button copies the list with names and links.
- Two commands connect to Jira and remove the login.

Not part of this change: the state of the tickets, changing anything in Jira, and an export to a file.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `jira-links`: adds the list of tickets between two commits and the names of the tickets, and allows requests to Jira for them.

## Impact

- A new module that collects the tickets, the panel, the details and the comparison, texts in both languages, README and tests.
- Requests to Jira for the names, but only after the user has connected. No new dependencies. Part of version 0.6.0 together with #15.
