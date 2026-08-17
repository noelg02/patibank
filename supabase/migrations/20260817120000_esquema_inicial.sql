-- ============================================================
-- PATIBANK · Esquema inicial
--
-- Cada usuario ve ÚNICAMENTE sus propios datos: sus categorías,
-- sus presupuestos y sus movimientos. No hay nada compartido.
--
-- Se aplica con `supabase db push` (o `supabase db reset` en local).
-- ============================================================

-- Sin USAGE sobre el esquema, los grants de las tablas no sirven de nada.
-- Con la exposición automática desactivada esto no viene puesto de serie.
grant usage on schema public to authenticated;

-- ------------------------------------------------------------
-- PERFILES (uno por usuario, se crea solo al registrarse)
-- ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text,
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;

-- Los grants van explícitos: sin ellos PostgREST no puede tocar la tabla
-- por muchas políticas que haya. Insertar no hace falta, lo hace el trigger.
grant select, update on table public.profiles to authenticated;

create policy "profiles: ver el tuyo"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: editar el tuyo"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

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
grant select, insert, update, delete on table public.categories to authenticated;

create policy "categories: solo las tuyas"
  on public.categories for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ------------------------------------------------------------
-- RECURRENTES (nómina, alquiler, suscripciones…)
-- Van antes que los movimientos porque estos los referencian.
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
grant select, insert, update, delete on table public.recurring to authenticated;

create policy "recurring: solo los tuyos"
  on public.recurring for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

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
grant select, insert, update, delete on table public.transactions to authenticated;

create policy "transactions: solo los tuyos"
  on public.transactions for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Un recurrente no puede registrarse dos veces en el mismo mes,
-- aunque abras la app a la vez en dos dispositivos.
create unique index transactions_recurrente_una_vez_al_mes
  on public.transactions (recurring_id, (date_trunc('month', date::timestamp)))
  where recurring_id is not null;

-- ------------------------------------------------------------
-- ALTA DE USUARIO
-- Al registrarse (o al crearlo desde seed_users.sql) se le crea el perfil
-- y sus 7 categorías por defecto, ya editables.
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
