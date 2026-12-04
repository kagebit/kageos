# kageOS

[Español](README.es.md)

A desktop that lives in your browser: the home of every kagebit project. Inspired by classic desktop
operating systems, with its own identity (Kage, the kagebit guardian, lives in the menu bar).

**Status:** v0.2.0, no public deployment. Every app in the Dock works: Terminal, Files, Notes, Kage Guard,
Compose City, Browser, Activity Monitor, Music, Settings and About. The menu bar menus, a right-click menu
and copy and paste with your computer's clipboard work too. Look: "Consola nocturna" (`design/mockups/a-consola.html`).

## Run it
```
npm ci
npm run dev        # http://127.0.0.1:4401
npm test           # reducer, virtual file system, shell (vitest)
npm run build
npx playwright test   # after the build: Terminal, Files, persistence, no network
```

Serve the production build (`dist/`) as a single-page app: unknown paths without an extension, such as
`/es/privacy/`, must answer with `index.html`. `public/_headers` holds the response headers for the host.

## Files stay in your browser
The virtual disk lives in this browser's IndexedDB (`src/vfs/`). If IndexedDB is not available it runs in
memory and the menu bar says "Not saved". Files dropped or imported from your computer are read in the
page (text only, 256 KB each) and never uploaded. The production build ships a Content Security Policy
with `connect-src 'none'`: kageOS makes no network requests.

## Terminal (kagesh)
`help` lists the commands (`man NAME` explains one): files (`ls -l tree cd pwd cat less head tail mkdir touch
rm rmdir mv cp stat du find`), text (`grep wc sort uniq echo`), the system (`ps top kill free df uptime date
whoami uname neofetch`), and `edit FILE` (opens Notes), `copy` (to your clipboard), `open`, `dojo`.
Quotes, `~`, pipes (`cat notes/welcome.md | grep Kage | wc -l`) and one `>` or `>>` at the end; Tab completes, ↑ ↓ walk the history. It is its own small
parser over the virtual disk: nothing typed is ever evaluated as code. `dojo` (or the button) opens
shell-dojo in a new tab; its address is `VITE_SHELL_DOJO_URL` at build time (default: the private repo).

Copy and paste: select text and press Ctrl+Shift+C (or use the right-click menu), Ctrl+Shift+V or Ctrl+V to
paste. The browser asks once before kageOS may read your clipboard; it only works over https or localhost.

## Activity Monitor
What the page really uses: frame rate (and stutters over 50 ms), the JavaScript heap (Chromium only), the
kageOS disk and the browser's storage quota, and the open windows (Quit closes one). Browsers do not report
CPU load, so it is not shown.

## Window manager
Drag a window by its title bar, resize it from any edge or corner, drop it on the left or right screen edge
to fill that half, or on the top edge to maximize. Double-click the title bar to maximize or restore.
The Dock opens an app, or brings its window back if it is already open.

Shortcuts: Ctrl/Cmd+W close, Ctrl/Cmd+M minimize, Ctrl+Tab next window. A browser tab keeps Ctrl+W and
Ctrl+Tab for itself, so the same work with Alt: Alt+W, Alt+M, Alt+` next, Alt+←/→ halves, Alt+↑ maximize,
Alt+↓ restore.

## Measuring FPS while dragging
```
npm run build && npm run fps              # headless (a smoke test, not a real display)
HEADED=1 npm run build && HEADED=1 npm run fps   # a visible browser window: the number that matters
```
It drags the Terminal along a circle for 5 s (`DRAG_SECONDS` to change it) and prints average FPS,
p95 frame time, long frames (> 20 ms) and whether the window really followed the pointer.

## Licences
Code: MIT (`LICENSE`). Fonts: Geist and Geist Mono, SIL OFL 1.1, via @fontsource 5.3.0 (mockup fonts and
their licence texts: `design/mockups/FONTS.md`). The Kage name, the kagebit name and the mascot are not
covered by the code licence. Nothing from Apple is used: no logo, no San Francisco font, no icons.
