# Design

## Context

See proposal.md for the motivation. Builds on `src/jira.ts` from #15.

## Goals / Non-Goals

**Goals:** two commits in, a list of tickets out, ready to paste.

**Non-Goals:** knowing whether a ticket is done. The list only says that a commit names it.

## Decisions

- **"Between" means what Git means by `older..newer`:** the commits that the newer one contains and the older one does not. The older commit itself does not count, so the list from one release to the next names nothing twice.
- **The order of the choice does not matter** if one commit contains the other. On branches that diverged there are two answers, so the list says which one it shows and can be turned around.
- **The extension reads the messages with Git**, because the webview only has their first lines, and the graph may be limited or filtered.
- **Names of branches and tags count too**, as in the commit details.
- **A button in the details that waits for a click on the second commit**, instead of a selection with Ctrl, which nobody would find. With the keyboard the second commit is confirmed with a button, because the arrow keys select every commit on the way.
- **The login is an API token (Jira Cloud) or a personal access token (Jira Data Center).** Signing in through the browser (OAuth) would need a registered app with a secret, which an extension cannot keep.
- **Cloud and server are told apart by `/_edge/tenant_info`,** which only the cloud answers with an id. The id is also needed for tokens with scopes, which work through `api.atlassian.com` only. Both kinds of tokens are accepted.
- **Names are read in groups of 100** with `issue/bulkfetch` in the cloud and `search` with `validateQuery: false` on a server. Both leave out unknown tickets instead of failing, which matters because `UTF-8` may be among them.
- **The token is stored in VS Code's secret storage under the address of Jira** and never follows a redirect. A repository that brings its own `noosphere.jira.url` therefore cannot obtain it.
- **The list appears before the names,** so that a slow or unreachable Jira does not hold it up.
- **Copying puts links and plain text on the clipboard,** so that mail and chat programs get links and editors get lines.
- **The list stays available** while single commits are opened from it.

## Risks / Trade-offs

- [Commits without a ticket are missed] → The list says how many there are.
