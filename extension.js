const vscode = require('vscode');

// Extensions can't rename tabs directly, but VS Code has a setting that maps
// file globs to tab labels. Each nickname is one absolute path in that setting,
// so the setting is the only place nicknames are stored.
const SECTION = 'workbench.editor.customLabels';

// Wrap glob characters in brackets so a file like pages/[id].js matches literally.
const toPattern = (path) => path.replace(/[*?{}[\]]/g, '[$&]');
const toPath = (pattern) => pattern.replace(/\[([*?{}[\]])\]/g, '$1');

// Patterns the user wrote by hand, like **/index.js, are not nicknames.
const isNickname = (pattern) =>
  pattern.startsWith('/') && toPattern(toPath(pattern)) === pattern;

function readPatterns() {
  const info = vscode.workspace.getConfiguration(SECTION).inspect('patterns');
  return { ...info?.globalValue };
}

async function writePatterns(patterns) {
  const value = Object.keys(patterns).length ? patterns : undefined;
  await vscode.workspace
    .getConfiguration(SECTION)
    .update('patterns', value, vscode.ConfigurationTarget.Global);
}

// Menu clicks pass the tab's uri. The command palette passes nothing.
function targetUri(arg) {
  if (arg instanceof vscode.Uri) return arg;
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  return input?.uri ?? input?.modified;
}

function validate(value) {
  // VS Code silently ignores labels that fail this check.
  if (value.trim() && !/[a-zA-Z0-9]/.test(value)) {
    return 'VS Code needs at least one letter (a-z) or number in a tab label.';
  }
}

async function checkEnabled() {
  const config = vscode.workspace.getConfiguration(SECTION);
  if (config.get('enabled')) return;
  const pick = await vscode.window.showWarningMessage(
    'Nickname saved, but custom tab labels are turned off in your settings.',
    'Turn On'
  );
  if (pick) await config.update('enabled', true, vscode.ConfigurationTarget.Global);
}

async function setNickname(arg) {
  const uri = targetUri(arg);
  if (!uri || uri.scheme === 'untitled') {
    vscode.window.showInformationMessage('Only tabs with a saved file can have a nickname.');
    return;
  }
  const pattern = toPattern(uri.path);
  const nickname = await vscode.window.showInputBox({
    title: `Nickname for ${uri.path.split('/').pop()}`,
    prompt: 'Leave empty to go back to the file name.',
    value: readPatterns()[pattern] ?? '',
    validateInput: validate,
  });
  if (nickname === undefined) return;

  const patterns = readPatterns();
  if (nickname.trim()) patterns[pattern] = nickname.trim();
  else delete patterns[pattern];
  await writePatterns(patterns);
  if (nickname.trim()) checkEnabled();
}

async function removePattern(pattern) {
  const patterns = readPatterns();
  if (!(pattern in patterns)) return;
  delete patterns[pattern];
  await writePatterns(patterns);
}

async function removeNickname(arg) {
  const uri = targetUri(arg);
  if (uri) await removePattern(toPattern(uri.path));
}

function listNicknames() {
  const base = vscode.workspace.workspaceFolders?.[0]?.uri ?? vscode.Uri.file('/');
  const edit = { iconPath: new vscode.ThemeIcon('edit'), tooltip: 'Change' };
  const remove = { iconPath: new vscode.ThemeIcon('trash'), tooltip: 'Remove' };
  const items = () =>
    Object.entries(readPatterns())
      .filter(([pattern]) => isNickname(pattern))
      .map(([pattern, nickname]) => ({
        label: nickname,
        description: toPath(pattern),
        pattern,
        uri: base.with({ path: toPath(pattern) }),
        buttons: [edit, remove],
      }));

  const picker = vscode.window.createQuickPick();
  picker.placeholder = 'Pick a nickname to open its file';
  picker.matchOnDescription = true;
  picker.items = items();
  if (!picker.items.length) picker.placeholder = 'No nicknames yet. Right click a tab to add one.';
  picker.onDidAccept(() => {
    const [item] = picker.selectedItems;
    picker.hide();
    if (item) vscode.commands.executeCommand('vscode.open', item.uri);
  });
  picker.onDidTriggerItemButton(async ({ item, button }) => {
    if (button === edit) {
      picker.hide();
      await setNickname(item.uri);
    } else {
      await removePattern(item.pattern);
      picker.items = items();
    }
  });
  picker.onDidHide(() => picker.dispose());
  picker.show();
}

// Keep nicknames when a file, or a folder above it, is renamed or moved.
async function followRenames({ files }) {
  const patterns = readPatterns();
  let changed = false;
  for (const { oldUri, newUri } of files) {
    for (const [pattern, nickname] of Object.entries(patterns)) {
      if (!isNickname(pattern)) continue;
      const path = toPath(pattern);
      if (path !== oldUri.path && !path.startsWith(oldUri.path + '/')) continue;
      delete patterns[pattern];
      patterns[toPattern(newUri.path + path.slice(oldUri.path.length))] = nickname;
      changed = true;
    }
  }
  if (changed) await writePatterns(patterns);
}

// The Remove menu item only shows on tabs listed in this context key.
function updateMenu() {
  const paths = Object.keys(readPatterns())
    .filter(isNickname)
    .map(toPath)
    .flatMap((path) => [path, vscode.Uri.file(path).fsPath]);
  vscode.commands.executeCommand('setContext', 'tabNicknames.paths', paths);
}

function activate(context) {
  updateMenu();
  context.subscriptions.push(
    vscode.commands.registerCommand('tabNicknames.set', setNickname),
    vscode.commands.registerCommand('tabNicknames.remove', removeNickname),
    vscode.commands.registerCommand('tabNicknames.list', listNicknames),
    vscode.workspace.onDidRenameFiles(followRenames),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(SECTION)) updateMenu();
    })
  );
}

module.exports = { activate };
