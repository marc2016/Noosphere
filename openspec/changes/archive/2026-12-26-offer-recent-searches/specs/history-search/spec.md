## ADDED Requirements

### Requirement: Recent searches are offered
The list at the search field SHALL offer the last ten searches of the workspace, newest first and each only once, also after a restart. Picking one SHALL run it again with the same options. The user SHALL be able to remove single searches and all of them.

#### Scenario: Search again
- **WHEN** the user clicks into the empty search field and picks an earlier search
- **THEN** it stands in the field and runs with the options it had

#### Scenario: Remove
- **WHEN** the user removes a search from the list
- **THEN** it is no longer offered and the others stay
