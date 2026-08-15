import { test, expect } from '@playwright/test'
import { crearUsuario, borrarUsuario, entrar, irA } from './ayudas'

test.describe('Entrar en la app', () => {
  let usuario

  test.beforeAll(async () => { usuario = await crearUsuario('Noé') })
  test.afterAll(async () => { await borrarUsuario(usuario) })

  test('con las credenciales correctas se entra', async ({ page }) => {
    await entrar(page, usuario)
    await expect(page.getByText('Cuentas del mes')).toBeVisible()
  })

  test('con la contraseña mal lo dice, y no deja pasar', async ({ page }) => {
    await page.goto('/')
    await page.locator('input[type=email]').fill(usuario.email)
    await page.locator('input[type=password]').fill('esta-no-es')
    await page.getByRole('button', { name: 'Entrar' }).click()

    await expect(page.getByText('Correo o contraseña incorrectos')).toBeVisible()
    await expect(page.locator('.month-nav')).toHaveCount(0)
  })

  test('si no hay servidor, culpa al servidor y no a la contraseña', async ({ page }) => {
    // El fallo real: con el .env mal puesto, la app decía "contraseña incorrecta".
    await page.route('**/auth/v1/token**', (ruta) => ruta.abort('failed'))

    await page.goto('/')
    await page.locator('input[type=email]').fill(usuario.email)
    await page.locator('input[type=password]').fill(usuario.password)
    await page.getByRole('button', { name: 'Entrar' }).click()

    await expect(page.getByText(/no se puede contactar con el servidor/i)).toBeVisible()
    await expect(page.getByText(/contraseña incorrectos/i)).toHaveCount(0)
  })

  test('la sesión aguanta al recargar, que es como se usa desde el icono del móvil', async ({ page }) => {
    await entrar(page, usuario)
    await page.reload()
    await expect(page.locator('.month-nav')).toBeVisible()
    await expect(page.getByText('Correo')).toHaveCount(0)
  })

  test('al cerrar sesión vuelve al login', async ({ page }) => {
    await entrar(page, usuario)
    await irA(page, 'Ajustes')
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(page.locator('input[type=email]')).toBeVisible()
  })
})

test.describe('Cuenta recién creada', () => {
  let nuevo

  test.beforeAll(async () => { nuevo = await crearUsuario('Recién llegada') })
  test.afterAll(async () => { await borrarUsuario(nuevo) })

  test('nace con las 7 categorías por defecto y sin movimientos', async ({ page }) => {
    await entrar(page, nuevo)

    for (const nombre of ['Comida', 'Casa', 'Ocio', 'Transporte', 'Suscripciones', 'Regalos', 'Otros']) {
      await expect(page.getByText(nombre, { exact: false }).first()).toBeVisible()
    }
    await expect(page.getByText('Nada apuntado todavía. Dale al + ✍️')).toBeVisible()
  })

  test('coge el nombre que se puso al registrarse', async ({ page }) => {
    await entrar(page, nuevo)
    await irA(page, 'Ajustes')
    await expect(page.locator('input').first()).toHaveValue('Recién llegada')
  })
})
