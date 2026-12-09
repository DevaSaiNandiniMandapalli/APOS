/**
 * Base URL for the local APOS API.
 *
 * In development the Vite dev server proxies /api to 127.0.0.1:8000, so a
 * relative base works and keeps the loopback promise simple. In the deployed
 * site (apos.nxtgensec.org) there is no /api on the Worker: server-dependent
 * tools must call the APOS service running on the visitor's own machine at
 * http://127.0.0.1:8000. Browsers treat loopback as trustworthy, and the API
 * answers CORS plus Chrome's Private Network Access preflight for the
 * deployed origin.
 */
export function localApiBase(): string {
  return import.meta.env.DEV ? "" : "http://127.0.0.1:8000";
}

/**
 * Resolve a local-service path (such as "/api/convert/capabilities" or a
 * relative downloadUrl returned by the API) against the local service base.
 */
export function localApiUrl(path: string): string {
  return localApiBase() + path;
}
