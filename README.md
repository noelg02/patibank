<div align="center">

<img src="public/icon-512.png" width="120" alt="Patibank">

# Patibank

**Presupuestos, gastos y ahorro en el móvil.**
Una app personal de finanzas que se ancla a la pantalla de inicio del iPhone y se abre como si fuera nativa.

![React](https://img.shields.io/badge/React-18-21252f?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-21252f?style=flat-square&logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-2f6b4f?style=flat-square&logo=supabase&logoColor=white)
![Tests](https://img.shields.io/badge/tests-138-2f6b4f?style=flat-square)
![Licencia](https://img.shields.io/badge/licencia-MIT-b07c24?style=flat-square)

<img src="docs/capturas/inicio.png" width="270" alt="Pantalla de inicio con las cuentas del mes y las barras de presupuesto">
<img src="docs/capturas/apuntar.png" width="270" alt="Hoja para apuntar un gasto con teclado numérico">
<img src="docs/capturas/estadisticas.png" width="270" alt="Estadísticas de ahorro por mes y comparativa por categoría">

</div>

---

## Qué resuelve

Las apps de finanzas suelen pedir dos cosas que no estoy dispuesto a dar: conectar la cuenta bancaria y pagar una suscripción. Patibank no hace ninguna de las dos. Apuntas tú, en diez segundos, y a cambio ves con claridad lo único que importa a fin de mes: **cuánto llevas gastado por categoría y si vas a llegar a tu objetivo de ahorro**.

Está pensada para el uso real: el 90 % de las veces la abres para apuntar un gasto y cerrarla. Por eso lo primero que ves es el resumen del mes, y el botón de añadir está siempre a un pulgar de distancia.

## Cómo se calcula el ahorro

No hay que fijar ningún "objetivo de ahorro" a mano. Sale solo de los presupuestos:

| | |
|---|---|
| **Ahorro previsto** | ingresos del mes − suma de presupuestos |
| **Ahorro estimado** | previsto − lo que te has pasado en cada categoría |
| **Ahorro real** | ingresos − gastos (en un mes ya cerrado) |

Mientras el mes está en curso manda el estimado; cuando se cierra, el real. La cifra grande se pone **roja si vas a acabar en negativo**, ámbar si te has pasado en alguna categoría pero sales a flote, y verde si todo va bien.

## Características

- **Presupuesto por categoría** con barras y marcas al 25/50/75 %, en verde, ámbar o rojo según cómo vayas.
- **Apuntar en diez segundos**: teclado numérico grande, categorías con icono a un toque, fecha de hoy por defecto.
- **Editar y borrar** cualquier movimiento tocándolo.
- **Movimientos recurrentes** (nómina, alquiler, suscripciones) que se apuntan solos cada mes en su día.
- **Historial por meses**: los meses cerrados enseñan lo que de verdad quedó, no una previsión.
- **Estadísticas**: ahorro mes a mes con los negativos bajo la línea de cero, acumulado del año y comparativa de cada categoría contra tu media de los últimos seis meses.
- **Varias cuentas independientes**: cada persona ve únicamente sus datos, garantizado en la base de datos con Row Level Security.
- **PWA**: se ancla al inicio del iPhone y se abre a pantalla completa, sin barra de Safari.

Sin integración bancaria, sin anuncios y sin suscripción. Los datos viven en tu propio proyecto de Supabase.

## Stack

| Capa | Qué se usa | Por qué |
|---|---|---|
| Frontend | React 18 + Vite | Una SPA de tres pantallas no necesita más |
| Datos y auth | Supabase (Postgres + RLS) | El aislamiento entre cuentas lo impone la base de datos, no el cliente |
| Alojamiento | Vercel | Estático, gratis y con despliegue automático |
| Tests | Vitest + Playwright + SQL | Ver [Tests](#tests) |

**No hay backend propio a propósito.** Un FastAPI por delante de Supabase solo añadiría una pieza más que mantener y otro sitio donde equivocarse con los permisos. El cliente habla directamente con Postgres y las políticas RLS deciden qué puede ver cada uno.

## Puesta en marcha

### 1. Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com) (el plan gratuito sobra).
2. Aplica el esquema con la CLI:

   ```bash
   supabase link --project-ref <tu-project-ref>
   supabase db push
   ```

3. En **SQL Editor**, edita `supabase/seed_users.sql` con los correos y una contraseña, y ejecútalo. Crea las cuentas con el correo ya confirmado, cada una con sus siete categorías.
4. Copia la `URL` y la `anon key` de **Project Settings → API**.
5. Comprueba que la seguridad ha quedado bien en el proyecto real:

   ```bash
   DB_URL="postgres://..." ./tests/db/run.sh
   ```

   Verifica RLS, permisos y aislamiento entre cuentas sin dejar rastro.
6. Cuando las cuentas existan, desactiva los registros públicos en **Authentication → Sign In / Providers**, para que no pueda darse de alta nadie más.

> **Sobre los permisos.** La migración concede explícitamente `usage` sobre el esquema y los privilegios de cada tabla al rol `authenticated`, en vez de fiarse de los privilegios por defecto de Supabase. Así funciona igual con la exposición automática del Data API activada o desactivada. Sin esos grants, PostgREST responde error de permisos por muchas políticas que haya.

### 2. En local

```bash
cp .env.example .env      # y pega la URL y la anon key
pnpm install
pnpm dev
```

Si faltan las claves, la app lo dice con una pantalla de ayuda en vez de quedarse en blanco.

### 3. Desplegar

```bash
pnpm dlx vercel
```

Añade `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en **Settings → Environment Variables** y vuelve a desplegar. Vercel detecta pnpm al ver `pnpm-lock.yaml`. Al ser una SPA sin rutas no hace falta nada más.

### 4. Anclar en el iPhone

Abre la URL en Safari → botón compartir → **Añadir a pantalla de inicio**.

## Probarla con datos

Para verla llena sin apuntar nada, con el [Supabase local](https://supabase.com/docs/guides/cli) levantado:

```bash
supabase start
psql "$(supabase status -o env | grep DB_URL | cut -d'"' -f2)" -f supabase/seed_demo.sql
```

Crea la cuenta `demo@patibank.app` / `demo1234` con seis meses de historial inventado. Es de donde salen las capturas de arriba.

## Tests

```bash
pnpm test        # lógica pura ·  64 tests · medio segundo
pnpm test:db     # base de datos ·  13 tests
pnpm test:e2e    # navegador     ·  61 tests · ~45 s
pnpm test:all    # los tres
```

- **`tests/unit/`** — la aritmética del dinero (`src/lib/calc.js`), las fechas y los mensajes de error. Sin navegador ni base de datos.
- **`tests/db/`** — RLS, permisos del rol `authenticated` e integridad, atacando Postgres directamente. Va dentro de una transacción que acaba en `ROLLBACK`, así que **se puede lanzar contra producción sin dejar rastro**: `DB_URL=postgres://... ./tests/db/run.sh`.
- **`tests/e2e/`** — Playwright emulando un iPhone. Cada test crea su propio usuario y lo borra al terminar.

El aislamiento entre cuentas se comprueba en las tres capas, y no solo por pantalla: los tests intentan **leer, modificar, borrar e insertar** datos de otro usuario atacando la API con su token. Las tentativas deben rebotar todas.

Los dos últimos necesitan Supabase en local; si no está, fallan diciéndotelo.

## Modelo de datos

```
profiles      nombre visible · lo crea un trigger al darse de alta
categories    presupuesto mensual · archivables, nunca se borran
transactions  gastos e ingresos · los ingresos no llevan categoría
recurring     nómina, alquiler, suscripciones…
```

Todas con RLS: `user_id = auth.uid()`. Nadie ve, edita ni borra lo de nadie, y tampoco puede insertar un movimiento a nombre de otro.

Un índice único sobre `(recurring_id, mes)` impide que un recurrente se duplique aunque abras la app a la vez en dos dispositivos. La app carga los últimos trece meses, que es lo que alimenta el selector de mes y las comparativas.

## Estructura

```
src/
  lib/
    calc.js         aritmética del dinero (funciones puras)
    fechas.js       claves de mes 'YYYY-MM' y sus operaciones
    formato.js      euros y colores de estado
    supabase.js     cliente, errores y registro de recurrentes
  components/       Login · Home · AddSheet · Stats · Settings
  styles.css        tokens del diseño
supabase/
  migrations/       esquema versionado · tablas, RLS, grants y trigger
  seed_users.sql    crea las cuentas de golpe
  seed_demo.sql     cuenta de demostración con historial
tests/              unit · db · e2e
```

Toda la lógica que decide números vive en `calc.js`, fuera de los componentes. Los componentes solo pintan.

## Diseño

Estética de cuaderno de contabilidad: papel, tinta, divisores a rayas de ticket y los números en monoespaciada.

| Token | Valor |
|---|---|
| Fondo / tarjeta | `#F5F2EA` / `#FFFDF7` |
| Tinta / secundario / línea | `#21251F` / `#77796B` / `#DFDACA` |
| Verde / ámbar / rojo | `#2F6B4F` / `#B07C24` / `#A93B2A` |
| Display | Space Grotesk |
| Números | IBM Plex Mono |

El selector de mes es un sello circular girado 9°. Los campos de texto van a 16 px a propósito: por debajo, Safari en iPhone hace zoom al enfocarlos y descuadra la pantalla.

## Hoja de ruta

- [ ] Recuperar la contraseña desde la app (hoy solo se puede reponer por SQL)
- [ ] Service worker para uso sin conexión
- [ ] Reordenar categorías (la columna `position` ya existe)
- [ ] Desarchivar categorías desde Ajustes
- [ ] Buscar entre movimientos
- [ ] Exportar el año a CSV

## Licencia

MIT. Ver [LICENSE](LICENSE).
