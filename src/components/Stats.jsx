import { eur, MESES, monthKey, shiftMonth, mesLabel } from '../lib/supabase'

const BAR = 60 // píxeles de la barra más alta (en valor absoluto)

export default function Stats({ data }) {
  const { transactions, categories } = data
  const now = new Date()
  const year = now.getFullYear()
  const mesActual = now.getMonth() // 0-index
  const mkActual = monthKey(now)

  // ---- ahorro de cada mes del año (hasta el mes actual) ----
  const meses = []
  for (let m = 0; m <= mesActual; m++) {
    const mk = `${year}-${String(m + 1).padStart(2, '0')}`
    const txs = transactions.filter((t) => t.date.startsWith(mk))
    const ing = txs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0)
    const gas = txs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0)
    meses.push({ m, nombre: MESES[m], ingresos: ing, gastos: gas, ahorro: ing - gas, hayDatos: txs.length > 0 })
  }

  const conDatos = meses.filter((x) => x.hayDatos)
  if (conDatos.length === 0) {
    return (
      <div className="card" style={{ padding: 24, textAlign: 'center' }}>
        <p style={{ fontSize: 14, color: 'var(--sub)', lineHeight: 1.6 }}>
          Aún no hay movimientos este año.<br />
          Registra tus primeros gastos e ingresos y aquí verás<br />
          tu ahorro mes a mes y el acumulado. ✍️
        </p>
      </div>
    )
  }

  const ahorros = meses.map((x) => x.ahorro)
  const acumulado = ahorros.reduce((a, s) => (a.push((a.at(-1) ?? 0) + s), a), [])

  // Cada zona (arriba y abajo del cero) mide justo lo que necesita, así
  // ninguna barra se sale de su caja.
  const maxAbs = Math.max(...ahorros.map(Math.abs), 1)
  const altoArriba = (Math.max(...ahorros, 0) / maxAbs) * BAR
  const altoAbajo = (Math.max(-Math.min(...ahorros), 0) / maxAbs) * BAR

  const cerrados = conDatos.filter((x) => x.m < mesActual)
  const mejor = cerrados.length ? cerrados.reduce((a, b) => (b.ahorro > a.ahorro ? b : a)) : null
  const peor = cerrados.length ? cerrados.reduce((a, b) => (b.ahorro < a.ahorro ? b : a)) : null
  const media = Math.round(acumulado.at(-1) / meses.length)

  // ---- SVG del acumulado ----
  const W = 300, H = 90
  const maxC = Math.max(...acumulado, 1)
  const minC = Math.min(...acumulado, 0)
  const range = maxC - minC || 1
  const px = (i) => 10 + (i * (W - 20)) / Math.max(acumulado.length - 1, 1)
  const py = (v) => H - 8 - ((v - minC) / range) * (H - 18)
  const poly = acumulado.map((v, i) => `${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ')

  // ---- gasto por categoría en los últimos 6 meses ----
  const ventana = []
  for (let i = 5; i >= 0; i--) ventana.push(shiftMonth(mkActual, -i))
  const ventanaConDatos = ventana.filter((mk) => transactions.some((t) => t.date.startsWith(mk)))

  const porCategoria = categories.map((c) => {
    const valores = ventana.map((mk) =>
      transactions
        .filter((t) => t.type === 'expense' && t.category_id === c.id && t.date.startsWith(mk))
        .reduce((s, t) => s + Number(t.amount), 0)
    )
    const actual = valores.at(-1)
    const previos = ventana
      .map((mk, i) => ({ mk, v: valores[i] }))
      .filter((x) => x.mk !== mkActual && ventanaConDatos.includes(x.mk))
      .map((x) => x.v)
    const mediaPrev = previos.length ? previos.reduce((a, b) => a + b, 0) / previos.length : null
    return { c, valores, actual, mediaPrev, total: valores.reduce((a, b) => a + b, 0) }
  }).filter((x) => x.total > 0)

  return (
    <>
      {/* ---- ahorro por mes ---- */}
      <div className="card" style={{ padding: '14px 15px' }}>
        <div className="eyebrow" style={{ marginBottom: 2 }}>Ahorro por mes · {year}</div>
        <div style={{ fontSize: 10.5, color: 'var(--sub)' }}>
          ✓ mejor mes · ▲ peor mes · ámbar = en curso
        </div>
        <div style={{ display: 'flex', marginTop: 10 }}>
          {meses.map((x) => {
            const h = Math.max((Math.abs(x.ahorro) / maxAbs) * BAR, x.hayDatos ? 3 : 0)
            const enCurso = x.m === mesActual
            const col = x.ahorro < 0 ? 'var(--red)' : enCurso ? 'var(--amber)' : 'var(--green)'
            return (
              <div key={x.m} style={{ flex: 1, textAlign: 'center' }}>
                <div style={{
                  height: altoArriba + 14,
                  display: 'flex', flexDirection: 'column', justifyContent: 'flex-end',
                }}>
                  {x.hayDatos && (
                    <div className="mono" style={{ fontSize: 8.5, color: col, marginBottom: 2 }}>
                      {Math.round(x.ahorro)}
                      {mejor && x.m === mejor.m && ' ✓'}
                      {peor && x.m === peor.m && peor.m !== mejor?.m && ' ▲'}
                    </div>
                  )}
                  {x.ahorro >= 0 && x.hayDatos && (
                    <div style={{ height: h, background: col, borderRadius: '2px 2px 0 0', margin: '0 4px' }} />
                  )}
                </div>
                <div style={{ borderTop: '1.5px solid var(--ink)', margin: '0 2px' }} />
                <div style={{ height: altoAbajo }}>
                  {x.ahorro < 0 && (
                    <div style={{ height: h, background: col, borderRadius: '0 0 2px 2px', margin: '0 4px' }} />
                  )}
                </div>
                <div style={{ fontSize: 9.5, color: 'var(--sub)' }}>{x.nombre}</div>
              </div>
            )
          })}
        </div>
      </div>

      {/* ---- acumulado ---- */}
      <div className="card" style={{ padding: '14px 15px', marginTop: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span className="eyebrow">Ahorro acumulado</span>
          <span className="mono" style={{
            fontSize: 19, fontWeight: 700,
            color: acumulado.at(-1) >= 0 ? 'var(--green)' : 'var(--red)',
          }}>
            {eur(acumulado.at(-1))}
          </span>
        </div>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ marginTop: 8, display: 'block' }}>
          <line x1="4" x2={W - 4} y1={H * 0.33} y2={H * 0.33} stroke="var(--line)" strokeDasharray="3 4" />
          <line x1="4" x2={W - 4} y1={H * 0.66} y2={H * 0.66} stroke="var(--line)" strokeDasharray="3 4" />
          {minC < 0 && (
            <line x1="4" x2={W - 4} y1={py(0)} y2={py(0)} stroke="var(--ink)" strokeWidth="1" />
          )}
          <polyline points={poly} fill="none" stroke="var(--green)" strokeWidth="2" />
          {acumulado.map((v, i) => (
            <circle key={i} cx={px(i)} cy={py(v)} r="2.6"
              fill={i === acumulado.length - 1 ? 'var(--amber)' : 'var(--green)'} />
          ))}
        </svg>
        <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--sub)' }}>
          <span>{meses[0].nombre}</span><span>{meses.at(-1).nombre}</span>
        </div>
      </div>

      {/* ---- por categoría ---- */}
      {porCategoria.length > 0 && (
        <div className="card" style={{ padding: '14px 15px', marginTop: 10 }}>
          <div className="eyebrow" style={{ marginBottom: 2 }}>Por categoría · 6 meses</div>
          <div style={{ fontSize: 10.5, color: 'var(--sub)', marginBottom: 10 }}>
            Última barra = {mesLabel(mkActual)} · comparado con tu media
          </div>
          {porCategoria.map(({ c, valores, actual, mediaPrev }, i) => {
            const maxCat = Math.max(...valores, 1)
            const delta = mediaPrev > 0 ? ((actual - mediaPrev) / mediaPrev) * 100 : null
            return (
              <div key={c.id} style={{
                padding: '9px 0',
                borderBottom: i < porCategoria.length - 1 ? '1px solid var(--line)' : 'none',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                  <div>
                    <div style={{ fontSize: 12.5 }}>{c.emoji}&nbsp; {c.name}</div>
                    <div className="mono" style={{ fontSize: 10, color: 'var(--sub)', marginTop: 2 }}>
                      {mediaPrev === null
                        ? 'sin histórico'
                        : `media ${eur(Math.round(mediaPrev))}`}
                      {delta !== null && Math.abs(delta) >= 1 && (
                        <span style={{ color: delta > 0 ? 'var(--red)' : 'var(--green)' }}>
                          {' '}· {delta > 0 ? '+' : ''}{Math.round(delta)}%
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 28 }}>
                    {valores.map((v, j) => (
                      <div key={j} title={`${mesLabel(ventana[j])}: ${eur(v)}`} style={{
                        width: 8,
                        height: Math.max((v / maxCat) * 28, v > 0 ? 2 : 1),
                        background: j === valores.length - 1 ? 'var(--amber)' : 'var(--line)',
                        borderRadius: '2px 2px 0 0',
                      }} />
                    ))}
                    <span className="mono" style={{ fontSize: 12, fontWeight: 600, marginLeft: 6 }}>
                      {eur(actual)}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ---- resumen tipo libro ---- */}
      <div className="card" style={{ padding: '12px 15px', marginTop: 10 }}>
        <div className="ledger-row" style={{ fontSize: 12 }}>
          <span>Media de ahorro / mes</span>
          <span style={{ color: 'var(--ink)' }}>{eur(media)}</span>
        </div>
        {mejor && (
          <div className="ledger-row" style={{ fontSize: 12 }}>
            <span>Mejor mes · {mejor.nombre}</span>
            <span style={{ color: 'var(--green)' }}>+{eur(mejor.ahorro)}</span>
          </div>
        )}
        {peor && peor.m !== mejor?.m && (
          <div className="ledger-row" style={{ fontSize: 12 }}>
            <span>Peor mes · {peor.nombre}</span>
            <span style={{ color: peor.ahorro < 0 ? 'var(--red)' : 'var(--amber)' }}>
              {peor.ahorro >= 0 ? '+' : ''}{eur(peor.ahorro)}
            </span>
          </div>
        )}
        <div className="dashes" style={{ margin: '8px 0' }} />
        <div className="ledger-row" style={{ fontSize: 13, color: 'var(--ink)', fontWeight: 600 }}>
          <span>Ahorrado en {year}</span>
          <span>{eur(acumulado.at(-1))}</span>
        </div>
      </div>
    </>
  )
}
