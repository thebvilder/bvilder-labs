import openNextWorker from "../.open-next/worker.js";
export {
  BucketCachePurge,
  DOQueueHandler,
  DOShardedTagCache,
} from "../.open-next/worker.js";

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

function isAuthorized(request, expectedToken) {
  const headerToken = request.headers.get("x-bvilder-eval-token");
  if (headerToken && constantTimeEqual(headerToken, expectedToken)) {
    return true;
  }

  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Basic ")) {
    try {
      const decoded = atob(authHeader.slice(6).trim());
      const colonIdx = decoded.indexOf(":");
      const password = colonIdx >= 0 ? decoded.slice(colonIdx + 1) : decoded;
      if (constantTimeEqual(password, expectedToken)) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

function withNoIndex(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Protected Cloudflare Evaluation entrypoint (`env.evaluation` ONLY).
 * Fails closed (503) if EVAL_ACCESS_TOKEN is unset; enforces constant-time
 * auth (401) and X-Robots-Tag: noindex, nofollow on every asset & route.
 * Production (`bvilder-labs`) runs `.open-next/worker.js` directly with zero wrapper.
 */
const evalWorker = {
  async fetch(request, env, ctx) {
    const expectedToken =
      typeof env.EVAL_ACCESS_TOKEN === "string"
        ? env.EVAL_ACCESS_TOKEN.trim()
        : "";

    if (!expectedToken || expectedToken.length < 24) {
      return new Response(
        JSON.stringify({
          error:
            "Evaluation access protection is not configured (fail-closed).",
        }),
        {
          status: 503,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow",
          },
        }
      );
    }

    if (!isAuthorized(request, expectedToken)) {
      return new Response("Authentication required for BVILDER LABS evaluation staging.", {
        status: 401,
        headers: {
          "WWW-Authenticate": 'Basic realm="BVILDER LABS Cloudflare Evaluation"',
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      });
    }

    // Strip eval gate credentials before forwarding to assets / Next.js handler
    const cleanHeaders = new Headers(request.headers);
    cleanHeaders.delete("authorization");
    cleanHeaders.delete("x-bvilder-eval-token");
    const cleanRequest = new Request(request, { headers: cleanHeaders });

    if (
      env.ASSETS &&
      (cleanRequest.method === "GET" || cleanRequest.method === "HEAD")
    ) {
      const assetResponse = await env.ASSETS.fetch(cleanRequest);
      if (assetResponse.status !== 404) {
        return withNoIndex(assetResponse);
      }
    }

    const appResponse = await openNextWorker.fetch(cleanRequest, env, ctx);
    return withNoIndex(appResponse);
  },
};

export default evalWorker;
