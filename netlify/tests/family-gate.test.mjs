import { describe, expect, it } from "vitest";
import {
  COOKIE_NAME,
  THROTTLE_MAX_FAILS,
  buildAuthCookie,
  expectedCookieValue,
  gatePage,
  gateResponse,
  lockoutRemainingMs,
  parseCookies,
  passwordMatches,
  recordFailure,
  safeNextPath,
  throttleKeyFor,
  timingSafeEqual,
} from "../edge-functions-lib/family-gate-lib.ts";

const PASSWORD = "correct horse batter staple";

describe("timingSafeEqual", () => {
  it("accepts identical strings", () => {
    expect(timingSafeEqual("abc", "abc")).toBe(true);
  });
  it("rejects differing strings", () => {
    expect(timingSafeEqual("abc", "abd")).toBe(false);
  });
  it("rejects different lengths", () => {
    expect(timingSafeEqual("abc", "abcd")).toBe(false);
  });
});

describe("passwordMatches", () => {
  it("accepts the right password", async () => {
    expect(await passwordMatches(PASSWORD, PASSWORD)).toBe(true);
  });
  it("rejects the wrong password", async () => {
    expect(await passwordMatches("nope", PASSWORD)).toBe(false);
  });
  it("rejects empty attempts", async () => {
    expect(await passwordMatches("", PASSWORD)).toBe(false);
  });
});

describe("parseCookies", () => {
  it("parses a cookie header", () => {
    const out = parseCookies("a=1; b=two; __Host-tf-family=xyz");
    expect(out.a).toBe("1");
    expect(out.b).toBe("two");
    expect(out[COOKIE_NAME]).toBe("xyz");
  });
  it("handles a missing header", () => {
    expect(parseCookies(null)).toEqual({});
  });
  it("tolerates malformed percent-encoding without throwing", () => {
    const out = parseCookies("bad=%E0%A4%A; __Host-tf-family=valid123");
    expect(out.bad).toBe("%E0%A4%A");
    expect(out[COOKIE_NAME]).toBe("valid123");
  });
});

describe("safeNextPath", () => {
  it("allows family paths", () => {
    expect(safeNextPath("/family/person/abc/")).toBe("/family/person/abc/");
  });
  it("preserves query strings while stripping fragments", () => {
    expect(safeNextPath("/family/person/abc/?tab=sources&view=full#top")).toBe(
      "/family/person/abc/?tab=sources&view=full",
    );
  });
  it("blocks protocol-relative URLs", () => {
    expect(safeNextPath("//evil.com/x")).toBe("/family");
  });
  it("blocks absolute URLs", () => {
    expect(safeNextPath("https://evil.com/")).toBe("/family");
  });
  it("blocks backslashes and empties", () => {
    expect(safeNextPath("/\\evil")).toBe("/family");
    expect(safeNextPath("")).toBe("/family");
    expect(safeNextPath(null)).toBe("/family");
  });
  it("strips fragments", () => {
    expect(safeNextPath("/family#top")).toBe("/family");
  });
  it("blocks ASCII control characters", () => {
    expect(safeNextPath("/family\r\nSet-Cookie: a=1")).toBe("/family");
    expect(safeNextPath("/family/\x00test")).toBe("/family");
    expect(safeNextPath("/family/\x7ftest")).toBe("/family");
  });
  it("blocks redirecting back to the auth endpoint", () => {
    expect(safeNextPath("/family/__auth")).toBe("/family");
    expect(safeNextPath("/family/__auth?retry=1")).toBe("/family");
  });
});

describe("expectedCookieValue", () => {
  it("is deterministic hex", async () => {
    const v1 = await expectedCookieValue(PASSWORD);
    const v2 = await expectedCookieValue(PASSWORD);
    expect(v1).toBe(v2);
    expect(v1).toMatch(/^[0-9a-f]{64}$/);
  });
  it("differs per password", async () => {
    expect(await expectedCookieValue("one")).not.toBe(
      await expectedCookieValue("two"),
    );
  });
});

describe("buildAuthCookie", () => {
  it("sets hardened attributes", () => {
    const c = buildAuthCookie("abc123");
    expect(c).toContain(`${COOKIE_NAME}=abc123`);
    expect(c).toContain("Path=/");
    expect(c).toContain("Secure");
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
  });
});

describe("gatePage", () => {
  it("is never indexed, never cached, and carries no PII", async () => {
    const res = gatePage("/family");
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const html = await res.text();
    expect(html).toContain("noindex");
    expect(html).not.toContain("Muncie");
  });
});

