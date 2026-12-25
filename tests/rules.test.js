import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb, rpc, OWNER, STAFF, OTHER, NEW } from './db.js';
let db; const S = 'davara';
before(async () => { db = await makeDb(); });
after(() => db.close());
const call = (u, n, a) => rpc(db, u, n, a);
const denied = p => assert.rejects(p, /Not allowed|permission denied/);
const join = async (phone, name = 'Anitha') => (await call(null, 'join_card', { p_shop: S, p_name: name, p_phone: phone, p_pin: '4821' })).key;
const find = phone => call(STAFF, 'staff_find', { p_shop: S, p_phone: phone });
const act = (id, a, u = STAFF) => call(u, 'staff_act', { p_customer: id, p_action: a });
const yesterday = () => db.exec(`update app.events set at = at - interval '1 day'`);

test('visitors see the menu but no tables', async () => {
  assert.equal((await call(null, 'get_shop', { p_shop: S })).items.length, 12);
  for (const role of ['anon', 'authenticated']) for (const t of ['customers', 'events', 'members', 'sessions'])
    await assert.rejects(db.transaction(async tx => { await tx.exec(`set local role ${role}`); await tx.query(`select * from app.${t}`); }), /permission denied/);
});
test('join, wrong number, duplicate number, PIN', async () => {
  const key = await join('9000000001');
  const c = await call(null, 'my_card', { p_key: key });
  assert.equal(c.punches, 0); assert.equal(c.phone, '9000000001'); assert.equal(c.pin_hash, undefined);
  assert.ok((await call(null, 'join_card', { p_shop: S, p_name: 'X', p_phone: '9000000001', p_pin: '1111' })).exists);
  assert.match((await call(null, 'join_card', { p_shop: S, p_name: 'X', p_phone: '12345', p_pin: '1111' })).error, /valid/);
  assert.ok((await call(null, 'open_card', { p_shop: S, p_phone: '9000000001', p_pin: '4821' })).key);
  assert.equal(await call(null, 'my_card', { p_key: 'guess' }), null);
  await call(null, 'close_card', { p_key: key });
  assert.equal(await call(null, 'my_card', { p_key: key }), null);
});
test('five wrong PINs lock the card, even for the right PIN', async () => {
  await join('9000000002');
  const open = p => call(null, 'open_card', { p_shop: S, p_phone: '9000000002', p_pin: p });
  for (let i = 0; i < 5; i++) assert.match((await open('0000')).error, /wrong/);
  assert.match((await open('4821')).error, /Too many/);
});
test('customers and other shops cannot punch, look up or manage', async () => {
  await join('9000000003'); const c = await find('9000000003');
  for (const u of [null, NEW, OTHER]) {
    await denied(act(c.id, 'punch', u)); await denied(act(c.id, 'reset_pin', u));
    await denied(call(u, 'staff_find', { p_shop: S, p_phone: '9000000003' })); await denied(call(u, 'staff_recent', { p_shop: S }));
  }
  for (const u of [null, NEW, OTHER, STAFF]) {
    await denied(call(u, 'owner_dashboard', { p_shop: S })); await denied(call(u, 'owner_save_rule', { p_shop: S, p_goal: 3, p_gift: 'x', p_daily: 1 }));
    await denied(call(u, 'owner_add_staff', { p_shop: S, p_email: 'new@shop.test', p_name: 'N' })); await denied(call(u, 'owner_remove_staff', { p_shop: S, p_user: STAFF }));
    await denied(call(u, 'owner_save_item', { p_shop: S, p_id: null, p_name: 'x', p_descr: '', p_price: 1, p_cat: 0, p_veg: true, p_sold_out: false }));
    await denied(call(u, 'owner_remove_item', { p_shop: S, p_id: c.id }));
  }
  assert.equal((await find('9000000003')).punches, 0);
});
test('QR and mobile number find the same customer, without the full number', async () => {
  const key = await join('9000000004'); const card = await call(null, 'my_card', { p_key: key });
  const a = await call(STAFF, 'staff_find', { p_shop: S, p_qr: card.qr }), b = await find('9000000004');
  assert.deepEqual(a, b); assert.equal(b.last4, '0004'); assert.ok(!JSON.stringify(b).includes('9000000004'));
  assert.equal(await call(OTHER, 'staff_find', { p_shop: 'rival', p_qr: card.qr }), null);
  assert.equal(await find('9999999999'), null);
});
test('daily limit, full card, reward and undo', async () => {
  const key = await join('9000000005'); const { id } = await find('9000000005');
  assert.match((await act(id, 'free')).error, /not full/);
  assert.equal((await act(id, 'punch')).punches, 1); assert.equal((await act(id, 'punch')).punches, 2);
  assert.match((await act(id, 'punch')).error, /Daily limit/);
  assert.equal((await act(id, 'undo')).punches, 1); assert.equal((await act(id, 'punch')).punches, 2);
  for (let n = 2; n < 9; n++) { await yesterday(); assert.equal((await act(id, 'punch')).punches, n + 1); }
  assert.match((await act(id, 'punch')).error, /full/);
  assert.equal((await act(id, 'free')).punches, 0);
  assert.equal((await act(id, 'undo')).punches, 9);
  assert.equal((await act(id, 'free')).punches, 0);
  assert.equal((await call(null, 'my_card', { p_key: key })).visits[0].kind, 'free');
  await yesterday(); assert.match((await act(id, 'undo')).error, /Nothing/);
});
test('PIN reset signs phones out and keeps punches', async () => {
  const key = await join('9000000006'); const { id } = await find('9000000006');
  await act(id, 'punch'); await act(id, 'reset_pin');
  assert.equal(await call(null, 'my_card', { p_key: key }), null);
  assert.ok((await call(null, 'open_card', { p_shop: S, p_phone: '9000000006', p_pin: '4821' })).reset);
  const again = await join('9000000006', 'Someone'); const c = await call(null, 'my_card', { p_key: again });
  assert.equal(c.punches, 1); assert.equal(c.name, 'Anitha');
});
test('owner edits menu, rule and team', async () => {
  const id = await call(OWNER, 'owner_save_item', { p_shop: S, p_id: null, p_name: 'Bun', p_descr: '', p_price: 25, p_cat: 3, p_veg: true, p_sold_out: false });
  await call(OWNER, 'owner_save_item', { p_shop: S, p_id: id, p_name: 'Bun', p_descr: '', p_price: 30, p_cat: 3, p_veg: true, p_sold_out: true });
  const it = (await call(null, 'get_shop', { p_shop: S })).items.find(i => i.id === id); assert.equal(it.price, 30); assert.equal(it.sold_out, true);
  assert.equal(await call(OTHER, 'owner_save_item', { p_shop: 'rival', p_id: id, p_name: 'Hack', p_descr: '', p_price: 1, p_cat: 0, p_veg: true, p_sold_out: false }), null);
  await call(OTHER, 'owner_remove_item', { p_shop: 'rival', p_id: id });
  assert.equal((await call(null, 'get_shop', { p_shop: S })).items.find(i => i.id === id).name, 'Bun');
  await call(OWNER, 'owner_remove_item', { p_shop: S, p_id: id });
  await assert.rejects(call(OWNER, 'owner_save_rule', { p_shop: S, p_goal: 99, p_gift: 'x', p_daily: 1 }));
  assert.match((await call(OWNER, 'owner_add_staff', { p_shop: S, p_email: 'nobody@shop.test', p_name: 'N' })).error, /No login/);
  assert.ok((await call(OWNER, 'owner_add_staff', { p_shop: S, p_email: 'NEW@shop.test', p_name: 'Nila' })).ok);
  assert.equal((await call(NEW, 'my_role', { p_shop: S })).role, 'staff');
  await call(OWNER, 'owner_remove_staff', { p_shop: S, p_user: NEW }); await denied(call(NEW, 'staff_recent', { p_shop: S }));
  await call(OWNER, 'owner_remove_staff', { p_shop: S, p_user: OWNER });
  const d = await call(OWNER, 'owner_dashboard', { p_shop: S }); assert.equal(d.team.length, 2); assert.equal(d.log[0].staff, 'Ravi');
});
