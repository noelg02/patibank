import { useEffect, useState, useCallback } from 'react'
import { supabase, faltaConfig, ensureRecurring, errorMsg } from './lib/supabase'
import { monthKey, desdeISO } from './lib/fechas'
import Login from './components/Login'
import Home from './components/Home'
import Stats from './components/Stats'
import Settings from './components/Settings'
import AddSheet from './components/AddSheet'

export default function App() {
  const [session, setSession] = useState(undefined) // undefined = cargando
  const [data, setData] = useState(null) // { categories, transactions, recurring, profile }
  const [tab, setTab] = useState('home')
  const [mes, setMes] = useState(monthKey())
  const [sheet, setSheet] = useState(null) // null | 'nuevo' | movimiento a editar
  const [toast, setToast] = useState(null) // { msg, tone }
  const [errorCarga, setErrorCarga] = useState(null)

  // ---- sesión ----
  useEffect(() => {
    if (faltaConfig) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const uid = session?.user?.id ?? null

  // Al cambiar de cuenta hay que soltar los datos de la anterior: si no, la
  // app los pinta un instante antes de que llegue la recarga.
  useEffect(() => {
    setData(null)
    setSheet(null)
    setTab('home')
    setMes(monthKey())
    setErrorCarga(null)
  }, [uid])

  // ---- datos del usuario ----
  const refresh = useCallback(async () => {
    if (!uid) return

    // Esperar a la sesión antes de consultar. Si no, justo después de entrar
    // las consultas salen sin el token, PostgREST las toma por anónimas y
    // devuelve 401: la app se quedaba vacía hasta recargar.
    const { data: { session: activa } } = await supabase.auth.getSession()
    if (!activa) return

    const [cats, txs, recs, prof] = await Promise.all([
      supabase.from('categories').select('*').eq('archived', false).order('position'),
      supabase.from('transactions').select('*').gte('date', desdeISO()).order('date', { ascending: false }),
      supabase.from('recurring').select('*').order('created_at'),
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
    ])
    // Un fallo de carga no es "no tienes nada": si se confunden, la app te
    // enseña una cuenta vacía que no es la tuya.
    const fallo = cats.error || txs.error || recs.error || prof.error
    if (fallo) {
      setErrorCarga(fallo)
      // Si ya había datos en pantalla se conservan, pero avisando: fallar
      // en silencio es lo que hace que un problema parezca una app vacía.
      setToast({ msg: errorMsg(fallo, 'No se han podido cargar tus datos'), tone: 'error' })
      setTimeout(() => setToast(null), 3200)
      return
    }
    setErrorCarga(null)

    const d = {
      categories: cats.data ?? [],
      transactions: txs.data ?? [],
      recurring: recs.data ?? [],
      profile: prof.data ?? null,
    }
    setData(d)

    // registra nómina y demás recurrentes si toca
    const changed = await ensureRecurring(uid, d.recurring, d.transactions)
    if (changed) {
      const again = await supabase.from('transactions').select('*')
        .gte('date', desdeISO()).order('date', { ascending: false })
      setData((prev) => ({ ...prev, transactions: again.data ?? [] }))
    }
  }, [uid])

  useEffect(() => { refresh() }, [refresh])

  const showToast = (msg, tone = 'ok') => {
    setToast({ msg, tone })
    setTimeout(() => setToast(null), tone === 'error' ? 3200 : 1800)
  }

  // ---- estados previos a la app ----
  if (faltaConfig) return <FaltanClaves />
  if (session === undefined) return <div className="spin" />
  if (!session) return <Login />
  if (!data) {
    return errorCarga
      ? <ErrorDeCarga error={errorCarga} onReintentar={refresh} />
      : <div className="spin" />
  }

  return (
    <div className="app">
      <div className="page">
        <header className="marca">
          <img src="/icon-192.png" alt="" width="28" height="28" />
          <span>Patibank</span>
        </header>

        {tab === 'home' && (
          <Home data={data} mes={mes} setMes={setMes} onEdit={(tx) => setSheet(tx)}
            onIrAAjustes={() => setTab('settings')} />
        )}
        {tab === 'stats' && <Stats data={data} />}
        {tab === 'settings' && (
          <Settings session={session} data={data} refresh={refresh} showToast={showToast} />
        )}
      </div>

      {tab === 'home' && (
        <button className="fab" onClick={() => setSheet('nuevo')} aria-label="Añadir movimiento">+</button>
      )}

      <nav className="tabbar">
        {[
          ['home', 'Inicio', '🏦'],
          ['stats', 'Estadísticas', '📊'],
          ['settings', 'Ajustes', '⚙️'],
        ].map(([id, label, ico]) => (
          <button key={id} className={`tab ${tab === id ? '' : 'off'}`} onClick={() => setTab(id)}>
            <span className="ico">{ico}</span>
            {label}
          </button>
        ))}
      </nav>

      {sheet && (
        <AddSheet
          userId={session.user.id}
          categories={data.categories}
          tx={sheet === 'nuevo' ? null : sheet}
          mes={mes}
          onClose={() => setSheet(null)}
          onSaved={(msg) => { refresh(); showToast(msg) }}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}
      {toast && <div className={`toast ${toast.tone}`}>{toast.msg}</div>}
    </div>
  )
}

function ErrorDeCarga({ error, onReintentar }) {
  return (
    <div className="center-page">
      <div className="logo">Patibank <span className="mono">€</span></div>
      <div className="card" style={{ padding: 16 }}>
        <div className="eyebrow" style={{ marginBottom: 10 }}>No se han podido cargar tus datos</div>
        <p style={{ fontSize: 13.5, color: 'var(--sub)', lineHeight: 1.6 }}>
          {errorMsg(error, 'Algo ha fallado al hablar con el servidor.')}
        </p>
        <button className="btn-primary" onClick={onReintentar}>Reintentar</button>
      </div>
      <button className="btn-ghost" onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
    </div>
  )
}

function FaltanClaves() {
  return (
    <div className="center-page">
      <div className="logo">Patibank <span className="mono">€</span></div>
      <div className="card" style={{ padding: 16 }}>
        <div className="eyebrow" style={{ marginBottom: 10 }}>Falta configurar Supabase</div>
        <p style={{ fontSize: 13.5, color: 'var(--sub)', lineHeight: 1.6 }}>
          No encuentro las claves. Copia <span className="mono">.env.example</span> a{' '}
          <span className="mono">.env</span>, pega la URL y la anon key de tu proyecto
          (Supabase → Project Settings → API) y reinicia el servidor.
        </p>
        <div className="dashes" />
        <p style={{ fontSize: 12, color: 'var(--sub)', lineHeight: 1.6 }}>
          Si esto sale en Vercel, añade <span className="mono">VITE_SUPABASE_URL</span> y{' '}
          <span className="mono">VITE_SUPABASE_ANON_KEY</span> en Settings → Environment
          Variables y vuelve a desplegar.
        </p>
      </div>
    </div>
  )
}
