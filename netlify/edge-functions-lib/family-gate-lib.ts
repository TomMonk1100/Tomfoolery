// Pure, testable core of the family-history password gate.
//
// The family section (/family/*, /images/family/*) holds PII for living and
// recently-living relatives, so it must not be readable without the shared
// password. This module keeps every decision testable under vitest (Web
// Crypto only — no Deno or Netlify imports), while family-gate.ts wires it
// to the Netlify Edge Functions runtime.

export const COOKIE_NAME = "__Host-tf-family";
const GATE_CONTEXT = "tomfoolery-family-gate-v1";
const AUTH_PATH = "/family/__auth";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days (pen test 2026-12-16, F3)

const encoder = new TextEncoder();

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** HMAC of a fixed context string under the password — the cookie value. */
export async function expectedCookieValue(password: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(GATE_CONTEXT));
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Constant-time string comparison (both sides are hashed first). */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function passwordMatches(
  attempt: string,
  password: string,
): Promise<boolean> {
  if (!attempt || !password) return false;
  const [a, b] = await Promise.all([sha256Hex(attempt), sha256Hex(password)]);
  return timingSafeEqual(a, b);
}

/**
 * Login throttling (pen test 2026-12-16, F1). The store is supplied by the
 * edge-function wiring (Netlify Blobs in production, an in-memory fake in
 * tests); this module stays dependency-free. Policy: THROTTLE_MAX_FAILS
 * failed attempts from one client key inside THROTTLE_WINDOW_MS lock that
 * key out for THROTTLE_LOCKOUT_MS. A successful login clears the record.
 * All store errors are swallowed by gateResponse — throttling is
 * best-effort and must never break or weaken the gate itself.
 */
export interface ThrottleRecord {
  fails: number;
  windowStart: number;
  lockedUntil: number;
}

