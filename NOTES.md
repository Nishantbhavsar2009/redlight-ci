# NOTES (RedLight, genhacks-open)

## Status: feature complete, deployed. Ready for Codex review.
- Repo: https://github.com/Nishantbhavsar2009/redlight-ci  Live: https://genhacks-open.vercel.app (Vercel project name "genhacks-open")
- 58 tests pass (`npm test`); live smoke via headless Playwright (script lived in /tmp/rl-smoke, not committed) passed: 6 samples, XSS payload inert, URL flow shows honest no-token note, no console errors.

## Decisions
- Vite + TS, vanilla DOM, no backend, no LLM, no keys. Strict CSP in vercel.json.
- GitHub logs need auth even for public repos (curl 403). Token path: 302 to blob host, CORS allow-origin * on both (curl verified). NOT tested in a browser with a real token (rule: no real credentials entered into forms).
- 14 real seed logs from `gh run view --log-failed` (prefix stripped). berry-jest.log redacted for test TLS keys/certs (secret scanner hook blocked commit).
- Synthetic parser fixtures are hand-assembled from documented tool formats; disclosed in README.

## Possible follow-ups
- Codex review items; gh-run `--log-failed` multi-job paste uses job prefix per line (supported in normalize); zip upload not supported; Deployxa not used.
- scripts/report.ts prints primary finding per seed (`npx vite-node scripts/report.ts`).
