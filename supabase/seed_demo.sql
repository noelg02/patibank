-- ============================================================
-- PATIBANK · Cuenta de demostración
--
-- Crea demo@patibank.app (contraseña: demo1234) con seis meses de historial
-- inventado, para poder ver la app llena sin apuntar nada a mano.
--
-- Pensado para el entorno LOCAL. No lo ejecutes en producción.
-- Es idempotente: al relanzarlo, regenera los datos desde cero.
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

set search_path = public, extensions;

do $$
declare
  correo constant text := 'demo@patibank.app';
  clave  constant text := 'demo1234';
  uid uuid;
  comida uuid; casa uuid; ocio uuid; transporte uuid; subs uuid; regalos uuid; otros uuid;
  r_nomina uuid; r_alquiler uuid; r_gym uuid;
  m text;
  i int;
begin
  select id into uid from auth.users where email = correo;

  if uid is null then
    uid := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) values (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
      correo, crypt(clave, gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('name', 'Demo'),
      '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), uid, uid::text,
      jsonb_build_object('sub', uid::text, 'email', correo),
      'email', now(), now(), now()
    );
  end if;

  -- Datos limpios en cada pasada
  delete from transactions where user_id = uid;
  delete from recurring where user_id = uid;

  select id into comida     from categories where user_id = uid and name = 'Comida';
  select id into casa       from categories where user_id = uid and name = 'Casa';
  select id into ocio       from categories where user_id = uid and name = 'Ocio';
  select id into transporte from categories where user_id = uid and name = 'Transporte';
  select id into subs       from categories where user_id = uid and name = 'Suscripciones';
  select id into regalos    from categories where user_id = uid and name = 'Regalos';
  select id into otros      from categories where user_id = uid and name = 'Otros';

  update categories set budget = 400 where id = comida;
  update categories set budget = 850 where id = casa;
  update categories set budget = 180 where id = ocio;

  insert into recurring (user_id, type, name, emoji, amount, day_of_month, category_id)
    values (uid, 'income', 'Nómina', '💼', 2150, 1, null) returning id into r_nomina;
  insert into recurring (user_id, type, name, emoji, amount, day_of_month, category_id)
    values (uid, 'expense', 'Alquiler', '🔁', 750, 3, casa) returning id into r_alquiler;
  insert into recurring (user_id, type, name, emoji, amount, day_of_month, category_id)
    values (uid, 'expense', 'Gimnasio', '🔁', 35, 5, ocio) returning id into r_gym;

  -- Meses cerrados
  for i in reverse 5 .. 1 loop
    m := to_char(date_trunc('month', current_date) - (i || ' months')::interval, 'YYYY-MM');

    insert into transactions (user_id, category_id, type, amount, date, note, recurring_id) values
      (uid, null, 'income',  2150, (m || '-01')::date, 'Nómina',   r_nomina),
      (uid, casa, 'expense',  750, (m || '-03')::date, 'Alquiler', r_alquiler),
      (uid, ocio, 'expense',   35, (m || '-05')::date, 'Gimnasio', r_gym);

    insert into transactions (user_id, category_id, type, amount, date, note) values
      (uid, comida,     'expense', 72 + i * 11, (m || '-04')::date, 'Compra semanal'),
      (uid, comida,     'expense', 58 + i * 7,  (m || '-11')::date, 'Compra semanal'),
      (uid, comida,     'expense', 64 + i * 9,  (m || '-18')::date, 'Compra semanal'),
      (uid, comida,     'expense', 51 + i * 6,  (m || '-25')::date, 'Compra semanal'),
      (uid, casa,       'expense', 48 + i * 4,  (m || '-14')::date, 'Luz'),
      (uid, casa,       'expense', 22,          (m || '-16')::date, 'Agua'),
      (uid, ocio,       'expense', 31 + i * 8,  (m || '-08')::date, 'Cena fuera'),
      (uid, ocio,       'expense', 19 + i * 3,  (m || '-21')::date, 'Cañas'),
      (uid, transporte, 'expense', 42,          (m || '-02')::date, 'Abono transporte'),
      (uid, subs,       'expense', 12.99,       (m || '-07')::date, 'Streaming'),
      (uid, subs,       'expense', 10.99,       (m || '-07')::date, 'Música'),
      (uid, otros,      'expense', 18 + i * 5,  (m || '-19')::date, null);

    if i = 3 then
      insert into transactions (user_id, category_id, type, amount, date, note) values
        (uid, regalos, 'expense', 210, (m || '-12')::date, 'Cumpleaños'),
        (uid, casa,    'expense', 640, (m || '-17')::date, 'Avería caldera');
    end if;

    if i = 2 then
      insert into transactions (user_id, type, amount, date, note)
        values (uid, 'income', 480, (m || '-22')::date, 'Trabajo extra');
    end if;
  end loop;

  -- Mes en curso, a medias: Ocio ya se ha pasado del presupuesto.
  -- Los recurrentes de este mes NO se insertan: los apunta sola la app.
  m := to_char(current_date, 'YYYY-MM');
  insert into transactions (user_id, category_id, type, amount, date, note) values
    (uid, comida,     'expense', 83,    (m || '-04')::date, 'Compra semanal'),
    (uid, comida,     'expense', 67.40, (m || '-11')::date, 'Compra semanal'),
    (uid, comida,     'expense', 24.90, (m || '-13')::date, 'Fruta y verdura'),
    (uid, ocio,       'expense', 96,    (m || '-08')::date, 'Concierto'),
    (uid, ocio,       'expense', 74,    (m || '-09')::date, 'Cena aniversario'),
    (uid, ocio,       'expense', 28,    (m || '-12')::date, 'Cañas'),
    (uid, transporte, 'expense', 42,    (m || '-02')::date, 'Abono transporte'),
    (uid, subs,       'expense', 12.99, (m || '-07')::date, 'Streaming'),
    (uid, casa,       'expense', 51.20, (m || '-13')::date, 'Luz');

  raise notice 'Cuenta de demostración lista: % / %', correo, clave;
end $$;
