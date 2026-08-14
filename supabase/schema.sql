-- ============================================================
-- CUADERNO · Esquema de Supabase
--
-- Cada usuario ve ÚNICAMENTE sus propios datos: sus categorías,
-- sus presupuestos y sus movimientos. No hay nada compartido.
--
-- Pega este archivo entero en el SQL Editor de tu proyecto de
-- Supabase y ejecútalo una sola vez.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- LIMPIEZA
-- Borra la versión anterior del esquema (la que tenía hogares
-- compartidos). Si nunca la ejecutaste, estas líneas no hacen
-- nada. Si la ejecutaste y metiste datos de prueba, SE PIERDEN.
-- ------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user() cascade;
drop function if exists public.create_household(text);
drop function if exists public.join_household(text);
drop function if exists public.is_member(uuid);
drop table if exists public.transactions cascade;
drop table if exists public.recurring cascade;
drop table if exists public.categories cascade;
drop table if exists public.household_members cascade;
drop table if exists public.households cascade;
drop table if exists public.profiles cascade;

-- ------------------------------------------------------------
-- PERFILES (uno por usuario, se crea solo al registrarse)
-- ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text,
  created_at timestamptz default now()
);
alter table public.profiles enable row level security;

create policy "profiles: ver el tuyo" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles: editar el tuyo" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- ------------------------------------------------------------
-- CATEGORÍAS (con presupuesto mensual)
-- ------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  emoji text not null default '📁',
  budget numeric(10,2) not null default 0 check (budget >= 0),
  position int not null default 0,
  archived boolean not null default false,
  created_at timestamptz default now()
);
create index categories_user on public.categories (user_id, position);
alter table public.categories enable row level security;

create policy "categories: solo las tuyas" on public.categories
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ------------------------------------------------------------
-- RECURRENTES (nómina, alquiler, suscripciones…)
-- Se crean antes que los movimientos porque estos los referencian.
-- ------------------------------------------------------------
create table public.recurring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  type text not null check (type in ('expense', 'income')),
  name text not null,
  emoji text not null default '🔁',
  amount numeric(10,2) not null check (amount > 0),
  day_of_month int not null default 1 check (day_of_month between 1 and 28),
  category_id uuid references public.categories on delete set null,
  active boolean not null default true,
  created_at timestamptz default now()
);
create index recurring_user on public.recurring (user_id);
alter table public.recurring enable row level security;

create policy "recurring: solo los tuyos" on public.recurring
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ------------------------------------------------------------
-- MOVIMIENTOS (gastos e ingresos)
-- ------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category_id uuid references public.categories on delete set null, -- null en ingresos
  type text not null check (type in ('expense', 'income')),
  amount numeric(10,2) not null check (amount > 0),
  date date not null default current_date,
  note text,
  recurring_id uuid references public.recurring on delete set null,
  created_at timestamptz default now()
);
create index transactions_user_date on public.transactions (user_id, date desc);
alter table public.transactions enable row level security;

create policy "transactions: solo los tuyos" on public.transactions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Un recurrente no puede registrarse dos veces en el mismo mes,
-- aunque abras la app a la vez en dos dispositivos.
create unique index transactions_recurrente_una_vez_al_mes
  on public.transactions (recurring_id, (date_trunc('month', date::timestamp)))
  where recurring_id is not null;

-- ------------------------------------------------------------
-- ALTA DE USUARIO
-- Al registrarse (o al crearlo desde seed_users.sql) se le crea
-- el perfil y sus 7 categorías por defecto, ya editables.
-- ------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)));

  insert into public.categories (user_id, name, emoji, budget, position) values
    (new.id, 'Comida',        '🛒', 250, 1),
    (new.id, 'Casa',          '🏠', 200, 2),
    (new.id, 'Ocio',          '🍻', 100, 3),
    (new.id, 'Transporte',    '🚇',  80, 4),
    (new.id, 'Suscripciones', '📺',  40, 5),
    (new.id, 'Regalos',       '🎁',  50, 6),
    (new.id, 'Otros',         '✨',  80, 7);

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
