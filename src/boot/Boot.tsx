import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useReducedMotion } from 'motion/react';
import { Hills } from '../components/Hills';
import { Logo } from '../components/Logo';
import { useMoon } from '../moon';
import { BOOT_MS, STILL_MS, skips, useBoot } from './store';

/** The key that skipped is eaten until it is released, so its auto-repeat never reaches a window either. */
function swallowUntilReleased(code: string) {
  const types = ['keydown', 'keyup'] as const;
  const off = () => { for (const t of types) window.removeEventListener(t, eat, true); window.removeEventListener('blur', off); };
  function eat(e: KeyboardEvent) {
    if (e.code !== code) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'keyup') off();
  }
  for (const t of types) window.addEventListener(t, eat, true);
  window.addEventListener('blur', off);
}

/** The mascot at full size, with the brand's own shapes (kagebit's Kage: only the eyes change). */
function BootKage() {
  return (
    <svg viewBox="54 6 512 512" aria-hidden="true">
      <defs>
        <path id="boot-shape" d="M262 112C270 96 296 92 304 110C322 150 396 226 396 322C396 394 334 440 256 440C178 440 116 394 116 322C116 240 222 196 262 112Z" />
        <clipPath id="boot-clip"><use href="#boot-shape" /></clipPath>
        <linearGradient id="boot-fade" x1="150" y1="90" x2="370" y2="440" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" /><stop offset="0.55" stopColor="#fff" stopOpacity="0.55" /><stop offset="1" stopColor="#fff" stopOpacity="0.2" />
        </linearGradient>
        <mask id="boot-rim" maskUnits="userSpaceOnUse" x="100" y="80" width="320" height="380"><rect x="100" y="80" width="320" height="380" fill="url(#boot-fade)" /></mask>
      </defs>
      <use href="#boot-shape" fill="var(--kage-body)" />
      <g clipPath="url(#boot-clip)" mask="url(#boot-rim)"><use href="#boot-shape" fill="none" stroke="var(--kage-rim)" strokeWidth="16" /></g>
      <g fill="var(--scarf)">
        <path d="M450 282C466 274 482 280 498 268L502 298C488 306 474 302 460 310Z" opacity="0.82" />
        <path d="M378 300C404 290 428 298 450 282L460 310C438 324 408 318 384 330Z" />
        <g clipPath="url(#boot-clip)"><path d="M100 292Q256 344 412 292L412 322Q256 374 100 322Z" /></g>
        <ellipse cx="383" cy="315" rx="12" ry="18" transform="rotate(-14 383 315)" />
      </g>
      <g className="boot-asleep">
        <path d="M196 240H236M284 240H324" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
        <path d="M352 150h22l-22 26h22M394 88h30l-30 36h30" fill="none" stroke="var(--kage)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="boot-eyes" fill="#fff"><ellipse cx="216" cy="232" rx="22" ry="33" /><ellipse cx="304" cy="232" rx="22" ry="33" /></g>
    </svg>
  );
}

const HILL_KAGE = 72; // px, as .tiny-kage in app.css

/** Kage sleeps on the desktop's own wallpaper, wakes, floats with the name and flies down to its hill.
 *  A pure CSS timeline (styles/boot.css); the desktop is already mounted underneath. */
export function Boot() {
  const end = useBoot((s) => s.end);
  const still = useReducedMotion() ?? false;
  const box = useRef<HTMLDivElement>(null);
  const moon = useMoon.getState();
  const size = Math.round(Math.min(300, window.innerHeight / 3));

  useLayoutEffect(() => { // listening from the first painted frame
    box.current?.focus();
    const timer = setTimeout(end, still ? STILL_MS : BOOT_MS);
    const onKey = (e: KeyboardEvent) => {
      if (!skips(e.key)) return;
      e.stopImmediatePropagation(); // no window, menu or shortcut sees it
      if (!(e.ctrlKey || e.metaKey || /^F\d+$/.test(e.key))) e.preventDefault(); // reload and friends still work
      swallowUntilReleased(e.code);
      end();
    };
    window.addEventListener('keydown', onKey, true);
    return () => { clearTimeout(timer); window.removeEventListener('keydown', onKey, true); };
  }, [end, still]);

  return (
    <div ref={box} className={`boot${still ? ' still' : ''}`} role="dialog" aria-modal="true" aria-label="Starting kageOS" tabIndex={-1}
      style={{ '--k': `${size}px`, '--s': HILL_KAGE / size, '--mx': moon.x, '--my': moon.y } as CSSProperties}
      onClick={end} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); end(); }}>
      <div className="boot-sky" aria-hidden="true"><span className="boot-moon" /><Hills /><span className="boot-veil" /></div>
      <span className="boot-shadow" aria-hidden="true" />
      <div className="boot-kage"><BootKage /></div>
      <div className="boot-title"><h1>kageOS</h1><p>A desktop that lives in your browser.</p><Logo label="kagebit" className="boot-logo" /></div>
      <button className="boot-skip" aria-keyshortcuts="Escape">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" className="t" /><circle cx="12" cy="12" r="9" className="v" pathLength="100" /></svg>
        <span>Skip</span> <kbd>Esc</kbd> <small>or click, or any key</small>
      </button>
    </div>
  );
}
