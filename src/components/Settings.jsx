import { useEffect, useState } from 'react'
import { supabase, errorMsg } from '../lib/supabase'
import { eur } from '../lib/formato'

const RECURRENTE_NUEVO = { type: 'expense', name: '', amount: '', day: '1', category_id: null }

export default function Settings({ session, data, refresh, showToast }) {
  const { categories, recurring, profile } = data
  const userId = session.user.id

  const [nombre, setNombre] = useState(profile?.name ?? '')
  useEffect(() => { setNombre(profile?.name ?? '') }, [profile?.name])
  const [newCat, setNewCat] = useState(null)
  const [newRec, setNewRec] = useState(null)
  const [editing, setEditing] = useState(null) // id de categoría en edición
  const [budgetDraft, setBudgetDraft] = useState('')

  /** Ejecuta, avisa si falla y recarga si va bien. */
  const run = async (promesa, ok, fallback) => {
    const { error } = await promesa
    if (error) return showToast(errorMsg(error, fallback), 'error')
    await refresh()
    if (ok) showToast(ok)
    return true
  }

  // ---- perfil ----
  const saveNombre = async () => {
    const limpio = nombre.trim()
    if (!limpio || limpio === profile?.name) return
    await run(
      supabase.from('profiles').update({ name: limpio }).eq('id', userId),
      'Nombre actualizado ✓', 'No se ha podido cambiar el nombre',
    )
  }

  // ---- categorías ----
  const saveBudget = async (cat) => {
    setEditing(null)
    const value = parseFloat(budgetDraft.replace(',', '.'))
    if (isNaN(value) || value < 0 || value === Number(cat.budget)) return
    await run(
      supabase.from('categories').update({ budget: value }).eq('id', cat.id),
      null, 'No se ha podido cambiar el presupuesto',
    )
  }

  const addCategory = async () => {
    const budget = parseFloat((newCat.budget || '0').replace(',', '.')) || 0
    const ok = await run(
      supabase.from('categories').insert({
        user_id: userId,
        name: newCat.name.trim(),
        emoji: newCat.emoji.trim() || '📁',
        budget,
        position: categories.length + 1,
      }),
      'Categoría creada ✓', 'No se ha podido crear la categoría',
    )
    if (ok) setNewCat(null)
  }

  const archiveCategory = async (cat) => {
    if (!confirm(`¿Archivar "${cat.name}"? Sus gastos se conservan.`)) return
    await run(
      supabase.from('categories').update({ archived: true }).eq('id', cat.id),
      'Categoría archivada ✓', 'No se ha podido archivar',
    )
  }

  // ---- recurrentes ----
  const addRecurring = async () => {
    const amount = parseFloat(newRec.amount.replace(',', '.'))
    if (!(amount > 0)) return
    const esGasto = newRec.type === 'expense'
    const ok = await run(
      supabase.from('recurring').insert({
        user_id: userId,
        type: newRec.type,
        name: newRec.name.trim() || (esGasto ? 'Gasto fijo' : 'Nómina'),
        emoji: esGasto ? '🔁' : '💼',
        amount,
        day_of_month: Math.min(Math.max(parseInt(newRec.day) || 1, 1), 28),
        category_id: esGasto ? newRec.category_id : null,
      }),
      'Recurrente creado ✓', 'No se ha podido crear el recurrente',
    )
    if (ok) setNewRec(null)
  }

  const toggleRecurring = (r) => run(
    supabase.from('recurring').update({ active: !r.active }).eq('id', r.id),
    null, 'No se ha podido pausar',
  )

  const deleteRecurring = async (r) => {
    if (!confirm(`¿Borrar "${r.name}"? Los movimientos ya registrados se conservan.`)) return
    await run(
      supabase.from('recurring').delete().eq('id', r.id),
      'Recurrente borrado ✓', 'No se ha podido borrar',
    )
  }

  const nombreCat = (id) => categories.find((c) => c.id === id)?.name

  return (
    <>
      {/* ---- tu cuenta ---- */}
      <div className="eyebrow" style={{ margin: '4px 2px 8px' }}>Tu cuenta</div>
      <div className="card" style={{ padding: '12px 15px' }}>
        <input className="input" value={nombre} placeholder="Tu nombre"
          onChange={(e) => setNombre(e.target.value)}
          onBlur={saveNombre}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        <p className="mono" style={{ fontSize: 11, color: 'var(--sub)', marginTop: 8 }}>
          {session.user.email}
        </p>
      </div>

      {/* ---- categorías ---- */}
      <div className="eyebrow" style={{ margin: '18px 2px 8px' }}>Categorías y presupuestos</div>
      <div className="card" style={{ padding: '2px 15px' }}>
        {categories.map((c) => (
          <div key={c.id} style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            fontSize: 13, padding: '9px 0',
            borderBottom: '1px solid var(--line)',
          }}>
            <span onDoubleClick={() => archiveCategory(c)}>{c.emoji}&nbsp; {c.name}</span>
            {editing === c.id ? (
              <input autoFocus className="input mono" value={budgetDraft} inputMode="decimal"
                onChange={(e) => setBudgetDraft(e.target.value)}
                onBlur={() => saveBudget(c)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                style={{ width: 96, padding: '4px 8px', textAlign: 'right' }} />
            ) : (
              <button className="mono" onClick={() => { setEditing(c.id); setBudgetDraft(String(c.budget)) }}
                style={{ background: 'none', border: 'none', color: 'var(--sub)', fontSize: 12.5 }}>
                {eur(c.budget)} <span style={{ opacity: 0.5 }}>✎</span>
              </button>
            )}
          </div>
        ))}

        {newCat ? (
          <div style={{ padding: '10px 0', display: 'flex', gap: 6 }}>
            <input className="input" placeholder="Emoji" value={newCat.emoji}
              onChange={(e) => setNewCat({ ...newCat, emoji: e.target.value })} style={{ width: 56, padding: '8px' }} />
            <input className="input" placeholder="Nombre" value={newCat.name} autoFocus
              onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} style={{ flex: 1, padding: '8px 10px' }} />
            <input className="input mono" placeholder="€/mes" value={newCat.budget} inputMode="decimal"
              onChange={(e) => setNewCat({ ...newCat, budget: e.target.value })} style={{ width: 74, padding: '8px' }} />
            <button className="btn-primary" onClick={addCategory} disabled={!newCat.name.trim()}
              style={{ width: 52, marginTop: 0, padding: '8px 0', fontSize: 13 }}>✓</button>
          </div>
        ) : (
          <button className="btn-ghost" onClick={() => setNewCat({ name: '', emoji: '', budget: '' })}>
            + Nueva categoría
          </button>
        )}
      </div>
      <p style={{ fontSize: 10.5, color: 'var(--sub)', margin: '6px 2px 0' }}>
        Toca el presupuesto para editarlo · doble toque en el nombre para archivar
      </p>

      {/* ---- recurrentes ---- */}
      <div className="eyebrow" style={{ margin: '18px 2px 8px' }}>Movimientos recurrentes</div>
      <div className="card" style={{ padding: '2px 15px' }}>
        {recurring.map((r) => (
          <div key={r.id} style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            fontSize: 13, padding: '9px 0', borderBottom: '1px solid var(--line)',
            opacity: r.active ? 1 : 0.45,
          }}>
            <span onClick={() => toggleRecurring(r)} onDoubleClick={() => deleteRecurring(r)}
              style={{ flex: 1 }}>
              {r.emoji}&nbsp; {r.name}
              <span style={{ color: 'var(--sub)', fontSize: 10.5 }}>
                {' '}· día {r.day_of_month}
                {r.category_id && ` · ${nombreCat(r.category_id) ?? 'sin categoría'}`}
                {!r.active && ' · pausado'}
              </span>
            </span>
            <span className="mono" style={{
              fontSize: 12.5,
              color: r.type === 'income' ? 'var(--green)' : 'var(--sub)',
            }}>
              {r.type === 'income' ? '+' : '−'}{eur(r.amount)}
            </span>
          </div>
        ))}

        {newRec ? (
          <div style={{ padding: '10px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="seg">
              <button className={newRec.type === 'expense' ? 'on' : ''}
                onClick={() => setNewRec({ ...newRec, type: 'expense' })}>Gasto</button>
              <button className={newRec.type === 'income' ? 'on' : ''}
                onClick={() => setNewRec({ ...newRec, type: 'income', category_id: null })}>Ingreso</button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="input" autoFocus
                placeholder={newRec.type === 'expense' ? 'Alquiler' : 'Nómina'} value={newRec.name}
                onChange={(e) => setNewRec({ ...newRec, name: e.target.value })} style={{ flex: 1, padding: '8px 10px' }} />
              <input className="input mono" placeholder="€" value={newRec.amount} inputMode="decimal"
                onChange={(e) => setNewRec({ ...newRec, amount: e.target.value })} style={{ width: 76, padding: '8px' }} />
              <input className="input mono" placeholder="Día" value={newRec.day} inputMode="numeric"
                onChange={(e) => setNewRec({ ...newRec, day: e.target.value })} style={{ width: 52, padding: '8px' }} />
            </div>
            {newRec.type === 'expense' && (
              <select className="input" value={newRec.category_id ?? ''}
                onChange={(e) => setNewRec({ ...newRec, category_id: e.target.value || null })}
                style={{ padding: '10px' }}>
                <option value="">Sin categoría</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
                ))}
              </select>
            )}
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn-ghost" onClick={() => setNewRec(null)}>Cancelar</button>
              <button className="btn-primary" onClick={addRecurring} disabled={!newRec.amount}
                style={{ marginTop: 0, padding: '10px 0', fontSize: 14 }}>Crear</button>
            </div>
          </div>
        ) : (
          <button className="btn-ghost" onClick={() => setNewRec(RECURRENTE_NUEVO)}>
            + Nuevo recurrente
          </button>
        )}
      </div>
      <p style={{ fontSize: 10.5, color: 'var(--sub)', margin: '6px 2px 0' }}>
        Se registran solos cada mes en su día · toca uno para pausarlo · doble toque para borrarlo
      </p>

      <button className="btn-ghost" style={{ marginTop: 22, color: 'var(--red)' }}
        onClick={() => supabase.auth.signOut()}>
        Cerrar sesión
      </button>
    </>
  )
}
