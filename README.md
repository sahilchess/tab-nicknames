# Tab Nicknames

Got five tabs all called `index.js`? Right click one, hit **Nickname Tab...**, and call it whatever you want. The actual file doesn't get renamed.

- **Nickname Tab...** sets or changes a nickname. Leave it empty to go back to the file name.
- **Remove Tab Nickname** only shows up on tabs that have one.
- **Tab Nicknames: Show All Nicknames** (command palette) lists every nickname. Pick one to open the file, or use the buttons to change or remove it.

Nicknames stick around after a restart, and they follow the file if you rename or move it inside VS Code.

## How it works

VS Code doesn't let extensions rename tabs, but it does have a setting called `workbench.editor.customLabels.patterns` that maps file paths to tab labels. This extension fills in that setting in your user settings, so nothing gets added to your project. The nickname also shows up in Ctrl+P and the Open Editors list.

If you uninstall the extension the nicknames stay, since they're just settings. Remove them from Show All Nicknames first, or delete them from `settings.json`.

## Limits

- Unsaved "Untitled" tabs can't have nicknames because they have no file path yet.
- Nicknames need at least one letter (a-z) or number. That's a VS Code rule, so emoji alone won't work, but emoji plus text is fine.
- If you move a file outside VS Code (like with `mv`), it loses its nickname.

## Working on it

No build step. Open this folder in VS Code and press F5, or:

```
npm test          # runs in a real headless VS Code, set VSCODE_BIN if yours isn't the snap
npm run package   # makes the .vsix
```
