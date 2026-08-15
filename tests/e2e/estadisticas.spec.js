import { test, expect } from '@playwright/test'
import {
  crearUsuario, borrarUsuario, entrar, irA,
  categoriaId, sembrarMovimientos, mesActual, mesRelativo,
} from './ayudas'

const mesDelAnio = new Date().getMonth() // 0 = enero

test.describe('Estadísticas', () => {
  let usuario

  test.beforeAll(async () => {
    usuario = await crearUsuario('Con estadísticas')
    if (mesDelAnio < 2) return // se salta abajo

    const comida = await categoriaId(usuario, 'Comida')
    const ocio = await categoriaId(usuario, 'Ocio')

    await sembrarMovimientos(usuario, [
      // hace dos meses: +600
      { type: 'income', amount: 1000, date: `${mesRelativo(-2)}-01` },
      { type: 'expense', amount: 300, date: `${mesRelativo(-2)}-05`, category_id: comida },
      { type: 'expense', amount: 100, date: `${mesRelativo(-2)}-06`, category_id: ocio },
      // mes pasado: −300 (mes malo)
      { type: 'income', amount: 1000, date: `${mesRelativo(-1)}-01` },
      { type: 'expense', amount: 1300, date: `${mesRelativo(-1)}-05`, category_id: comida },
      // mes en curso: +800
      { type: 'income', amount: 1000, date: `${mesActual()}-01` },
      { type: 'expense', amount: 200, date: `${mesActual()}-05`, category_id: comida },
    ])
  })

  test.afterAll(async () => { await borrarUsuario(usuario) })

  test.beforeEach(() => {
    test.skip(mesDelAnio < 2, 'Hacen falta al menos dos meses cerrados del año en curso')
  })

  test('el acumulado del año cuadra con lo sembrado', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Estadísticas')

    // 600 − 300 + 800 = 1100.
    // Con separador de miles o sin él: Safari y Chrome no se ponen de acuerdo
    // en si agrupar los números de cuatro cifras en español.
    await expect(page.getByText('Ahorro acumulado')).toBeVisible()
    await expect(page.getByText(/1\.?100\s*€/).first()).toBeVisible()
  })

  test('señala el mejor y el peor mes, sin contar el que está a medias', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Estadísticas')

    await expect(page.getByText(/Mejor mes/)).toBeVisible()
    await expect(page.getByText(/Peor mes/)).toBeVisible()
    // El mes en curso (+800) es el mayor, pero no compite: el mejor es +600.
    await expect(page.getByText('+600 €')).toBeVisible()
    await expect(page.getByText('-300 €')).toBeVisible()
  })

  test('la media reparte lo ahorrado entre los meses transcurridos', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Estadísticas')

    const esperada = Math.round(1100 / (mesDelAnio + 1))
    await expect(page.getByText('Media de ahorro / mes')).toBeVisible()
    await expect(page.getByText(new RegExp(esperada.toLocaleString('es-ES')))).toBeVisible()
  })

  test('la comparativa por categoría enseña el gasto del mes y la media', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Estadísticas')

    await expect(page.getByText('Por categoría · 6 meses')).toBeVisible()
    await expect(page.getByText('200 €').first()).toBeVisible() // Comida este mes
    // Media de comida en meses cerrados: (300 + 1300) / 2 = 800
    await expect(page.getByText(/media 800 €/)).toBeVisible()
  })

  test('solo salen las categorías en las que se ha gastado', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Estadísticas')

    const tarjeta = page.locator('.card').filter({ hasText: 'Por categoría' })
    await expect(tarjeta.getByText('Comida')).toBeVisible()
    await expect(tarjeta.getByText('Regalos')).toHaveCount(0)
  })
})

test.describe('Estadísticas sin datos', () => {
  let nuevo

  test.beforeAll(async () => { nuevo = await crearUsuario('Sin nada') })
  test.afterAll(async () => { await borrarUsuario(nuevo) })

  test('una cuenta nueva ve un mensaje, no una pantalla rota', async ({ page }) => {
    await entrar(page, nuevo)
    await irA(page, 'Estadísticas')

    await expect(page.getByText(/Aún no hay movimientos este año/)).toBeVisible()
  })
})
