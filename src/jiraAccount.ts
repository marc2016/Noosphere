import * as vscode from 'vscode';
import { jiraSite, type JiraSite } from './jira.ts';
import { cloudId, connect, loadNames, LoginError, type Connection } from './jiraClient.ts';

const TOKEN_PAGE = 'https://id.atlassian.com/manage-profile/security/api-tokens';

/** The Jira of a repository. The settings may differ between the folders of a workspace. */
export function siteOf(root: string): JiraSite | null {
  const settings = vscode.workspace.getConfiguration('noosphere.jira', vscode.Uri.file(root));
  return jiraSite(settings.get('url'), settings.get('projects'));
}

/** The logins to Jira. VS Code keeps them in the secret storage of the system. */
export class JiraAccount implements vscode.Disposable {
  private readonly secrets: vscode.SecretStorage;
  private readonly changed = new vscode.EventEmitter<void>();
  private readonly subscription: vscode.Disposable;
  /** Fires in every window when a login was added or removed. */
  readonly onDidChange = this.changed.event;

  constructor(secrets: vscode.SecretStorage) {
    this.secrets = secrets;
    this.subscription = secrets.onDidChange(({ key }) => {
      if (key.startsWith(PREFIX)) this.changed.fire();
    });
  }

  async isConnected({ url }: JiraSite): Promise<boolean> {
    return (await this.secrets.get(PREFIX + url)) !== undefined;
  }

  /** The names of the tickets by their keys, as far as Jira tells them. */
  async names({ url }: JiraSite, keys: string[]): Promise<Record<string, string>> {
    // The address is part of the key, so a token never goes to another Jira than the one it was entered for.
    const stored = await this.secrets.get(PREFIX + url);
    if (!stored) return {};
    try {
      return await loadNames(JSON.parse(stored) as Connection, keys);
    } catch (error) {
      throw new Error(reason(error));
    }
  }

  /** Asks for the login and stores it once Jira has accepted it. */
  async connect(site: JiraSite | null): Promise<void> {
    if (!site) return askForAddress();
    const { url } = site;
    const title = vscode.l10n.t('Connect to {0}', url);
    try {
      const cloud = await cloudId(url);
      let email: string | undefined;
      if (cloud !== null) {
        email = (await vscode.window.showInputBox({ title, prompt: vscode.l10n.t('Email address of your Atlassian account'), ignoreFocusOut: true }))?.trim();
        if (!email) return;
      }
      const token = await askToken(title, cloud !== null);
      if (!token) return;
      const connection = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title }, () => connect(url, cloud, { ...(email && { email }), token }));
      await this.secrets.store(PREFIX + url, JSON.stringify(connection));
      void vscode.window.showInformationMessage(vscode.l10n.t('Connected. Noosphere now shows the names of the tickets.'));
    } catch (error) {
      void vscode.window.showErrorMessage(reason(error));
    }
  }

  async disconnect(site: JiraSite | null): Promise<void> {
    if (!site) return askForAddress();
    await this.secrets.delete(PREFIX + site.url);
    void vscode.window.showInformationMessage(vscode.l10n.t('The login to {0} was removed.', site.url));
  }

  dispose(): void {
    this.subscription.dispose();
    this.changed.dispose();
  }
}

const PREFIX = 'jira:';

function reason(error: unknown): string {
  if (error instanceof LoginError) return vscode.l10n.t('Jira did not accept the login. The token may be wrong or expired.');
  const { message, cause } = error as Error;
  return vscode.l10n.t('Jira cannot be reached: {0}', cause instanceof Error && cause.message ? cause.message : message);
}

async function askForAddress(): Promise<void> {
  const open = vscode.l10n.t('Open Settings');
  if ((await vscode.window.showInformationMessage(vscode.l10n.t('Enter the address of Jira in the settings first.'), open)) === open) {
    await vscode.commands.executeCommand('workbench.action.openSettings', 'noosphere.jira');
  }
}

/** An input box with a button that opens the page on which Atlassian creates tokens. */
function askToken(title: string, cloud: boolean): Promise<string | undefined> {
  const box = vscode.window.createInputBox();
  box.title = title;
  box.password = true;
  box.ignoreFocusOut = true;
  box.prompt = cloud
    ? vscode.l10n.t('API token. The button at the top right opens the page where you create one.')
    : vscode.l10n.t('Personal access token. You create it in your profile in Jira.');
  if (cloud) box.buttons = [{ iconPath: new vscode.ThemeIcon('link-external'), tooltip: vscode.l10n.t('Create an API token') }];
  return new Promise((resolve) => {
    box.onDidTriggerButton(() => vscode.env.openExternal(vscode.Uri.parse(TOKEN_PAGE)));
    box.onDidAccept(() => {
      resolve(box.value.trim());
      box.hide();
    });
    box.onDidHide(() => {
      resolve(undefined);
      box.dispose();
    });
    box.show();
  });
}
