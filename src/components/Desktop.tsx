import { useLayoutEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { keyToAction, workArea, type Rect, type snapTarget } from '../wm/reducer';
import { useWm } from '../wm/store';
import { Boot } from '../boot/Boot';
import { useBoot } from '../boot/store';
import { overviewLayout } from '../overview/layout';
import { Overview } from '../overview/Overview';
import { Search } from '../search/Search';
import { panelShortcut, useUi } from '../ui';
import { Dock } from './Dock';
import { Hills } from './Hills';
import { IconSprite } from './Icons';
import { MenuBar, newNote } from './MenuBar';
import { ContextMenu, SEP, useContextMenu } from './ContextMenu';
import { WindowView } from './Window';

type Snap = ReturnType<typeof snapTarget>;

function ghostRect(snap: Snap, vp: { w: number; h: number }): Rect | null {
  if (!snap) return null;
  const wa = workArea(vp);
  if (snap === 'max') return wa;
  return { ...wa, x: snap === 'left' ? 0 : wa.w / 2, w: wa.w / 2 };
}

function Wallpaper() {
  return (
    <div className="wall" aria-hidden="true">
      <span className="moon" />
      <Hills />
      <svg className="tiny-kage" viewBox="54 6 512 512">
        <use href="#kage-bare" />
        <g className="eyes" fill="#FFFFFF"><ellipse cx="216" cy="232" rx="22" ry="33" /><ellipse cx="304" cy="232" rx="22" ry="33" /></g>
      </svg>
    </div>
  );
}

export function Desktop() {
  const { state, dispatch } = useWm();
  const [snap, setSnap] = useState<Snap>(null);
  const booting = useBoot((s) => s.playing);
  const panel = useUi((s) => s.panel);

  // Search and the Overview, before any app sees the keys. Layout effects, not passive ones: the Terminal's prompt
  // takes the focus (autoFocus) when the DOM is committed, and a passive effect only runs after the first paint,
  // so a key pressed in between reached the prompt with no shortcut listening (Ctrl+K opened nothing).
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useBoot.getState().playing) return;
      const p = panelShortcut({ key: e.key, code: e.code, ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey, shift: e.shiftKey });
      if (!p) return;
      e.preventDefault(); // also while held: the browser has its own Ctrl+K
      e.stopPropagation();
      if (e.repeat) return;
      useContextMenu.getState().hide();
      useUi.getState().toggle(p);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useLayoutEffect(() => {
    const onResize =() => dispatch({ type: 'viewport', w: window.innerWidth, h: window.innerHeight });
    const onKey = (e: KeyboardEvent) => {
      if (useBoot.getState().playing || useUi.getState().panel) return;
      const a = keyToAction(useWm.getState().state, { key: e.key, ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey, shift: e.shiftKey });
      if (a) { e.preventDefault(); dispatch(a); }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('resize', onResize); window.removeEventListener('keydown', onKey); };
  }, [dispatch]);

  const ghost = ghostRect(snap, state.vp);
  const selected = useUi((s) => s.selected);
  const overview = panel === 'overview' ? overviewLayout(state, state.vp, selected) : null;
  const launch = (app: string, title: string) => dispatch({ type: 'launch', app, title });
  // Right-click on the wallpaper: the desktop's own menu. Inside a window each app decides.
  const desktopMenu = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('.win-frame, .menubar, .dock, .ctx-layer')) return;
    e.preventDefault();
    useContextMenu.getState().show(e.clientX, e.clientY, [
      { label: 'New Terminal', action: () => dispatch({ type: 'open', app: 'terminal', title: 'Terminal' }) },
      { label: 'New note', action: () => newNote() },
      { label: 'Files', action: () => launch('files', 'Files') },
      SEP,
      { label: 'Activity Monitor', action: () => launch('monitor', 'Activity Monitor') },
      { label: 'Settings', action: () => launch('settings', 'Settings') },
      { label: 'About kageOS', action: () => launch('about', 'About') },
    ]);
  };
  return (
    <div className={`desktop${booting ? ' booting' : ''}${overview ? ' overview' : ''}`} onContextMenu={desktopMenu}>
      <IconSprite />
      <Wallpaper />
      {/* Loaded and visible under the startup, but out of reach until it ends. */}
      <div inert={booting}>
        <MenuBar />
        {overview && <div className="ov-dim" />}
        <main aria-label="Desktop" inert={panel === 'search'}>
          <AnimatePresence>
            {/* A stable DOM order (creation): raising a window only changes its z-index, so focus inside stays put. */}
            {Object.values(state.windows).map((w) => (
              <WindowView key={w.id} win={w} z={10 + state.order.indexOf(w.id)} focused={state.focused === w.id} card={overview?.cards.find((c) => c.id === w.id)} onSnapPreview={setSnap} />
            ))}
          </AnimatePresence>
        </main>
        {ghost && <div className="snap-ghost" style={{ left: ghost.x, top: ghost.y, width: ghost.w, height: ghost.h }} />}
        <div inert={panel !== null}><Dock /></div>
        {overview && <Overview layout={overview} />}
        <ContextMenu />
      </div>
      {panel === 'search' && <Search />}
      {booting && <Boot />}
    </div>
  );
}
