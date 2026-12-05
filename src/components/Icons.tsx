// kageOS icon set: drawn for this project (24 px grid, 2 px stroke). Kage is kagebit's mascot (_hq/brand/kage.svg).
export function IconSprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <g id="kage-bare">
          <path d="M262 112C270 96 296 92 304 110C322 150 396 226 396 322C396 394 334 440 256 440C178 440 116 394 116 322C116 240 222 196 262 112Z" fill="var(--kage-body)" stroke="var(--kage-rim)" strokeWidth="14" />
          <g fill="#FF3B5C">
            <path d="M450 282C466 274 482 280 498 268L502 298C488 306 474 302 460 310Z" opacity=".82" />
            <path d="M378 300C404 290 428 298 450 282L460 310C438 324 408 318 384 330Z" />
            <path d="M112 296Q256 344 404 296L406 324Q256 372 110 324Z" />
          </g>
        </g>
        <symbol id="kage" viewBox="54 6 512 512">
          <use href="#kage-bare" />
          <g fill="#FFFFFF"><ellipse cx="216" cy="232" rx="22" ry="33" /><ellipse cx="304" cy="232" rx="22" ry="33" /></g>
        </symbol>
        <symbol id="i-term" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M7 10l3 2.5L7 15M12 15h5" /></symbol>
        <symbol id="i-files" viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" /></symbol>
        <symbol id="i-notes" viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2.5" /><path d="M8.5 8h7M8.5 12h7M8.5 16h4" /></symbol>
        <symbol id="i-guard" viewBox="0 0 24 24"><path d="M12.4 3.2c.4-.7 1.4-.8 1.7 0C15 5.6 19 9 19 13.6 19 17.3 16 20 12 20s-7-2.7-7-6.4c0-3.8 5.6-6.2 7.4-10.4z" /><path d="M10 12.5v1.5M14 12.5v1.5" /></symbol>
        <symbol id="i-city" viewBox="0 0 24 24"><path d="M3 20h18M4.5 20v-8h4v8M10 20V6h4.5v14M16 20v-10h3.5v10" /></symbol>
        <symbol id="i-browser" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17" /></symbol>
        <symbol id="i-monitor" viewBox="0 0 24 24"><path d="M3 13h4l2.5-6 4 11 2.5-5H21" /></symbol>
        <symbol id="i-settings" viewBox="0 0 24 24"><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2.2" /><circle cx="15" cy="17" r="2.2" /></symbol>
        <symbol id="i-music" viewBox="0 0 24 24"><path d="M9 18V6.5l10-2V16" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></symbol>
        <symbol id="i-about" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.6v.1" /></symbol>
        <symbol id="i-search" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></symbol>
        <symbol id="i-overview" viewBox="0 0 24 24"><rect x="3" y="5" width="8" height="6" rx="1.5" /><rect x="13" y="5" width="8" height="6" rx="1.5" /><rect x="3" y="13" width="8" height="6" rx="1.5" /><rect x="13" y="13" width="8" height="6" rx="1.5" /></symbol>
        <symbol id="i-doc" viewBox="0 0 24 24"><path d="M7.5 3H14l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 19.5v-15A1.5 1.5 0 0 1 7.5 3z" /><path d="M13.5 3.5V8.5H18.5M9.5 13h6M9.5 17h6" /></symbol>
        <symbol id="i-theme" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5" /><path d="M12 4.5a7.5 7.5 0 0 1 0 15z" fill="currentColor" /></symbol>
      </defs>
    </svg>
  );
}

export const Icon = ({ name, className = 'ico' }: { name: string; className?: string }) => (
  <svg className={className} aria-hidden="true"><use href={`#${name}`} /></svg>
);
