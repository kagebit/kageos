# kageOS

[Español](README.es.md)

A desktop that lives in your browser: the home of every kagebit project. Inspired by classic desktop
operating systems, with its own identity (Kage, the kagebit guardian, lives in the menu bar).

[![Video: the desktop opens in a browser tab, the terminal and the apps work, and dragging the moon moves every shadow](docs/media/demo-en.webp)](docs/media/demo-en.mp4)

<sub>14 s. Click it to open the video with sound.</sub>

**Status:** v1.0.0, live at [kagebit-os.pages.dev](https://kagebit-os.pages.dev). Every app in the Dock works: Terminal, Files, Notes, Kage Guard,
Compose City, Browser, System Monitor, Music, Settings and About. The menu bar menus, a right-click menu
and copy and paste with your computer's clipboard work too. Look: "Consola nocturna" (`design/mockups/a-consola.html`).

![kageOS desktop: Terminal and Notes open, the moon, the hills and Kage](docs/media/readme-hero.png)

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

## Startup, Search and Overview
- **Startup:** on the first visit only, Kage wakes on the desktop's wallpaper and flies to its hill (2.4 s).
  Click, Skip, Esc or any key (not Tab or a modifier alone) ends it, and nothing reaches the windows. With
  reduced motion it is a still frame of 0.6 s and a fade. `kageos:boot` in localStorage remembers it (if
  storage is blocked it never plays); Settings and Search can replay it.
- **Search** (Ctrl+K, Ctrl+Space or the menu bar): apps, files of the virtual disk (name, path and text)
  with a preview, and actions. ↑ ↓ move, Enter opens, Ctrl+Enter shows in Files, Tab jumps to the next
  group, `>` lists only actions, `~` only files, Esc closes and gives the keyboard back. Resetting the disk
  only opens its confirmation in Settings.
- **Overview** (Alt+O, the menu bar or Search): every window at once in opening order, minimized ones
  apart. Arrows move, Enter shows, 1–9 jump to that window, Del closes, Esc goes back as it was. Past 8
  windows the grid gets denser, then scrolls by screenfuls (arrows or wheel).

## Files stay in your browser
The virtual disk lives in this browser's IndexedDB (`src/vfs/`). If IndexedDB is not available it runs in
memory and the menu bar says "Not saved". Files dropped or imported from your computer are read in the
page (text only, 256 KB each) and never uploaded. The production build ships a Content Security Policy
with `connect-src 'none'`: kageOS makes no network requests.

## Terminal (kagesh)
`help` lists the commands (`man NAME` explains one): files (`ls -l tree cd pwd cat less head tail mkdir touch
rm rmdir mv cp stat du find`), text (`grep [-r] wc sort uniq echo`), the system (`ps top kill free df uptime date
whoami uname neofetch`), and `edit FILE` (opens Notes), `copy` (to your clipboard), `open`, `dojo`.
Quotes, `~`, pipes (`cat notes/welcome.md | grep Kage | wc -l`) and one `>` or `>>` at the end; Tab completes, ↑ ↓ walk the history. It is its own small
parser over the virtual disk: nothing typed is ever evaluated as code. `dojo` (or the button) opens
shell-dojo in a new tab; its address is `VITE_SHELL_DOJO_URL` at build time (default: the private repo).

Copy and paste: select text and press Ctrl+Shift+C (or use the right-click menu), Ctrl+Shift+V or Ctrl+V to
paste. The browser asks once before kageOS may read your clipboard; it only works over https or localhost.

## System Monitor
What the page really uses: frame rate (and stutters over 50 ms), the JavaScript heap (Chromium only), the
kageOS disk and the browser's storage quota, and the open windows (Quit closes one). Browsers do not report
CPU load, so it is not shown.

## Window manager
Drag a window by its title bar, resize it from any edge or corner, drop it on the left or right screen edge
to fill that half, or on the top edge to maximize. Double-click the title bar to maximize or restore.
The Dock opens an app, or brings its window back if it is already open.

Shortcuts: Ctrl+K or Ctrl+Space search, Alt+O Overview, Ctrl+W close, Ctrl+M minimize, Ctrl+Tab next window. A browser tab keeps Ctrl+W and
Ctrl+Tab for itself, so the same work with Alt: Alt+W, Alt+M, Alt+` next, Alt+←/→ halves, Alt+↑ maximize,
Alt+↓ restore.

## Measuring FPS
`npm run fps` measures the built app in three scenarios: the startup (first visit), dragging a window and
opening and closing the Overview with eight windows. Only a run in a visible window on real graphics counts.
On Windows with the repository in WSL:

1. In WSL: `cd ~/kagebit/kageos && npm run build && npx vite preview --host 127.0.0.1 --port 4471 --strictPort` (leave it running).
2. In PowerShell: `$env:HEADED='1'; $env:BASE_URL='http://127.0.0.1:4471/'; node \\wsl.localhost\Debian\home\nox\kagebit\kageos\scripts\fps.mjs`
3. Chrome opens for about 20 s: keep it in sight and do not touch the mouse or keyboard.
4. Read `avgFps`, `p95FrameMs` and `longFrames` under `boot`, `drag` and `overview`; with a `warning` line the run does not count.
5. Stop the preview with Ctrl+C. Elsewhere: `HEADED=1 npm run fps` after the build.

## Licences
Code: MIT (`LICENSE`). Fonts: Hanken Grotesk and JetBrains Mono, the kagebit brand typefaces, SIL OFL 1.1
(`src/fonts/`, licence texts in `public/licenses/`; mockup fonts: `design/mockups/FONTS.md`). The Kage name, the kagebit name and the mascot are not
covered by the code licence. No logo, font, icon or product name of any operating system vendor is used.
