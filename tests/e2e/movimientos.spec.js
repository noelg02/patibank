import { test, expect } from '@playwright/test'
import {
  crearUsuario, borrarUsuario, entrar, api,
  categoriaId, sembrarMovimientos, ponerPresupuesto, mesActual, numero,
} from './ayudas'

/** Teclea un importe en el teclado numérico de la hoja. */
async function teclear(page, texto) {
  for (const k of texto) {
    await page.locator('button.key', { hasText: new RegExp(`^\\${k}$|^${k}$`) }).first().click()
  }
}

const abrirNuevo = (page) => page.getByRole('button', { name: 'Añadir movimiento' }).click()

test.describe('Apuntar, editar y borrar', () => {
  let usuario

  test.beforeEach(async () => {
    usuario = await crearUsuario('Quien apunta')
    await ponerPresupuesto(usuario, 'Comida', 200)
  })
  test.afterEach(async () => { await borrarUsuario(usuario) })

  test('apuntar un gasto lo guarda y lo enseña', async ({ page }) => {
    await entrar(page, usuario)
    await abrirNuevo(page)

    await teclear(page, '25')
    await page.locator('button.catchip', { hasText: 'Comida' }).click()
    await page.locator('input.dashed').fill('Pan y leche')
    await page.getByRole('button', { name: /Guardar gasto/ }).click()

    await expect(page.getByText('Movimiento guardado ✓')).toBeVisible()
    await expect(page.getByText('Pan y leche')).toBeVisible()

    const { datos } = await api(usuario, 'transactions?select=*')
    expect(datos).toHaveLength(1)
    expect(Number(datos[0].amount)).toBe(25)
    expect(datos[0].type).toBe('expense')
    expect(datos[0].note).toBe('Pan y leche')
  })

  test('el gasto cuenta en su categoría y mueve el total', async ({ page }) => {
    await entrar(page, usuario)
    await abrirNuevo(page)
    await teclear(page, '50')
    await page.locator('button.catchip', { hasText: 'Comida' }).click()
    await page.getByRole('button', { name: /Guardar gasto/ }).click()

    await expect(page.getByText('50 / 200 €')).toBeVisible()
  })

  test('sin categoría no deja guardar un gasto', async ({ page }) => {
    await entrar(page, usuario)
    await abrirNuevo(page)
    await teclear(page, '10')

    await expect(page.getByRole('button', { name: /Guardar gasto/ })).toBeDisabled()
  })

  test('sin importe tampoco', async ({ page }) => {
    await entrar(page, usuario)
    await abrirNuevo(page)
    await page.locator('button.catchip', { hasText: 'Comida' }).click()

    await expect(page.getByRole('button', { name: /Guardar gasto/ })).toBeDisabled()
  })

  test('un ingreso se guarda sin categoría', async ({ page }) => {
    await entrar(page, usuario)
    await abrirNuevo(page)

    await page.getByRole('button', { name: 'Ingreso', exact: true }).click()
    await teclear(page, '1500')
    await page.getByRole('button', { name: /Guardar ingreso/ }).click()
    await expect(page.getByText('Movimiento guardado ✓')).toBeVisible()

    const { datos } = await api(usuario, 'transactions?select=*')
    expect(datos[0].type).toBe('income')
    expect(datos[0].category_id).toBeNull()
    expect(Number(datos[0].amount)).toBe(1500)
  })

  test('los céntimos se apuntan con coma', async ({ page }) => {
    await entrar(page, usuario)
    await abrirNuevo(page)

    await teclear(page, '12')
    await page.locator('button.key', { hasText: ',' }).click()
    await teclear(page, '75')
    await page.locator('button.catchip', { hasText: 'Comida' }).click()
    await page.getByRole('button', { name: /Guardar gasto/ }).click()
    await expect(page.getByText('Movimiento guardado ✓')).toBeVisible()

    const { datos } = await api(usuario, 'transactions?select=amount')
    expect(Number(datos[0].amount)).toBe(12.75)
  })

  test('tocar un movimiento lo abre para editar, con sus datos puestos', async ({ page }) => {
    await sembrarMovimientos(usuario, [{
      type: 'expense', amount: 40, date: `${mesActual()}-02`, note: 'Cena',
      category_id: await categoriaId(usuario, 'Comida'),
    }])

    await entrar(page, usuario)
    await page.locator('button.tx-row', { hasText: 'Cena' }).click()

    await expect(page.getByText('Editar movimiento')).toBeVisible()
    await expect(page.locator('input.dashed')).toHaveValue('Cena')
    // Hijo directo: el otro .mono de la hoja es la etiqueta de la fecha.
    await expect(page.locator('.sheet > .mono')).toContainText('40')
  })

  test('cambiar el importe lo guarda de verdad', async ({ page }) => {
    await sembrarMovimientos(usuario, [{
      type: 'expense', amount: 40, date: `${mesActual()}-02`, note: 'Cena',
      category_id: await categoriaId(usuario, 'Comida'),
    }])

    await entrar(page, usuario)
    await page.locator('button.tx-row', { hasText: 'Cena' }).click()
    await page.locator('button.key', { hasText: '⌫' }).click()
    await page.locator('button.key', { hasText: '⌫' }).click()
    await teclear(page, '99')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()

    await expect(page.getByText('Movimiento actualizado ✓')).toBeVisible()

    const { datos } = await api(usuario, 'transactions?select=amount')
    expect(Number(datos[0].amount)).toBe(99)
  })

  test('borrar un movimiento lo quita de la lista y de la base de datos', async ({ page }) => {
    await sembrarMovimientos(usuario, [{
      type: 'expense', amount: 40, date: `${mesActual()}-02`, note: 'Un error',
      category_id: await categoriaId(usuario, 'Comida'),
    }])

    await entrar(page, usuario)
    page.on('dialog', (d) => d.accept())
    await page.locator('button.tx-row', { hasText: 'Un error' }).click()
    await page.getByRole('button', { name: 'Borrar movimiento' }).click()

    await expect(page.getByText('Movimiento borrado ✓')).toBeVisible()
    await expect(page.getByText('Un error')).toHaveCount(0)

    const { datos } = await api(usuario, 'transactions?select=id')
    expect(datos).toEqual([])
  })

  test('cancelar el borrado no borra nada', async ({ page }) => {
    await sembrarMovimientos(usuario, [{
      type: 'expense', amount: 40, date: `${mesActual()}-02`, note: 'Se queda',
      category_id: await categoriaId(usuario, 'Comida'),
    }])

    await entrar(page, usuario)
    page.on('dialog', (d) => d.dismiss())
    await page.locator('button.tx-row', { hasText: 'Se queda' }).click()
    await page.getByRole('button', { name: 'Borrar movimiento' }).click()

    const { datos } = await api(usuario, 'transactions?select=id')
    expect(datos).toHaveLength(1)
  })

  test('con más de seis movimientos aparece el "ver los restantes"', async ({ page }) => {
    const comida = await categoriaId(usuario, 'Comida')
    await sembrarMovimientos(usuario, Array.from({ length: 8 }, (_, i) => ({
      type: 'expense', amount: i + 1, date: `${mesActual()}-0${(i % 9) + 1}`,
      note: `Gasto ${i + 1}`, category_id: comida,
    })))

    await entrar(page, usuario)
    await expect(page.getByRole('button', { name: 'Ver los 2 restantes' })).toBeVisible()
    await page.getByRole('button', { name: 'Ver los 2 restantes' }).click()
    await expect(page.locator('button.tx-row')).toHaveCount(8)
  })

  test('el ahorro estimado baja al pasarse del presupuesto', async ({ page }) => {
    await sembrarMovimientos(usuario, [
      { type: 'income', amount: 1000, date: `${mesActual()}-01` },
      {
        type: 'expense', amount: 250, date: `${mesActual()}-03`,
        category_id: await categoriaId(usuario, 'Comida'),
      },
    ])

    await entrar(page, usuario)
    // Presupuesto de Comida = 200 y se han gastado 250 → sobrecoste de 50.
    await expect(page.getByText(/−50 € por Comida/)).toBeVisible()
  })
})
