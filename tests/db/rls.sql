-- ============================================================
-- CUADERNO · Pruebas de la base de datos
--
-- Comprueba que el Row Level Security aísla de verdad las cuentas y que un
-- recurrente no puede duplicarse en el mismo mes.
--
-- Todo va dentro de una transacción que termina en ROLLBACK: no deja rastro,
-- así que se puede lanzar también contra producción.
--
-- Necesita al menos dos usuarios dados de alta.
-- ============================================================

\set ON_ERROR_STOP on
begin;

create temp table resultados (prueba text, ok boolean, detalle text) on commit drop;

do $$
declare
  a uuid; b uuid;
  n int; fila record; err text;
  visibles int; ajenas int;
  rec_id uuid; tx_id uuid;
  duplicado_bloqueado boolean := false;
  inserto_ajeno boolean := false;
begin
  select count(*) into n from auth.users;
  if n < 2 then
    insert into resultados values ('Hay al menos dos usuarios', false,
      format('solo hay %s; ejecuta antes seed_users.sql', n));
    return;
  end if;
  insert into resultados values ('Hay al menos dos usuarios', true, format('%s usuarios', n));

  select id into a from auth.users order by created_at limit 1;
  select id into b from auth.users where id <> a order by created_at limit 1;

  -- Datos de trabajo para A y para B (se van con el rollback).
  insert into public.transactions (user_id, type, amount, date, note)
    values (a, 'expense', 11, current_date, 'de A') returning id into tx_id;
  insert into public.transactions (user_id, type, amount, date, note)
    values (b, 'expense', 22, current_date, 'de B');

  -- ---------------------------------------------------------------
  -- A solo ve lo suyo
  -- ---------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into visibles from public.transactions;
  select count(*) into ajenas from public.transactions where user_id <> a;
  reset role;

  insert into resultados values (
    'Un usuario no ve movimientos de otro', ajenas = 0,
    format('ve %s filas, de ellas %s ajenas', visibles, ajenas));

  -- ---------------------------------------------------------------
  -- A no ve el perfil de B
  -- ---------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into ajenas from public.profiles where id <> a;
  reset role;

  insert into resultados values (
    'Un usuario no ve el perfil de otro', ajenas = 0, format('%s perfiles ajenos', ajenas));

  -- ---------------------------------------------------------------
  -- A no ve las categorías de B
  -- ---------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into ajenas from public.categories where user_id <> a;
  reset role;

  insert into resultados values (
    'Un usuario no ve categorías de otro', ajenas = 0, format('%s categorías ajenas', ajenas));

  -- ---------------------------------------------------------------
  -- A no puede borrar lo de B
  -- ---------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  with borradas as (delete from public.transactions where user_id = b returning 1)
  select count(*) into n from borradas;
  reset role;

  insert into resultados values (
    'Un usuario no puede borrar lo de otro', n = 0, format('borró %s filas', n));

  -- ---------------------------------------------------------------
  -- A no puede modificar lo de B
  -- ---------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  with tocadas as (update public.transactions set amount = 1 where user_id = b returning 1)
  select count(*) into n from tocadas;
  reset role;

  insert into resultados values (
    'Un usuario no puede modificar lo de otro', n = 0, format('modificó %s filas', n));

  -- ---------------------------------------------------------------
  -- A no puede insertar a nombre de B
  -- ---------------------------------------------------------------
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    insert into public.transactions (user_id, type, amount, date)
      values (b, 'expense', 99, current_date);
    inserto_ajeno := true;
  exception when insufficient_privilege or others then
    inserto_ajeno := false;
  end;
  reset role;

  insert into resultados values (
    'Un usuario no puede insertar a nombre de otro', not inserto_ajeno,
    case when inserto_ajeno then 'LO CONSIGUIÓ' else 'rechazado por RLS' end);

  -- ---------------------------------------------------------------
  -- Un recurrente no se duplica en el mismo mes
  -- ---------------------------------------------------------------
  insert into public.recurring (user_id, type, name, amount, day_of_month)
    values (a, 'income', 'Prueba', 100, 1) returning id into rec_id;

  insert into public.transactions (user_id, type, amount, date, recurring_id)
    values (a, 'income', 100, date_trunc('month', current_date)::date, rec_id);

  begin
    insert into public.transactions (user_id, type, amount, date, recurring_id)
      values (a, 'income', 100, date_trunc('month', current_date)::date + 5, rec_id);
    duplicado_bloqueado := false;
  exception when unique_violation then
    duplicado_bloqueado := true;
  end;

  insert into resultados values (
    'Un recurrente no se duplica en el mismo mes', duplicado_bloqueado,
    case when duplicado_bloqueado then 'bloqueado (23505)' else 'SE DUPLICÓ' end);

  -- ...pero el mes siguiente sí toca
  begin
    insert into public.transactions (user_id, type, amount, date, recurring_id)
      values (a, 'income', 100, (date_trunc('month', current_date) + interval '1 month')::date, rec_id);
    insert into resultados values ('El recurrente del mes siguiente sí entra', true, 'ok');
  exception when others then
    insert into resultados values ('El recurrente del mes siguiente sí entra', false, sqlerrm);
  end;

  -- ---------------------------------------------------------------
  -- Permisos del rol `authenticated`
  -- Con la exposición automática desactivada, sin grants explícitos
  -- PostgREST no puede tocar nada por muchas políticas que haya.
  -- ---------------------------------------------------------------
  insert into resultados
  select 'USAGE sobre el esquema public',
         has_schema_privilege('authenticated', 'public', 'usage'),
         'necesario para que sirvan los grants de tabla';

  for fila in
    select * from (values
      ('profiles',     array['SELECT', 'UPDATE']),
      ('categories',   array['SELECT', 'INSERT', 'UPDATE', 'DELETE']),
      ('recurring',    array['SELECT', 'INSERT', 'UPDATE', 'DELETE']),
      ('transactions', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'])
    ) as t(tabla, permisos)
  loop
    select count(*) into n
    from unnest(fila.permisos) as p
    where not has_table_privilege('authenticated', 'public.' || fila.tabla, p);

    insert into resultados values (
      format('authenticated puede operar sobre %s', fila.tabla), n = 0,
      case when n = 0 then array_to_string(fila.permisos, ', ')
           else format('le faltan %s permisos', n) end);
  end loop;

  -- ---------------------------------------------------------------
  -- RLS activo en todas las tablas
  -- ---------------------------------------------------------------
  for fila in
    select c.relname as tabla, c.relrowsecurity as activo
    from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
    where ns.nspname = 'public'
      and c.relname in ('profiles', 'categories', 'transactions', 'recurring')
  loop
    insert into resultados values (
      format('RLS activo en %s', fila.tabla), fila.activo,
      case when fila.activo then 'sí' else 'NO' end);
  end loop;
end $$;

\echo ''
\echo '=============== PRUEBAS DE BASE DE DATOS ==============='
select
  case when ok then '  OK  ' else ' FALLA' end as estado,
  prueba,
  detalle
from resultados;

select
  count(*) filter (where ok) as pasadas,
  count(*) filter (where not ok) as fallidas
from resultados;

-- Si algo falla, aborta para que el script salga con error.
do $$
declare fallos int;
begin
  select count(*) into fallos from resultados where not ok;
  if fallos > 0 then
    raise exception 'Fallaron % pruebas de base de datos', fallos;
  end if;
end $$;

rollback;
