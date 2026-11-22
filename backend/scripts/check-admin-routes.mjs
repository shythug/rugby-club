// Run with the API started:  node scripts/check-admin-routes.mjs
// Confirms every admin endpoint refuses requests that have no verified session, and public reads still work.
const BASE = process.env.API_BASE || 'http://localhost:4000';
const resources = ['fixtures', 'events', 'highlights', 'standings', 'news', 'players', 'sponsors', 'products', 'variants'];
const adminCalls = [
  ...resources.flatMap(r => [['GET', `/api/admin/${r}`], ['POST', `/api/admin/${r}`], ['PUT', `/api/admin/${r}/1`], ['DELETE', `/api/admin/${r}/1`]]),
  ['GET', '/api/admin/orders'], ['POST', '/api/admin/orders/1/fulfill'],
  ['GET', '/api/admin/trials'], ['POST', '/api/admin/trials/1/approve'], ['POST', '/api/admin/trials/1/reject'],
  ['POST', '/api/admin/upload'], ['GET', '/api/admin/auth/session'],
];
const publicReads = ['/api/health', '/api/fixtures', '/api/results', '/api/standings', '/api/players', '/api/news', '/api/sponsors', '/api/highlights', '/api/products'];
const forged = { Cookie: 'gw_admin=eyJhbGciOiJub25lIn0.eyJzaWQiOiIxIiwiYWlkIjoxfQ.', Authorization: 'Bearer forged' };

let bad = 0;
const hit = async (method, path, headers = {}) => {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: ['POST', 'PUT'].includes(method) ? '{}' : undefined });
  return res.status;
};
for (const [m, p] of adminCalls) for (const [label, h] of [['no session', {}], ['forged token', forged]]) {
  const s = await hit(m, p, h);
  if (s !== 401) { bad++; console.log(`FAIL  ${m} ${p} (${label}) -> ${s}, expected 401`); }
}
for (const p of publicReads) {
  const s = await hit('GET', p);
  if (s !== 200) { bad++; console.log(`FAIL  GET ${p} -> ${s}, expected 200 (public)`); }
}
console.log(bad ? `\n${bad} problem(s) found.` : `All ${adminCalls.length} admin endpoints are protected and ${publicReads.length} public reads are open.`);
process.exit(bad ? 1 : 0);