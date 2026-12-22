const assert = require('assert');
const fs = require('fs');
const vscode = require('vscode');

const folder = () => vscode.workspace.workspaceFolders[0].uri;
const uri = (file) => vscode.Uri.joinPath(folder(), file);
const run = (cmd, ...args) => vscode.commands.executeCommand(`tabNicknames.${cmd}`, ...args);
const label = (file) =>
  vscode.window.tabGroups.all
    .flatMap((g) => g.tabs)
    .find((t) => t.input?.uri?.path === uri(file).path)?.label;

async function expectLabel(file, wanted) {
  for (let i = 0; i < 40 && label(file) !== wanted; i++) await new Promise((r) => setTimeout(r, 50));
  assert.strictEqual(label(file), wanted);
}
async function nickname(file, value) {
  vscode.window.showInputBox = async () => value;
  await run('set', file && uri(file));
}

const tests = {
  async 'nickname from the tab menu shows on the tab'() {
    await nickname('src/index.js', 'login page');
    await expectLabel('src/index.js', 'login page');
    await expectLabel('src/other.js', 'other.js');
  },
  async 'palette uses the active tab and prefills the old nickname'() {
    await vscode.window.showTextDocument(uri('src/index.js'), { preview: false });
    let prefill;
    vscode.window.showInputBox = async (o) => ((prefill = o.value), 'sign in');
    await run('set');
    assert.strictEqual(prefill, 'login page');
    await expectLabel('src/index.js', 'sign in');
  },
  async 'escape changes nothing'() {
    await nickname('src/index.js', undefined);
    await expectLabel('src/index.js', 'sign in');
  },
  async 'glob characters in paths match literally'() {
    await nickname('pages/[id].js', 'user page');
    await nickname('pages/{a}/b.js', 'braces');
    await expectLabel('pages/[id].js', 'user page');
    await expectLabel('pages/{a}/b.js', 'braces');
    await expectLabel('pages/i.js', 'i.js');
  },
  async 'nickname beats a handwritten pattern, removing it brings that back'() {
    await expectLabel('README.md', 'handwritten');
    await nickname('README.md', 'docs');
    await expectLabel('README.md', 'docs');
    await run('remove', uri('README.md'));
    await expectLabel('README.md', 'handwritten');
  },
  async 'nickname follows a file rename'() {
    const edit = new vscode.WorkspaceEdit();
    edit.renameFile(uri('src/index.js'), uri('src/main.js'));
    assert(await vscode.workspace.applyEdit(edit));
    await expectLabel('src/main.js', 'sign in');
  },
  async 'nickname follows a folder rename'() {
    const edit = new vscode.WorkspaceEdit();
    edit.renameFile(uri('src'), uri('lib'));
    assert(await vscode.workspace.applyEdit(edit));
    await expectLabel('lib/main.js', 'sign in');
  },
  async 'empty nickname resets the tab'() {
    await nickname('lib/main.js', '  ');
    await expectLabel('lib/main.js', 'main.js');
  },
  async 'labels VS Code would ignore are rejected'() {
    let validate;
    vscode.window.showInputBox = async (o) => void (validate = o.validateInput);
    await run('set', uri('lib/main.js'));
    assert(validate('!!!'));
    assert(!validate('ok'));
    assert(!validate(''));
  },
  async 'list shows nicknames only, and its remove button works'() {
    const real = vscode.window.createQuickPick;
    let picker, press;
    vscode.window.createQuickPick = () => {
      picker = real();
      const on = picker.onDidTriggerItemButton;
      Object.defineProperty(picker, 'onDidTriggerItemButton', { value: (f) => ((press = f), on(f)) });
      return picker;
    };
    await run('list');
    assert.deepStrictEqual(picker.items.map((i) => i.label).sort(), ['braces', 'user page']);
    const item = picker.items.find((i) => i.label === 'braces');
    await press({ item, button: item.buttons[1] });
    assert.deepStrictEqual(picker.items.map((i) => i.label), ['user page']);
    await expectLabel('pages/{a}/b.js', 'b.js');
    picker.hide();
  },
  async 'settings.json keeps its comments and handwritten patterns'() {
    const text = fs.readFileSync(process.env.TEST_SETTINGS, 'utf8');
    assert(text.includes('// keep this comment') && text.includes('**/README.md'), text);
  },
};

exports.run = async () => {
  for (const file of ['src/index.js', 'src/other.js', 'pages/[id].js', 'pages/{a}/b.js', 'pages/i.js', 'README.md']) {
    await vscode.window.showTextDocument(uri(file), { preview: false });
  }
  let failed = 0;
  for (const [name, test] of Object.entries(tests)) {
    try {
      await test();
      console.log(`[t] ok   ${name}`);
    } catch (e) {
      failed++;
      console.log(`[t] FAIL ${name}: ${String(e.message).replace(/\s+/g, ' ')}`);
    }
  }
  if (failed) throw new Error(`${failed} failed`);
};
