import { createClient } from '@supabase/supabase-js'
import { recurrentesPendientes } from './calc'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** Sin claves no se puede crear el cliente: App muestra una pantalla de ayuda. */
export const faltaConfig = !url || !anonKey

export const supabase = faltaConfig ? null : createClient(url, anonKey)

// ---------- errores ----------
const esFalloDeRed = (m) => /failed to fetch|networkerror|load failed|fetch failed/i.test(m)

/** Mensaje corto y en cristiano para enseñar en un toast. */
export const errorMsg = (error, fallback = 'No se ha podido guardar') => {
  if (!error) return fallback
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Sin conexión · inténtalo luego'
  const m = error.message || ''
  if (esFalloDeRed(m)) return 'No se puede contactar con el servidor'
  return m || fallback
}

/**
 * Errores de login. Importa distinguirlos: decir "contraseña incorrecta"
 * cuando en realidad no hay servidor manda a buscar el fallo donde no está.
 */
export const loginErrorMsg = (error) => {
  const m = error?.message || ''
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Sin conexión · comprueba el wifi'
  if (esFalloDeRed(m)) return 'No se puede contactar con el servidor. ¿Está bien la URL de Supabase?'
  if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos'
  if (/email not confirmed/i.test(m)) return 'Esa cuenta aún no ha confirmado el correo'
  if (/too many requests|rate limit/i.test(m)) return 'Demasiados intentos · espera un momento'
  return m || 'No se ha podido entrar'
}

// ---------- recurrentes ----------
/**
 * Registra los recurrentes que tocan este mes y aún no están apuntados.
 * Qué toca lo decide `recurrentesPendientes`; aquí solo está la parte de red.
 *
 * El índice único de la base de datos impide que se dupliquen si la app se
 * abre a la vez en dos dispositivos; ese choque (23505) se ignora aposta.
 */
export async function ensureRecurring(userId, recurring, transactions) {
  const pendientes = recurrentesPendientes(recurring, transactions)
  if (!pendientes.length) return false

  // Uno a uno: si un recurrente ya lo registró otro dispositivo, el resto
  // se inserta igualmente en vez de caerse el lote entero.
  let alguno = false
  for (const fila of pendientes) {
    const { error } = await supabase.from('transactions').insert({ ...fila, user_id: userId })
    if (!error) alguno = true
    else if (error.code !== '23505') console.error('recurrentes:', error)
  }
  return alguno
}
