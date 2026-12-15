-- Выполните целиком в Supabase: SQL Editor → New query → Run.

create table if not exists public.categories (
  id          text primary key,
  name        text not null,
  type        text not null check (type in ('expense', 'income')),
  icon        text not null,
  color       text not null,
  is_hidden   boolean not null default false,
  sort_order  integer not null default 0,
  deleted     boolean not null default false,
  updated_at  bigint not null,
  synced_at   timestamptz not null default clock_timestamp()
);

create table if not exists public.transactions (
  id           text primary key,
  type         text not null check (type in ('expense', 'income')),
  amount       numeric(14,2) not null,
  category_id  text not null,
  note         text not null default '',
  date         date not null,
  created_at   bigint not null,
  import_hash  text,
  deleted      boolean not null default false,
  updated_at   bigint not null,
  synced_at    timestamptz not null default clock_timestamp()
);

create index if not exists categories_synced_idx   on public.categories (synced_at);
create index if not exists transactions_synced_idx on public.transactions (synced_at);

-- Время последнего изменения на сервере (по нему устройства забирают новое).
create or replace function public.touch_synced_at() returns trigger
language plpgsql as $$
begin
  new.synced_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists categories_touch on public.categories;
create trigger categories_touch before insert or update on public.categories
  for each row execute function public.touch_synced_at();

drop trigger if exists transactions_touch on public.transactions;
create trigger transactions_touch before insert or update on public.transactions
  for each row execute function public.touch_synced_at();

-- Доступ только для вошедших пользователей.
alter table public.categories   enable row level security;
alter table public.transactions enable row level security;

drop policy if exists "signed-in users" on public.categories;
create policy "signed-in users" on public.categories
  for all to authenticated using (true) with check (true);

drop policy if exists "signed-in users" on public.transactions;
create policy "signed-in users" on public.transactions
  for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.categories   to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
