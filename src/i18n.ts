import type { Lang } from './kit/legal';

export const pickLang = (): Lang => (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en');

export const T = {
  en: {
    gateTitle: 'kageOS is best on desktop.',
    gateBody: 'It is a desktop with windows you drag, resize and snap, a terminal and a file manager. It needs a wide screen and a mouse or trackpad.',
    moon: 'Moon', moonHint: 'Drag the moon', gateEnter: 'Enter anyway',
    gateWhat: 'A desktop that lives in your browser: the home of every kagebit project. Your files stay in this browser.',
    other: 'Español',
    footerNote: 'kageOS · code under the MIT licence · Kage, kagebit and the mascot are trademarks of kagebit.',
    footerLabel: 'Site',
    siteTitle: 'kageOS',
    openDesktop: 'Open the desktop',
    about: 'About kageOS',
    aboutBody: 'A desktop that lives in your browser, inspired by classic desktop operating systems. Everything stays in this browser: files in IndexedDB, the window layout and the "startup seen" mark in localStorage, and no network requests.',
  },
  es: {
    gateTitle: 'kageOS se disfruta en ordenador.',
    gateBody: 'Es un escritorio con ventanas que arrastras, redimensionas y encajas, una terminal y un gestor de archivos. Necesita una pantalla ancha y un ratón o un trackpad.',
    moon: 'Luna', moonHint: 'Arrastra la luna', gateEnter: 'Entrar igualmente',
    gateWhat: 'Un escritorio que vive en tu navegador: la casa de todos los proyectos de kagebit. Tus archivos se quedan en este navegador.',
    other: 'English',
    footerNote: 'kageOS · código con licencia MIT · Kage, kagebit y la mascota son marcas de kagebit.',
    footerLabel: 'Sitio',
    siteTitle: 'kageOS',
    openDesktop: 'Abrir el escritorio',
    about: 'Acerca de kageOS',
    aboutBody: 'Un escritorio que vive en tu navegador, inspirado en los escritorios clásicos. Todo se queda en este navegador: los archivos en IndexedDB, la disposición de las ventanas y la marca de «arranque visto» en localStorage, y ninguna petición de red.',
  },
} satisfies Record<Lang, Record<string, string>>;
