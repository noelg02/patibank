import { test, expect } from '@playwright/test'
import {
  crearUsuario, borrarUsuario, entrar, irA, api,
  categoriaId, sembrarRecurrente, mesActual,
} from './ayudas'

const hoy = new Date().getDate()

test.describe('Movimientos recurrentes', () => {
  let usuario

  test.beforeEach(async () => { usuario = await crearUsuario('Con nómina') })
  test.afterEach(async () => { await borrarUsuario(usuario) })

  test('crear uno desde Ajustes lo registra en el acto', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Ajustes')

    await page.getByRole('button', { name: '+ Nuevo recurrente' }).click()
    await page.getByRole('button', { name: 'Ingreso', exact: true }).click()
    await page.locator('input[placeholder="Nómina"]').fill('Mi nómina')
    await page.locator('input[placeholder="€"]').fill('1800')
    await page.locator('input[placeholder="Día"]').fill('1')
    await page.getByRole('button', { name: 'Crear' }).click()

    await expect(page.getByText('Recurrente creado ✓')).toBeVisible()
    await expect(page.getByText('Mi nómina')).toBeVisible()

    // Como el día 1 ya pasó, la app lo apunta sola.
    const { datos } = await api(usuario, 'transactions?select=*')
    expect(datos).toHaveLength(1)
    expect(datos[0].note).toBe('Mi nómina')
    expect(Number(datos[0].amount)).toBe(1800)
    expect(datos[0].recurring_id).not.toBeNull()
  })

  test('no se duplica por mucho que recargues', async ({ page }) => {
    await sembrarRecurrente(usuario, {
      type: 'income', name: 'Nómina', emoji: '💼', amount: 2000, day_of_month: 1,
    })

    await entrar(page, usuario)
    await page.reload()
    await expect(page.locator('.month-nav')).toBeVisible()
    await page.reload()
    await expect(page.locator('.month-nav')).toBeVisible()

    const { datos } = await api(usuario, 'transactions?select=id')
    expect(datos).toHaveLength(1)
  })

  test('un gasto recurrente descuenta de su categoría', async ({ page }) => {
    const casa = await categoriaId(usuario, 'Casa')
    await sembrarRecurrente(usuario, {
      type: 'expense', name: 'Alquiler', emoji: '🔁', amount: 700,
      day_of_month: 1, category_id: casa,
    })

    await entrar(page, usuario)

    const { datos } = await api(usuario, 'transactions?select=*')
    expect(datos).toHaveLength(1)
    expect(datos[0].category_id).toBe(casa)
    expect(datos[0].type).toBe('expense')
    await expect(page.getByText('700 / 200 €')).toBeVisible()
  })

  test('uno pausado no se apunta', async ({ page }) => {
    await sembrarRecurrente(usuario, {
      type: 'income', name: 'Pausada', emoji: '💼', amount: 500,
      day_of_month: 1, active: false,
    })

    await entrar(page, usuario)

    const { datos } = await api(usuario, 'transactions?select=id')
    expect(datos).toEqual([])
  })

  test('tocarlo lo pausa', async ({ page }) => {
    await sembrarRecurrente(usuario, {
      type: 'income', name: 'Nómina', emoji: '💼', amount: 2000, day_of_month: 1,
    })

    await entrar(page, usuario)
    await irA(page, 'Ajustes')
    await page.getByText('Nómina', { exact: false }).first().click()

    await expect(page.getByText(/pausado/)).toBeVisible()
    const { datos } = await api(usuario, 'recurring?select=active')
    expect(datos[0].active).toBe(false)
  })

  test('borrarlo conserva los movimientos que ya había apuntado', async ({ page }) => {
    await sembrarRecurrente(usuario, {
      type: 'income', name: 'Nómina', emoji: '💼', amount: 2000, day_of_month: 1,
    })

    await entrar(page, usuario) // aquí se autoregistra
    await irA(page, 'Ajustes')

    page.on('dialog', (d) => d.accept())
    await page.getByText('Nómina', { exact: false }).first().dblclick()
    await expect(page.getByText('Recurrente borrado ✓')).toBeVisible()

    const { datos: recs } = await api(usuario, 'recurring?select=id')
    expect(recs).toEqual([])

    const { datos: txs } = await api(usuario, 'transactions?select=id,recurring_id')
    expect(txs).toHaveLength(1)
    expect(txs[0].recurring_id).toBeNull() // se desvincula, no se borra
  })

  test('el que aún no ha llegado a su día espera', async ({ page }) => {
    test.skip(hoy >= 28, 'Hoy ya pasó el día más tardío que admite un recurrente')

    await sembrarRecurrente(usuario, {
      type: 'expense', name: 'Todavía no', emoji: '🔁', amount: 30,
      day_of_month: Math.min(hoy + 1, 28),
    })

    await entrar(page, usuario)

    const { datos } = await api(usuario, 'transactions?select=id')
    expect(datos).toEqual([])
  })

  test('el movimiento recurrente se marca con su icono en la lista', async ({ page }) => {
    await sembrarRecurrente(usuario, {
      type: 'income', name: 'Nómina', emoji: '💼', amount: 2000, day_of_month: 1,
    })

    await entrar(page, usuario)
    await expect(page.locator('button.tx-row', { hasText: 'Nómina' })).toContainText('🔁')
  })

  test('el de un mes ya registrado no se repite, pero tampoco bloquea al siguiente', async ({ page }) => {
    const rec = await sembrarRecurrente(usuario, {
      type: 'income', name: 'Nómina', emoji: '💼', amount: 2000, day_of_month: 1,
    })

    // Ya estaba apuntado este mes: la app no debe volver a apuntarlo.
    await api(usuario, 'transactions', {
      method: 'POST',
      body: JSON.stringify({
        user_id: usuario.id, type: 'income', amount: 2000,
        date: `${mesActual()}-01`, note: 'Nómina', recurring_id: rec.id,
      }),
    })

    await entrar(page, usuario)

    const { datos } = await api(usuario, 'transactions?select=id')
    expect(datos).toHaveLength(1)
  })
})
