'use client'
import { useState, useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import Image from 'next/image'
import InstallButton from './InstallButton'
import { TENANT_KEY, resolverTenant, modoCliente, verComoCliente, type Modulos } from '@/lib/useAuth'

const icoBurger = '<svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

const icoDash   = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><rect x="1" y="1" width="6" height="6" rx="1.5" fill="currentColor" opacity=".8"/><rect x="9" y="1" width="6" height="6" rx="1.5" fill="currentColor" opacity=".8"/><rect x="1" y="9" width="6" height="6" rx="1.5" fill="currentColor" opacity=".8"/><rect x="9" y="9" width="6" height="6" rx="1.5" fill="currentColor" opacity=".8"/></svg>'
const icoAssets = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 2L14 5.5V10.5L8 14L2 10.5V5.5L8 2Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="8" cy="8" r="2" fill="currentColor" opacity=".6"/></svg>'
const icoAnal   = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2 12L5 8L8 10L11 5L14 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const icoAlert  = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 2L14 13H2L8 2Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 6v3M8 11v.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
const icoInterv = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2 8h3l2-4 2 8 2-4h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const icoOS     = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M5 6h6M5 9h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
const icoImport = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 2v8M5 7l3 3 3-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 12h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
const icoAdmin  = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="5" r="2.5" stroke="currentColor" stroke-width="1.5"/><path d="M3 13c0-2.8 2.2-5 5-5s5 2.2 5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
const icoLogout = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M5 2H2.5A1.5 1.5 0 001 3.5v7A1.5 1.5 0 002.5 12H5M9 10l3-3-3-3M12 7H5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const icoGear   = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="6" cy="6" r="2.3" stroke="currentColor" stroke-width="1.4"/><circle cx="11" cy="10.5" r="1.6" stroke="currentColor" stroke-width="1.4"/><path d="M6 3.4V2M6 10V8.6M2 6H3.4M8.6 6H10M4.1 3.9L3.1 2.9M4.1 3.9L4.9 4.7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>'
const icoPlano  = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2 13V3M2 13h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><rect x="4.5" y="8" width="2.4" height="3" rx=".6" fill="currentColor" opacity=".7"/><rect x="8.2" y="5.5" width="2.4" height="5.5" rx=".6" fill="currentColor" opacity=".7"/><rect x="11.9" y="9.5" width="2.4" height="1.5" rx=".6" fill="currentColor" opacity=".7"/></svg>'

const NAV = [
  { href:'/dashboard', label:'Dashboard',          ico:icoDash },
  { href:'/assets',    label:'Transformadores',    ico:icoAssets },
  { href:'/analyses',  label:'Analises',           ico:icoAnal },
  { href:'/gearboxes', label:'Redutores',          ico:icoGear, mod:'redutores' },
  { href:'/alerts',    label:'Alertas',            ico:icoAlert },
  { href:'/orders',    label:'Pendencias',         ico:icoOS },
  { href:'/interventions', label:'Intervencoes',  ico:icoInterv },
  { href:'/plano',     label:'Plano de manutencao', ico:icoPlano },
]

const NAV2 = [
  { href:'/import', label:'Importar Laudos (Transformador)', ico:icoImport },
  { href:'/lube-import', label:'Importar Laudos (Redutor)', ico:icoImport, mod:'redutores' },
]

export default function Sidebar({
  email, company, isAdmin, alertCount
}: {
  email?: string; company?: string; isAdmin?: boolean; alertCount?: number
}) {
  const router = useRouter()
  const path   = usePathname()
  const initials = email ? email.slice(0,2).toUpperCase() : 'OS'
  const [open, setOpen] = useState(false)
  const [impersonating, setImpersonating] = useState<string|null>(null)
  const [tenants, setTenants] = useState<{id:string; company_name:string|null}[]>([])
  const [modulos, setModulos] = useState<Modulos>({})
  const [tenantAtual, setTenantAtual] = useState<string>('')
  // A conta e admin de verdade? O isAdmin que chega por prop ja vem
  // desligado no modo espelho, entao a barra precisa da verdade separada
  // para saber que tem de oferecer a saida.
  const [contaAdmin, setContaAdmin] = useState(false)
  const [espelho, setEspelho] = useState(false)

  useEffect(() => { setEspelho(modoCliente()) }, [])

  useEffect(() => {
    setImpersonating(sessionStorage.getItem('impersonating'))
  }, [])

  // Para o admin o RLS devolve varios tenants. Sem escolha explicita o app
  // caia num cliente arbitrario, por isso o seletor abaixo. O mesmo
  // resolvedor diz quais modulos o cliente enxerga.
  useEffect(() => {
    resolverTenant(supabase).then(({ tenant, todos, contaAdmin }) => {
      setTenants(todos)
      setContaAdmin(contaAdmin)
      setModulos(tenant ? tenant.modulos : {})
      const guardado = localStorage.getItem(TENANT_KEY)
      const valido = guardado && todos.some(t => t.id === guardado)
      setTenantAtual(valido ? guardado! : '')
    })
  }, [])

  const visivel = (item: { mod?: string }) =>
    !item.mod || (modulos as any)[item.mod] !== false

  function trocarTenant(id: string) {
    if (id) localStorage.setItem(TENANT_KEY, id)
    else localStorage.removeItem(TENANT_KEY)
    window.location.reload()
  }

  async function logout() {
    sessionStorage.removeItem('impersonating')
    await supabase.auth.signOut()
    router.push('/login')
  }
  function go(href: string) { setOpen(false); router.push(href) }

  return (
    <>
    <div className="mobile-topbar">
      <button className="mt-burger" onClick={()=>setOpen(true)} aria-label="Abrir menu" dangerouslySetInnerHTML={{__html: icoBurger}} />
      <Image src="/logo.png" alt="OilSense" width={28} height={28} style={{borderRadius:'7px',objectFit:'cover'}} />
      <span className="mt-title">OilSense</span>
    </div>
    <div className={'sidebar-overlay' + (open ? ' open' : '')} onClick={()=>setOpen(false)} />
    <aside className={'sidebar' + (open ? ' open' : '')}>
      <div className="sidebar-logo">
        <div className="logo-img">
          <Image src="/logo.png" alt="OilSense" width={38} height={38} style={{objectFit:'cover'}} />
        </div>
        <div className="logo-text-wrap">
          <span className="logo-text">OilSense</span>
          {company && <span className="logo-sub">{company}</span>}
        </div>
      </div>

      {/* Quem ve mais de um cliente e, por definicao, quem pode trocar de
          cliente: o RLS ja devolve uma linha so para o cliente comum. Nao
          condicionar a isAdmin — era isso que escondia o seletor assim que o
          admin abria um cliente, deixando-o sem caminho de volta. */}
      {tenants.length > 1 && (
        <div style={{margin:'0 12px 12px'}}>
          <label style={{display:'block', fontSize:'10px', textTransform:'uppercase', letterSpacing:'.05em', color:'var(--text-dim)', marginBottom:'5px'}}>
            Cliente
          </label>
          <select
            className="input select"
            style={{width:'100%', fontSize:'12px', padding:'6px 8px'}}
            value={tenantAtual}
            onChange={e => trocarTenant(e.target.value)}
          >
            <option value="">Minha conta</option>
            {tenants.map(t => (
              <option key={t.id} value={t.id}>{t.company_name || t.id}</option>
            ))}
          </select>
        </div>
      )}

      {/* Espelho: ver a propria plataforma como o cliente vai ver. */}
      {espelho && (
        <div style={{margin:'0 12px 12px', padding:'9px 11px', background:'rgba(217,119,6,.12)', border:'1px solid rgba(217,119,6,.3)', borderRadius:'8px', fontSize:'11px', color:'#b45309', lineHeight:1.45}}>
          <strong>Voce esta vendo como o cliente.</strong><br/>
          Custos escondidos e registro devolvido so leitura.{' '}
          <button onClick={() => verComoCliente(false)} style={{background:'none',border:'none',color:'#b45309',textDecoration:'underline',cursor:'pointer',fontSize:'11px',padding:0,fontWeight:700}}>
            voltar ao admin
          </button>
        </div>
      )}

      {contaAdmin && !espelho && tenantAtual && (
        <div style={{margin:'0 12px 12px', display:'flex', flexDirection:'column', gap:'6px'}}>
          <button
            className="btn btn-secondary btn-sm"
            style={{width:'100%', fontSize:'11px'}}
            onClick={() => verComoCliente(true)}
          >
            Ver como o cliente
          </button>
          <button
            className="btn btn-secondary btn-sm"
            style={{width:'100%', fontSize:'11px'}}
            onClick={() => { setOpen(false); router.push('/apresentacao') }}
          >
            Modo apresentacao
          </button>
        </div>
      )}

      {impersonating && (
        <div style={{margin:'0 12px 12px', padding:'8px 10px', background:'rgba(217,119,6,.12)', border:'1px solid rgba(217,119,6,.3)', borderRadius:'8px', fontSize:'11px', color:'#d97706', lineHeight:1.4}}>
          <strong>Visualizando como cliente</strong><br/>
          {impersonating} —{' '}
          <button onClick={logout} style={{background:'none',border:'none',color:'#d97706',textDecoration:'underline',cursor:'pointer',fontSize:'11px',padding:0,fontWeight:700}}>sair e voltar ao admin</button>
        </div>
      )}

      <nav className="sidebar-nav">
        {NAV.filter(visivel).map(item => {
          const active = path === item.href || path.startsWith(item.href + '/')
          return (
            <button key={item.href} className={'nav-item' + (active ? ' active' : '')} onClick={()=>go(item.href)}>
              <span className="nav-icon" dangerouslySetInnerHTML={{__html: item.ico}} />
              {item.label}
              {item.href === '/alerts' && (alertCount||0) > 0 && (
                <span className="nav-badge">{alertCount}</span>
              )}
            </button>
          )
        })}

        <div className="nav-section-label">Ferramentas</div>
        {NAV2.filter(visivel).map(item => {
          const active = path === item.href
          return (
            <button key={item.href} className={'nav-item' + (active ? ' active' : '')} onClick={()=>go(item.href)}>
              <span className="nav-icon" dangerouslySetInnerHTML={{__html: item.ico}} />
              {item.label}
            </button>
          )
        })}

        {isAdmin && (
          <>
            <div className="nav-section-label">Admin</div>
            <button
              className={'nav-item' + (path === '/admin' ? ' active' : '')}
              onClick={()=>go('/admin')}
              style={{color: path === '/admin' ? '#f87171' : 'rgba(248,113,113,.4)'}}
            >
              <span className="nav-icon" dangerouslySetInnerHTML={{__html: icoAdmin}} />
              Master Admin
            </button>
          </>
        )}
      </nav>

      <div className="sidebar-footer">
        <div className="user-block" onClick={logout} title="Sair">
          <div className="user-avatar">{initials}</div>
          <div className="user-info">
            <div className="user-name">{email?.split('@')[0] || 'Usuario'}</div>
            <div className="user-email">{email}</div>
          </div>
          <span dangerouslySetInnerHTML={{__html: icoLogout}} style={{flexShrink:0, opacity:.35}} />
        </div>
        <InstallButton />
        <a href="mailto:comercial@oilssense.com?subject=Suporte%20OilSense" style={{display:'flex',alignItems:'center',justifyContent:'center',gap:'6px',fontSize:'11.5px',fontWeight:600,color:'var(--text-muted)',textDecoration:'none',marginTop:'10px',padding:'7px',borderRadius:'8px',border:'1px solid var(--border)'}}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.3"/><path d="M8 5.2v3.1M8 10.8h.01" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>
          Precisa de ajuda? Fale conosco
        </a>
        <div style={{display:'flex', gap:'10px', justifyContent:'center', marginTop:'10px', fontSize:'11px'}}>
          <a href="/termos" target="_blank" rel="noopener" style={{color:'var(--text-dim)', textDecoration:'none'}}>Termos</a>
          <span style={{color:'var(--text-dim)'}}>·</span>
          <a href="/privacidade" target="_blank" rel="noopener" style={{color:'var(--text-dim)', textDecoration:'none'}}>Privacidade</a>
        </div>
      </div>
    </aside>
    </>
  )
}
