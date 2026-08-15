import { describe, it, expect, afterEach, vi } from 'vitest'
import { errorMsg, loginErrorMsg } from '../../src/lib/supabase'

/** Simula el navegador diciendo que no hay red. */
const sinConexion = () => vi.stubGlobal('navigator', { onLine: false })
afterEach(() => vi.unstubAllGlobals())

describe('sin conexión', () => {
  it('el login lo dice y manda a mirar el wifi', () => {
    sinConexion()
    expect(loginErrorMsg({ message: 'Failed to fetch' })).toMatch(/sin conexión/i)
  })

  it('al guardar también', () => {
    sinConexion()
    expect(errorMsg({ message: 'Failed to fetch' })).toMatch(/sin conexión/i)
  })

  it('solo si el navegador lo afirma: si no sabe, no se lo inventa', () => {
    // En Node existe `navigator` pero no `onLine`. Antes eso se leía como
    // "estás sin conexión" y tapaba el error de verdad.
    vi.stubGlobal('navigator', {})
    expect(loginErrorMsg({ message: 'Invalid login credentials' }))
      .toBe('Correo o contraseña incorrectos')
  })
})

describe('loginErrorMsg', () => {
  it('no culpa a las credenciales cuando el fallo es de red', () => {
    // Esto pasó de verdad: el .env apuntaba a 127.0.0.1 y desde el móvil
    // la app decía "contraseña incorrecta". Mandaba a buscar donde no era.
    const msg = loginErrorMsg(new TypeError('Failed to fetch'))
    expect(msg).toMatch(/no se puede contactar/i)
    expect(msg).not.toMatch(/contraseña/i)
  })

  it('reconoce las variantes de fallo de red de cada navegador', () => {
    for (const m of ['Failed to fetch', 'NetworkError when attempting to fetch', 'Load failed', 'fetch failed']) {
      expect(loginErrorMsg({ message: m })).toMatch(/no se puede contactar/i)
    }
  })

  it('dice lo suyo cuando las credenciales sí están mal', () => {
    expect(loginErrorMsg({ message: 'Invalid login credentials' }))
      .toBe('Correo o contraseña incorrectos')
  })

  it('distingue el correo sin confirmar', () => {
    expect(loginErrorMsg({ message: 'Email not confirmed' })).toMatch(/confirmado/i)
  })

  it('avisa del límite de intentos', () => {
    expect(loginErrorMsg({ message: 'Too many requests' })).toMatch(/intentos/i)
  })

  it('ante un error desconocido enseña el original en vez de inventarse uno', () => {
    expect(loginErrorMsg({ message: 'Database is on fire' })).toBe('Database is on fire')
  })

  it('sin error no se queda mudo', () => {
    expect(loginErrorMsg(null)).toBeTruthy()
  })
})

describe('errorMsg', () => {
  it('traduce el fallo de red', () => {
    expect(errorMsg({ message: 'Failed to fetch' })).toMatch(/no se puede contactar/i)
  })

  it('usa el mensaje de respaldo si no hay error', () => {
    expect(errorMsg(null, 'No se ha podido borrar')).toBe('No se ha podido borrar')
  })

  it('deja pasar el mensaje de Postgres, que suele decir lo que pasa', () => {
    expect(errorMsg({ message: 'new row violates row-level security policy' }))
      .toMatch(/row-level security/)
  })
})
