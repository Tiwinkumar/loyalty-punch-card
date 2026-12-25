// Runs the SQL printed in SETUP.md, so the guide cannot drift away from the database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDb, rpc } from './db.js';
const A = '00000000-0000-4000-8000-0000000000a1', B = '00000000-0000-4000-8000-0000000000b2', shop = 'my-shop';
test('the steps in SETUP.md create a working shop', async () => {
  const db = await makeDb(), sql = [...readFileSync(new URL('../SETUP.md', import.meta.url), 'utf8').matchAll(/```sql\n([\s\S]*?)```/g)].map(m => m[1]);
  const run = async start => { const q = sql.filter(s => s.startsWith(start)); assert.equal(q.length, 1, start); return (await db.exec(q[0])).at(-1).rows; };
  // The guide relies on password hashes, which the small test table does not have.
  await db.exec(`alter table auth.users add encrypted_password text, add updated_at timestamptz; insert into auth.users(id,email) values ('${A}','admin@my-shop.invalid'),('${B}','staff@my-shop.invalid')`);
  await run('insert into app.shops'); await run('update app.shops set tz'); await run('insert into app.members');
  const roles = (await run('select u.email')).filter(r => r.shop_id === shop).map(r => r.role).sort(); assert.deepEqual(roles, ['owner', 'staff']);
  const menu = await rpc(db, null, 'get_shop', { p_shop: shop }); assert.equal(menu.name, 'My Shop Name'); assert.equal(menu.items.length, 2);
  const { key } = await rpc(db, null, 'join_card', { p_shop: shop, p_name: 'Test', p_phone: '9000000000', p_pin: '4821' });
  const c = await rpc(db, B, 'staff_find', { p_shop: shop, p_phone: '9000000000' });
  assert.equal((await rpc(db, B, 'staff_act', { p_customer: c.id, p_action: 'punch' })).punches, 1);
  assert.equal((await rpc(db, A, 'owner_dashboard', { p_shop: shop })).members, 1);
  await assert.rejects(rpc(db, B, 'staff_recent', { p_shop: 'davara' }), /Not allowed/);
  await run('update app.shops set name'); assert.equal((await rpc(db, null, 'get_shop', { p_shop: shop })).cats.length, 3);
  assert.equal((await run('with new as')).length, 0);
  const reset = sql.find(s => s.startsWith('with new as')).replace("select ''", "select 'only-a-test'");
  assert.equal((await db.exec(reset)).at(-1).rows[0].result, 'password changed');
  await run('delete from app.customers'); assert.equal(await rpc(db, null, 'my_card', { p_key: key }), null);
  await db.close();
});
