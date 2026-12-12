// The kagebit logo (B · Sello), inline so it follows the theme: the React twin of _hq/kit/brand/Logo.astro.
// The SVGs in src/assets/brand are the brand masters (_hq/design/marca-nueva/entrega/b-sello/*-claro.svg, copied by
// _hq/scripts/sync-brand.sh); their two fills become classes coloured by tokens.css (--logo-seal, --logo-ink).
// The name is never set in a font (manual §02). No label = decorative.
import horizontal from '../assets/brand/horizontal-claro.svg?raw';
import symbol from '../assets/brand/simbolo-claro.svg?raw';
import wordmark from '../assets/brand/logotipo-claro.svg?raw';

const SOURCES = { horizontal, symbol, wordmark };

export function Logo({ kind = 'horizontal', label = '', className = '' }: { kind?: keyof typeof SOURCES; label?: string; className?: string }) {
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  const svg = SOURCES[kind]
    .replace(/<title>[^<]*<\/title>/, '')
    .replace(/ aria-label="[^"]*"/, '')
    .replace('<svg ', `<svg class="${`logo logo-${kind} ${className}`.trim()}" ${a11y} focusable="false" `)
    .replaceAll('fill="#C8102E"', 'class="seal"')
    .replaceAll('fill="#141B3D"', 'class="ink"');
  return <span className="logo-box" dangerouslySetInnerHTML={{ __html: svg }} />;
}
