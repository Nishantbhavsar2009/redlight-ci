# NOTES (RedLight, genhacks-open) - resume file

## Decisions
- Stack: Vite + TypeScript, vanilla DOM, Vitest. Fully static, no backend, no LLM, no keys. Deploy: Vercel static.
- Parsers in src/core/parsers/*.ts; normaliser + failing-step detection in src/core/normalize.ts; ranking in analyze.ts.
- GitHub job logs need auth even for public repos (verified by curl: 403). Keyless path = paste/upload/samples + run/job metadata + annotations. Optional in-memory token path works (verified: logs endpoint 302 -> blob host, both CORS allow-origin *).
- Seeds: 14 real failed public jobs saved from `gh run view --log-failed` (prefix stripped). berry-jest.log had test TLS keys/certs redacted (secret scanner hook). Attribution in src/samples.ts + footer.
- Synthetic parser fixtures in tests/parsers.test.ts are hand-assembled from documented tool formats (say so in docs).

## Status (update as you go)
- [x] core + 58 tests passing, committed
- [x] UI pieces written: style.css, ui/{dom,ansi,logview,result}.ts, report.ts, github.ts
- [ ] src/main.ts (wiring, samples chips, URL flow, upload/drop, token, footer attribution)
- [ ] build, deploy Vercel, gh repo create redlight-ci (public), playwright smoke, screenshots
- [ ] README, SPEC.md, SUBMISSION_PACKAGE.md, security review pass
