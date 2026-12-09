/**
 * Base URL for the APOS conversion service.
 *
 * In development the Vite dev server proxies /api to 127.0.0.1:8000, so a
 * relative base works. In the deployed site (apos.nxtgensec.org) there is no
 * /api on the Worker: server-dependent tools call the APOS conversion service
 * through the Cloudflare Tunnel at https://api.apos.nxtgensec.org, which
 * forwards to the machine running `cloudflared` and the FastAPI service.
 * Files are uploaded over that encrypted connection only while a conversion
 * runs; the service keeps no permanent copies.
 */
export function serviceApiBase(): string {
  return import.meta.env.DEV ? "" : "https://api.apos.nxtgensec.org";
}

/**
 * Resolve a service path (such as "/api/convert/capabilities" or a relative
 * downloadUrl returned by the API) against the conversion service base.
 */
export function serviceApiUrl(path: string): string {
  return serviceApiBase() + path;
}