export interface ThrottleStore {
  get(key: string): Promise<ThrottleRecord | null>;
  set(key: string, record: ThrottleRecord): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface ThrottleOptions {
  store: ThrottleStore;
  /** Identifies the client (an IP address in production). Hashed before use as a store key. */
  clientKey: string;
  /** Injectable clock for tests; defaults to Date.now(). */
  now?: number;
}

export const THROTTLE_MAX_FAILS = 10;
export const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
export const THROTTLE_LOCKOUT_MS = 15 * 60 * 1000;

/** Store key for a client: a hash, so raw IPs are never persisted. */
export async function throttleKeyFor(clientKey: string): Promise<string> {
  return `ip-${await sha256Hex(clientKey)}`;
}

/** Milliseconds of lockout remaining, or 0 when the client may try. */
export function lockoutRemainingMs(
  record: ThrottleRecord | null,
  now: number,
): number {
  if (!record) return 0;
  return Math.max(0, record.lockedUntil - now);
}

/** The record after one more failed attempt at `now`. */
export function recordFailure(
  record: ThrottleRecord | null,
  now: number,
): ThrottleRecord {
  if (!record || now - record.windowStart >= THROTTLE_WINDOW_MS) {
    return { fails: 1, windowStart: now, lockedUntil: 0 };
  }
  const fails = record.fails + 1;
  return {
    fails,
    windowStart: record.windowStart,
    lockedUntil:
      fails >= THROTTLE_MAX_FAILS ? now + THROTTLE_LOCKOUT_MS : record.lockedUntil,
  };
}

/** The "too many attempts" page, shown while a client key is locked out. */
export function throttledPage(retryAfterSeconds: number): Response {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Family — private · Tomfoolery</title>
<style>
  :root { color-scheme: light; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center;
    background: #FAF6EE; color: #2E2A23;
    font-family: ui-sans-serif, system-ui, sans-serif; padding: 1.5rem;
  }
  .gate {
    width: min(26rem, 100%); background: #FFFDF8;
    border: 1px solid #E4DCCB; border-radius: 14px;
    padding: 2rem; box-shadow: 0 12px 40px rgba(80, 66, 40, .10);
  }
  .kicker {
    font-family: ui-monospace, monospace; font-size: .72rem;
    letter-spacing: .22em; text-transform: uppercase; color: #8A7A5C;
  }
  h1 { font-size: 1.4rem; margin: .6rem 0 .4rem; }
  p { font-size: .92rem; line-height: 1.55; color: #5C5344; margin: 0; }
</style>
</head>
<body>
  <main class="gate">
    <span class="kicker">Tomfoolery</span>
    <h1>Too many attempts</h1>
    <p>There have been several incorrect password attempts. Please wait about ${minutes} minute${minutes === 1 ? "" : "s"} and try again.</p>
  </main>
</body>
</html>`;
  return new Response(html, {
    status: 429,
    headers: {
      ...GATE_PAGE_HEADERS,
      "retry-after": String(retryAfterSeconds),
    },
  });
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const name = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (name && !(name in out)) {
      try {
        out[name] = decodeURIComponent(value);
      } catch {
        out[name] = value;
      }
    }
  }
  return out;
}

/**
 * Where to send the visitor after a successful login. Only same-origin
 * paths are allowed, blocking open-redirect abuse of the `next` field.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "/family";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/family";
  if (trimmed.includes("\\")) return "/family";
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return "/family";
  const clean = trimmed.split("#")[0] || "/family";
  const pathname = clean.split("?")[0];
  if (pathname === AUTH_PATH) return "/family";
  return clean;
}

/**
 * Security headers for the pages this function generates itself (gate,
 * throttle, not-configured). netlify.toml's [[headers]] rules do NOT apply
 * to edge-function-generated responses — verified live 2026-12-16: the
 * deployed gate page carried HSTS only. These pages are self-contained
 * (one inline <style>, one same-origin form), so their CSP can be strict.
 */
const GATE_PAGE_HEADERS: Record<string, string> = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "private, no-store",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'self'; base-uri 'none'",
  "x-frame-options": "SAMEORIGIN",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The password prompt. Carries no family names, photos, or PII of its own. */
export function gatePage(nextPath: string, failed = false): Response {
  const safeNext = escapeHtml(safeNextPath(nextPath));
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Family — private · Tomfoolery</title>
<style>
  :root { color-scheme: light; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center;
    background: #FAF6EE; color: #2E2A23;
    font-family: ui-sans-serif, system-ui, sans-serif; padding: 1.5rem;
  }
  .gate {
    width: min(26rem, 100%); background: #FFFDF8;
    border: 1px solid #E4DCCB; border-radius: 14px;
    padding: 2rem; box-shadow: 0 12px 40px rgba(80, 66, 40, .10);
  }
  .kicker {
    font-family: ui-monospace, monospace; font-size: .72rem;
    letter-spacing: .22em; text-transform: uppercase; color: #8A7A5C;
  }
  h1 { font-size: 1.4rem; margin: .6rem 0 .4rem; }
  p { font-size: .92rem; line-height: 1.55; color: #5C5344; margin: 0 0 1.2rem; }
  label { display: block; font-size: .8rem; margin-bottom: .35rem; color: #5C5344; }
  input {
    width: 100%; box-sizing: border-box; font-size: 1rem;
    padding: .65rem .8rem; border: 1px solid #D8CFB8; border-radius: 8px;
    background: #fff; color: inherit;
  }
  button {
    margin-top: .9rem; width: 100%; font-size: 1rem; font-weight: 600;
    padding: .7rem; border: 0; border-radius: 8px; cursor: pointer;
    background: #2E2A23; color: #FAF6EE;
  }
  .error {
    font-size: .85rem; color: #9A3B26; background: #F9E9E2;
    border: 1px solid #E8C4B2; border-radius: 8px;
    padding: .55rem .75rem; margin-bottom: 1rem;
  }
</style>
</head>
<body>
  <main class="gate">
    <span class="kicker">Tomfoolery</span>
    <h1>The family notebook is private</h1>
    <p>This section holds our family history. Enter the family password to read it.</p>
    ${failed ? '<p class="error" role="alert">That password didn\u2019t match. Try again.</p>' : ""}
    <form method="post" action="${AUTH_PATH}">
      <input type="hidden" name="next" value="${safeNext}" />
      <label for="password">Family password</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required autofocus />
      <button type="submit">Unlock</button>
    </form>
  </main>
</body>
</html>`;
  return new Response(html, {
    status: 401,
    headers: { ...GATE_PAGE_HEADERS },
  });
}

function notConfiguredPage(): Response {
  return new Response(
    "<!doctype html><html><head><meta name=robots content=\"noindex,nofollow\">" +
      "<title>Family — unavailable</title></head><body style=\"font-family:sans-serif;padding:3rem\">" +
      "<h1>The family section isn\u2019t available right now.</h1>" +
      "<p>The password hasn\u2019t been configured on the server yet. Nothing here is readable until it is.</p>" +
      "</body></html>",
    {
      status: 503,
      headers: { ...GATE_PAGE_HEADERS },
    },
  );
}

export function buildAuthCookie(cookieValue: string): string {
  return (
    `${COOKIE_NAME}=${cookieValue}; Path=/; Max-Age=${COOKIE_MAX_AGE}; ` +
    `Secure; HttpOnly; SameSite=Lax`
  );
}

/**
 * Decide the response for a request under the gated paths.
 * `next` continues to the static file when the visitor is authenticated.
 */
export async function gateResponse(
  request: Request,
  password: string,
  next: () => Promise<Response>,
  throttle?: ThrottleOptions,
): Promise<Response> {
  // Fail closed: without a configured password nobody reads anything.
  if (!password) return notConfiguredPage();

  const url = new URL(request.url);

  if (url.pathname === AUTH_PATH && request.method === "POST") {
    // Throttle check first: a locked-out client gets 429 even with the
    // right password, so the lockout can't be probed around. Store errors
    // skip throttling entirely — the gate decision below is unaffected.
    let throttleKey: string | null = null;
    let throttleRecord: ThrottleRecord | null = null;
    const now = throttle?.now ?? Date.now();
    if (throttle) {
      try {
        throttleKey = await throttleKeyFor(throttle.clientKey);
        throttleRecord = await throttle.store.get(throttleKey);
        const remainingMs = lockoutRemainingMs(throttleRecord, now);
        if (remainingMs > 0) {
          return throttledPage(Math.ceil(remainingMs / 1000));
        }
      } catch {
        throttleKey = null;
        throttleRecord = null;
      }
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return gatePage("/family", true);
    }
    const attempt = String(form.get("password") ?? "");
    const nextPath = safeNextPath(String(form.get("next") ?? "/family"));
    if (await passwordMatches(attempt, password)) {
      if (throttle && throttleKey) {
        try {
          await throttle.store.delete(throttleKey);
        } catch {
          // Best effort: a stale failure record is not a gate failure.
        }
      }
      const response = new Response(null, {
        status: 303,
        headers: {
          Location: nextPath,
          "Cache-Control": "private, no-store",
        },
      });
      response.headers.set(
        "Set-Cookie",
        buildAuthCookie(await expectedCookieValue(password)),
      );
      return response;
    }
    if (throttle && throttleKey) {
      try {
        await throttle.store.set(
          throttleKey,
          recordFailure(throttleRecord, now),
        );
      } catch {
        // Best effort: throttling must never break the gate response.
      }
    }
    return gatePage(nextPath, true);
  }

  const cookies = parseCookies(request.headers.get("cookie"));
  const presented = cookies[COOKIE_NAME];
  if (
    presented &&
    timingSafeEqual(presented, await expectedCookieValue(password))
  ) {
    const upstream = await next();
    const headers = new Headers(upstream.headers);
    headers.set("Cache-Control", "private, no-store");
    const existingVary = headers.get("Vary");
    if (!existingVary) {
      headers.set("Vary", "Cookie");
    } else if (
      !existingVary
        .split(",")
        .map((v) => v.trim().toLowerCase())
        .includes("cookie")
    ) {
      headers.set("Vary", `${existingVary}, Cookie`);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  }
  return gatePage(url.pathname + url.search);
}
