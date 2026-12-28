/* Runs on Vercel after the build. Vercel shows the screens and sends everything under /api to the backend.
   Set these in Vercel, Settings, Environment Variables. They are never in this code:
   JEWEL_SERVER  the backend's address, like http://203.0.113.10:4000
   JEWEL_SECRET  the key the backend expects from Vercel */
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const server = (process.env.JEWEL_SERVER ?? '').trim().replace(/\/+$/, '');
if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(server)) { console.error('JEWEL_SERVER is missing or wrong in Vercel. It must look like http://203.0.113.10:4000'); process.exit(1); }
if (!process.env.JEWEL_SECRET) { console.error('JEWEL_SECRET is missing in Vercel.'); process.exit(1); }

const csp = "default-src 'self';base-uri 'self';font-src 'self' data:;form-action 'self';frame-ancestors 'none';img-src 'self' data:;media-src 'self' blob:;object-src 'none';script-src 'self';script-src-attr 'none';style-src 'self' 'unsafe-inline';upgrade-insecure-requests";
const out = '.vercel/output';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync('dist', out + '/static', { recursive: true });
writeFileSync(out + '/config.json', JSON.stringify({
  version: 3,
  routes: [
    // Private answers are never kept by Vercel.
    { src: '^/api/(.*)$', headers: { 'x-vercel-enable-rewrite-caching': '0' }, continue: true },
    { src: '^/api/(.*)$', dest: `${server}/api/$1`, transforms: [{ type: 'request.headers', op: 'set', target: { key: 'x-jewel-proxy' }, args: '$JEWEL_SECRET', env: ['JEWEL_SECRET'] }] },
    { src: '^/(.*)$', headers: { 'content-security-policy': csp, 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'strict-transport-security': 'max-age=31536000' }, continue: true },
    { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { handle: 'filesystem' },
    { src: '^/admin/?$', dest: '/index.html' }
  ]
}, null, 2) + '\n');
