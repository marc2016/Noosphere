# Link Jira tickets in commits and branches

Issue: #15

## Why

Commit messages and branch names often name the Jira ticket they belong to. To read it, the key has to be copied into Jira by hand.

## What Changes

- Ticket keys such as `ABC-123` become links that open the ticket in the browser: in the graph, the hits, the comparison, the bar at the top and the commit details.
- The commit details list the tickets of the message and of the branches and tags at that commit.
- The setting `noosphere.jira.url` holds the address of Jira. Without it nothing changes.
- The setting `noosphere.jira.projects` optionally limits the links to some projects.

Not part of this change: signing in to Jira, showing title or state of a ticket, other trackers, links in the diff editor.

## Capabilities

### New Capabilities

- `jira-links`: Links from commits and branches to their Jira tickets.

### Modified Capabilities

None.

## Impact

- A new module that finds the keys, the panel, the views, two settings, texts in both languages, README and tests.
- No new dependencies and no requests to Jira. The version rises to 0.6.0, because #14 has announced 0.5.0.
