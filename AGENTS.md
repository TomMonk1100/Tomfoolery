# Tomfoolery

Tom's personal site, https://tommuncie.com: static Astro 7, Tailwind 4 and
TypeScript, with no UI framework. The API behind it (`/api/scores`,
`/api/satellites`) runs on the server and is not in this repo.

This repo is public. Keep private details out of code, commits and pull
requests, and check the background of a photo before adding it.

## Read before you change

Read only the row that matches the task.

| Changing | Read |
| --- | --- |
| How anything looks, or any words on the site | `DESIGN.md` |
| The homepage drive or the Sky Window | `docs/sky-window.md` |
| Moon Lander (`/game`) | `docs/moon-lander.md` |
| The new Moon Lander, Last Light (`/game/next`) | `docs/last-light/PLAN.md`, section 1 first. One work package at a time |
| Anything in `/projects` | `docs/pips-laboratory.md` |
| Theo's room (`/theo`, hidden), his little language model or its training | `docs/theo.md` |
| Tom's Bench (`/bench`) | The `/bench` rule in `DESIGN.md`; name subjects from `SUBJECT-NAMES.md` in the private `toms-bench` repo |
| The site's own 3D and painted artwork | `assets/studio/README.md` |
| Hosting, redirects, caching, the APIs, the domain | `docs/hosting.md` |

Porchlight (`/porchlight`) is archived at the owner's request (December 23, 2026).
Do not rebuild or republish it unless the owner asks. The last version is the
tag `porchlight-archive`.

Plans and reviews that have been carried out are not kept here. They are in the
git history.

## Commands

Needs Node 22.23.4 or newer. Run `npm ci` first in a fresh clone.

| Command | Use |
| --- | --- |
| `npx astro dev --background` | Dev server. Manage it with `npx astro dev status`, `logs` and `stop` |
| `npx vitest run src/scripts/lander` | Tests for one area |
| `npm run typecheck` | Types. `npx astro check` stops at an install prompt, so use this |
| `npm run verify` | Every release check plus the production build, in under a minute |

`verify` can't see the page. For a visual change, also open it at phone and
desktop width. It also passes with outdated link preview pictures: if the top of
a page looks different, retake them with `npm run build:social-cards`.

## Publishing

**Commit to git and push to `main`. Never deploy any other way.** A poller on
Tom's desktop checks `main` about once a minute, runs
`npm ci && npm run build && npm run verify`, ships the result to the server and
swaps it live, rolling back if the health check fails. Merging a pull request
into `main` deploys in the same way.

- Every push to `main` is a real production deploy. Run `npm run verify` first,
  batch finished changes into as few pushes as possible, and never push
  intermediate work there.
- Stage files by name, not with `git add -A`: working copies hold untracked
  personal files.
- A broken build never deploys, and nothing announces it. After a push, wait a
  few minutes until https://tommuncie.com/healthz.txt ends in your commit's short
  hash, then load the changed page and confirm the change is there.

## Search

The main search targets are Snoopy drawings, Snoopy latte art, and local
LLMs on an RTX 3060 12 GB or a machine with limited RAM.

- Every new page needs its own title, description and alt text. Page data
  comes from `src/lib/seo.ts`.
- `/theo` stays hidden: noindex, and out of the sitemap.
- `public/googledd59abed1b23981b.html` is the Google Search Console
  verification file. Never delete it.

## Working with Tom

Tom doesn't do web development and wants you to decide how things are built. You
may push to production without asking, as long as `npm run verify` passes and you
check the live site afterwards. Ask only for what needs Tom's own hands:
accounts, payments, the domain, photos and collection data. Say what didn't work
as plainly as what did, and check `git log` before assuming an earlier fix landed.

## Things that must keep working

- Pip, another agent, adds experiments by pushing three files each and editing
  nothing else (`docs/pips-laboratory.md`). Changes to `/projects` must keep that
  working.
- Published addresses stay valid. If a page moves, its redirect is set on the
  server, not in this repo.

## Leave alone

- `HANDOFF.md` is a private, ignored file. Do not open, move or commit it.
- The `/family` section was removed on purpose. Do not recreate its pages or
  tooling without Tom's explicit say-so. It is archived on Tom's machine in
  `~/workspace/tomfoolery-archive/`.
- The café game is parked in `src/pages/_cafe.astro` at Tom's request. Don't work
  on it unless asked.
- `/archive` leaves out replies, retweets and six unpublished drafts because they
  are personal. Don't add them.
- Netlify is retired. Don't add its config, functions or commands.

## Keeping this file useful

`CLAUDE.md` is a link to `AGENTS.md`, so edit `AGENTS.md`. It loads in every
session: keep it to what an agent can't learn from the code, and put detail for
one area in that area's document. Astro's own docs are at
https://docs.astro.build.
