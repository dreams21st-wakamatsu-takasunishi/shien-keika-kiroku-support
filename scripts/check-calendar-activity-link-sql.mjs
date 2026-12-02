// Verify the actual index in an isolated PostgreSQL-compatible engine.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const path = process.argv[2] || (process.env.PATH || '').split(delimiter)
  .map(folder => resolve(folder, '..', '@electric-sql/pglite/dist/index.js')).find(existsSync);
if (!path) throw Error('Provide the local PGlite runtime path.');
const { PGlite } = await import(pathToFileURL(resolve(path)).href);
const db = new PGlite();
try {
  await db.exec(`create table activity_plans (
    id int primary key, organization_id text not null, content jsonb not null,
    deleted_at timestamptz, is_template boolean not null default false
  ); insert into activity_plans values (1, 'org-a','{"location":"keep"}',null,false), (2,'org-a','{}',null,false);`);
  await db.exec(readFileSync(new URL('../supabase/migrations/202612020002_calendar_activity_link.sql', import.meta.url), 'utf8'));
  assert.deepEqual((await db.query('select content from activity_plans where id=1')).rows, [{ content: { location: 'keep' } }]);
  await db.exec(`insert into activity_plans values (3,'org-a','{"calendarEventId":"a"}',null,false),
    (4,'org-b','{"calendarEventId":"a"}',null,false), (5,'org-a','{"calendarEventId":"a"}',null,true),
    (6,'org-a','{"calendarEventId":"a"}',now(),false);`);
  await assert.rejects(db.exec(`insert into activity_plans values (7,'org-a','{"calendarEventId":"a"}',null,false)`), err => err.code === '23505');
  await db.exec('update activity_plans set deleted_at=now() where id=3');
  await db.exec(`insert into activity_plans values (8,'org-a','{"calendarEventId":"a"}',null,false)`);
  await assert.rejects(db.exec('update activity_plans set deleted_at=null where id=3'), err => err.code === '23505');
  console.log('Calendar activity link: legacy rows unchanged, scope separation, duplicate insert and restore rejected.');
} finally { await db.close(); }
