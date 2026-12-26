# Tasks

## 1. Tickets

- [x] 1.1 Add `src/ticketRange.ts` that collects the tickets between two commits; verify with tests for both orders, diverged branches, message bodies, names of branches and commits without a ticket

- [x] 1.2 Add `src/jiraClient.ts` that checks a login and reads names; verify with tests against a local server for Jira Cloud, tokens with scopes, Data Center, redirects, unknown tickets and refused tokens

## 2. View

- [x] 2.1 Add the buttons to the commit details and the comparison, and the list with its copy button; verify that `npm run check` passes and every new text is translated
- [x] 2.2 Add the commands that connect and disconnect, and show the names; verify that a refused token leaves the list usable
- [x] 2.3 Describe the list in the README; verify with `npm run package`

## 3. Integration

- [x] 3.1 Try it in a real editor (code-server) in English and German with mouse and keyboard, for commits and diverged branches, with names from a simulated Jira
