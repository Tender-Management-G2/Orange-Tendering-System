# Orange Auth Academy — Learn the Real Code

An interactive, Arabic (RTL) learning site for the Authentication and Face Recognition code of Orange Tendering System:
Registration → Email OTP → PendingApproval → Face Enrollment → Password Login → Face Login → Matching.

The site is built **from the files on disk**. Every code block, line number and quoted line comes from the current project
and is checked automatically. It never calls the application, sends email or signs anyone in; all simulations use made-up values.
No settings files, secrets or connection strings are read.

## Run

Requires Node.js 18+ (no `npm install`; there are no dependencies).

```powershell
cd learning-portal
npm start            # extract → verify → serve on http://localhost:5180/
```

Or open `site/index.html` directly in a browser (works from `file://` too).

| Command | What it does |
| --- | --- |
| `npm run extract` | Reads the real source files listed in `tools/manifest.mjs` and writes `site/data/sources.js` (code + current line numbers). |
| `npm run verify` | Checks that every annotated line, stage, simulator step, syntax example and evidence link still matches the code, and that no secret-looking text is in the site. |
| `npm run serve` | Static server only. |
| `http://localhost:5180/selftest.html` | Opens every page, clicks the interactive controls, reports JS errors and overflow. |

## When the project code changes

1. `npm run extract` — line numbers update automatically.
2. `npm run verify` — any explanation whose quoted line moved or disappeared is listed with its file and text.
3. Fix the listed entries in `site/content/*.js` (content is data, separate from the UI in `site/js/`).

## Layout

```
tools/manifest.mjs        real blocks shown by the site (found by signature, never by hand-written line numbers)
tools/extract-sources.mjs generates site/data/sources.js
tools/verify.mjs          consistency checks
site/content/             teaching content: chapters/lessons, A–H function docs, scenarios, syntax, viva, security, built-ins
site/js/                  UI: router/search/progress, code viewer, renderer, widgets, simulator, reference pages
```
