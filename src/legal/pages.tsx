// kageOS's policy pages, EN/ES.
import type { ReactNode } from 'react';
import { legalPath, type Lang, type LegalPage } from '../kit/legal';

export interface PageDef { title: string; body: ReactNode }
const C = ({ children }: { children: ReactNode }) => <code>{children}</code>;

export const PAGES: Record<Lang, Record<LegalPage, PageDef>> = {
  en: {
    privacy: {
      title: 'Privacy',
      body: (<>
        <p><strong>Controller &amp; privacy contact:</strong> kagebit · <C>kagebit.factoid863@aleeas.com</C> (also for security reports).</p>
        <h2>Everything stays in your browser</h2>
        <p>kageOS runs entirely in this browser. The files you create, import or edit are kept in this browser's IndexedDB (database <C>kageos</C>), and the window layout and a mark that you have already seen the startup animation in <C>localStorage</C> (keys <C>kageos:layout</C> and <C>kageos:boot</C>). Nothing is sent to a server: kageOS makes <strong>no network requests</strong>, and its security policy forbids them (<C>connect-src 'none'</C>).</p>
        <h2>Files from your computer</h2>
        <p>When you drop or import a file, it is read inside the page (text only, up to 256 KB) and stored in IndexedDB. It is never uploaded.</p>
        <h2>Links to other sites</h2>
        <p>The Terminal's shell-dojo button opens another kagebit site in a new tab; that site has its own policies.</p>
        <h2>What the site does not do</h2>
        <p>No cookies, no accounts, no analytics, no tracking, no third-party scripts. The fonts are served by the site itself.</p>
        <h2>Hosting</h2>
        <p>This static site is hosted on <strong>Cloudflare Pages</strong> (Cloudflare, Inc.). Cloudflare processes standard connection metadata (IP address, requested files, user agent and TLS metadata) to deliver the site, mitigate DDoS/automated scraping and apply edge security headers under Cloudflare's privacy policy. A small Cloudflare Pages Function also refuses known AI crawlers and scraping tools without keeping any personal record of you.</p>
        <p>See also <a href={legalPath('en', 'cookies')}>Cookies and storage</a>.</p>
      </>),
    },
    terms: {
      title: 'Terms and license',
      body: (<>
        <p>kageOS's source code is released under the MIT licence. The Kage name, the kagebit name and the mascot are not covered by that licence (see <a href={legalPath('en', 'trademarks')}>Trademarks</a>). The licence text is <a href="/LICENSE.txt">here</a>.</p>
        <p>kageOS is a showcase and is provided "as is", without warranty. Your files live only in this browser: clearing its site data deletes them, and they are not backed up anywhere.</p>
      </>),
    },
    trademarks: {
      title: 'Trademarks',
      body: (<>
        <p>The "Kage" and "kagebit" names and the Kage mascot are not covered by the MIT licence of the code, which grants no right to use them.</p>
        <p>kageOS is inspired by classic desktop operating systems. It is not affiliated with, endorsed by or connected to any operating system vendor, and it uses none of their logos, fonts, icons or names. Its icons, wallpapers and controls are drawn for this project.</p>
      </>),
    },
    'third-party': {
      title: 'Third-party notices',
      body: (<>
        <p>kageOS is built with these open-source projects. Their licences apply to them, not the MIT licence of kageOS.</p>
        <ul>
          <li>Hanken Grotesk and JetBrains Mono, the kagebit brand typefaces, SIL Open Font License 1.1.</li>
          <li>React and React DOM (Meta Platforms, Inc. and affiliates), MIT.</li>
          <li>Zustand (Paul Henschel), MIT.</li>
          <li>Motion (Motion Division Ltd), MIT.</li>
          <li>Vite (VoidZero Inc. and Vite contributors), MIT, used to build the site.</li>
        </ul>
        <p>Full licence texts, served with this site: <a href="/licenses/hanken-grotesk-OFL.txt">Hanken Grotesk</a> · <a href="/licenses/jetbrains-mono-OFL.txt">JetBrains Mono</a> · <a href="/licenses/react.txt">React</a> · <a href="/licenses/react-dom.txt">React DOM</a> · <a href="/licenses/scheduler.txt">Scheduler</a> · <a href="/licenses/zustand.txt">Zustand</a> · <a href="/licenses/motion.txt">Motion</a> · <a href="/licenses/framer-motion.txt">framer-motion</a> · <a href="/licenses/motion-dom.txt">motion-dom</a> · <a href="/licenses/motion-utils.txt">motion-utils</a> · <a href="/licenses/tslib.txt">tslib</a> · <a href="/licenses/vite.txt">Vite</a>.</p>
      </>),
    },
    cookies: {
      title: 'Cookies and storage',
      body: (<>
        <p>kageOS sets <strong>no cookies</strong>. It keeps three things in this browser, only so the desktop works:</p>
        <ul>
          <li>IndexedDB database <C>kageos</C>: your virtual files.</li>
          <li><C>localStorage</C> key <C>kageos:layout</C>: where your windows were.</li>
          <li><C>localStorage</C> key <C>kageos:boot</C>: that the startup animation has already played here, so it does not play again.</li>
        </ul>
        <p>None of them is sent anywhere. To delete them, clear this site's data in your browser's settings.</p>
      </>),
    },
  },
  es: {
    privacy: {
      title: 'Privacidad',
      body: (<>
        <p><strong>Responsable y contacto de privacidad:</strong> kagebit · <C>kagebit.factoid863@aleeas.com</C> (también para avisos de seguridad).</p>
        <h2>Todo se queda en tu navegador</h2>
        <p>kageOS funciona entero en este navegador. Los archivos que creas, importas o editas se guardan en el IndexedDB de este navegador (base de datos <C>kageos</C>), y la disposición de las ventanas y una marca de que ya viste la animación de arranque en <C>localStorage</C> (claves <C>kageos:layout</C> y <C>kageos:boot</C>). No se envía nada a ningún servidor: kageOS <strong>no hace peticiones de red</strong>, y su política de seguridad las prohíbe (<C>connect-src 'none'</C>).</p>
        <h2>Archivos de tu ordenador</h2>
        <p>Cuando sueltas o importas un archivo, se lee dentro de la página (solo texto, hasta 256 KB) y se guarda en IndexedDB. Nunca se sube.</p>
        <h2>Enlaces a otros sitios</h2>
        <p>El botón de shell-dojo de la Terminal abre otro sitio de kagebit en una pestaña nueva; ese sitio tiene sus propias políticas.</p>
        <h2>Lo que el sitio no hace</h2>
        <p>Sin cookies, sin cuentas, sin analítica, sin rastreo y sin scripts de terceros. Las fuentes las sirve el propio sitio.</p>
        <h2>Alojamiento</h2>
        <p>Esta web estática se aloja en <strong>Cloudflare Pages</strong> (Cloudflare, Inc.). Cloudflare trata metadatos técnicos habituales de conexión (dirección IP, archivos pedidos, agente de usuario y datos TLS) para servir la web, mitigar ataques DDoS/rastreadores y aplicar cabeceras de seguridad según su propia política de privacidad. Una pequeña Cloudflare Pages Function rechaza además rastreadores de IA conocidos y herramientas de copiado sin guardar ningún registro personal.</p>
        <p>Ver también <a href={legalPath('es', 'cookies')}>Cookies y almacenamiento</a>.</p>
      </>),
    },
    terms: {
      title: 'Términos y licencia',
      body: (<>
        <p>El código fuente de kageOS se publica con licencia MIT. El nombre Kage, el nombre kagebit y la mascota no entran en esa licencia (ver <a href={legalPath('es', 'trademarks')}>Marcas</a>). El texto de la licencia está <a href="/LICENSE.txt">aquí</a>.</p>
        <p>kageOS es un escaparate y se ofrece «tal cual», sin garantía. Tus archivos viven solo en este navegador: si borras los datos del sitio se pierden, y no hay copia en ningún otro lugar.</p>
      </>),
    },
    trademarks: {
      title: 'Marcas',
      body: (<>
        <p>Los nombres «Kage» y «kagebit» y la mascota Kage no entran en la licencia MIT del código, que no da ningún derecho a usarlos.</p>
        <p>kageOS se inspira en los escritorios clásicos de los sistemas operativos. No tiene relación con ningún fabricante de sistemas operativos, ni su respaldo, y no usa sus logotipos, fuentes, iconos ni nombres. Sus iconos, fondos y controles están dibujados para este proyecto.</p>
      </>),
    },
    'third-party': {
      title: 'Avisos de terceros',
      body: (<>
        <p>kageOS está hecho con estos proyectos de código abierto. Se rigen por sus propias licencias, no por la licencia MIT de kageOS.</p>
        <ul>
          <li>Hanken Grotesk y JetBrains Mono, las tipografías de la marca kagebit, SIL Open Font License 1.1.</li>
          <li>React y React DOM (Meta Platforms, Inc. y afiliadas), MIT.</li>
          <li>Zustand (Paul Henschel), MIT.</li>
          <li>Motion (Motion Division Ltd), MIT.</li>
          <li>Vite (VoidZero Inc. y colaboradores de Vite), MIT, para construir el sitio.</li>
        </ul>
        <p>Textos completos de las licencias, servidos con esta web: <a href="/licenses/hanken-grotesk-OFL.txt">Hanken Grotesk</a> · <a href="/licenses/jetbrains-mono-OFL.txt">JetBrains Mono</a> · <a href="/licenses/react.txt">React</a> · <a href="/licenses/react-dom.txt">React DOM</a> · <a href="/licenses/scheduler.txt">Scheduler</a> · <a href="/licenses/zustand.txt">Zustand</a> · <a href="/licenses/motion.txt">Motion</a> · <a href="/licenses/framer-motion.txt">framer-motion</a> · <a href="/licenses/motion-dom.txt">motion-dom</a> · <a href="/licenses/motion-utils.txt">motion-utils</a> · <a href="/licenses/tslib.txt">tslib</a> · <a href="/licenses/vite.txt">Vite</a>.</p>
      </>),
    },
    cookies: {
      title: 'Cookies y almacenamiento',
      body: (<>
        <p>kageOS <strong>no usa cookies</strong>. Guarda tres cosas en este navegador, solo para que el escritorio funcione:</p>
        <ul>
          <li>Base de datos IndexedDB <C>kageos</C>: tus archivos virtuales.</li>
          <li>Clave de <C>localStorage</C> <C>kageos:layout</C>: dónde estaban tus ventanas.</li>
          <li>Clave de <C>localStorage</C> <C>kageos:boot</C>: que la animación de arranque ya se vio aquí, para no repetirla.</li>
        </ul>
        <p>Ninguna se envía a ningún sitio. Para borrarlas, borra los datos de este sitio en los ajustes del navegador.</p>
      </>),
    },
  },
};
