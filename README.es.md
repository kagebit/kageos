# kageOS

[English](README.md)

Un escritorio que vive en tu navegador: la casa de todos los proyectos de kagebit. Inspirado en los sistemas de escritorio clásicos, con identidad propia (Kage, el guardián de kagebit, vive en la barra de menús).

**Estado:** v0.2.0, sin despliegue público. Aspecto: «Consola nocturna» (`design/mockups/a-consola.html`).

## Ejecutarlo
```
npm ci
npm run dev        # http://127.0.0.1:4401
npm test           # reducer, sistema de archivos virtual, shell (vitest)
npm run build
npx playwright test   # después del build
```
Sirve `dist/` como aplicación de una sola página: las rutas desconocidas sin extensión (por ejemplo `/es/privacy/`) deben responder con `index.html`. `public/_headers` tiene las cabeceras para el alojamiento.

## Tus archivos se quedan en el navegador
El disco virtual vive en IndexedDB (`src/vfs/`). Si no está disponible, funciona en memoria y la barra de menús dice «Not saved». Los archivos que importas se leen en la página (solo texto, 256 KB cada uno) y no se suben. La build de producción lleva una CSP con `connect-src 'none'`.

## Terminal (kagesh)
`help` lista los comandos y `man NOMBRE` explica uno: archivos (`ls -l tree cd pwd cat less head tail mkdir touch
rm rmdir mv cp stat du find`), texto (`grep wc sort uniq echo`), el sistema (`ps top kill free df uptime date
whoami uname neofetch`) y `edit FILE`, `copy`, `open`, `dojo`. Admite comillas, `~`, tuberías y un `>` o `>>` al final; Tab completa y las flechas recorren el historial. Es un intérprete propio sobre el disco virtual: nada de lo tecleado se evalúa como código. `dojo` abre shell-dojo en otra pestaña (`VITE_SHELL_DOJO_URL` en la build).

Copiar y pegar: Ctrl+Shift+C, Ctrl+Shift+V o Ctrl+V. El navegador pide permiso una vez; solo en https o localhost.

## Monitor de actividad
Muestra lo que la página usa de verdad: fotogramas, memoria JavaScript (solo Chromium), disco de kageOS, cuota del navegador y ventanas abiertas. Los navegadores no informan de la CPU, así que no se muestra.

## Gestor de ventanas
Arrastra por la barra de título, redimensiona desde bordes y esquinas, suelta en los lados para media pantalla o arriba para maximizar. Atajos: Ctrl/Cmd+W cerrar, Ctrl/Cmd+M minimizar, Ctrl+Tab siguiente; en el navegador usa Alt+W, Alt+M, Alt+`, Alt+flechas.

## Medir FPS
```
npm run build && npm run fps
HEADED=1 npm run build && HEADED=1 npm run fps   # ventana visible: la cifra que importa
```

## Licencias
Código: MIT (`LICENSE`). Fuentes: Geist y Geist Mono, SIL OFL 1.1 (@fontsource). Los nombres Kage y kagebit y la mascota no están cubiertos por la licencia del código. No se usa nada de Apple.
