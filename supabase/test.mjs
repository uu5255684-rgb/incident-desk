// Runs setup.sql in a throwaway Postgres and checks the access rules.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
const db = new PGlite()
await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage;
 create table auth.users(id uuid primary key, email text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
 grant usage on schema auth, storage to authenticated, anon;
 create table storage.buckets(id text, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
 create table storage.objects(bucket_id text, name text); alter table storage.objects enable row level security;
 grant select, insert on storage.objects to authenticated;`)
await db.exec(readFileSync(new URL('./setup.sql', import.meta.url), 'utf8'))
const U = Object.fromEntries(['admin', 'editor', 'sup', 'sup2', 'viewer', 'off'].map((k, i) => [k, `00000000-0000-0000-0000-00000000000${i + 1}`]))
for (const k in U) await db.query('insert into auth.users values ($1,$2)', [U[k], k + '@x.pk'])
await db.exec(`update profiles set active = true, role = 'admin' where email='admin@x.pk'; update profiles set active=true, role='editor' where email='editor@x.pk';
 update profiles set active=true, role='supervisor', city='Karachi' where email='sup@x.pk'; update profiles set active=true, role='supervisor', city='Sukkur' where email='sup2@x.pk'; update profiles set active=true where email='viewer@x.pk';
 insert into drivers(employee_id,name,city) values ('EVP-1','A','Karachi'),('EVP-2','B','Sukkur'); insert into vehicles(number,city) values ('K-1','Karachi'),('S-1','Sukkur');`)
let bad = 0
const as = async (who, sql) => {
  await db.exec(`select set_config('app.uid','${who ? U[who] : ''}',false); set role ${who ? 'authenticated' : 'anon'};`)
  try { const r = await db.query(sql); return r.affectedRows || r.rows.length } catch (e) { return 'ERR ' + e.message } finally { await db.exec('reset role') }
}
const ok = async (label, who, sql, want) => { const got = await as(who, sql), pass = want === 'ERR' ? String(got).startsWith('ERR') : got === want; if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', label, pass ? '' : got) }
const add = (city, d, v, extra = ['', '']) => `insert into incidents(incident_date,incident_time,city,driver_name,driver_code,vehicle_no,location,type,severity,description${extra[0]}) values ('2026-12-01','10:00','${city}','Driver ${d}','evp ${d}','kt ${v}','x','Collision','Minor','y'${extra[1]})`
await ok('supervisor adds in own city', 'sup', add('Karachi', 1, 1, [',status,driver_guilty,penalty,created_by', `,'Closed','Yes',5,'${U.admin}'`]), 1)
const row = (await db.query('select * from incidents')).rows[0]
await ok('server resets status, verdict and author', 'admin', `select 1 from incidents where status='Reported' and driver_guilty='Pending' and penalty is null and created_by='${U.sup}'`, 1)
await ok('IDs are tidied', 'admin', `select 1 from incidents where driver_code='EVP-1' and vehicle_no='KT-1' and fc_code=''`, 1)
await ok('supervisor blocked in other city', 'sup', add('Sukkur', 2, 2), 'ERR')
await ok('viewer cannot add', 'viewer', add('Karachi', 1, 1), 'ERR')
await ok('switched-off login sees nothing', 'off', 'select * from incidents', 0)
await ok('switched-off login sees no drivers', 'off', 'select * from drivers', 0)
await ok('no login sees nothing', null, 'select * from incidents', 'ERR')
await ok('other city supervisor sees nothing', 'sup2', 'select * from incidents', 0)
await ok('viewer sees', 'viewer', 'select * from incidents', 1)
await ok('viewer cannot edit', 'viewer', `update incidents set location='z'`, 0)
await ok('supervisor edits own', 'sup', `update incidents set location='gate'`, 1)
await ok('supervisor cannot set verdict', 'sup', `update incidents set driver_guilty='No'`, 'ERR')
await ok('supervisor cannot move city', 'sup', `update incidents set city='Sukkur'`, 'ERR')
await ok('cannot close half-finished', 'editor', `update incidents set status='Closed'`, 'ERR')
await ok('future date refused', 'editor', `update incidents set incident_date='2099-01-01'`, 'ERR')
await ok('photo path, own incident', 'sup', `insert into incident_photos(incident_id,path) values ('${row.id}','${row.id}/a.jpg')`, 1)
await ok('supervisor cannot add recovery evidence', 'sup', `insert into incident_photos(incident_id,path,kind) values ('${row.id}','${row.id}/r.jpg','recovery')`, 'ERR')
await ok('editor adds recovery evidence', 'editor', `insert into incident_photos(incident_id,path,kind) values ('${row.id}','${row.id}/r.jpg','recovery')`, 1)
await ok('photo upload, own incident', 'sup', `insert into storage.objects values ('incident-photos','${row.id}/a.jpg')`, 1)
await ok('photo upload, viewer blocked', 'viewer', `insert into storage.objects values ('incident-photos','${row.id}/b.jpg')`, 'ERR')
await ok('photo hidden from other city', 'sup2', 'select * from storage.objects', 0)
await ok('editor closes', 'editor', `update incidents set actual_cost=100, driver_guilty='No', action_taken='Repaired', status='Closed'`, 1)
await ok('supervisor locked after verify', 'sup', `update incidents set location='q'`, 0)
await ok('supervisor locked out of photos', 'sup', `insert into incident_photos(incident_id,path) values ('${row.id}','${row.id}/c.jpg')`, 'ERR')
await ok('history has three entries', 'viewer', 'select * from incident_history', 3)
await ok('history cannot be edited', 'admin', 'delete from incident_history', 'ERR')
await ok('editor cannot delete', 'editor', 'delete from incidents', 0)
await ok('viewer cannot promote self', 'viewer', `update profiles set role='admin'`, 0)
await ok('viewer sees only own profile', 'viewer', 'select * from profiles', 1)
await ok('admin cannot demote self', 'admin', `update profiles set role='viewer' where id='${U.admin}'`, 0)
await ok('admin switches a user on', 'admin', `update profiles set active=true where id='${U.off}'`, 1)
await ok('editor cannot manage drivers', 'editor', `insert into drivers(employee_id,name,city) values ('EVP-9','Z','Karachi')`, 'ERR')
await ok('messy employee ID refused', 'admin', `insert into drivers(employee_id,name,city) values ('EVP 9','Z','Karachi')`, 'ERR')
await ok('admin deletes', 'admin', 'delete from incidents', 1)
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0)
