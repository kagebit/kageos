// A policy page: the kit's LegalPage.astro body (same classes), in React, with the site footer.
import { useEffect } from 'react';
import { DRAFT, LEGAL_PAGES, legalPath, otherLang, type Lang, type LegalPage } from '../kit/legal';
import { Logo } from '../components/Logo';
import { SiteFooter } from '../components/SiteFooter';
import { PAGES } from './pages';

/** Which policy page a path is, if any. */
export function findLegal(pathname: string): { lang: Lang; page: LegalPage } | null {
  const p = pathname.endsWith('/') ? pathname : `${pathname}/`;
  for (const lang of ['en', 'es'] as const) for (const page of LEGAL_PAGES) if (legalPath(lang, page) === p) return { lang, page };
  return null;
}

export function LegalView({ lang, page }: { lang: Lang; page: LegalPage }) {
  const def = PAGES[lang][page];
  const [alt, altHref] = otherLang(lang, page);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${def.title} · kageOS`;
  }, [lang, def.title]);
  return (
    <div className="page legal-page">
      <header className="legal-top"><Logo label="kagebit" className="legal-logo" /><a href={lang === 'es' ? '/?lang=es' : '/'}>kageOS</a></header>
      <main>
        <article className="kit-legal">
          <p className="kit-alt"><a href={altHref} lang={alt} hrefLang={alt}>{alt === 'es' ? 'Leer en español' : 'Read in English'}</a></p>
          <h1>{def.title}</h1>
          <p className="kit-draft" role="note">{DRAFT[lang]}</p>
          {def.body}
        </article>
      </main>
      <SiteFooter lang={lang} />
    </div>
  );
}
