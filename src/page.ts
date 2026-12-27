import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { webviewStrings } from './strings.ts';

/** Fills a webview with the script and the styles of that name in dist/. It may also show pictures and fonts from the resources. */
export function loadPage(webview: vscode.Webview, extensionUri: vscode.Uri, name: string, resources: vscode.Uri[] = []): void {
  const dist = vscode.Uri.joinPath(extensionUri, 'dist');
  webview.options = { enableScripts: true, localResourceRoots: [dist, ...resources] };
  const nonce = randomBytes(16).toString('base64');
  const asset = (file: string) => webview.asWebviewUri(vscode.Uri.joinPath(dist, file)).toString();
  const strings = JSON.stringify(webviewStrings()).replace(/</g, '\\u003c');
  webview.html = `<!DOCTYPE html>
<html lang="${vscode.env.language}">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; img-src ${webview.cspSource}; font-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="${asset(`${name}.css`)}">
  <title>Noosphere</title>
</head>
<body>
  <script type="application/json" id="strings">${strings}</script>
  <script nonce="${nonce}" src="${asset(`${name}.js`)}"></script>
</body>
</html>`;
}
