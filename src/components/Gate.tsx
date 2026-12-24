import { useState } from 'react';
import type { Lang } from '../kit/legal';
import { T } from '../i18n';
import { IconSprite } from './Icons';
import { MoonGrip, Wallpaper } from './Sky';
import { SiteFooter } from './SiteFooter';

/** Phones and touch-only tablets: why kageOS wants a desktop, with a way in anyway. */
export const isSmallOrTouchOnly = () =>
  matchMedia('(max-width: 767px)').matches || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);

export function Gate({ lang: initial, onEnter }: { lang: Lang; onEnter: () => void }) {
  const [lang, setLang] = useState(initial);
  const t = T[lang];
  return (
    <div className="page gate" lang={lang}>
      <IconSprite />
      <main className="gate-main">
        <div className="gate-sky" data-sky><Wallpaper /><MoonGrip label={t.moon} hint={t.moonHint} /></div>
        <h1>{t.gateTitle}</h1>
        <p className="gate-body">{t.gateBody}</p>
        <p className="gate-what">{t.gateWhat}</p>
        <div className="gate-actions">
          <button className="gate-enter" onClick={onEnter}>{t.gateEnter}</button>
          <button className="gate-lang" lang={lang === 'en' ? 'es' : 'en'} onClick={() => setLang(lang === 'en' ? 'es' : 'en')}>{t.other}</button>
        </div>
      </main>
      <SiteFooter lang={lang} />
    </div>
  );
}
