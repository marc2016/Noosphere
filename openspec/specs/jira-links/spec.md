# jira-links Specification

## Purpose

Defines how ticket keys in commits and in the names of branches and tags lead to Jira, and how the settings control it.

## Requirements

### Requirement: Links to tickets
If `noosphere.jira.url` is set, Noosphere SHALL show ticket keys in commit messages and in the names of branches and tags as links that open the ticket in the browser. This SHALL apply to the graph, the hits, the comparison, the bar at the top and the commit details. Noosphere SHALL NOT send requests to Jira.

#### Scenario: Key in a message
- **WHEN** the address is `https://example.atlassian.net` and a message contains `ABC-123`
- **THEN** the key links to `https://example.atlassian.net/browse/ABC-123`

#### Scenario: Click in a list
- **WHEN** the user clicks a key in the graph
- **THEN** the ticket opens and the selected commit stays the same

#### Scenario: No address
- **WHEN** the address is empty or not an http or https address
- **THEN** no key is a link

### Requirement: Choice of projects
Without `noosphere.jira.projects`, every key in capital letters SHALL be a link. With it, only keys of the listed projects SHALL be links, in capital or small letters.

#### Scenario: Text that looks like a key
- **WHEN** the projects are `ABC` and a message contains `UTF-8`
- **THEN** `UTF-8` is not a link

#### Scenario: Branch in small letters
- **WHEN** the projects are `ABC` and a branch is called `feature/abc-123-login`
- **THEN** `abc-123` links to the ticket `ABC-123`

### Requirement: Tickets in the commit details
The commit details SHALL list each ticket named in the message or in a branch or tag at that commit once.

#### Scenario: Message and branch
- **WHEN** a message contains `ABC-1` twice and a branch at the commit is called `ABC-2-login`
- **THEN** the details list `ABC-1` and `ABC-2`

### Requirement: Settings take effect at once
A change of the settings SHALL be visible in an open view without reloading it. The settings MAY differ between folders.

#### Scenario: Address entered later
- **WHEN** the graph is open and the user enters the address
- **THEN** the keys in the graph become links
