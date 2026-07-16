// SSRF protection for server-side fetching of user-supplied share links.
//
// The binding control here is an allowlist of public provider hosts: an attacker
// cannot point us at 169.254.169.254 (cloud metadata), 127.0.0.1 (the local
// Obsidian REST API), or RFC1918 internal hosts because those hostnames/IPs are
// not in the allowlist, and raw-IP hosts fail the allowlist too. A
// DNS-resolution-based private-range check would be useful defense-in-depth
// (against DNS rebinding), but the allowlist is the primary/binding control.
// We also require https and never disable TLS.

const ALLOWED_HOSTS = [
  "chatgpt.com",
  "chat.openai.com",
  "openai.com",
  "claude.ai",
  "gemini.google.com",
  "grok.com",
  "x.ai",
  "x.com",
  "twitter.com",
] as const;

function isAllowedHost(host: string): boolean {
  return ALLOWED_HOSTS.some((domain) => host === domain || host.endsWith("." + domain));
}

/**
 * Parse `rawUrl` and throw unless it is https AND its hostname is in the
 * allowlist (exact match or a subdomain of an allowed domain). Returns the
 * parsed URL on success.
 */
export function assertAllowedShareUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid share URL: ${rawUrl}`);
  }
  if (url.protocol !== "https:") {
    throw new Error(`Blocked share URL (protocol must be https): ${rawUrl}`);
  }
  if (!isAllowedHost(url.hostname)) {
    throw new Error(`Blocked share URL (host not allowed): ${url.hostname}`);
  }
  return url;
}

/**
 * Validate `rawUrl`, then fetch it with `redirect: "manual"`. If the response is
 * a 3xx, re-validate the Location header through `assertAllowedShareUrl` and
 * follow exactly ONE redirect (also manual). Rejects after one hop, on a missing
 * Location, or if any target fails validation. Returns the response text.
 */
export async function fetchShareHtml(rawUrl: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const url = assertAllowedShareUrl(rawUrl);
  const res = await fetchImpl(url.href, { redirect: "manual" });

  if (res.status >= 300 && res.status < 400) {
    const location = res.headers.get("location");
    if (!location) {
      throw new Error(`Blocked share URL (redirect without Location): ${url.href}`);
    }
    // Re-validate the redirect target through the same allowlist before following.
    const next = assertAllowedShareUrl(location);
    const redirected = await fetchImpl(next.href, { redirect: "manual" });
    if (redirected.status >= 300 && redirected.status < 400) {
      throw new Error(`Blocked share URL (too many redirects): ${next.href}`);
    }
    return redirected.text();
  }

  return res.text();
}
