import { test, expect } from '@playwright/test'
import {
  crearUsuario, borrarUsuario, entrar, irA, api,
  categoriaId, sembrarMovimientos, mesActual,
} from './ayudas'

test.describe('Ajustes', () => {
  let usuario

  test.beforeEach(async () => { usuario = await crearUsuario('Nombre viejo') })
  test.afterEach(async () => { await borrarUsuario(usuario) })

  test('cambiar tu nombre lo guarda', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Ajustes')

    const campo = page.locator('input').first()
    await campo.fill('Nombre nuevo')
    await campo.blur()

    await expect(page.getByText('Nombre actualizado ✓')).toBeVisible()
    const { datos } = await api(usuario, 'profiles?select=name')
    expect(datos[0].name).toBe('Nombre nuevo')
  })

  test('el correo se ve, pero no se toca', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Ajustes')
    await expect(page.getByText(usuario.email)).toBeVisible()
  })

  test('crear una categoría nueva', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Ajustes')

    await page.getByRole('button', { name: '+ Nueva categoría' }).click()
    await page.locator('input[placeholder="Emoji"]').fill('🐶')
    await page.locator('input[placeholder="Nombre"]').fill('Perro')
    await page.locator('input[placeholder="€/mes"]').fill('60')
    await page.getByRole('button', { name: '✓' }).click()

    await expect(page.getByText('Categoría creada ✓')).toBeVisible()

    const { datos } = await api(usuario, 'categories?select=*&name=eq.Perro')
    expect(datos).toHaveLength(1)
    expect(Number(datos[0].budget)).toBe(60)
    expect(datos[0].emoji).toBe('🐶')
  })

  test('la categoría nueva aparece para elegir al apuntar un gasto', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Ajustes')
    await page.getByRole('button', { name: '+ Nueva categoría' }).click()
    await page.locator('input[placeholder="Nombre"]').fill('Perro')
    await page.getByRole('button', { name: '✓' }).click()
    await expect(page.getByText('Categoría creada ✓')).toBeVisible()

    await irA(page, 'Inicio')
    await page.getByRole('button', { name: 'Añadir movimiento' }).click()
    await expect(page.locator('button.catchip', { hasText: 'Perro' })).toBeVisible()
  })

  test('cambiar un presupuesto tocándolo', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Ajustes')

    await page.getByRole('button', { name: /250/ }).click() // Comida viene con 250
    const campo = page.locator('input.mono')
    await campo.fill('333')
    await campo.press('Enter')

    const comida = await categoriaId(usuario, 'Comida')
    const { datos } = await api(usuario, `categories?select=budget&id=eq.${comida}`)
    expect(Number(datos[0].budget)).toBe(333)
  })

  test('el presupuesto nuevo se refleja en la barra de Inicio', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Ajustes')
    await page.getByRole('button', { name: /250/ }).click()
    const campo = page.locator('input.mono')
    await campo.fill('333')
    await campo.press('Enter')

    await irA(page, 'Inicio')
    await expect(page.getByText('0 / 333 €')).toBeVisible()
  })

  test('archivar una categoría la quita de la vista pero conserva sus gastos', async ({ page }) => {
    const comida = await categoriaId(usuario, 'Comida')
    await sembrarMovimientos(usuario, [{
      type: 'expense', amount: 30, date: `${mesActual()}-03`,
      note: 'Gasto que debe sobrevivir', category_id: comida,
    }])

    await entrar(page, usuario)
    await irA(page, 'Ajustes')

    page.on('dialog', (d) => d.accept())
    await page.getByText('Comida', { exact: false }).first().dblclick()
    await expect(page.getByText('Categoría archivada ✓')).toBeVisible()

    // Ya no está en la lista de categorías...
    await expect(page.getByRole('button', { name: /250/ })).toHaveCount(0)

    // ...pero el movimiento sigue existiendo.
    const { datos } = await api(usuario, 'transactions?select=id,note')
    expect(datos).toHaveLength(1)
    expect(datos[0].note).toBe('Gasto que debe sobrevivir')
  })
})
