# Design

## Context

See proposal.md for the motivation. The user chose this layout from three drafts. The details are drawn again on many occasions, such as a finished search or names arriving from Jira, so whatever the user opened must survive that.

## Goals / Non-Goals

**Goals:** title, message, tickets and files are visible without a click; nothing shown before is lost.

**Non-Goals:** settings for the layout, nested folders, pictures of the authors, which would need requests to a server.

## Decisions

- **State lives in the view, not in the DOM.** *More details* and the arrangement of the files are kept for all commits until the tab is closed. The opened message and closed folders belong to one commit. Alternative: VS Code settings; too much for a choice that takes one click.
- **One level of folders.** Each folder with changed files is one group with its whole path. A nested tree would add rows without files, which costs height in a narrow panel. Files at the top level come last.
- **The message is cut with CSS and measured.** Whether two lines are enough depends on the width of the panel, so the button appears only if text is really hidden, also after resizing. A message with a search match starts opened, or the match would be invisible.
- **The menu is a native popover.** The browser closes it on Escape and on a click elsewhere, and it is not cut off by the scrolling panel. The context menu of the graph was the alternative, but the state of the ticket list lives in the webview.
- **A started ticket list stays visible.** The menu only holds the start. While the second commit is missing, the request to click it and the button to finish stay in the panel.
- **Time ago in full units, rounded down** (`2 days ago`), next to the exact date, so it never claims more than has passed.

## Risks / Trade-offs

- [The start of the ticket list is harder to find in a menu] → README names the menu.
- [The relative time grows old while the panel is open] → the exact date is next to it.
