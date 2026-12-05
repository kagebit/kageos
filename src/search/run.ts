// What choosing a result does. Search closes first, then the app gets the keyboard.
import { flushSync } from 'react-dom';
import { appInfo } from '../apps';
import { useEditor } from '../apps/Notes';
import { resetLayout } from '../apps/Settings';
import { useBoot } from '../boot/store';
import { insertText } from '../clipboard';
import { newNote } from '../components/MenuBar';
import { focusWindow } from '../focus';
import { useUi } from '../ui';
import { HOME } from '../vfs/core';
import { useFilesNav, useVfs } from '../vfs/store';
import { useWm } from '../wm/store';
import { baseOf, parentOf, type ActionId, type Item } from './results';

/** Picked in Search since the page loaded, newest first. Kept in memory only. */
export const picked: string[] = [];

const dispatch = () => useWm.getState().dispatch;
const launch = (app: string) => dispatch()({ type: 'launch', app, title: appInfo(app).title });
const fresh = (app: string) => dispatch()({ type: 'open', app, title: appInfo(app).title });
const focused = () => useWm.getState().state.focused;
const inFocused = <T extends HTMLElement>(selector: string) => document.querySelector<T>(`[data-win="${focused()}"] ${selector}`);

/** Closes Search, puts the change on screen at once, and gives the keyboard to the window that took focus. */
function leave(change: () => void, then?: () => void) {
  useUi.getState().close(false);
  flushSync(change);
  then?.();
  focusWindow(focused());
}

const openFile = (path: string) => leave(() => { useEditor.getState().open(path); launch('notes'); });
const showInFiles = (dir: string, select?: string) => leave(() => { useFilesNav.getState().go(dir, select); launch('files'); });

function runAction(action: ActionId) {
  const ui = useUi.getState();
  const id = focused();
  switch (action) {
    case 'note': return leave(newNote);
    case 'terminal': return leave(() => fresh('terminal'));
    case 'files': return leave(() => fresh('files'));
    case 'overview': return ui.open('overview');
    case 'close': return leave(() => { if (id) dispatch()({ type: 'close', id }); });
    case 'next': return leave(() => dispatch()({ type: 'cycle' }));
    case 'layout': return leave(resetLayout);
    // Destructive: Search never does it, it opens the confirmation in Settings.
    case 'reset-disk': return leave(() => launch('settings'), () => inFocused('[data-reset-disk]')?.click());
    case 'replay': ui.close(); return useBoot.getState().play();
  }
}

/** reveal: Ctrl+Enter, show a file or folder in its folder in Files. Throws if the disk refuses a new note. */
export function runItem(item: Item, reveal = false) {
  if (item.type === 'app' || item.type === 'file' || item.type === 'dir') picked.unshift(item.key);
  switch (item.type) {
    case 'app': return leave(() => launch(item.app));
    case 'file':
    case 'dir':
      if (reveal) return showInFiles(parentOf(item.path), baseOf(item.path));
      return item.type === 'dir' ? showInFiles(item.path) : openFile(item.path);
    case 'action': return runAction(item.action);
    case 'create': {
      const { fs, mutate } = useVfs.getState();
      mutate(() => { const dir = `${HOME}/notes`; if (!fs.exists(dir)) fs.mkdir(dir, true); fs.write(item.path, ''); });
      picked.unshift(`file:${item.path}`);
      return openFile(item.path);
    }
    case 'grep': return leave(() => launch('terminal'), () => {
      const input = inFocused<HTMLInputElement>('.term-input input');
      input?.select();
      insertText(input, item.command); // typed, not run: the person presses Enter
    });
  }
}
