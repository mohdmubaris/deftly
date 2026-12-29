/**
 * Digital Asset Links: lets the Android app use this domain's passkeys and open its links.
 * Set ANDROID_PACKAGE (e.g. com.snapdeft) and ANDROID_CERT_SHA256 (comma-separated SHA-256 fingerprints
 * of the release + Play signing certificates).
 */
export function GET() {
  const pkg = process.env.ANDROID_PACKAGE ?? "com.snapdeft";
  const certs = (process.env.ANDROID_CERT_SHA256 ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const body = certs.length
    ? [
        {
          relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"],
          target: { namespace: "android_app", package_name: pkg, sha256_cert_fingerprints: certs },
        },
      ]
    : [];
  return Response.json(body, { headers: { "cache-control": "public, max-age=3600" } });
}
