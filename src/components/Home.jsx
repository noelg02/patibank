import { useState } from 'react'
import {
  eur, monthKey, statusColor, MESES, shiftMonth, MESES_CARGADOS,
} from '../lib/supabase'

const VISIBLES = 6

export default function Home({ data, mes, setMes, onEdit }) {
  const { categories, transactions } = data
  const [todos, setTodos] = useState(false)

  const mesActual = monthKey()
  const masAntiguo = shiftMonth(mesActual, -MESES_CARGADOS)
  const hayAnterior = mes > masAntiguo
  const haySiguiente = mes < mesActual

  const irA = (n) => { setMes(shiftMonth(mes, n)); setTodos(false) }

  const [anio, numMes] = mes.split('-').map(Number)
  const txsMes = transactions.filter((t) => t.date.startsWith(mes))
  const ingresos = txsMes.filter((t) => t.type === 'income')
    .reduce((s, t) => s + Number(t.amount), 0)
  const gastado = txsMes.filter((t) => t.type === 'expense')
    .reduce((s, t) => s + Number(t.amount), 0)

  const presupuesto = categories.reduce((s, c) => s + Number(c.budget), 0)
  const previsto = ingresos - presupuesto

  const gastoPorCat = Object.fromEntries(categories.map((c) => [
    c.id,
    txsMes.filter((t) => t.type === 'expense' && t.category_id === c.id)
      .reduce((s, t) => s + Number(t.amount), 0),
  ]))

  const sobrecoste = categories.reduce(
    (s, c) => s + Math.max(0, gastoPorCat[c.id] - Number(c.budget)), 0)
  const catsPasadas = categories.filter((c) => gastoPorCat[c.id] > Number(c.budget))
  const estimado = previsto - sobrecoste

  // En un mes ya cerrado el ahorro no es una estimación: es lo que quedó.
  const cerrado = mes < mesActual
  const real = ingresos - gastado

  // El número grande: rojo si acabas en negativo, ámbar si te has pasado en
  // alguna categoría pero aún sales a flote, verde si todo va bien.
  const cifra = cerrado ? real : estimado
  const colorCifra = cifra < 0
    ? 'var(--red)'
    : (!cerrado && sobrecoste > 0) ? 'var(--amber)' : 'var(--green)'

  const fmtDia = (iso) => {
    const d = new Date(iso + 'T00:00:00')
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
    const diff = Math.round((hoy - d) / 86400000)
    if (diff === 0) return 'Hoy'
    if (diff === 1) return 'Ayer'
    return `${d.getDate()} ${MESES[d.getMonth()].toLowerCase()}`
  }
  const catDe = (t) => categories.find((c) => c.id === t.category_id)

  const lista = todos ? txsMes : txsMes.slice(0, VISIBLES)

  return (
    <>
      {/* ---- selector de mes ---- */}
      <div className="month-nav">
        <button onClick={() => irA(-1)} disabled={!hayAnterior} aria-label="Mes anterior">‹</button>
        <span className="stamp">
          <span className="t1">{MESES[numMes - 1]}</span>
          <span className="t2">'{String(anio).slice(2)}</span>
        </span>
        <button onClick={() => irA(1)} disabled={!haySiguiente} aria-label="Mes siguiente">›</button>
      </div>

      {/* ---- cuentas del mes ---- */}
      <div className="card" style={{ padding: '15px 17px' }}>
        <div className="eyebrow" style={{ marginBottom: 10 }}>
          {cerrado ? 'Cuentas cerradas' : 'Cuentas del mes'}
        </div>
        <div className="ledger-row"><span>Ingresos</span><span>{eur(ingresos)}</span></div>
        <div className="ledger-row">
          <span>Gastado</span><span>{gastado > 0 && '−'}{eur(gastado)}</span>
        </div>
        {!cerrado && (
          <>
            <div className="ledger-row">
              <span>Presupuesto total</span><span>{presupuesto > 0 && '−'}{eur(presupuesto)}</span>
            </div>
            <div className="ledger-row" style={{ color: 'var(--ink)', fontWeight: 600 }}>
              <span>Ahorro previsto</span><span>{eur(previsto)}</span>
            </div>
          </>
        )}
        <div className="dashes" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 12.5, color: 'var(--sub)' }}>
            {cerrado ? 'Ahorro real' : 'Ahorro estimado'}
          </span>
          <span className="mono" style={{ fontSize: 29, fontWeight: 700, color: colorCifra }}>
            {eur(cifra)}
          </span>
        </div>
        {!cerrado && sobrecoste > 0 && (
          <div className="mono" style={{ textAlign: 'right', fontSize: 11, color: 'var(--red)', marginTop: 2 }}>
            −{eur(sobrecoste)} por {catsPasadas.map((c) => c.name).join(', ')} ▲
          </div>
        )}
      </div>

      {/* ---- presupuestos ---- */}
      <div className="section-title">
        <span className="eyebrow">Presupuestos</span>
        <span className="mono" style={{ fontSize: 11.5, color: 'var(--sub)' }}>
          {eur(gastado)} / {eur(presupuesto)}
        </span>
      </div>
      <div className="card" style={{ padding: '2px 15px' }}>
        {categories.map((c, i) => {
          const spent = gastoPorCat[c.id]
          const pct = c.budget > 0 ? (spent / c.budget) * 100 : spent > 0 ? 101 : 0
          return (
            <div key={c.id} style={{
              padding: '10px 0',
              borderBottom: i < categories.length - 1 ? '1px solid var(--line)' : 'none',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                <span>{c.emoji}&nbsp; {c.name}</span>
                <span className="mono" style={{ fontSize: 12, color: pct > 100 ? 'var(--red)' : 'var(--sub)' }}>
                  {eur(spent).replace(' €', '')} / {eur(c.budget)}{pct > 100 && ' ▲'}
                </span>
              </div>
              <div className="bar-track">
                <div className="tick" style={{ left: '25%' }} />
                <div className="tick" style={{ left: '50%' }} />
                <div className="tick" style={{ left: '75%' }} />
                <div className="bar-fill" style={{
                  width: `${Math.min(pct, 100)}%`,
                  background: statusColor(pct),
                }} />
              </div>
            </div>
          )
        })}
        {categories.length === 0 && (
          <p style={{ fontSize: 13, color: 'var(--sub)', padding: '14px 0' }}>
            Crea tus categorías en Ajustes para empezar.
          </p>
        )}
      </div>

      {/* ---- movimientos ---- */}
      <div className="section-title">
        <span className="eyebrow">Movimientos</span>
        {txsMes.length > 0 && (
          <span className="mono" style={{ fontSize: 11.5, color: 'var(--sub)' }}>
            {txsMes.length}
          </span>
        )}
      </div>
      <div className="card" style={{ padding: '2px 15px' }}>
        {lista.map((t, i) => (
          <button key={t.id} className="tx-row" onClick={() => onEdit(t)}
            style={{ borderBottom: i < lista.length - 1 ? '1px dashed var(--line)' : 'none' }}>
            <span>
              {t.type === 'income' ? '💼' : catDe(t)?.emoji ?? '✨'}&nbsp;
              {t.note || catDe(t)?.name || 'Ingreso'}
              <span style={{ color: 'var(--sub)', fontSize: 10.5 }}>
                {' '}· {fmtDia(t.date)}{t.recurring_id && ' · 🔁'}
              </span>
            </span>
            <span className="mono" style={{
              fontWeight: 600,
              color: t.type === 'income' ? 'var(--green)' : 'var(--ink)',
            }}>
              {t.type === 'income' ? '+' : '−'}{eur(t.amount)}
            </span>
          </button>
        ))}

        {txsMes.length === 0 && (
          <p style={{ fontSize: 13, color: 'var(--sub)', padding: '14px 0' }}>
            {cerrado ? 'Ningún movimiento este mes.' : 'Nada apuntado todavía. Dale al + ✍️'}
          </p>
        )}

        {txsMes.length > VISIBLES && (
          <button className="btn-ghost" onClick={() => setTodos(!todos)}>
            {todos ? 'Ver menos' : `Ver los ${txsMes.length - VISIBLES} restantes`}
          </button>
        )}
      </div>
      {txsMes.length > 0 && (
        <p style={{ fontSize: 10.5, color: 'var(--sub)', margin: '6px 2px 0' }}>
          Toca un movimiento para editarlo o borrarlo
        </p>
      )}
    </>
  )
}
