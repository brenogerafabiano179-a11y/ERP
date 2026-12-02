'use client'
import { useState } from 'react'
import { entrarAdmin } from '../acoes'

export function FormEntrarAdmin() {
  const [erro, setErro] = useState('')
  const [pend, setPend] = useState(false)
  return (
    <form className="grid gap-3" onSubmit={async (e) => {
      e.preventDefault(); setPend(true); setErro('')
      const f = new FormData(e.currentTarget)
      const r = await entrarAdmin({ email: f.get('email'), senha: f.get('senha') }).catch(() => null)
      if (r && !r.ok) setErro(r.erro)
      setPend(false)
    }}>
      <label className="grid gap-1 text-[12.5px] text-white/70">E-mail<input name="email" type="email" required autoComplete="username" className="h-10 rounded-md border border-white/15 bg-black/20 px-3 text-[14px] text-white outline-none focus:border-emerald-400" /></label>
      <label className="grid gap-1 text-[12.5px] text-white/70">Senha<input name="senha" type="password" required autoComplete="current-password" className="h-10 rounded-md border border-white/15 bg-black/20 px-3 text-[14px] text-white outline-none focus:border-emerald-400" /></label>
      {erro && <p role="alert" className="text-[13px] text-rose-300">{erro}</p>}
      <button disabled={pend} className="mt-1 h-10 rounded-md bg-emerald-600 text-[14px] font-medium text-white hover:bg-emerald-500 disabled:opacity-60">{pend ? 'Entrando…' : 'Entrar'}</button>
    </form>
  )
}
