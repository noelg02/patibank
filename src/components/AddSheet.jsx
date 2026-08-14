import { useState } from 'react'
import { supabase, MESES, monthKey, hoyISO, errorMsg } from '../lib/supabase'

/** Último día del mes que se está viendo, o hoy si es el mes en curso. */
const fechaPorDefecto = (mes) => {
  if (mes === monthKey()) return hoyISO()
  const [y, m] = mes.split('-').map(Number)
  return `${mes}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
}

/** 12.5 → "12,5" · 12.00 → "12" */
const aTexto = (n) => String(Number(n)).replace('.', ',')

export default function AddSheet({ userId, categories, tx, mes, onClose, onSaved, onError }) {
  const editando = Boolean(tx)
  const [type, setType] = useState(tx?.type ?? 'expense')
  const [amount, setAmount] = useState(tx ? aTexto(tx.amount) : '')
  const [catId, setCatId] = useState(tx?.category_id ?? null)
  const [date, setDate] = useState(tx?.date ?? fechaPorDefecto(mes))
  const [note, setNote] = useState(tx?.note ?? '')
  const [busy, setBusy] = useState(false)

  const press = (k) => {
    if (k === '⌫') return setAmount((a) => a.slice(0, -1))
    if (k === ',') return setAmount((a) => (a.includes(',') || !a ? a : a + ','))
    setAmount((a) => {
      if (a.includes(',') && a.split(',')[1].length >= 2) return a
      return a.length < 8 ? a + k : a
    })
  }

  const parsed = parseFloat(amount.replace(',', '.'))
  const ready = parsed > 0 && (type === 'income' || catId)

  const save = async () => {
    setBusy(true)
    const fila = {
      type,
      amount: parsed,
      category_id: type === 'expense' ? catId : null,
      date,
      note: note.trim() || null,
    }
    const { error } = editando
      ? await supabase.from('transactions').update(fila).eq('id', tx.id)
      : await supabase.from('transactions').insert({ ...fila, user_id: userId })
    setBusy(false)
    if (error) return onError(errorMsg(error))
    onSaved(editando ? 'Movimiento actualizado ✓' : 'Movimiento guardado ✓')
    onClose()
  }

  const borrar = async () => {
    if (!confirm('¿Borrar este movimiento? No se puede deshacer.')) return
    setBusy(true)
    const { error } = await supabase.from('transactions').delete().eq('id', tx.id)
    setBusy(false)
    if (error) return onError(errorMsg(error, 'No se ha podido borrar'))
    onSaved('Movimiento borrado ✓')
    onClose()
  }

  const fecha = new Date(date + 'T00:00:00')
  const esHoy = date === hoyISO()

  return (
    <div className="dim" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="handle" />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {editando ? (
            <span className="eyebrow">Editar movimiento</span>
          ) : (
            <div className="seg" style={{ width: 170 }}>
              <button className={type === 'expense' ? 'on' : ''} onClick={() => setType('expense')}>Gasto</button>
              <button className={type === 'income' ? 'on' : ''} onClick={() => setType('income')}>Ingreso</button>
            </div>
          )}
          <label className="mono" style={{ fontSize: 11, color: 'var(--sub)', position: 'relative' }}>
            {esHoy ? 'Hoy' : `${fecha.getDate()} ${MESES[fecha.getMonth()].toLowerCase()}`} ✎
            <input type="date" value={date} max={hoyISO()} onChange={(e) => setDate(e.target.value)}
              style={{ position: 'absolute', inset: 0, opacity: 0 }} />
          </label>
        </div>

        <div className="mono" style={{
          textAlign: 'center', fontSize: 38, fontWeight: 700, marginTop: 8, minHeight: 48,
          color: amount ? 'var(--ink)' : 'var(--sub)',
        }}>
          {type === 'income' && amount ? '+' : ''}{amount || '0'} €
        </div>

        {type === 'expense' && (
          <div className="catgrid">
            {categories.map((c) => (
              <button key={c.id} className={`catchip ${catId === c.id ? 'sel' : ''}`}
                onClick={() => setCatId(c.id)}>
                <span className="em">{c.emoji}</span>
                {c.name}
              </button>
            ))}
          </div>
        )}

        <input className="input dashed" placeholder="Nota (opcional)" value={note}
          onChange={(e) => setNote(e.target.value)} style={{ marginTop: 10 }} />

        <div className="keys">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'].map((k) => (
            <button key={k} className="key" onClick={() => press(k)}>{k}</button>
          ))}
        </div>

        <button className="btn-primary" disabled={!ready || busy} onClick={save}>
          {editando ? 'Guardar cambios' : `Guardar ${type === 'expense' ? 'gasto' : 'ingreso'}`}
        </button>

        {editando && (
          <button className="btn-ghost" disabled={busy} onClick={borrar}
            style={{ color: 'var(--red)' }}>
            Borrar movimiento
          </button>
        )}
      </div>
    </div>
  )
}
