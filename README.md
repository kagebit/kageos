# kageOS

A desktop that lives in your browser: the home of every kagebit project. Inspired by classic desktop
operating systems, with its own identity (Kage, the kagebit guardian, lives in the menu bar).

**Status:** v0.1.0. Window manager, Dock, Terminal and Files work; the other apps are
placeholders. Look: "Consola nocturna" (`design/mockups/a-consola.html`).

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
`help` lists the commands: `ls cd pwd cat echo mkdir touch rm mv cp clear history open neofetch dojo`.
Quotes, `~`, and one `>` or `>>` redirection; Tab completes, ↑ ↓ walk the history. It is its own small
parser over the virtual disk: nothing typed is ever evaluated as code. `dojo` (or the button) opens
shell-dojo in a new tab; its address is `VITE_SHELL_DOJO_URL` at build time (default: the private repo).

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
