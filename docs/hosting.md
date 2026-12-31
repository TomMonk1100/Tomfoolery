# Hosting and releases

Pushing to `main` is the only way to publish (see `AGENTS.md`). Publishing a
built copy replaces the whole site: one made from an old snapshot once wiped the
archive, the redirects and the leaderboard without anyone noticing.

## What the server does (none of this is in the repo)

- The desktop poller builds the exact commit, ships `dist/` to
  `/srv/www/site/releases/<id>`, flips `/srv/www/site/current`, and rolls back if
  `/healthz.txt` doesn't show the new id. The last five releases are kept.
- Caddy serves `{path}`, then `{path}.html`, then `{path}/index.html`, else
  `/404.html`.
- Only `/_astro/*` is cached for good. Everything else, including unhashed files
  such as `/projects/_pips-shell.js`, is revalidated on every visit.
- Redirects live in the Caddyfile: `/photos*` and `/retreats*` go to `/now`, and
  `/projects/<slug>` gains its trailing slash. `/coffee` is a real page and must
  not redirect.
- `/api/scores` and `/api/satellites` are one Node service in Docker, in
  `/opt/livesync/api/` on the server, with file-backed storage. Satellites can
  answer 503 once after a cold start.

## Checking a release

When `/healthz.txt` ends in your commit's short hash, the release is up. Then:

```bash
for u in / /sky/ /coffee /archive /archive/tweets /now /about /art /pokemon /game \
         /projects/ /api/scores /robots.txt /sitemap-index.xml; do
  echo "$(curl -s -o /dev/null -w '%{http_code}' -L https://tommuncie.com$u)  $u"
done   # all 200
curl -sL https://tommuncie.com/archive \
  | grep -oE 'href="/archive/blog/[a-z0-9-]+"' | sort -u | wc -l   # 30
```

Fewer than 30 archive posts, or a failing `/api/scores`, means part of the site
has been lost. Stop and tell Tom.

## The domain

It is written in two places, `site` in `astro.config.mjs` and the `Sitemap:` line
in `public/robots.txt`. Change both or neither.

`public/googledd59abed1b23981b.html` proves to Google Search Console that the site is
Tom's. Google checks it again from time to time, so don't delete it.
