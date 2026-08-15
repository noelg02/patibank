import { test, expect } from '@playwright/test'
import {
  crearUsuario, borrarUsuario, entrar, irA, api,
  categoriaId, sembrarMovimientos, mesActual,
} from './ayudas'

/**
 * Lo que sostiene toda la app: cada cuenta ve únicamente lo suyo.
 * No basta con comprobarlo por pantalla — hay que atacar la API directamente
 * con el token de otro, que es lo que haría alguien con malas intenciones.
 */
test.describe('Aislamiento entre cuentas', () => {
  let ana, bea

  test.beforeAll(async () => {
    ana = await crearUsuario('Ana')
    bea = await crearUsuario('Bea')

    await sembrarMovimientos(ana, [
      { type: 'income', amount: 2000, date: `${mesActual()}-01`, note: 'Nómina de Ana' },
      {
        type: 'expense', amount: 333, date: `${mesActual()}-05`,
        note: 'Secreto de Ana', category_id: await categoriaId(ana, 'Comida'),
      },
    ])
  })

  test.afterAll(async () => {
    await borrarUsuario(ana)
    await borrarUsuario(bea)
  })

  test('Bea no ve por pantalla nada de Ana', async ({ page }) => {
    await entrar(page, bea)
    await expect(page.getByText('Secreto de Ana')).toHaveCount(0)
    await expect(page.getByText('Nómina de Ana')).toHaveCount(0)
    await expect(page.getByText('Nada apuntado todavía. Dale al + ✍️')).toBeVisible()
  })

  test('Ana sí ve lo suyo (si no, el test anterior no probaría nada)', async ({ page }) => {
    await entrar(page, ana)
    await expect(page.getByText('Secreto de Ana')).toBeVisible()
  })

  test('pidiendo los movimientos a la API, Bea no recibe ni una fila de Ana', async () => {
    const { datos } = await api(bea, 'transactions?select=*')
    expect(datos).toEqual([])
  })

  test('ni filtrando expresamente por el id de Ana', async () => {
    const { datos } = await api(bea, `transactions?select=*&user_id=eq.${ana.id}`)
    expect(datos).toEqual([])
  })

  test('las categorías de cada una son suyas', async () => {
    const { datos: deBea } = await api(bea, 'categories?select=user_id')
    expect(deBea.length).toBe(7)
    expect(deBea.every((c) => c.user_id === bea.id)).toBe(true)
  })

  test('Bea no puede borrar los movimientos de Ana', async () => {
    await api(bea, `transactions?user_id=eq.${ana.id}`, { method: 'DELETE' })

    const { datos } = await api(ana, 'transactions?select=id')
    expect(datos.length).toBe(2) // siguen ahí
  })

  test('Bea no puede cambiar los importes de Ana', async () => {
    await api(bea, `transactions?user_id=eq.${ana.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ amount: 1 }),
    })

    const { datos } = await api(ana, 'transactions?select=amount&order=amount')
    expect(datos.map((t) => Number(t.amount))).toEqual([333, 2000])
  })

  test('Bea no puede colar un gasto a nombre de Ana', async () => {
    const { ok, status } = await api(bea, 'transactions', {
      method: 'POST',
      body: JSON.stringify({
        user_id: ana.id, type: 'expense', amount: 9999, date: `${mesActual()}-09`,
      }),
    })
    expect(ok).toBe(false)
    expect(status).toBe(403)
  })

  test('Bea no puede leer el perfil de Ana', async () => {
    const { datos } = await api(bea, 'profiles?select=*')
    expect(datos.length).toBe(1)
    expect(datos[0].id).toBe(bea.id)
  })

  test('Bea no puede cambiarle el nombre a Ana', async () => {
    await api(bea, `profiles?id=eq.${ana.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: 'Pirateada' }),
    })
    const { datos } = await api(ana, 'profiles?select=name')
    expect(datos[0].name).toBe('Ana')
  })

  test('sin token no se ve absolutamente nada', async () => {
    const { datos } = await api({ token: '' }, 'transactions?select=*')
    expect(Array.isArray(datos) ? datos : []).toEqual([])
  })

  test('al cambiar de cuenta no se cuelan los datos de la anterior', async ({ page }) => {
    // Este fallo existió: la app no soltaba los datos al cerrar sesión.
    await entrar(page, ana)
    await expect(page.getByText('Secreto de Ana')).toBeVisible()

    await irA(page, 'Ajustes')
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()

    await page.locator('input[type=email]').fill(bea.email)
    await page.locator('input[type=password]').fill(bea.password)
    await page.getByRole('button', { name: 'Entrar' }).click()

    await expect(page.locator('.month-nav')).toBeVisible()
    await expect(page.getByText('Secreto de Ana')).toHaveCount(0)

    await irA(page, 'Ajustes')
    await expect(page.locator('input').first()).toHaveValue('Bea')
  })
})
