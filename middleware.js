// Vercel Routing Middleware (runs before static files, unlike vercel.json
// rewrites). On the old fretwork-pi.vercel.app domain, /sw.js serves
// public/retire-sw.js instead, so apps installed from that domain drop their
// cached build and follow the redirect to fretwork.reyna.studio.
export const config = { matcher: '/sw.js' };

export default function middleware(request) {
  const url = new URL(request.url);
  if (url.hostname !== 'fretwork-pi.vercel.app') {
    return new Response(null, { headers: { 'x-middleware-next': '1' } });
  }
  return new Response(null, {
    headers: { 'x-middleware-rewrite': new URL('/retire-sw.js', url).toString() },
  });
}
