# kageOS

[English](README.md)

Un escritorio que vive en tu navegador: la casa de todos los proyectos de kagebit. Inspirado en los sistemas de escritorio clásicos, con identidad propia (Kage, el guardián de kagebit, vive en la barra de menús).

[![Vídeo: el escritorio se abre en una pestaña, la terminal y las apps funcionan, y al arrastrar la luna se mueven todas las sombras](docs/media/demo-es.webp)](docs/media/demo-es.mp4)

<sub>14 s. Haz clic para abrir el vídeo con sonido.</sub>

**Estado:** v1.0.0, en línea en [kagebit-os.pages.dev](https://kagebit-os.pages.dev). Aspecto: «Consola nocturna» (`design/mockups/a-consola.html`).

![Escritorio de kageOS: Terminal y Notes abiertas, la luna, las colinas y Kage](docs/media/readme-hero-es.png)

## Ejecutarlo
```
npm ci
npm run dev        # http://127.0.0.1:4401
npm test           # reducer, sistema de archivos virtual, shell (vitest)
npm run build
npx playwright test   # después del build
```
Sirve `dist/` como aplicación de una sola página: las rutas desconocidas sin extensión (por ejemplo `/es/privacy/`) deben responder con `index.html`. `public/_headers` tiene las cabeceras para el alojamiento.

## Arranque, Buscador y Vista general
- **Arranque:** solo en la primera visita, Kage despierta sobre el fondo del escritorio y vuela a su colina (2,4 s). Clic, Skip, Esc o cualquier tecla (menos Tab y los modificadores) lo saltan y nada llega a las ventanas. Con movimiento reducido es una imagen fija de 0,6 s y un fundido. La marca `kageos:boot` de localStorage lo recuerda (con el almacenamiento bloqueado no se muestra); se repite desde Settings o el Buscador.
- **Buscador** (Ctrl+K, Ctrl+Espacio o la lupa de la barra): apps, archivos del disco virtual (nombre, ruta y texto) con vista previa, y acciones. ↑ ↓ mover, Enter abrir, Ctrl+Enter mostrar en Files, Tab siguiente grupo, `>` solo acciones, `~` solo archivos, Esc cierra y devuelve el foco. Reiniciar el disco solo abre su confirmación en Settings.
- **Vista general** (Alt+O, el icono de la barra o el Buscador): todas las ventanas en orden de apertura, las minimizadas aparte. Flechas mover, Enter mostrar, 1–9 saltar a esa ventana, Supr cerrar, Esc volver como estaba. Con más de 8 la rejilla se aprieta y después se desplaza por pantallas (flechas o rueda).

## Tus archivos se quedan en el navegador
El disco virtual vive en IndexedDB (`src/vfs/`). Si no está disponible, funciona en memoria y la barra de menús dice «Not saved». Los archivos que importas se leen en la página (solo texto, 256 KB cada uno) y no se suben. La build de producción lleva una CSP con `connect-src 'none'`.

## Terminal (kagesh)
`help` lista los comandos y `man NOMBRE` explica uno: archivos (`ls -l tree cd pwd cat less head tail mkdir touch
rm rmdir mv cp stat du find`), texto (`grep [-r] wc sort uniq echo`), el sistema (`ps top kill free df uptime date
whoami uname neofetch`) y `edit FILE`, `copy`, `open`, `dojo`. Admite comillas, `~`, tuberías y un `>` o `>>` al final; Tab completa y las flechas recorren el historial. Es un intérprete propio sobre el disco virtual: nada de lo tecleado se evalúa como código. `dojo` abre shell-dojo en otra pestaña (`VITE_SHELL_DOJO_URL` en la build).

Copiar y pegar: Ctrl+Shift+C, Ctrl+Shift+V o Ctrl+V. El navegador pide permiso una vez; solo en https o localhost.

## Monitor de actividad
Muestra lo que la página usa de verdad: fotogramas, memoria JavaScript (solo Chromium), disco de kageOS, cuota del navegador y ventanas abiertas. Los navegadores no informan de la CPU, así que no se muestra.

## Gestor de ventanas
Arrastra por la barra de título, redimensiona desde bordes y esquinas, suelta en los lados para media pantalla o arriba para maximizar. Atajos: Ctrl+K o Ctrl+Espacio buscar, Alt+O Vista general, Ctrl+W cerrar, Ctrl+M minimizar, Ctrl+Tab siguiente; en el navegador usa Alt+W, Alt+M, Alt+`, Alt+flechas.

## Medir FPS
`npm run fps` mide la build en tres escenarios: el arranque (primera visita), arrastrar una ventana y abrir y cerrar la Vista general con ocho ventanas. Solo cuenta una pasada con ventana visible y gráficos reales. En Windows con el repositorio en WSL:

1. En WSL: `cd ~/kagebit/kageos && npm run build && npx vite preview --host 127.0.0.1 --port 4471 --strictPort` (déjalo abierto).
2. En PowerShell: `$env:HEADED='1'; $env:BASE_URL='http://127.0.0.1:4471/'; node \\wsl.localhost\Debian\home\nox\kagebit\kageos\scripts\fps.mjs`
3. Chrome se abre unos 20 s: déjalo a la vista y no toques ratón ni teclado.
4. Lee `avgFps`, `p95FrameMs` y `longFrames` en `boot`, `drag` y `overview`; si sale una línea `warning`, la pasada no vale.
5. Para el servidor con Ctrl+C. En otros equipos: `HEADED=1 npm run fps` después de la build.

## Licencias
Código: MIT (`LICENSE`). Fuentes: Hanken Grotesk y JetBrains Mono, las tipografías de la marca kagebit, SIL OFL 1.1 (`src/fonts/`). Los nombres Kage y kagebit y la mascota no están cubiertos por la licencia del código. No se usa ningún logotipo, fuente, icono ni nombre de producto de ningún fabricante de sistemas operativos.
