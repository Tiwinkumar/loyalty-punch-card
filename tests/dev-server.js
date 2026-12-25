// Runs the website against an in-memory copy of the database. For testing only: data is lost on exit.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { makeDb, rpc, OWNER, STAFF } from './db.js';
const db = await makeDb(), port = 8765, tokens = new Map();
// Dummy customers: name, mobile, punches. They all use the PIN 1234.
for (const [name, mobile, n] of [['Anitha', '9000012301', 7], ['Karthik', '9000012302', 9], ['Priya', '9000012303', 2]]) {
  await rpc(db, null, 'join_card', { p_shop: 'davara', p_name: name, p_phone: mobile, p_pin: '1234' });
  await db.query(`insert into app.events(shop_id,customer_id,kind,at,by_user) select 'davara',c.id,'punch',now()-make_interval(days=>d),$3 from app.customers c, generate_series($2::int,1,-1) d where c.phone=$1`, [mobile, n, STAFF]);
  await db.query('update app.customers set punches=$2 where phone=$1', [mobile, n]);
}
const users = { 'admin@davara.invalid': [OWNER, 'owner-test-login'], 'staff@davara.invalid': [STAFF, 'staff-test-login'] };
const files = { '/': 'index.html', '/index.html': 'index.html', '/demo.html': 'demo.html', '/style.css': 'style.css', '/app.js': 'app.js' };
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
http.createServer(async (q, r) => {
  const { pathname: p } = new URL(q.url, 'http://x'), send = (s, d, t = 'application/json') => { r.writeHead(s, { 'content-type': t + ';charset=utf-8' }); r.end(typeof d === 'string' || Buffer.isBuffer(d) ? d : JSON.stringify(d)); };
  let body = ''; for await (const c of q) body += c;
  const user = tokens.get((q.headers.authorization || '').slice(7)) || null;
  try {
    if (p === '/config.js') return send(200, `window.CONFIG={url:location.origin,key:'local-test',shop:'davara'};`, types.js);
    if (files[p]) return send(200, await readFile(new URL('../' + files[p], import.meta.url)), types[files[p].split('.').pop()]);
    if (p === '/auth/v1/token') {
      const b = JSON.parse(body), u = users[b.email]; if (!u || u[1] !== b.password) return send(400, { code: 'invalid_credentials', message: 'Invalid login credentials' });
      const t = ['{"alg":"none"}', JSON.stringify({ sub: u[0], exp: Math.floor(Date.now() / 1000) + 3600, jti: randomUUID() }), 'x'].map(x => Buffer.from(x).toString('base64url')).join('.');
      tokens.set(t, u[0]); return send(200, { access_token: t, token_type: 'bearer', expires_in: 3600, refresh_token: randomUUID(), user: { id: u[0], email: b.email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } });
    }
    if (p === '/auth/v1/logout') { r.writeHead(204); return r.end(); }
    if (p.startsWith('/rest/v1/rpc/')) return send(200, JSON.stringify(await rpc(db, user, p.slice(13), JSON.parse(body || '{}')) ?? null));
    send(404, { message: 'Not found' });
  } catch (e) { send(e.code === '42501' ? 403 : 400, { code: e.code, message: e.message }); }
}).listen(port, () => console.log('Test site on http://localhost:' + port));
