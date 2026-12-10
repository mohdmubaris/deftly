/**
 * Lets the iOS app use passkeys (webcredentials) and open deftly links (applinks) for this domain.
 * Set APPLE_TEAM_ID and IOS_BUNDLE_ID (e.g. app.deftly.ios) in the environment.
 */
export function GET() {
  const team = process.env.APPLE_TEAM_ID ?? "";
  const bundle = process.env.IOS_BUNDLE_ID ?? "app.deftly.ios";
  const appID = team ? `${team}.${bundle}` : null;
  const body = appID
    ? { webcredentials: { apps: [appID] }, applinks: { details: [{ appIDs: [appID], components: [{ "/": "/tools/*" }, { "/": "/open/*" }] }] } }
    : { webcredentials: { apps: [] }, applinks: { details: [] } };
  return Response.json(body, { headers: { "cache-control": "public, max-age=3600" } });
}
