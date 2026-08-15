/**
 * Fechas del cuaderno.
 *
 * Toda la app habla de meses con una "clave de mes": 'YYYY-MM'. Es una cadena
 * ordenable (mes1 < mes2 funciona) y comparable con el prefijo de una fecha
 * ISO, que es justo lo que devuelve Supabase en la columna `date`.
 */

export const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

/** Cuántos meses carga la app hacia atrás. */
export const MESES_CARGADOS = 12

export const monthKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

export const hoyISO = (d = new Date()) =>
  `${monthKey(d)}-${String(d.getDate()).padStart(2, '0')}`

/** '2026-12' + 1 → '2027-01'. El Date se encarga de los cambios de año. */
export const shiftMonth = (mk, n) => {
  const [y, m] = mk.split('-').map(Number)
  return monthKey(new Date(y, m - 1 + n, 1))
}

/** '2026-08' → "Ago '26" */
export const mesLabel = (mk) => {
  const [y, m] = mk.split('-').map(Number)
  return `${MESES[m - 1]} '${String(y).slice(2)}`
}

/** Último día del mes de esa clave: '2026-02' → 28 */
export const ultimoDia = (mk) => {
  const [y, m] = mk.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

/** Primer día del mes más antiguo que carga la app, en ISO. */
export const desdeISO = (hoy = new Date()) =>
  shiftMonth(monthKey(hoy), -MESES_CARGADOS) + '-01'
