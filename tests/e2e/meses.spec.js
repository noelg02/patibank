import { test, expect } from '@playwright/test'
import {
  crearUsuario, borrarUsuario, entrar,
  categoriaId, sembrarMovimientos, ponerPresupuesto, mesActual, mesRelativo,
} from './ayudas'

test.describe('Selector de mes', () => {
  let usuario

  test.beforeAll(async () => {
    usuario = await crearUsuario('Con historial')
    await ponerPresupuesto(usuario, 'Comida', 300)
    const comida = await categoriaId(usuario, 'Comida')

    await sembrarMovimientos(usuario, [
      // mes en curso
      { type: 'income', amount: 1000, date: `${mesActual()}-01`, note: 'Nómina de agosto' },
      { type: 'expense', amount: 100, date: `${mesActual()}-05`, note: 'Compra de este mes', category_id: comida },
      // mes pasado: cerró con 400 de ahorro
      { type: 'income', amount: 900, date: `${mesRelativo(-1)}-01`, note: 'Nómina anterior' },
      { type: 'expense', amount: 500, date: `${mesRelativo(-1)}-09`, note: 'Compra del mes pasado', category_id: comida },
    ])
  })

  test.afterAll(async () => { await borrarUsuario(usuario) })

  test('arranca en el mes en curso y no deja ir al futuro', async ({ page }) => {
    await entrar(page, usuario)
    await expect(page.getByText('Cuentas del mes')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled()
  })

  test('el mes en curso enseña solo lo suyo', async ({ page }) => {
    await entrar(page, usuario)
    await expect(page.getByText('Compra de este mes')).toBeVisible()
    await expect(page.getByText('Compra del mes pasado')).toHaveCount(0)
  })

  test('al retroceder aparece el mes anterior con sus movimientos', async ({ page }) => {
    await entrar(page, usuario)
    await page.getByRole('button', { name: 'Mes anterior' }).click()

    await expect(page.getByText('Compra del mes pasado')).toBeVisible()
    await expect(page.getByText('Compra de este mes')).toHaveCount(0)
  })

  test('un mes cerrado enseña el ahorro REAL, no una estimación', async ({ page }) => {
    await entrar(page, usuario)
    await page.getByRole('button', { name: 'Mes anterior' }).click()

    await expect(page.getByText('Cuentas cerradas')).toBeVisible()
    await expect(page.getByText('Ahorro real')).toBeVisible()
    await expect(page.getByText('Ahorro estimado')).toHaveCount(0)
    // 900 de ingresos − 500 de gastos = 400
    await expect(page.getByText('400 €', { exact: false }).first()).toBeVisible()
  })

  test('en un mes cerrado no se enseña el presupuesto, que ya no sirve de nada', async ({ page }) => {
    await entrar(page, usuario)
    await page.getByRole('button', { name: 'Mes anterior' }).click()

    await expect(page.getByText('Presupuesto total')).toHaveCount(0)
    await expect(page.getByText('Ahorro previsto')).toHaveCount(0)
  })

  test('se puede volver al mes actual', async ({ page }) => {
    await entrar(page, usuario)
    await page.getByRole('button', { name: 'Mes anterior' }).click()
    await page.getByRole('button', { name: 'Mes siguiente' }).click()

    await expect(page.getByText('Cuentas del mes')).toBeVisible()
    await expect(page.getByText('Compra de este mes')).toBeVisible()
  })

  test('un mes sin nada lo dice, sin dar error', async ({ page }) => {
    await entrar(page, usuario)
    await page.getByRole('button', { name: 'Mes anterior' }).click()
    await page.getByRole('button', { name: 'Mes anterior' }).click()

    await expect(page.getByText('Ningún movimiento este mes.')).toBeVisible()
  })

  test('no se puede retroceder más allá de lo que la app carga', async ({ page }) => {
    await entrar(page, usuario)
    for (let i = 0; i < 12; i++) {
      await page.getByRole('button', { name: 'Mes anterior' }).click()
    }
    await expect(page.getByRole('button', { name: 'Mes anterior' })).toBeDisabled()
  })
})
