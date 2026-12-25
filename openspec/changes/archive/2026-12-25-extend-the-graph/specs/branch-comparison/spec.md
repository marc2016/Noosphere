## ADDED Requirements

### Requirement: Files-only view
Noosphere SHALL offer a view that shows only the files that differ between two chosen sides, starting with the direct difference. It SHALL share the chosen sides with the comparison. Selecting a file SHALL open its difference in VS Code's diff editor.

#### Scenario: Changed files between two branches
- **WHEN** the user opens the view and chooses two branches
- **THEN** it lists the files that differ between them, without any commits

#### Scenario: Open a file
- **WHEN** the user clicks a file in the list
- **THEN** the diff editor shows the file on both branches
