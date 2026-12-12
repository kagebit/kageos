import { Logo } from '../components/Logo';
import { SiteFooter } from '../components/SiteFooter';
import { T } from '../i18n';
import { VERSION } from '../shell/commands';

const SHORTCUTS: [string, string][] = [
  ['Ctrl+K or Ctrl+Space', 'search apps, files and actions'],
  ['Alt+O', 'Overview: every window at once'],
  ['Alt+W or Ctrl/Cmd+W', 'close the window'],
  ['Alt+M or Ctrl/Cmd+M', 'minimize'],
  ['Alt+` or Ctrl+Tab', 'next window'],
  ['Alt+← / Alt+→', 'left or right half'],
  ['Alt+↑ / Alt+↓', 'maximize / restore'],
  ['Right-click', 'menu of the Terminal and the desktop'],
  ['Ctrl+Shift+C / Ctrl+Shift+V', 'copy and paste in the Terminal'],
  ['Ctrl+S', 'save now in Notes (it also saves as you type)'],
];

/** About: what kageOS is, the shortcuts, and the site footer with the policy pages. */
export function About() {
  const t = T.en; // the desktop is in English for now
  return (
    <div className="about">
      <Logo label="kagebit" className="about-logo" />
      <h2>{t.about} <small className="mon-note">version {VERSION}</small></h2>
      <p>{t.aboutBody}</p>
      <h3 id="shortcuts" tabIndex={-1}>Keyboard shortcuts</h3>
      <dl className="keys">
        {SHORTCUTS.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}
      </dl>
      <SiteFooter lang="en" />
    </div>
  );
}
