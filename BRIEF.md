# BRIEF — GenHacks

- **URL:** https://genhacks-open.devpost.com/ · slug `genhacks-open`
- **Deadline:** 26 Dec 2026, 5:00 PM EST → **Sun 27 Dec, 03:30 IST** (build 6–9 Dec)
- **Eligibility:** students age 13+, any level of school, any country except standard exceptions, online, any team size. → **ELIGIBLE**
- **Tracks (pick one):** Healthcare & Environmental · Robotics & IoT (hardware) · **AI, Agentic Systems, Cybersecurity & Dev Tools** · Open. Organisers may move a project to another track.
- **Required tech:** none. Optional "Best Use of Deployxa" prize if deployed on Deployxa.
- **Existing projects:** NOT allowed. Must start after 1 Nov 2026; copied work is disqualified.
- **AI policy:** open-source libraries, APIs, templates and AI tools are allowed **if listed in the project description**.
- **Prizes:** CAD 1,050 cash. 1st CAD 500 (+ ~$2k Momen, Deployxa, CodeCrafters, MojoAuth, Mobbin…), 2nd CAD 200, 3rd CAD 150, 4 track winners CAD 50 each, Best Use of Deployxa.
- **Registered:** 909
- **Judging (25% each):** Impact · Technical execution (works + how much built during the hackathon) · Creativity · Presentation
- **Submit:** project page (name, what, how, tools); demo video **≤ 3 min** on YouTube/Vimeo with embedding on; code link (public GitHub); chosen track; all members added.

## Ideas (Impact / Tech / Creativity / Presentation, 1–10)

1. **RedLight — "why did my CI fail?"** ⭐ **PICK**
   Paste a GitHub Actions run URL (public repos) or a log. It fetches the log via the GitHub API, finds the first
   real error with deterministic parsers (npm/pip/pytest/jest/tsc/docker), explains it in plain English and
   suggests the fix, with a link to the exact log line. The LLM is optional; parsers do the core work, so the
   demo works without any keys. Seeded with 10 real failing public runs for judges.
   Impact 7 · Tech 8 · Creativity 7 · Presentation 9. **Wow:** paste a 4,000-line log → the one red line plus the fix in 3 seconds.
2. **Dependency-confusion / typosquat checker** for `package.json` / `requirements.txt` (Cybersecurity).
   Impact 7 · Tech 7 · Creativity 6 · Presentation 7.
3. **Agentic browser QA bot** that clicks through a site and files reproducible bug reports.
   Impact 7 · Tech 8 · Creativity 7 · Presentation 6. Riskier: hard to make demo-proof in 4 days.

**Pick: #1.** It's tightly scoped, demos well, and doesn't depend on the owner holding an LLM key.
Consider deploying on Deployxa as well for the extra prize, but only if their free tier needs no payment card.
