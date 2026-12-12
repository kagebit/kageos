// The shared site kit (src/kit) is a copy of _hq/kit/site made by _hq/scripts/sync-site-kit.sh.
// Edit it there, sync every site and paste the hashes the script prints: a local edit fails here.
// kageOS is React, not Astro: it uses legal.ts as is and ports the two .astro components' markup and
// styles (src/components/SiteFooter.tsx, src/legal/LegalView.tsx, src/styles/pages.css).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { LEGAL_PAGES, legalPath, policiesColumn } from '../src/kit/legal';
import { PAGES } from '../src/legal/pages';
import { findLegal } from '../src/legal/LegalView';

const PINNED: Record<string, string> = {
  'legal.ts': 'b3eef1be850a120c2739c45848d5a5f74d2288153ac9cf005efe3b1a7e9b9e94',
  'LegalPage.astro': '5674bf098e3686d34b19f16719140ba9b5fd0c87b78485feac3020b90ebbc5a8',
  'SiteFooter.astro': 'ef196f032eae53b40de0043cdc3e8a70b69d89269f58d4dd1b822e925f2c6d8a',
};
const kit = new URL('../src/kit/', import.meta.url);
const text = (lang: 'en' | 'es', page: (typeof LEGAL_PAGES)[number]) => renderToStaticMarkup(<>{PAGES[lang][page].body}</>).replaceAll('&#x27;', "'");

describe('shared site kit', () => {
  test('src/kit holds exactly the pinned files, unchanged', () => {
    expect(readdirSync(kit).sort()).toEqual(Object.keys(PINNED).sort());
    for (const [file, sum] of Object.entries(PINNED)) {
      expect(createHash('sha256').update(readFileSync(new URL(file, kit))).digest('hex'), file).toBe(sum);
    }
  });

  test('every policy page exists in both languages, at the kit paths', () => {
    for (const lang of ['en', 'es'] as const) {
      for (const page of LEGAL_PAGES) {
        expect(PAGES[lang][page].title, `${lang}/${page}`).toBeTruthy();
        expect(findLegal(legalPath(lang, page))).toEqual({ lang, page });
      }
    }
    expect(findLegal('/')).toBeNull();
    expect(findLegal('/privacy')).toEqual({ lang: 'en', page: 'privacy' });
    expect(policiesColumn('es').links).toHaveLength(LEGAL_PAGES.length);
  });

  test('privacy and cookies say where data lives and that there is no network', () => {
    for (const s of ['IndexedDB', 'kageos:layout', 'kageos:boot', 'no network requests', "connect-src 'none'"]) expect(text('en', 'privacy')).toContain(s);
    for (const s of ['IndexedDB', 'kageos:layout', 'kageos:boot', 'no hace peticiones de red', "connect-src 'none'"]) expect(text('es', 'privacy')).toContain(s);
    expect(text('en', 'cookies')).toContain('no cookies');
    for (const lang of ['en', 'es'] as const) expect(text(lang, 'cookies')).toContain('kageos:boot');
  });

  test('third-party lists the fonts and libraries; nothing from Apple anywhere', () => {
    for (const s of ['Hanken Grotesk', 'JetBrains Mono', 'Open Font License', 'React', 'Zustand', 'Motion', 'Vite']) expect(text('en', 'third-party')).toContain(s);
    for (const lang of ['en', 'es'] as const) for (const page of LEGAL_PAGES) expect(text(lang, page)).not.toMatch(/apple|macos/i);
  });
});
