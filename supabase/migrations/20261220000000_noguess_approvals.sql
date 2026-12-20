create table if not exists public.noguess_approvals (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (length(token_hash) = 64),
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  answers jsonb,
  client_name text,
  responded_at timestamptz,
  approved_at timestamptz
);

create index if not exists noguess_approvals_expires_at_idx
  on public.noguess_approvals (expires_at);

alter table public.noguess_approvals enable row level security;
revoke all on public.noguess_approvals from anon, authenticated;
grant select, insert, update, delete on public.noguess_approvals to service_role;

create table if not exists public.noguess_approval_rate_limits (
  client_hash text not null,
  window_start timestamptz not null,
  attempts integer not null default 0,
  primary key (client_hash, window_start)
);

alter table public.noguess_approval_rate_limits enable row level security;
revoke all on public.noguess_approval_rate_limits from anon, authenticated;
grant select, insert, update, delete on public.noguess_approval_rate_limits to service_role;

create or replace function public.consume_noguess_approval_limit(p_client_hash text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_window timestamptz := date_trunc('hour', now());
  request_count integer;
begin
  insert into public.noguess_approval_rate_limits as limits
    (client_hash, window_start, attempts)
  values
    (p_client_hash, current_window, 1)
  on conflict (client_hash, window_start)
  do update set attempts = limits.attempts + 1
  returning attempts into request_count;

  return request_count <= 5;
end;
$$;

revoke all on function public.consume_noguess_approval_limit(text) from public, anon, authenticated;
grant execute on function public.consume_noguess_approval_limit(text) to service_role;
