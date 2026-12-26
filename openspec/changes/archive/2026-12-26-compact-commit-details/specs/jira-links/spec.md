# Spec Delta

## MODIFIED Requirements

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
