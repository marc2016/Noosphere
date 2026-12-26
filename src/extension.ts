import * as vscode from 'vscode';
import { CommitContentProvider, SCHEME } from './content.ts';
import { HistoryView } from './historyView.ts';
import { JiraAccount, siteOf } from './jiraAccount.ts';
import { MENU_ACTIONS } from './menu.ts';
import { Panel, type ShowRequest } from './panel.ts';
import { Repositories } from './repositories.ts';
import type { MenuContext } from './types.ts';

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const repositories = await Repositories.create();
  const account = new JiraAccount(context.secrets);
  let panel: Panel | undefined;

  const history = new HistoryView(context.extensionUri, repositories);

  const show = (request: ShowRequest) => {
    panel ??= new Panel(context.extensionUri, repositories, account, context.workspaceState, () => (panel = undefined));
    panel.show(request);
  };

  /** Jira of the repository on display. */
  const jira = () => {
    const root = panel?.currentRoot ?? repositories.list()[0]?.root;
    return root ? siteOf(root) : null;
  };

  const status = vscode.window.createStatusBarItem('noosphere.open', vscode.StatusBarAlignment.Left, 0);
  status.name = 'Noosphere';
  status.text = '$(git-merge) Noosphere';
  status.tooltip = vscode.l10n.t('Open Git graph and history search');
  status.command = 'noosphere.open';
  const updateStatus = () => (repositories.list().length ? status.show() : status.hide());
  updateStatus();

  context.subscriptions.push(
    repositories,
    history,
    status,
    repositories.onDidChange(updateStatus),
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, new CommitContentProvider((root) => repositories.git(root))),
    // Always empty, so that VS Code shows the buttons from "viewsWelcome".
    vscode.window.registerTreeDataProvider('noosphere.actions', { getChildren: () => [], getTreeItem: (item: vscode.TreeItem) => item }),
    vscode.commands.registerCommand('noosphere.open', () => show({ view: 'graph' })),
    vscode.commands.registerCommand('noosphere.searchHistory', () => show({ view: 'hits' })),
    vscode.commands.registerCommand('noosphere.compareBranches', () => show({ view: 'compare' })),
    vscode.commands.registerCommand('noosphere.changedFiles', () => show({ view: 'files' })),
    vscode.commands.registerCommand('noosphere.searchSelection', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      // The search works line by line, so only the first line can match.
      const search = editor.document.getText(editor.selection).trim().split(/\r?\n/)[0];
      if (search) show({ view: 'hits', search, root: repositories.rootOf(editor.document.uri) });
    }),
    vscode.window.registerWebviewViewProvider('noosphere.history', history, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.commands.registerCommand('noosphere.lineHistory', () => history.show(true)),
    vscode.commands.registerCommand('noosphere.fileHistory', () => history.show(false)),
    vscode.commands.registerCommand('noosphere.stopHistory', () => history.stop()),
    vscode.commands.registerCommand('noosphere.closeHistory', () => history.close()),
    vscode.commands.registerCommand('noosphere.jira.connect', () => account.connect(jira())),
    vscode.commands.registerCommand('noosphere.jira.disconnect', () => account.disconnect(jira())),
    ...MENU_ACTIONS.map((action) =>
      // Without a context the command was not called from the menu.
      vscode.commands.registerCommand(`noosphere.graph.${action}`, (context?: MenuContext) => context?.hash && panel?.runAction(action, context)),
    ),
    { dispose: () => panel?.dispose() },
  );
}
