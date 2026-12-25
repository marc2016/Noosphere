# Design

## Decisions

- **The graph stays an editor tab.** The Source Control sidebar is too narrow for columns. It gets a section with buttons, built from an empty tree view and `viewsWelcome`.
- **The details are a panel inside the tab, not VS Code's secondary sidebar**, so that they belong to the graph and open and close with it.
- **The filter passes the chosen refs to `git log`** instead of hiding rows, so that lanes and limit fit what is shown.
- **The filter also limits the search**, since hits outside the shown graph could not be reached. The result says so.
- **Commit search filters in the extension.** `git log` combines `--grep` and `--author` with "and"; reading all messages is fast enough.
- **"Files" shares the chosen branches with the comparison** but starts with the direct difference, while the comparison starts with the changes since the common ancestor.

## Risks / Trade-offs

- VS Code shows sections that extensions add to the Source Control view collapsed at first. The button in the title bar is always visible.
