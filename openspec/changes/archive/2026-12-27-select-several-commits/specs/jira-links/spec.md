## ADDED Requirements

### Requirement: Tickets between two selected commits
If exactly two commits are selected in the graph and an address of Jira is set, the panel SHALL offer the list of tickets between them. Closing the list SHALL lead back to the selection.

#### Scenario: From the selection
- **WHEN** two commits are selected and the user asks for the tickets between them
- **THEN** the same list opens as for two commits chosen one after the other
