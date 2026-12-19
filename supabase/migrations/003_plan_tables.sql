begin;
create table public.plan_sheet_data (
  plan_id uuid primary key references public.plans(id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 300000),
  version integer not null default 0
);
alter table public.plan_sheet_data enable row level security;
revoke all on public.plan_sheet_data from public, anon, authenticated;
grant select, insert, update on public.plan_sheet_data to authenticated;
create policy sheet_read on public.plan_sheet_data for select to authenticated
  using (public.is_plan_member(plan_id));
create policy sheet_add on public.plan_sheet_data for insert to authenticated
  with check (public.is_plan_editor(plan_id));
create policy sheet_edit on public.plan_sheet_data for update to authenticated
  using (public.is_plan_editor(plan_id)) with check (public.is_plan_editor(plan_id));
commit;
