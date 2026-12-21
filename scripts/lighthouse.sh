#!/usr/bin/env sh
# Lighthouse on the built site, mobile and desktop, for the desktop page and a policy page.
# Lighthouse is not a dependency of this repo: point LIGHTHOUSE at a local install (no npx download).
#   npm run build && LIGHTHOUSE=/path/to/node_modules/.bin/lighthouse sh scripts/lighthouse.sh
set -eu
cd "$(dirname "$0")/.."
LH=${LIGHTHOUSE:-lighthouse}
command -v "$LH" > /dev/null || { echo "set LIGHTHOUSE to a lighthouse binary" >&2; exit 2; }
export CHROME_PATH=${CHROME_PATH:-/usr/bin/chromium} TMPDIR=/tmp
PORT=4404
profile=$(mktemp -d /tmp/lh-kageos.XXXXXX)
out=$(mktemp -d /tmp/lh-kageos-out.XXXXXX)
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port $PORT --strictPort > /dev/null 2>&1 &
server=$!
trap 'kill "$server" 2> /dev/null || true; rm -rf "$profile"' EXIT
sleep 3
for path in / /privacy/; do
  for form in mobile desktop; do
    preset=""; [ "$form" = desktop ] && preset="--preset=desktop"
    f="$out/$form$(echo "$path" | tr / -).json"
    "$LH" "http://127.0.0.1:$PORT$path" $preset --quiet --output=json --output-path="$f" --chrome-flags="--headless=new --no-sandbox --user-data-dir=$profile" < /dev/null
    node -e 'const r=require(process.argv[1]);console.log(process.argv[2].padEnd(22), Object.values(r.categories).filter(c=>c.id!=="agentic-browsing").map(c=>c.title+" "+Math.round(c.score*100)).join(" · "))' "$f" "$form $path"
  done
done
