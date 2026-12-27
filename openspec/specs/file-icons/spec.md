# file-icons Specification

## Purpose

Defines which icons the listed files carry and how they follow the settings of VS Code.

## Requirements

### Requirement: Icons of the chosen theme
Every file listed in the Noosphere tab SHALL carry the icon that the file icon theme chosen in VS Code has for it: in the commit details, the search results, the comparison, the files view and the list of merge conflicts. If the chosen theme cannot be found, the default icons of VS Code SHALL be used.

#### Scenario: Files of different types
- **WHEN** a commit changes `src/app.ts` and `README.md`
- **THEN** both are listed with the icons that the Explorer shows for them

#### Scenario: Unknown type
- **WHEN** the theme has no icon for a file
- **THEN** the file is listed with the theme's icon for any file

### Requirement: Icons follow VS Code
A change of the file icon theme, the colour theme or the file associations SHALL take effect in the open tab. If file icons are switched off, files SHALL be listed without icons and without a gap.

#### Scenario: Other theme
- **WHEN** the user chooses another file icon theme while a commit is open
- **THEN** its files get the new icons and the commit stays open

#### Scenario: Icons switched off
- **WHEN** the user switches file icons off
- **THEN** the files are listed without icons
