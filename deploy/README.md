# Edge protection (prepared, not deployed)

Assumes the static build on S3 behind CloudFront (flat-rate Free plan), matching the other kagebit webs.
Nothing here has run on AWS; `test/deploy.test.ts` calls both functions with fake events.

It raises the cost of scraping and cloning. **It cannot stop it**: a browser needs the code to run it, and the
source in this repository is open under its licence.

| File | What it does |
|---|---|
| `viewer-request.js` (viewer request) | 403 for empty or AI-crawler user agents, and for scripts and headless browsers on pages; decoy JSON on `/internal-data-map`; `index.html` for folders |
| `viewer-response.js` (viewer response) | Security headers and `X-Robots-Tag` |
| `../public/robots.txt` | Asks AI crawlers to stay out |
| `../scripts/obfuscate.ts` | Obfuscates our own chunks in production; no source maps. Third-party `vendor-*` chunks and licence notices stay |

## Limits on the Free plan
- CloudFront Functions are included; custom response headers policies are not, hence `viewer-response.js`.
- Access logs and KeyValueStore are not included: the trap only serves fake data, it neither logs nor blocks.
- IP rate limiting is included (5 WAF rules in total): turn on one rate-limit rule.
- A forged browser user agent passes the filter. Headless Lighthouse and `curl` uptime checks get 403 on pages.
- `_headers` is not read by CloudFront.
