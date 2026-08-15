import { useState } from 'react'
import { supabase, loginErrorMsg } from '../lib/supabase'

export default function Login() {
  const [mode, setMode] = useState('login') // 'login' | 'signup'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [signupOk, setSignupOk] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setError(loginErrorMsg(error))
    } else {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { name } },
      })
      if (error) setError(loginErrorMsg(error))
      else setSignupOk(true)
    }
    setBusy(false)
  }

  if (signupOk) {
    return (
      <div className="center-page">
        <div className="logo">Patibank <span className="mono">✓</span></div>
        <p style={{ fontSize: 14, color: 'var(--sub)', lineHeight: 1.5 }}>
          Revisa tu correo: te hemos enviado un enlace para confirmar la cuenta.
          Al confirmarla podrás entrar.
        </p>
        <button className="btn-ghost" onClick={() => { setSignupOk(false); setMode('login') }}>
          Volver a entrar
        </button>
      </div>
    )
  }

  return (
    <div className="center-page">
      <div>
        <img src="/icon-192.png" alt="" width="72" height="72"
          style={{ borderRadius: 16, display: 'block', marginBottom: 12 }} />
        <div className="logo">Patibank <span className="mono">€</span></div>
        <p style={{ fontSize: 13, color: 'var(--sub)', marginTop: 4 }}>
          Presupuestos, gastos y ahorro del hogar
        </p>
      </div>

      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {mode === 'signup' && (
          <input className="input" placeholder="Tu nombre" value={name}
            onChange={(e) => setName(e.target.value)} required />
        )}
        <input className="input" type="email" placeholder="Correo" value={email}
          onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        <input className="input" type="password" placeholder="Contraseña" value={password}
          onChange={(e) => setPassword(e.target.value)} required minLength={6}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />

        {error && <div style={{ fontSize: 12.5, color: 'var(--red)' }}>{error}</div>}

        <button className="btn-primary" disabled={busy}>
          {mode === 'login' ? 'Entrar' : 'Crear cuenta'}
        </button>
      </form>

      <button className="btn-ghost" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
        {mode === 'login' ? '¿Primera vez? Crea una cuenta' : 'Ya tengo cuenta'}
      </button>
    </div>
  )
}
