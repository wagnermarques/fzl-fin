-- Casa Livro: authenticated, household-scoped double-entry ledger.
-- Apply with: supabase db push

create extension if not exists pgcrypto;

create type public.account_type as enum ('asset', 'liability', 'equity', 'income', 'expense');
create type public.entry_status as enum ('draft', 'posted', 'voided');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id) on delete restrict
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  code text not null check (code ~ '^[0-9]{1,8}(\.[0-9]{1,8})*$'),
  name text not null check (char_length(trim(name)) between 1 and 120),
  type public.account_type not null,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (household_id, code)
);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  occurred_on date not null,
  description text not null check (char_length(trim(description)) between 1 and 500),
  status public.entry_status not null default 'posted',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  check ((status = 'voided') = (voided_at is not null))
);

create table public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.journal_entries(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  debit_cents bigint not null default 0 check (debit_cents >= 0),
  credit_cents bigint not null default 0 check (credit_cents >= 0),
  memo text,
  position smallint not null check (position > 0),
  check ((debit_cents > 0 and credit_cents = 0) or (credit_cents > 0 and debit_cents = 0)),
  unique (entry_id, position)
);

create index accounts_household_idx on public.accounts(household_id);
create index journal_entries_household_date_idx on public.journal_entries(household_id, occurred_on desc);
create index journal_lines_entry_idx on public.journal_lines(entry_id);

-- Security-definer helper avoids an RLS self-reference when policies check membership.
create or replace function public.is_household_member(target_household uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.household_members
    where household_id = target_household and user_id = auth.uid()
  );
$$;

create or replace function public.can_edit_household(target_household uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.household_members
    where household_id = target_household
      and user_id = auth.uid()
      and role in ('owner', 'editor')
  );
$$;

create or replace function public.seed_chart_of_accounts(target_household uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.accounts (household_id, code, name, type) values
    (target_household, '1', 'Ativos', 'asset'),
    (target_household, '1.1', 'Conta corrente', 'asset'),
    (target_household, '1.2', 'Dinheiro', 'asset'),
    (target_household, '2', 'Passivos', 'liability'),
    (target_household, '2.1', 'Cartão de crédito', 'liability'),
    (target_household, '3', 'Patrimônio líquido', 'equity'),
    (target_household, '3.1', 'Saldo de abertura', 'equity'),
    (target_household, '4', 'Receitas', 'income'),
    (target_household, '4.1', 'Salário', 'income'),
    (target_household, '4.2', 'Outras receitas', 'income'),
    (target_household, '5', 'Despesas', 'expense'),
    (target_household, '5.1', 'Moradia', 'expense'),
    (target_household, '5.2', 'Alimentação', 'expense'),
    (target_household, '5.3', 'Transporte', 'expense'),
    (target_household, '5.4', 'Utilidades', 'expense')
  on conflict (household_id, code) do nothing;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_household uuid;
  household_name text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'household_name'), ''), 'Minha casa');
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''));

  insert into public.households (name, created_by)
  values (household_name, new.id)
  returning id into new_household;

  insert into public.household_members (household_id, user_id, role)
  values (new_household, new.id, 'owner');

  perform public.seed_chart_of_accounts(new_household);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- The deferred constraint makes a malformed posted journal entry impossible at commit time,
-- including writes that do not pass through the application RPC.
create or replace function public.assert_posted_entry_balanced()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  target_entry uuid := coalesce(new.entry_id, old.entry_id, new.id, old.id);
  debit_total bigint;
  credit_total bigint;
  entry_state public.entry_status;
begin
  select status into entry_state from public.journal_entries where id = target_entry;
  if entry_state <> 'posted' then
    return null;
  end if;

  select coalesce(sum(debit_cents), 0), coalesce(sum(credit_cents), 0)
    into debit_total, credit_total
  from public.journal_lines
  where entry_id = target_entry;

  if debit_total = 0 or debit_total <> credit_total then
    raise exception 'posted journal entry % must have equal, non-zero debit and credit totals', target_entry
      using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger journal_lines_must_balance
  after insert or update or delete on public.journal_lines
  deferrable initially deferred
  for each row execute function public.assert_posted_entry_balanced();

create constraint trigger posted_entries_must_balance
  after insert or update of status on public.journal_entries
  deferrable initially deferred
  for each row execute function public.assert_posted_entry_balanced();

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.accounts enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;

create policy "profiles are visible to their owner" on public.profiles for select using (id = auth.uid());
create policy "profiles are updated by their owner" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "members read households" on public.households for select using (public.is_household_member(id));
create policy "owners update households" on public.households for update using (created_by = auth.uid()) with check (created_by = auth.uid());

create policy "members read membership" on public.household_members for select using (public.is_household_member(household_id));
create policy "owners manage membership" on public.household_members for all using (
  exists (select 1 from public.household_members memberships where memberships.household_id = household_members.household_id and memberships.user_id = auth.uid() and memberships.role = 'owner')
) with check (public.is_household_member(household_id));

create policy "members read accounts" on public.accounts for select using (public.is_household_member(household_id));
create policy "editors manage accounts" on public.accounts for all using (public.can_edit_household(household_id)) with check (public.can_edit_household(household_id));

create policy "members read entries" on public.journal_entries for select using (public.is_household_member(household_id));
create policy "editors create entries" on public.journal_entries for insert with check (public.can_edit_household(household_id) and created_by = auth.uid());
create policy "editors update entries" on public.journal_entries for update using (public.can_edit_household(household_id)) with check (public.can_edit_household(household_id));

create policy "members read lines" on public.journal_lines for select using (
  exists (select 1 from public.journal_entries entries where entries.id = journal_lines.entry_id and public.is_household_member(entries.household_id))
);
create policy "editors create lines" on public.journal_lines for insert with check (
  exists (select 1 from public.journal_entries entries where entries.id = journal_lines.entry_id and public.can_edit_household(entries.household_id))
);

create or replace function public.post_journal_entry(
  p_household_id uuid,
  p_occurred_on date,
  p_description text,
  p_lines jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  new_entry uuid;
  line jsonb;
  line_account uuid;
  line_debit bigint;
  line_credit bigint;
  line_position smallint := 0;
begin
  if not public.can_edit_household(p_household_id) then
    raise exception 'not authorized for household' using errcode = '42501';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) < 2 then
    raise exception 'a journal entry requires at least two lines' using errcode = '23514';
  end if;

  insert into public.journal_entries (household_id, occurred_on, description, status, created_by)
  values (p_household_id, p_occurred_on, trim(p_description), 'posted', auth.uid())
  returning id into new_entry;

  for line in select * from jsonb_array_elements(p_lines)
  loop
    line_position := line_position + 1;
    line_account := (line ->> 'accountId')::uuid;
    line_debit := coalesce((line ->> 'debitCents')::bigint, 0);
    line_credit := coalesce((line ->> 'creditCents')::bigint, 0);

    if not exists (select 1 from public.accounts where id = line_account and household_id = p_household_id and not is_archived) then
      raise exception 'account does not belong to the household' using errcode = '23514';
    end if;
    insert into public.journal_lines (entry_id, account_id, debit_cents, credit_cents, memo, position)
    values (new_entry, line_account, line_debit, line_credit, nullif(trim(line ->> 'memo'), ''), line_position);
  end loop;

  return new_entry;
end;
$$;

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles, public.households, public.household_members, public.accounts, public.journal_entries, public.journal_lines to authenticated;
grant execute on function public.post_journal_entry(uuid, date, text, jsonb) to authenticated;
