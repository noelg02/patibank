import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** Sin claves no se puede crear el cliente: App muestra una pantalla de ayuda. */
export const faltaConfig = !url || !anonKey

export const supabase = faltaConfig ? null : createClient(url, anonKey)

// ---------- fechas y formato ----------
export const eur = (n) =>
  Number(n).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €'

export const monthKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

export const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

export const hoyISO = () => monthKey() + '-' + String(new Date().getDate()).padStart(2, '0')

/** '2026-08' + 1 → '2026-09' (cruza el fin de año solo) */
export const shiftMonth = (mk, n) => {
  const [y, m] = mk.split('-').map(Number)
  return monthKey(new Date(y, m - 1 + n, 1))
}

/** '2026-08' → "Ago '26" */
export const mesLabel = (mk) => {
  const [y, m] = mk.split('-').map(Number)
  return `${MESES[m - 1]} '${String(y).slice(2)}`
}

/** Cuántos meses tiene la app cargados hacia atrás. */
export const MESES_CARGADOS = 12

/** Primer día del mes más antiguo que cargamos, en ISO. */
export const desdeISO = () => shiftMonth(monthKey(), -MESES_CARGADOS) + '-01'

export const statusColor = (pct) =>
  pct > 100 ? 'var(--red)' : pct >= 75 ? 'var(--amber)' : 'var(--green)'

// ---------- errores ----------
const esFalloDeRed = (m) => /failed to fetch|networkerror|load failed|fetch failed/i.test(m)

/** Mensaje corto y en cristiano para enseñar en un toast. */
export const errorMsg = (error, fallback = 'No se ha podido guardar') => {
  if (!error) return fallback
  if (!navigator.onLine) return 'Sin conexión · inténtalo luego'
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
  if (!navigator.onLine) return 'Sin conexión · comprueba el wifi'
  if (esFalloDeRed(m)) return 'No se puede contactar con el servidor. ¿Está bien la URL de Supabase?'
  if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos'
  if (/email not confirmed/i.test(m)) return 'Esa cuenta aún no ha confirmado el correo'
  if (/too many requests|rate limit/i.test(m)) return 'Demasiados intentos · espera un momento'
  return m || 'No se ha podido entrar'
}

// ---------- recurrentes ----------
/**
 * Asegura que los movimientos recurrentes del mes actual estén registrados.
 * Se llama al cargar la app: por cada recurrente activo cuyo día ya haya
 * pasado y que no tenga movimiento este mes, lo inserta.
 *
 * El índice único de la base de datos impide que se dupliquen si la app se
 * abre a la vez en dos dispositivos; ese choque (23505) se ignora aposta.
 */
export async function ensureRecurring(userId, recurring, transactions) {
  const now = new Date()
  const mk = monthKey(now)
  const inserts = []

  for (const r of recurring.filter((r) => r.active)) {
    const yaExiste = transactions.some(
      (t) => t.recurring_id === r.id && t.date.startsWith(mk)
    )
    if (!yaExiste && now.getDate() >= r.day_of_month) {
      inserts.push({
        user_id: userId,
        type: r.type,
        amount: r.amount,
        category_id: r.type === 'expense' ? r.category_id : null,
        date: `${mk}-${String(r.day_of_month).padStart(2, '0')}`,
        note: r.name,
        recurring_id: r.id,
      })
    }
  }

  if (!inserts.length) return false

  // Uno a uno: si un recurrente ya lo registró otro dispositivo, el resto
  // se inserta igualmente en vez de caerse el lote entero.
  let alguno = false
  for (const row of inserts) {
    const { error } = await supabase.from('transactions').insert(row)
    if (!error) alguno = true
    else if (error.code !== '23505') console.error('recurrentes:', error)
  }
  return alguno
}
