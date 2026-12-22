// Runs test/suite/index.js inside a real VS Code with a throwaway profile.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const code = process.env.VSCODE_BIN || '/snap/code/current/usr/share/code/code';
const root = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tabnick-'));
const workspace = path.join(tmp, 'ws');
const files = ['src/index.js', 'src/other.js', 'pages/[id].js', 'pages/{a}/b.js', 'pages/i.js', 'README.md'];
for (const file of files) {
  fs.mkdirSync(path.dirname(path.join(workspace, file)), { recursive: true });
  fs.writeFileSync(path.join(workspace, file), '// test\n');
}
const user = path.join(tmp, 'user', 'User');
fs.mkdirSync(user, { recursive: true });
fs.writeFileSync(
  path.join(user, 'settings.json'),
  `{
  // keep this comment
  "workbench.editor.customLabels.patterns": { "**/README.md": "handwritten" }
}\n`
);

const env = { ...process.env, TEST_SETTINGS: path.join(user, 'settings.json') };
delete env.ELECTRON_RUN_AS_NODE;
const result = spawnSync(
  code,
  [
    workspace,
    '--ozone-platform=headless', '--disable-gpu', '--no-sandbox',
    '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes',
    '--disable-updates', '--disable-telemetry',
    `--user-data-dir=${path.join(tmp, 'user')}`,
    `--extensions-dir=${path.join(tmp, 'ext')}`,
    `--extensionDevelopmentPath=${root}`,
    `--extensionTestsPath=${path.join(__dirname, 'suite')}`,
  ],
  { env, encoding: 'utf8', timeout: 55000, killSignal: 'SIGKILL' }
);
const output = (result.stdout || '') + (result.stderr || '');
console.log(process.env.VERBOSE ? output : output.split('\n').filter((l) => /\[t\]/.test(l)).join('\n'));
if (result.error) console.error(result.error.message);
if (result.status !== 0) console.error(`exit ${result.status}, rerun with VERBOSE=1 for the full log`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(result.status ?? 1);
