// A real Postgres (PGlite) in memory, with the parts of Supabase the migration relies on.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
const sql = f => readFileSync(new URL('../supabase/' + f, import.meta.url), 'utf8');
export const OWNER = '00000000-0000-4000-8000-000000000001', STAFF = '00000000-0000-4000-8000-000000000002', OTHER = '00000000-0000-4000-8000-000000000003', NEW = '00000000-0000-4000-8000-000000000004';
export async function makeDb() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims',true),'')::json->>'sub')::uuid $$;
    grant usage on schema public, auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`);
  await db.exec(sql('migrations/001_loyalty.sql'));
  await db.exec(sql('seed.sql'));
  await db.exec(`insert into auth.users values ('${OWNER}','admin@davara.invalid'),('${STAFF}','staff@davara.invalid'),('${OTHER}','rival@shop.test'),('${NEW}','new@shop.test');
    insert into app.shops(id,name,gift) values ('rival','Rival Tea','Tea');
    insert into app.members values ('${OWNER}','davara','owner','Meena'),('${STAFF}','davara','staff','Ravi'),('${OTHER}','rival','owner','Rival');`);
  return db;
}
// Calls a function the way the Supabase API does: as the visitor's role, with their user id.
export const rpc = (db, user, name, args = {}) => db.transaction(async tx => {
  if (!/^[a-z_]+$/.test(name) || Object.keys(args).some(k => !/^[a-z_]+$/.test(k))) throw new Error('Bad name');
  await tx.query(`select set_config('request.jwt.claims',$1,true)`, [user ? JSON.stringify({ sub: user }) : '']);
  await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
  const k = Object.keys(args);
  const r = await tx.query(`select public.${name}(${k.map((a, i) => `${a} => $${i + 1}`)}) as r`, k.map(a => args[a]));
  return r.rows[0].r;
});
