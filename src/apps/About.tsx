import { SiteFooter } from '../components/SiteFooter';
import { T } from '../i18n';

/** About: what kageOS is, and the site footer with the policy pages. */
export function About() {
  const t = T.en; // the desktop is in English for v0.1
  return (
    <div className="about">
      <h2>{t.about}</h2>
      <p>{t.aboutBody}</p>
      <SiteFooter lang="en" />
    </div>
  );
}
