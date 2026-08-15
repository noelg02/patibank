# Cuaderno 📒

App móvil (PWA) de presupuestos, gastos y ahorro. React + Vite + Supabase,
pensada para anclarse a la pantalla de inicio del iPhone.

**Cada usuario ve únicamente sus propios datos**: sus categorías, sus
presupuestos y sus movimientos. No hay nada compartido entre cuentas.

## Concepto de ahorro

- **Ahorro previsto** = ingresos del mes − suma de presupuestos por categoría
- **Ahorro estimado** = previsto − sobrecostes (lo que te pasas en cada categoría)
- **Ahorro real** de un mes cerrado = ingresos − gastos

No hay "objetivo de ahorro" manual: se deriva solo de presupuestos e ingresos.
Al mirar un mes pasado, Inicio enseña el ahorro real en vez del estimado.

## Puesta en marcha

### 1. Supabase (gratis)
1. Crea un proyecto en [supabase.com](https://supabase.com).
2. Abre **SQL Editor** y ejecuta el contenido completo de `supabase/schema.sql`.
   ⚠️ Empieza borrando las tablas: si ya tenías datos, se pierden.
3. Edita `supabase/seed_users.sql` (correos y contraseña) y ejecútalo para crear
   las tres cuentas ya confirmadas. Cada una nace con sus 7 categorías por defecto.
4. En **Project Settings → API** copia la `URL` y la `anon key`.
5. Cuando las tres cuentas existan, ve a **Authentication → Sign In / Providers**
   y desactiva los registros públicos, para que no pueda darse de alta nadie más.

> Si el seed falla (Supabase cambia de vez en cuando el esquema interno de `auth`),
> no pasa nada: registraos desde la propia app, que sigue funcionando igual.

### 2. En local
```bash
cp .env.example .env      # y pega tus claves de Supabase
pnpm install
pnpm dev
```

### 3. Desplegar en Vercel (gratis)
```bash
pnpm dlx vercel           # sigue el asistente
```
Añade en Vercel (Settings → Environment Variables) las mismas dos variables del
`.env` y redespliega. Vercel detecta pnpm solo al ver `pnpm-lock.yaml`. Al ser
una SPA sin rutas no hace falta configuración extra.

### 4. Anclar en iPhone
Abre la URL de Vercel en Safari → botón compartir → **Añadir a pantalla de inicio**.
Se abre a pantalla completa como app nativa, con el icono de Cuaderno.

## Estructura

```
supabase/
  schema.sql               # tablas, RLS, trigger de alta
  seed_users.sql           # crea las tres cuentas de golpe (idempotente)
src/
  lib/supabase.js          # cliente + utilidades de fecha + registro de recurrentes
  App.jsx                  # sesión, carga de datos, tabs, hoja modal
  components/
    Login.jsx              # email + contraseña, registro
    Home.jsx               # selector de mes, cuentas, presupuestos, movimientos
    AddSheet.jsx           # crear Y editar/borrar un movimiento
    Stats.jsx              # ahorro por mes, acumulado, por categoría, resumen
    Settings.jsx           # tu nombre, categorías, recurrentes, cerrar sesión
  styles.css               # tokens del diseño "Cuaderno"
```

## Modelo de datos

- `profiles`: nombre visible, uno por usuario, lo crea el trigger al darse de alta.
- `categories`: presupuesto mensual por categoría (archivables, no se borran).
- `transactions`: gastos e ingresos; los ingresos no llevan categoría.
- `recurring`: nómina, alquiler, suscripciones… El cliente los registra
  automáticamente cada mes al abrir la app (`ensureRecurring`).
- RLS en todas: `user_id = auth.uid()`. Nadie ve, edita ni borra lo de nadie, y
  tampoco puede insertar un movimiento a nombre de otro.
- Un índice único sobre `(recurring_id, mes)` impide que un recurrente se
  duplique aunque abras la app a la vez en dos dispositivos.

La app carga los últimos 13 meses de movimientos (`MESES_CARGADOS`), que es lo
que alimenta el selector de mes y las comparativas.

## Tests

```bash
pnpm test        # lógica pura · 64 tests · medio segundo
pnpm test:db     # RLS y base de datos · 13 tests
pnpm test:e2e    # navegador contra el Supabase local · 61 tests · ~45 s
pnpm test:all    # los tres
```

Los dos últimos necesitan el Supabase local levantado (`supabase start`); si no
lo está, fallan diciéndotelo en vez de con un error críptico.

- **`tests/unit/`** — la aritmética del dinero (`src/lib/calc.js`), las fechas y
  los mensajes de error. Sin navegador ni base de datos.
- **`tests/db/`** — comprueba el aislamiento entre cuentas y el índice único de
  recurrentes atacando la base directamente. Va dentro de una transacción que
  acaba en `ROLLBACK`, así que **se puede lanzar también contra producción**:
  `DB_URL=postgres://... ./tests/db/run.sh` (necesita `psql`).
- **`tests/e2e/`** — Playwright emulando un iPhone. Cada test crea su propio
  usuario y lo borra al terminar, así que no dependen de los datos de demo ni
  se pisan entre ellos. Cubren login, aislamiento, alta/edición/borrado,
  recurrentes, selector de mes, categorías y estadísticas.

El aislamiento entre cuentas se comprueba en las tres capas, y no solo por
pantalla: los tests intentan leer, modificar, borrar e insertar datos de otro
usuario atacando la API con su token.

## Diseño "Cuaderno" (tokens)

| Token | Valor |
|---|---|
| Fondo / tarjeta | `#F5F2EA` / `#FFFDF7` |
| Tinta / secundario / línea | `#21251F` / `#77796B` / `#DFDACA` |
| Verde / ámbar / rojo | `#2F6B4F` / `#B07C24` / `#A93B2A` |
| Display y UI | Space Grotesk |
| Números | IBM Plex Mono |
| Firma visual | El selector de mes es un sello circular girado 9° · divisores a rayas de ticket · barras con marcas al 25/50/75 % |

Estados de barra: verde < 75 %, ámbar 75–100 %, rojo > 100 % (con ▲).

Los campos de texto van a 16 px a propósito: por debajo, Safari en iPhone hace
zoom al enfocarlos y descuadra la pantalla.

## Pendiente / ideas

- [ ] Service worker para uso offline (vite-plugin-pwa)
- [ ] Reordenar categorías (columna `position` ya existe)
- [ ] Desarchivar categorías desde Ajustes (hoy solo se archivan)
- [ ] Buscar entre movimientos
- [ ] Exportar el año a CSV
