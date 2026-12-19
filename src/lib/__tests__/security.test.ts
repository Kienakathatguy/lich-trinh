import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
test('owner, editor, unrelated account, public links, rotation and limits', async () => {
  const db = new PGlite();
  const owner = crypto.randomUUID(),
    editor = crypto.randomUUID(),
    outsider = crypto.randomUUID();
  const session = async (id: string) =>
    db.exec("reset role; set role authenticated; set app.uid='" + id + "'");
  async function value(sql: string) {
    return (await db.query<{ v: string }>(sql)).rows[0]?.v;
  }
  try {
    await db.exec(`create schema auth; create role anon; create role authenticated;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,raw_app_meta_data jsonb default '{"provider":"google"}',email_confirmed_at timestamptz default now());
create table auth.sessions(user_id uuid);
insert into auth.users values('${outsider}','private@email','{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon;
create schema realtime;create table realtime.messages(extension text);
create function realtime.topic() returns text language sql as $$ select ''::text $$;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select,insert,delete on storage.objects to authenticated;
create function storage.foldername(path text) returns text[] language sql as $$ select string_to_array(path,'/') $$;
create publication supabase_realtime;`);
    await db.exec(readFileSync('supabase/migrations/001_init.sql', 'utf8'));
    await db.exec(readFileSync('supabase/migrations/002_memories.sql', 'utf8'));
    await db.exec(readFileSync('supabase/migrations/003_plan_tables.sql', 'utf8'));
    const signup = (id: string, email: string, provider = 'google') =>
      db.query("insert into auth.users values($1,$2,'{}',$3)", [id,email,JSON.stringify({provider})]);
    await expect(signup(owner,'one@example.org')).rejects.toThrow('Account unavailable');
    await db.exec("insert into private.planner_accounts values(1,'one@example.org'),(2,'two@example.org')");
    await expect(db.exec("insert into private.planner_accounts values(3,'three@example.org')")).rejects.toThrow();
    await expect(signup(owner,'one@example.org','email')).rejects.toThrow('Account unavailable');
    await expect(signup(owner,'third@example.org')).rejects.toThrow('Account unavailable');
    await signup(owner,'ONE@example.org');
    await signup(editor,'two@example.org');
    await db.exec(`insert into auth.sessions values('${owner}'),('${editor}')`);
    await expect(db.exec(`insert into auth.sessions values('${outsider}')`)).rejects.toThrow('Account unavailable');
    await session(owner);
    await expect(db.exec('select * from private.planner_accounts')).rejects.toThrow();
    expect(await value('select planner_uid() v')).toBe(owner);
    const pid = await value(
      "insert into plans(owner_id,title,start_date) values(auth.uid(),'Hà Nội','2026-12-18') returning id v",
    );
    const keys = await value(`select rotate_plan_tokens('${pid}','read')::text v`);
    await db.exec(`insert into plan_sheet_data(plan_id,data) values('${pid}','{"sections":[]}')`);
    const { view, edit } = JSON.parse(keys);
    await db.exec(
      `insert into activities(plan_id,title,start_time,end_time,category,reservation_code) values('${pid}','Hồ Tây','2026-12-18T09:00','2026-12-18T10:00','relax','hidden-code')`,
    );
    await session(editor);
    expect(await value('select id v from plans')).toBeUndefined();
    expect(await value(`select join_plan_by_invite_token('${edit}') v`)).toBe(pid);
    expect(await value('select count(*)::text v from plan_sheet_data')).toBe('1');
    await db.exec("update plan_sheet_data set version=version+1");
    await db.exec("update plans set title='Buổi hẹn'; update activities set budget=150000");
    await expect(db.exec('update plans set is_archived=true')).rejects.toThrow();
    await expect(db.exec('select share_edit_token from plans')).rejects.toThrow();
    expect(await value('select count(*)::text v from profiles')).toBe('2');
    await db.exec(
      `select save_stops('${pid}',jsonb_object_agg(id,updated_at),
        jsonb_agg(to_jsonb(activities) || '{"source_url":"https://example.org/ho-tay"}')) from activities`,
    );
    expect(await value('select source_url v from activities')).toBe('https://example.org/ho-tay');
    await expect(db.exec(`select save_stops('${pid}','{}','[]')`)).rejects.toThrow('stale plan');
    await db.exec(
      "insert into storage.objects select 'memories',plan_id::text||'/'||id::text||'/test.webp' from activities",
    );
    expect(await value('select count(*)::text v from storage.objects')).toBe('1');
    await session(outsider);
    expect(await value('select count(*)::text v from storage.objects')).toBe('0');
    expect(await value('select count(*)::text v from activities')).toBe('0');
    await expect(db.exec(`select rotate_plan_tokens('${pid}','both')`)).rejects.toThrow();
    expect(await value('select planner_uid() v')).toBeNull();
    expect(await value(`select get_public_plan_by_view_token('${view}') v`)).toBeNull();
    await expect(db.exec(`select join_plan_by_invite_token('${edit}')`)).rejects.toThrow();
    await expect(db.exec(`select clone_public_plan('${view}')`)).rejects.toThrow();
    await db.exec('reset role; set role anon');
    await expect(db.exec(`select get_public_plan_by_view_token('${view}')`)).rejects.toThrow();
    await session(editor);
    const result = await value(`select get_public_plan_by_view_token('${view}')::text v`);
    expect(result).toContain('Buổi hẹn');
    for (const secret of [
      owner,
      editor,
      edit,
      view,
      'private@email',
      'hidden-code',
      'owner_id',
      'share_edit_token',
    ])
      expect(result).not.toContain(secret);
    await db.exec(`select clone_public_plan('${view}')`);
    expect(await value('select count(*)::text v from activities')).toBe('2');
    await session(owner);
    await db.exec(`select rotate_plan_tokens('${pid}','both')`);
    expect(await value(`select get_public_plan_by_view_token('${view}') v`)).toBeNull();
    await expect(db.exec(`select join_plan_by_invite_token('${edit}')`)).rejects.toThrow();
    for (const [kind, n] of [
      ['generate', 10],
      ['refine', 30],
    ] as const) {
      await db.exec(`select consume_ai_quota('${kind}') from generate_series(1,${n})`);
      expect(await value(`select consume_ai_quota('${kind === 'generate' ? kind : 'swap'}') v`)).toBe(
        false,
      );
    }
  } finally {
    await db.close();
  }
});
