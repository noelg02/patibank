-- ============================================================
-- PATIBANK · Alta de las tres cuentas
--
-- Crea Mery, Noé y Claudio con el correo ya confirmado, para no
-- depender del email de verificación. El trigger on_auth_user_created
-- se encarga solo del perfil y de las categorías por defecto.
--
-- ANTES DE EJECUTARLO:
--   1. Cambia los correos de abajo por los reales. Conviene que sean
--      correos a los que tengáis acceso: es lo único que permite
--      recuperar la contraseña si se os olvida.
--   2. Cambia la contraseña temporal.
--
-- Después: SQL Editor de Supabase → pegar → ejecutar UNA vez.
-- Es idempotente: si una cuenta ya existe, la salta.
-- ============================================================

-- crypt() y gen_salt() vienen de pgcrypto. En Supabase ya está instalado;
-- la línea es por si lo ejecutas en un Postgres pelado.
create extension if not exists pgcrypto with schema extensions;

set search_path = public, extensions;

do $$
declare
  -- ⬇⬇ CAMBIA ESTO ⬇⬇
  pw text := 'CambiaEstaClave2026';
  cuentas constant text[][] := array[
    ['mery@ejemplo.com',    'Mery'],
    ['noe@ejemplo.com',     'Noé'],
    ['claudio@ejemplo.com', 'Claudio']
  ];
  -- ⬆⬆ CAMBIA ESTO ⬆⬆

  correo text;
  nombre text;
  nuevo_id uuid;
begin
  for i in 1 .. array_length(cuentas, 1) loop
    correo := cuentas[i][1];
    nombre := cuentas[i][2];

    if exists (select 1 from auth.users where email = correo) then
      raise notice 'Ya existe %, la salto', correo;
      continue;
    end if;

    nuevo_id := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) values (
      '00000000-0000-0000-0000-000000000000', nuevo_id, 'authenticated', 'authenticated',
      correo, crypt(pw, gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('name', nombre),
      '', '', '', ''
    );

    -- Sin esta fila el login por contraseña no funciona.
    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), nuevo_id, nuevo_id::text,
      jsonb_build_object('sub', nuevo_id::text, 'email', correo),
      'email', now(), now(), now()
    );

    raise notice 'Creada la cuenta de % (%)', nombre, correo;
  end loop;
end $$;

-- Comprobación: deben salir las tres, cada una con sus 7 categorías.
select p.name, u.email, count(c.id) as categorias
from auth.users u
join public.profiles p on p.id = u.id
left join public.categories c on c.user_id = u.id
group by p.name, u.email
order by p.name;
