# Devpost gallery: RedLight

Captured from the live site https://genhacks-open.vercel.app on 3 Dec 2026 using headless Chromium (Playwright). Bundled saved samples only; no token and no real credentials. All images are 16:9 at 1600×900, except the 1:1 thumbnail at 1080×1080. Upload them in this order.

| File | Caption |
|---|---|
| `thumbnail.png` (1:1) | RedLight: from 1,913 log lines to the diagnostic, its line and a fix. |
| `01-sample-root-cause-fix.png` | One click on a saved hashicorp/terraform failure: the staticcheck diagnostic, its file:line, a rule-based explanation and fix ideas. |
| `02-log-jump-to-line.png` | "Jump to line" opens the searchable full log at line 1,878, so you can check the evidence yourself. |
| `03-masked-evidence-export.png` | Labelled synthetic example: the AI-ready brief shows `PASSWORD=[REDACTED]`, while the original stays visible only in your tab. |
| `04-github-url-no-token.png` | Pasting a GitHub Actions run URL without a token shows public run metadata and says plainly that GitHub requires authentication for full logs. |
| `05-mobile.png` | The same workflow at 390 px: home page, diagnosis and fix, and the full log. |
| `06-home.png` | Paste a log, upload a file, or try one of 14 attributed public CI failures. |

Notes for honesty: screenshot 04 uses the real public GitHub API, so its wording depends on GitHub's response at capture time. Screenshot 03's password is fictional and labelled as such in the app. Pattern masking can miss secrets.

Regenerate: `node scripts/media/gallery.mjs` (needs Playwright + Chromium).
