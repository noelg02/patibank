/**
 * La aritmética del cuaderno.
 *
 * Funciones puras: no tocan React ni Supabase. Todo lo que decide cuánto has
 * gastado, cuánto vas a ahorrar y si vas bien o mal vive aquí, para poder
 * probarlo sin arrancar un navegador.
 */
import { MESES, monthKey, shiftMonth } from './fechas'

const suma = (txs) => txs.reduce((s, t) => s + Number(t.amount), 0)
const delMes = (transactions, mes) => transactions.filter((t) => t.date.startsWith(mes))

/**
 * Porcentaje consumido de un presupuesto.
 * Sin presupuesto (0) cualquier gasto se considera pasado: devuelve 101.
 */
export const pctPresupuesto = (gastado, presupuesto) =>
  presupuesto > 0 ? (gastado / presupuesto) * 100 : gastado > 0 ? 101 : 0

/**
 * Las cuentas de un mes.
 *
 * - previsto  = ingresos − presupuestos (lo que ahorrarías cumpliéndolos)
 * - estimado  = previsto − sobrecoste (lo que te has pasado en cada categoría)
 * - real      = ingresos − gastado (lo que de verdad quedó)
 *
 * En un mes ya cerrado la cifra que manda es la real; en el mes en curso, la
 * estimada. El color no mira solo el sobrecoste: si acabas en negativo es
 * rojo aunque no te hayas pasado de ningún presupuesto.
 */
export function cuentasDelMes({ categories, transactions, mes, mesActual = monthKey() }) {
  const txsMes = delMes(transactions, mes)
  const ingresos = suma(txsMes.filter((t) => t.type === 'income'))
  const gastado = suma(txsMes.filter((t) => t.type === 'expense'))

  const presupuesto = categories.reduce((s, c) => s + Number(c.budget), 0)
  const previsto = ingresos - presupuesto

  const gastoPorCat = Object.fromEntries(categories.map((c) => [
    c.id,
    suma(txsMes.filter((t) => t.type === 'expense' && t.category_id === c.id)),
  ]))

  const sobrecoste = categories.reduce(
    (s, c) => s + Math.max(0, gastoPorCat[c.id] - Number(c.budget)), 0)
  const catsPasadas = categories.filter((c) => gastoPorCat[c.id] > Number(c.budget))

  const estimado = previsto - sobrecoste
  const real = ingresos - gastado
  const cerrado = mes < mesActual
  const cifra = cerrado ? real : estimado

  const colorCifra = cifra < 0
    ? 'var(--red)'
    : (!cerrado && sobrecoste > 0) ? 'var(--amber)' : 'var(--green)'

  // Sin ingresos apuntados, la previsión no significa nada: sería el
  // presupuesto entero en negativo, que es cierto pero no ayuda a nadie.
  // Quien lo consume enseña un aviso en vez de la cifra.
  const sinIngresos = !cerrado && ingresos === 0

  return {
    txsMes, ingresos, gastado, presupuesto, previsto, gastoPorCat,
    sobrecoste, catsPasadas, estimado, real, cerrado, cifra, colorCifra,
    sinIngresos,
  }
}

/**
 * Ahorro mes a mes de un año, hasta `hastaMes` incluido (0 = enero).
 * `media` reparte lo acumulado entre todos los meses transcurridos, incluido
 * el que está a medias.
 */
export function resumenAnual({ transactions, year, hastaMes }) {
  const meses = []
  for (let m = 0; m <= hastaMes; m++) {
    const mk = `${year}-${String(m + 1).padStart(2, '0')}`
    const txs = delMes(transactions, mk)
    const ingresos = suma(txs.filter((t) => t.type === 'income'))
    const gastos = suma(txs.filter((t) => t.type === 'expense'))
    meses.push({
      m, mk, nombre: MESES[m], ingresos, gastos,
      ahorro: ingresos - gastos,
      hayDatos: txs.length > 0,
    })
  }

  const conDatos = meses.filter((x) => x.hayDatos)
  const ahorros = meses.map((x) => x.ahorro)
  const acumulado = ahorros.reduce((a, s) => (a.push((a.at(-1) ?? 0) + s), a), [])

  // Mejor y peor solo entre meses cerrados: el que está a medias no compite.
  const cerrados = conDatos.filter((x) => x.m < hastaMes)
  const mejor = cerrados.length ? cerrados.reduce((a, b) => (b.ahorro > a.ahorro ? b : a)) : null
  const peor = cerrados.length ? cerrados.reduce((a, b) => (b.ahorro < a.ahorro ? b : a)) : null

  return {
    meses,
    conDatos,
    ahorros,
    acumulado,
    total: acumulado.at(-1) ?? 0,
    media: meses.length ? Math.round((acumulado.at(-1) ?? 0) / meses.length) : 0,
    mejor,
    peor,
    maxAbs: Math.max(...ahorros.map(Math.abs), 1),
    maxPositivo: Math.max(...ahorros, 0),
    maxNegativo: Math.max(-Math.min(...ahorros, 0), 0),
  }
}

/**
 * Gasto de cada categoría en los últimos `meses` meses.
 *
 * La media de comparación ignora los meses en los que no apuntaste nada:
 * si empezaste a usar la app en mayo, enero no debe hundirte la media.
 * Solo devuelve categorías con algún gasto en la ventana.
 */
export function gastoPorCategoria({ categories, transactions, mkActual, meses = 6 }) {
  const ventana = []
  for (let i = meses - 1; i >= 0; i--) ventana.push(shiftMonth(mkActual, -i))

  const conDatos = ventana.filter((mk) => transactions.some((t) => t.date.startsWith(mk)))

  const filas = categories.map((c) => {
    const valores = ventana.map((mk) =>
      suma(delMes(transactions, mk).filter(
        (t) => t.type === 'expense' && t.category_id === c.id)))

    const actual = valores.at(-1)
    const previos = valores.filter((_, i) =>
      ventana[i] !== mkActual && conDatos.includes(ventana[i]))
    const mediaPrev = previos.length
      ? previos.reduce((a, b) => a + b, 0) / previos.length
      : null

    return {
      categoria: c,
      valores,
      actual,
      mediaPrev,
      delta: mediaPrev > 0 ? ((actual - mediaPrev) / mediaPrev) * 100 : null,
      total: valores.reduce((a, b) => a + b, 0),
    }
  }).filter((f) => f.total > 0)

  return { ventana, filas }
}

/**
 * Qué recurrentes tocan y aún no están apuntados este mes.
 * Devuelve las filas listas para insertar (sin `user_id`, que lo pone quien llama).
 */
export function recurrentesPendientes(recurring, transactions, hoy = new Date()) {
  const mk = monthKey(hoy)

  return recurring
    .filter((r) => r.active)
    .filter((r) => {
      const yaEstá = transactions.some(
        (t) => t.recurring_id === r.id && t.date.startsWith(mk))
      return !yaEstá && hoy.getDate() >= r.day_of_month
    })
    .map((r) => ({
      type: r.type,
      amount: r.amount,
      category_id: r.type === 'expense' ? r.category_id : null,
      date: `${mk}-${String(r.day_of_month).padStart(2, '0')}`,
      note: r.name,
      recurring_id: r.id,
    }))
}
