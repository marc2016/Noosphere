# jira-links Specification

## Purpose

Defines how ticket keys in commits and in the names of branches and tags lead to Jira, and how the settings control it.

## Requirements

### Requirement: Links to tickets
If `noosphere.jira.url` is set, Noosphere SHALL show ticket keys in commit messages and in the names of branches and tags as links that open the ticket in the browser. This SHALL apply to the graph, the hits, the comparison, the bar at the top and the commit details. Without a login, Noosphere SHALL NOT send requests to Jira.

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

### Requirement: Tickets between two commits
If the address of Jira is set, the user SHALL be able to list the tickets between two commits from the menu of the commit details, and between two branches or tags with a button in the comparison. The list SHALL cover the complete messages of all commits that the newer commit contains and the older one does not, and the branches and tags at them. It SHALL name each ticket once, with its commits, and SHALL say how many commits name no ticket.

#### Scenario: One commit contains the other
- **WHEN** the user chooses two commits of a branch in any order
- **THEN** the tickets of the commits after the older one up to and including the newer one are listed

#### Scenario: Diverged branches
- **WHEN** neither of the two commits contains the other
- **THEN** the list says which side it shows, and the user can switch to the other side

#### Scenario: Commits outside of the graph
- **WHEN** some of the commits are not in the graph because of its limit or filter
- **THEN** their tickets are listed as well

### Requirement: Copy the list of tickets
The user SHALL be able to copy the listed tickets, with key, link and, if known, name.

#### Scenario: Copy
- **WHEN** the list holds `ABC-1` and `ABC-2` and the user copies it
- **THEN** the clipboard holds a list of two links and, for programs that take only text, two lines with key and address

### Requirement: Names of tickets
The user SHALL be able to connect to Jira with a token, for Jira Cloud and for Jira Data Center. Noosphere SHALL then show the names of the tickets in the list between two commits and in the commit details. It SHALL only read from Jira. A ticket that Jira does not know or does not show to the user SHALL be listed without a name.

#### Scenario: Connected
- **WHEN** the user is connected and lists tickets
- **THEN** each ticket shows its key and its name as one link

#### Scenario: Not connected
- **WHEN** no login is stored
- **THEN** the keys are listed as links, and a button offers to connect

#### Scenario: Token expired
- **WHEN** Jira refuses the token
- **THEN** the keys stay listed, and a message says that the login was not accepted and offers to connect again

### Requirement: Safe login
A login SHALL only be stored after Jira has accepted it, in VS Code's secret storage, and SHALL only be sent to the Jira it was entered for or to Atlassian's gateway for it. The user SHALL be able to remove it.

#### Scenario: Other address
- **WHEN** a repository sets another address of Jira than the one the user has connected to
- **THEN** the login is not sent there

### Requirement: Tickets between two selected commits
If exactly two commits are selected in the graph and an address of Jira is set, the panel SHALL offer the list of tickets between them. Closing the list SHALL lead back to the selection.

#### Scenario: From the selection
- **WHEN** two commits are selected and the user asks for the tickets between them
- **THEN** the same list opens as for two commits chosen one after the other
