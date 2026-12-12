// The kagebit four-column footer, in React. Same markup and classes as the kit's SiteFooter.astro
// (src/kit, pinned by sha256); the data (policy paths and labels) comes from the kit's legal.ts.
import { policiesColumn, type Column, type Lang } from '../kit/legal';
import { T } from '../i18n';
import { Logo } from './Logo';

export function SiteFooter({ lang }: { lang: Lang }) {
  const t = T[lang];
  const columns: Column[] = [
    { title: 'kageOS', links: [[t.openDesktop, lang === 'es' ? '/?lang=es' : '/']] },
    // No external links yet: the repositories are private until they are published.
    policiesColumn(lang),
  ];
  return (
    <footer className="kit-foot">
      {/* the wordmark alone: the seal is already in the header or the About window (manual §02) */}
      <div className="kit-in foot-logo"><Logo kind="wordmark" label="kagebit" /></div>
      <div className="kit-in">
        <nav className="kit-cols" aria-label={t.footerLabel}>
          {columns.map((c) => (
            <div key={c.title}>
              <p className="kit-title">{c.title}</p>
              <ul>{c.links.map(([text, href]) => <li key={href}><a href={href}>{text}</a></li>)}</ul>
            </div>
          ))}
        </nav>
        <p className="kit-note">{t.footerNote}</p>
      </div>
    </footer>
  );
}
