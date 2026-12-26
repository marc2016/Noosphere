# Design

## Context

See proposal.md for the motivation. Builds on the views of #10 and #12.

## Goals / Non-Goals

**Goals:** from a commit or branch to its ticket with one click.

**Non-Goals:** talking to Jira. Noosphere only builds addresses, so it needs no account and works with Jira Cloud and with an own server.

## Decisions

- **Plain links (`<a href>`).** VS Code opens them in the browser itself and applies its own rules for trusted domains. No message to the extension is needed.
- **Finding keys is a module without VS Code or DOM** (`src/jira.ts`), so that it can be tested and used by other views, such as the one of #14.
- **Without a list of projects, only keys in capitals count.** `UTF-8` and `SHA-256` look like keys too; whoever is bothered by that lists the projects. With a list there is no doubt, so `feature/abc-123` is found as well.
- **The settings can differ per folder**, because repositories may belong to different Jira sites.
- **A click on a link in a list does not select the row.** The two would otherwise happen at once.
- **Links and highlighted hits overlap freely.** A hit may start inside a key and end after it, so the text is cut at the borders of both.
- **The details list the tickets once more.** Names of branches are shortened in the graph, and the lists take no keyboard focus for single links.

## Risks / Trade-offs

- [A key is linked although no such ticket exists] → Jira says so; checking first would need an account.
