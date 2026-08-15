/** Cómo se enseñan los números. */

export const eur = (n) =>
  Number(n).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €'

/** Color de una barra de presupuesto según el porcentaje consumido. */
export const statusColor = (pct) =>
  pct > 100 ? 'var(--red)' : pct >= 75 ? 'var(--amber)' : 'var(--green)'
