create table public.email_test_sends (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null,
  attempt_key text not null,
  recipient text not null,
  status text not null default 'pending',
  provider_id text,
  error text,
  created_at timestamptz not null default now(),
  unique (tenant_id, attempt_key)
);
create index email_test_sends_tenant_created on public.email_test_sends(tenant_id, created_at desc);
alter table public.email_test_sends enable row level security;
grant select on public.email_test_sends to authenticated;
grant all on public.email_test_sends to service_role;
create policy "members read email tests" on public.email_test_sends for select to authenticated using (public.is_tenant_member(tenant_id));