/**
 * Ayudas para los tests E2E.
 *
 * Cada test crea su propio usuario y lo borra al terminar, para no depender
 * de los datos de demo ni pisarse con los demás tests.
 */
import { execSync } from 'node:child_process'
import { expect } from '@playwright/test'

// ---------------------------------------------------------------- entorno
let cache = null

/** Claves del Supabase local. Falla claro si no está levantado. */
export function entorno() {
  if (cache) return cache

  let salida
  try {
    salida = execSync('supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch {
    throw new Error(
      '\n\n  No encuentro el Supabase local.\n' +
      '  Arráncalo con `supabase start` antes de lanzar los tests E2E.\n'
    )
  }

  const leer = (k) => salida.match(new RegExp(`^${k}="(.*)"$`, 'm'))?.[1]
  cache = { url: leer('API_URL'), anon: leer('ANON_KEY'), service: leer('SERVICE_ROLE_KEY') }

  if (!cache.url || !cache.anon) {
    throw new Error('`supabase status` no devolvió API_URL o ANON_KEY. ¿Está arrancado del todo?')
  }
  return cache
}

// ---------------------------------------------------------------- usuarios
const PASSWORD = 'clave-de-prueba-2026'
let contador = 0

/** Crea un usuario nuevo, confirmado y con sus 7 categorías por defecto. */
export async function crearUsuario(nombre = 'Persona de prueba') {
  const { url, anon } = entorno()
  const email = `e2e-${Date.now()}-${contador++}-${Math.random().toString(36).slice(2, 7)}@cuaderno.test`

  const alta = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, data: { name: nombre } }),
  })
  const cuerpo = await alta.json()
  if (!alta.ok) throw new Error(`No se pudo crear el usuario de prueba: ${JSON.stringify(cuerpo)}`)

  const token = cuerpo.access_token ?? (await iniciarSesion(email))
  const id = cuerpo.user?.id ?? cuerpo.id
  return { email, password: PASSWORD, id, token }
}

async function iniciarSesion(email) {
  const { url, anon } = entorno()
  const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  const cuerpo = await r.json()
  if (!r.ok) throw new Error(`No se pudo iniciar sesión: ${JSON.stringify(cuerpo)}`)
  return cuerpo.access_token
}

/** Borra el usuario y, en cascada, todo lo suyo. */
export async function borrarUsuario(usuario) {
  const { url, service } = entorno()
  if (!service || !usuario?.id) return
  await fetch(`${url}/auth/v1/admin/users/${usuario.id}`, {
    method: 'DELETE',
    headers: { apikey: service, Authorization: `Bearer ${service}` },
  })
}

// ---------------------------------------------------------------- datos
/** Llama a la API REST haciéndose pasar por ese usuario (con su RLS puesto). */
export async function api(usuario, ruta, opciones = {}) {
  const { url, anon } = entorno()
  const r = await fetch(`${url}/rest/v1/${ruta}`, {
    ...opciones,
    headers: {
      apikey: anon,
      Authorization: `Bearer ${usuario.token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...opciones.headers,
    },
  })
  const texto = await r.text()
  const datos = texto ? JSON.parse(texto) : null
  return { ok: r.ok, status: r.status, datos }
}

export async function categoriasDe(usuario) {
  const { datos } = await api(usuario, 'categories?select=*&order=position')
  return datos
}

/** Busca una categoría por nombre y devuelve su id. */
export async function categoriaId(usuario, nombre) {
  const cats = await categoriasDe(usuario)
  const c = cats.find((x) => x.name === nombre)
  if (!c) throw new Error(`El usuario no tiene la categoría "${nombre}"`)
  return c.id
}

export async function sembrarMovimientos(usuario, filas) {
  // PostgREST rechaza un lote si los objetos no tienen exactamente las mismas
  // claves, así que se rellenan con null las que le falten a alguno.
  const claves = [...new Set([...filas.flatMap(Object.keys), 'user_id'])]
  const normalizadas = filas.map((f) => Object.fromEntries(
    claves.map((k) => [k, k === 'user_id' ? usuario.id : (f[k] ?? null)])))

  const { ok, datos } = await api(usuario, 'transactions', {
    method: 'POST',
    body: JSON.stringify(normalizadas),
  })
  if (!ok) throw new Error(`No se pudieron sembrar movimientos: ${JSON.stringify(datos)}`)
  return datos
}

export async function sembrarRecurrente(usuario, fila) {
  const { ok, datos } = await api(usuario, 'recurring', {
    method: 'POST',
    body: JSON.stringify({ ...fila, user_id: usuario.id }),
  })
  if (!ok) throw new Error(`No se pudo sembrar el recurrente: ${JSON.stringify(datos)}`)
  return datos[0]
}

export async function ponerPresupuesto(usuario, nombreCategoria, budget) {
  const id = await categoriaId(usuario, nombreCategoria)
  await api(usuario, `categories?id=eq.${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ budget }),
  })
  return id
}

// ---------------------------------------------------------------- navegador
export async function entrar(page, usuario) {
  await page.goto('/')
  await page.locator('input[type=email]').fill(usuario.email)
  await page.locator('input[type=password]').fill(usuario.password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  // La app ha cargado cuando aparece el selector de mes.
  await expect(page.locator('.month-nav')).toBeVisible()
}

export const irA = (page, pestaña) => page.getByRole('button', { name: new RegExp(pestaña) }).click()

/** El número grande de "Ahorro estimado" / "Ahorro real", ya en número. */
export async function cifraGrande(page) {
  const texto = await page.locator('.card .mono').filter({ hasText: '€' }).first().textContent()
  return numero(texto)
}

/** '−1.213,49 €' → -1213.49 */
export const numero = (texto) =>
  parseFloat(
    texto.replace(/\s|€/g, '').replace(/\./g, '').replace(',', '.').replace('−', '-')
  )

// ---------------------------------------------------------------- fechas
export const mesActual = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export const mesRelativo = (n) => {
  const d = new Date()
  const x = new Date(d.getFullYear(), d.getMonth() + n, 1)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`
}

/** Un día que seguro existe en cualquier mes y ya ha pasado si el mes es el actual. */
export const diaSeguro = () => '01'
