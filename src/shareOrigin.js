// Which address the Share screen hands out. Kept apart from share.jsx so the
// rule can be tested without React. See DECISIONS.md, "Share Fretwork with a
// QR code".
export const CANONICAL_ORIGIN = "https://fretwork.reyna.studio";

// Production hosts, old and new. Opening the app on either one shares the
// canonical domain, so an install made on the old Vercel address still hands
// out the new one. Any other host (a Vercel preview, localhost) shares itself,
// which keeps phone testing of previews working.
const PRODUCTION_HOSTS = new Set(["fretwork.reyna.studio", "fretwork-pi.vercel.app"]);

export function shareOrigin(location) {
  return PRODUCTION_HOSTS.has(location.host) ? CANONICAL_ORIGIN : location.origin;
}
