import vinextHandler from "vinext/server/fetch-handler";

function constantTimeEqual(a: string, b: string): boolean {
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

function isAuthorized(request: Request, expectedToken: string): boolean {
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
      return constantTimeEqual(password, expectedToken);
    } catch {
      return false;
    }
  }
  return false;
}

function withNoIndex(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

interface EvalEnv {
  EVAL_ACCESS_TOKEN?: string;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
  [key: string]: unknown;
}

const worker = {
  async fetch(request: Request, env: EvalEnv, ctx: unknown): Promise<Response> {
    const expectedToken =
      typeof env.EVAL_ACCESS_TOKEN === "string"
        ? env.EVAL_ACCESS_TOKEN.trim()
        : "";

    if (!expectedToken || expectedToken.length < 24) {
      return new Response(
        JSON.stringify({
          error: "vinext evaluation access protection is not configured (fail-closed).",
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
      return new Response("Authentication required for BVILDER LABS vinext evaluation.", {
        status: 401,
        headers: {
          "WWW-Authenticate": 'Basic realm="BVILDER LABS vinext Evaluation"',
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      });
    }

    const cleanHeaders = new Headers(request.headers);
    cleanHeaders.delete("authorization");
    cleanHeaders.delete("x-bvilder-eval-token");
    const cleanRequest = new Request(request, { headers: cleanHeaders });

    if (
      env.ASSETS &&
      (cleanRequest.method === "GET" || cleanRequest.method === "HEAD")
    ) {
      const assetRes = await env.ASSETS.fetch(cleanRequest);
      if (assetRes.status !== 404) {
        return withNoIndex(assetRes);
      }
    }

    const appRes = await (
      vinextHandler as {
        fetch: (req: Request, e: EvalEnv, c: unknown) => Promise<Response>;
      }
    ).fetch(cleanRequest, env, ctx);
    return withNoIndex(appRes);
  },
};

export default worker;