describe("gateResponse", () => {
  const next = async () =>
    new Response("secret content", { status: 200 });

  it("fails closed when no password is configured", async () => {
    const res = await gateResponse(
      new Request("https://tommuncie.com/family"),
      "",
      next,
    );
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });

  it("shows the gate to anonymous visitors and preserves query strings in next", async () => {
    const res = await gateResponse(
      new Request("https://tommuncie.com/family/person/x/?tab=sources&sort=date"),
      PASSWORD,
      next,
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const html = await res.text();
    expect(html).toContain('name="next" value="/family/person/x/?tab=sources&amp;sort=date"');
  });

  it("serves content with a valid cookie even alongside a malformed cookie and sets private no-store + Vary Cookie", async () => {
    const value = await expectedCookieValue(PASSWORD);
    const res = await gateResponse(
      new Request("https://tommuncie.com/family", {
        headers: { cookie: `broken=%ZZ; ${COOKIE_NAME}=${value}` },
      }),
      PASSWORD,
      async () =>
        new Response("secret content", {
          status: 200,
          headers: { "cache-control": "public, max-age=3600", vary: "Accept-Encoding" },
        }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("vary")).toBe("Accept-Encoding, Cookie");
    expect(await res.text()).toBe("secret content");
  });

  it("handles malformed form data on POST /family/__auth without throwing", async () => {
    const res = await gateResponse(
      new Request("https://tommuncie.com/family/__auth", {
        method: "POST",
        headers: { "content-type": "multipart/form-data; boundary=broken" },
        body: "not valid multipart",
      }),
      PASSWORD,
      next,
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.text()).toContain("didn\u2019t match");
  });

  it("rejects a forged cookie", async () => {
    const res = await gateResponse(
      new Request("https://tommuncie.com/family", {
        headers: { cookie: `${COOKIE_NAME}=forged` },
      }),
      PASSWORD,
      next,
    );
    expect(res.status).toBe(401);
  });

  function postForm(fields) {
    const body = new URLSearchParams(fields);
    return new Request("https://tommuncie.com/family/__auth", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
  }

  it("sets the auth cookie and no-store header on a correct password", async () => {
    const res = await gateResponse(
      postForm({ password: PASSWORD, next: "/family/person/x/?tab=sources" }),
      PASSWORD,
      next,
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/family/person/x/?tab=sources");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(COOKIE_NAME);
  });

  it("rejects a wrong password without setting a cookie", async () => {
    const res = await gateResponse(
      postForm({ password: "wrong", next: "/family" }),
      PASSWORD,
      next,
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await res.text()).toContain("didn\u2019t match");
  });
});

describe("buildAuthCookie lifetime (pen test F3)", () => {
  it("expires after 30 days, not a year", () => {
    const c = buildAuthCookie("abc123");
    expect(c).toContain("Max-Age=2592000");
    expect(c).not.toContain("Max-Age=31536000");
  });
});

describe("login throttle (pen test F1)", () => {
  const T0 = 1_700_000_000_000;

  function memoryStore() {
    const map = new Map();
    return {
      map,
      async get(key) {
        return map.get(key) ?? null;
      },
      async set(key, record) {
        map.set(key, record);
      },
      async delete(key) {
        map.delete(key);
      },
    };
  }

  function postForm(fields) {
    return new Request("https://tommuncie.com/family/__auth", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields),
    });
  }

  const next = async () => new Response("secret content", { status: 200 });

  it("recordFailure locks on the Nth failure inside the window", () => {
    let rec = null;
    for (let i = 0; i < THROTTLE_MAX_FAILS - 1; i++) {
      rec = recordFailure(rec, T0 + i * 1000);
      expect(lockoutRemainingMs(rec, T0 + i * 1000)).toBe(0);
    }
    rec = recordFailure(rec, T0 + 10_000);
    expect(lockoutRemainingMs(rec, T0 + 10_000)).toBeGreaterThan(0);
  });

  it("recordFailure starts a fresh window after the old one expires", () => {
    const old = { fails: 9, windowStart: T0, lockedUntil: 0 };
    const rec = recordFailure(old, T0 + 16 * 60 * 1000);
    expect(rec.fails).toBe(1);
    expect(rec.lockedUntil).toBe(0);
  });

  it("throttleKeyFor hashes the client key", async () => {
    const key = await throttleKeyFor("203.0.113.7");
    expect(key).not.toContain("203.0.113.7");
    expect(key).toMatch(/^ip-[0-9a-f]{64}$/);
  });

  it("returns 429 after THROTTLE_MAX_FAILS wrong passwords, even for the right one", async () => {
    const store = memoryStore();
    const throttle = { store, clientKey: "203.0.113.7", now: T0 };
    for (let i = 0; i < THROTTLE_MAX_FAILS; i++) {
      const res = await gateResponse(
        postForm({ password: "wrong", next: "/family" }),
        PASSWORD,
        next,
        throttle,
      );
      expect(res.status).toBe(401);
    }
    const locked = await gateResponse(
      postForm({ password: PASSWORD, next: "/family" }),
      PASSWORD,
      next,
      throttle,
    );
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(locked.headers.get("set-cookie")).toBeNull();
  });

  it("a successful login clears the failure record", async () => {
    const store = memoryStore();
    const throttle = { store, clientKey: "198.51.100.9", now: T0 };
    await gateResponse(
      postForm({ password: "wrong", next: "/family" }),
      PASSWORD,
      next,
      throttle,
    );
    expect(store.map.size).toBe(1);
    const res = await gateResponse(
      postForm({ password: PASSWORD, next: "/family" }),
      PASSWORD,
      next,
      throttle,
    );
    expect(res.status).toBe(303);
    expect(store.map.size).toBe(0);
  });

  it("a broken throttle store never breaks the gate", async () => {
    const broken = {
      async get() {
        throw new Error("blobs down");
      },
      async set() {
        throw new Error("blobs down");
      },
      async delete() {
        throw new Error("blobs down");
      },
    };
    const throttle = { store: broken, clientKey: "192.0.2.1", now: T0 };
    const wrong = await gateResponse(
      postForm({ password: "wrong", next: "/family" }),
      PASSWORD,
      next,
      throttle,
    );
    expect(wrong.status).toBe(401);
    const right = await gateResponse(
      postForm({ password: PASSWORD, next: "/family" }),
      PASSWORD,
      next,
      throttle,
    );
    expect(right.status).toBe(303);
  });
});

describe("gate page security headers", () => {
  it("gatePage carries CSP frame protection, nosniff, and referrer policy", async () => {
    const res = gatePage("/family");
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("default-src 'none'");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe(
      "strict-origin-when-cross-origin",
    );
  });
});
