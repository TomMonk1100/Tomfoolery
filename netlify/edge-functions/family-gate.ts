// Password gate for the family-history section (/family/*, /images/family/*).
//
// Netlify Edge Function (Deno runtime). The shared password lives in the
// FAMILY_PAGE_PASSWORD environment variable, set in the Netlify dashboard —
// it is never in the repo. All decision logic is in family-gate-lib.ts so it
// can be unit-tested with vitest.

// Minimal shape of the Netlify edge Context we use, declared locally so
// `npm run typecheck` stays green without Deno remote types.
interface EdgeContext {
  next: () => Promise<Response>;
  ip: string;
}

// Netlify injects this global in the edge runtime.
declare const Netlify: {
  env: { get: (key: string) => string | undefined };
};

import { getStore } from "@netlify/blobs";
import {
  gateResponse,
  type ThrottleOptions,
  type ThrottleRecord,
  type ThrottleStore,
} from "../edge-functions-lib/family-gate-lib.ts";

/**
 * Durable per-IP failure counter for the login throttle (pen test
 * 2026-12-16, F1), backed by Netlify Blobs — the site already provisions
 * Blobs for the scores function. Strong consistency so a burst of failures
 * spread across edge isolates still counts against one record. Any Blobs
 * error degrades to "no throttle" (the lib also swallows store errors);
 * the password check itself never depends on the store.
 */
function blobsThrottleStore(): ThrottleStore {
  const store = getStore({
    name: "family-gate-throttle",
    consistency: "strong",
  });
  return {
    async get(key: string): Promise<ThrottleRecord | null> {
      const value: unknown = await store.get(key, { type: "json" });
      if (
        value !== null &&
        typeof value === "object" &&
        typeof (value as ThrottleRecord).fails === "number" &&
        typeof (value as ThrottleRecord).windowStart === "number" &&
        typeof (value as ThrottleRecord).lockedUntil === "number"
      ) {
        return value as ThrottleRecord;
      }
      return null;
    },
    async set(key: string, record: ThrottleRecord): Promise<void> {
      await store.setJSON(key, record);
    },
    async delete(key: string): Promise<void> {
      await store.delete(key);
    },
  };
}

export default async function handler(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const password = Netlify.env.get("FAMILY_PAGE_PASSWORD") ?? "";
  // TEMPORARY diagnostic (2026-12-16, F1 live-verification): the first
  // deployed throttle never engaged live. The x-gate-throttle-debug header
  // on auth responses reports where the chain breaks — no IP, store
  // construction error, or a named store-op error. Remove once diagnosed.
  let debug = "no-ip";
  let throttle: ThrottleOptions | undefined;
  if (context.ip) {
    debug = "ip-ok";
    try {
      const raw = blobsThrottleStore();
      debug = "store-created";
      const store: ThrottleStore = {
        async get(key: string) {
          try {
            return await raw.get(key);
          } catch (e) {
            debug = `get-error:${(e as Error).name}`;
            throw e;
          }
        },
        async set(key: string, record: ThrottleRecord) {
          try {
            await raw.set(key, record);
          } catch (e) {
            debug = `set-error:${(e as Error).name}`;
            throw e;
          }
        },
        async delete(key: string) {
          try {
            await raw.delete(key);
          } catch (e) {
            debug = `delete-error:${(e as Error).name}`;
            throw e;
          }
        },
      };
      throttle = { store, clientKey: context.ip };
    } catch (e) {
      debug = `ctor-error:${(e as Error).name}`;
      throttle = undefined;
    }
  }
  const response = await gateResponse(
    request,
    password,
    () => context.next(),
    throttle,
  );
  const url = new URL(request.url);
  if (url.pathname === "/family/__auth") {
    response.headers.set("x-gate-throttle-debug", debug);
  }
  return response;
}
