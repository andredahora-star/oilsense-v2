'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'
import { dataCurta } from '@/lib/interventions'

// ---------------------------------------------------------------------
// Pendencias de manutencao
//
// Esta tela era "Ordens de Servico" e virou redundante: em campo, toda
// demanda vira exatamente uma intervencao, e a intervencao ja carrega
// maquina, estado, dono, checklist e documentos. Um para um nao acrescenta
// informacao, so acrescenta um passo.
//
// O que nao tinha casa era o resto: comprar material com lead time, obter
// aprovacao escrita do cliente, mandar amostra ao laboratorio, emitir nota.
// Nada disso e visita de maquina, e tudo isso some quando fica so na cabeca
// de alguem. Por isso a tela guarda dono e prazo — sem os dois ela nao
// serve para cobrar ninguem.
// ---------------------------------------------------------------------

const RESPONSAVEIS = ['OilSense', 'H-END', 'Cliente', 'Laboratorio', 'Fornecedor']

const COR_PRIORIDADE: Record<string, string> = { alta: '#ef4444', media: '#fbbf24', baixa: '#6b7f72' }
const COR_STATUS: Record<string, string> = { aberta: '#10b981', em_andamento: '#3b82f6', concluida: '#6b7f72' }
const ROTULO_STATUS: Record<string, string> = { aberta: 'Aberta', em_andamento: 'Em andamento', concluida: 'Concluida' }

const hoje = () => new Date().toISOString().slice(0, 10)

export default function Pendencias() {
  const { user, subId, company, loading, isAdmin, alertCount, supabase } = useAuth()
  const [items, setItems] = useState<any[]>([])
  const [transformers, setTransformers] = useState<any[]>([])
  const [gearboxes, setGearboxes] = useState<any[]>([])
  const [filtroStatus, setFiltroStatus] = useState<string | null>(null)
  const [filtroDono, setFiltroDono] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [form, setForm] = useState({
    titulo: '', responsavel: 'OilSense', prazo: '', prioridade: 'media',
    asset_type: 'transformer', transformer_id: '', gearbox_id: '', observacao: '',
  })
  const router = useRouter()

  async function load() {
    if (!subId) return
    // Pendencia interna e assunto nosso — compra de material, nota fiscal,
    // tramite com parceiro. O cliente nao recebe nem a linha.
    let q = supabase.from('service_orders')
      .select('*, transformers(id,identificacao,numero_serie), gearboxes(id,identificacao,numero_serie)')
      .eq('subscription_id', subId)
    if (!isAdmin) q = q.eq('interno', false)
    const [{ data: os }, { data: tr }, { data: gb }] = await Promise.all([
      q.order('created_at', { ascending: false }),
      supabase.from('transformers').select('id,identificacao,numero_serie').eq('subscription_id', subId),
      supabase.from('gearboxes').select('id,identificacao,numero_serie').eq('subscription_id', subId),
    ])
    setItems(os || []); setTransformers(tr || []); setGearboxes(gb || [])
  }

  useEffect(() => { load() }, [subId, isAdmin])

  async function alternarInterno(o: any) {
    await supabase.from('service_orders').update({ interno: !o.interno }).eq('id', o.id)
    await load()
  }

  async function mudarStatus(id: string, status: string) {
    await supabase.from('service_orders').update({ status }).eq('id', id)
    await load()
  }

  async function criar() {
    if (!form.titulo.trim()) return
    setSalvando(true)
    await supabase.from('service_orders').insert({
      subscription_id: subId,
      transformer_id: form.asset_type === 'transformer' ? (form.transformer_id || null) : null,
      gearbox_id: form.asset_type === 'gearbox' ? (form.gearbox_id || null) : null,
      titulo: form.titulo.trim(),
      responsavel: form.responsavel || null,
      prazo: form.prazo || null,
      observacao: form.observacao.trim() || null,
      prioridade: form.prioridade,
      status: 'aberta',
    })
    setSalvando(false); setShowModal(false)
    setForm({ titulo: '', responsavel: 'OilSense', prazo: '', prioridade: 'media',
              asset_type: 'transformer', transformer_id: '', gearbox_id: '', observacao: '' })
    await load()
  }

  if (loading) {
    return <div className="loading-screen"><div className="spinner"/><span className="loading-text">Carregando...</span></div>
  }

  const atrasada = (o: any) => o.status !== 'concluida' && o.prazo && o.prazo < hoje()

  const visiveis = items
    .filter(o => filtroStatus === null
      || (filtroStatus === 'atrasada' ? atrasada(o) : o.status === filtroStatus))
    .filter(o => !filtroDono || o.responsavel === filtroDono)
    .slice()
    // Aberta antes de concluida; dentro disso, atrasada primeiro e depois por
    // prazo. Pendencia sem prazo cai no fim: ela nao cobra ninguem.
    .sort((a, b) => {
      const fim = (o: any) => (o.status === 'concluida' ? 1 : 0)
      if (fim(a) !== fim(b)) return fim(a) - fim(b)
      if (atrasada(a) !== atrasada(b)) return atrasada(a) ? -1 : 1
      if (!a.prazo && !b.prazo) return 0
      if (!a.prazo) return 1
      if (!b.prazo) return -1
      return a.prazo < b.prazo ? -1 : 1
    })

  const contadores = [
    { l: 'Total',        k: null as string | null, v: items.length, c: 'var(--text)' },
    { l: 'Atrasadas',    k: 'atrasada',     v: items.filter(atrasada).length, c: '#ef4444' },
    { l: 'Abertas',      k: 'aberta',       v: items.filter(o => o.status === 'aberta').length, c: '#10b981' },
    { l: 'Em andamento', k: 'em_andamento', v: items.filter(o => o.status === 'em_andamento').length, c: '#3b82f6' },
    { l: 'Concluidas',   k: 'concluida',    v: items.filter(o => o.status === 'concluida').length, c: '#6b7f72' },
  ]

  const donos = Array.from(new Set(items.map(o => o.responsavel).filter(Boolean)))

  return (
    <div className="app-layout">
      <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertCount} />
      <main className="main-content">
        <header className="page-header">
          <div>
            <h1 className="page-title">Pendencias de manutencao</h1>
            <p className="page-subtitle">
              O que precisa acontecer fora da visita de campo. Visita de maquina nasce em Intervencoes.
            </p>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>+ Nova pendencia</button>
        </header>

        <div className="page-body">
          <div className="stat-grid" style={{marginBottom:'20px'}}>
            {contadores.map(s => {
              const ativo = filtroStatus === s.k
              return (
                <div key={s.l} className="stat-card"
                     onClick={() => setFiltroStatus(ativo ? null : s.k)}
                     title={s.k ? 'Mostrar so ' + s.l.toLowerCase() : 'Mostrar todas'}
                     style={{padding:'14px 18px', cursor:'pointer',
                             borderColor: ativo ? s.c : undefined,
                             boxShadow: ativo ? 'inset 0 0 0 1px ' + s.c : undefined}}>
                  <div className="stat-value" style={{fontSize:'24px', color:s.c}}>{s.v}</div>
                  <div className="stat-label">{s.l}</div>
                </div>
              )
            })}
          </div>

          {donos.length > 0 && (
            <div style={{display:'flex', gap:'8px', marginBottom:'16px', flexWrap:'wrap', alignItems:'center'}}>
              <span style={{fontSize:'12px', color:'var(--text-muted)'}}>Responsavel:</span>
              <select className="input select" style={{flex:'0 0 200px'}} value={filtroDono} onChange={e => setFiltroDono(e.target.value)}>
                <option value="">Todos</option>
                {donos.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          )}

          {visiveis.length === 0 ? (
            <div className="empty-state">
              <div className="empty-title">{items.length === 0 ? 'Nenhuma pendencia' : 'Nenhum resultado'}</div>
              <div className="empty-text">
                {items.length === 0
                  ? 'Material a comprar, aprovacao a obter, amostra a enviar, documento a emitir.'
                  : 'Ajuste o filtro acima.'}
              </div>
            </div>
          ) : visiveis.map(o => {
            const eRedutor = !!o.gearbox_id
            const ativo = eRedutor
              ? (o.gearboxes?.identificacao || o.gearboxes?.numero_serie)
              : (o.transformers?.identificacao || o.transformers?.numero_serie)
            const ativoId = eRedutor ? o.gearboxes?.id : o.transformers?.id
            return (
              <div key={o.id} className="row-item" style={{cursor:'default', alignItems:'flex-start'}}>
                <div style={{flex:1, minWidth:0}}>
                  <div style={{display:'flex', alignItems:'center', gap:'8px', marginBottom:'4px', flexWrap:'wrap'}}>
                    <span style={{fontSize:'14px', fontWeight:600,
                                  textDecoration: o.status === 'concluida' ? 'line-through' : undefined,
                                  color: o.status === 'concluida' ? 'var(--text-muted)' : undefined}}>
                      {o.titulo || 'Sem titulo'}
                    </span>
                    {atrasada(o) && (
                      <span style={{fontSize:'10px', fontWeight:700, padding:'2px 7px', borderRadius:'4px',
                                    background:'rgba(239,68,68,.12)', color:'#ef4444', letterSpacing:'.04em'}}>
                        ATRASADA
                      </span>
                    )}
                  </div>
                  <div style={{fontSize:'12px', color:'var(--text-muted)', display:'flex', gap:'10px', flexWrap:'wrap'}}>
                    {o.responsavel && <span><b style={{color:'var(--text)'}}>{o.responsavel}</b></span>}
                    <span>{o.prazo ? 'prazo ' + dataCurta(o.prazo) : 'sem prazo'}</span>
                    {ativo && (
                      <span
                        onClick={() => ativoId && !eRedutor && router.push('/assets/' + ativoId)}
                        style={{cursor: ativoId && !eRedutor ? 'pointer' : 'default',
                                color: ativoId && !eRedutor ? 'var(--accent)' : undefined}}>
                        {ativo}
                      </span>
                    )}
                    <span>aberta em {dataCurta(o.created_at)}</span>
                  </div>
                  {o.observacao && (
                    <div style={{fontSize:'12px', color:'var(--text-muted)', marginTop:'5px'}}>{o.observacao}</div>
                  )}
                  {isAdmin && o.interno && (
                    <div style={{fontSize:'11px', color:'#b45309', marginTop:'5px', fontWeight:600}}>
                      Interna — o cliente nao ve esta pendencia
                    </div>
                  )}
                </div>

                <div style={{display:'flex', gap:'8px', alignItems:'center', flexShrink:0}}>
                  <span style={{fontSize:'11px', padding:'3px 8px', borderRadius:'4px',
                                background:(COR_PRIORIDADE[o.prioridade]||'#6b7f72')+'18',
                                color:COR_PRIORIDADE[o.prioridade]||'#6b7f72'}}>{o.prioridade}</span>
                  <span style={{fontSize:'11px', padding:'3px 8px', borderRadius:'4px',
                                background:(COR_STATUS[o.status]||'#6b7f72')+'18',
                                color:COR_STATUS[o.status]||'#6b7f72'}}>
                    {ROTULO_STATUS[o.status] || o.status}
                  </span>
                  {isAdmin && (
                    <button
                      className="btn btn-secondary btn-sm"
                      title={o.interno ? 'Passar a mostrar para o cliente' : 'Esconder do cliente'}
                      onClick={() => alternarInterno(o)}
                    >
                      {o.interno ? 'Mostrar' : 'Esconder'}
                    </button>
                  )}
                  {o.status === 'aberta' && (
                    <button className="btn btn-secondary btn-sm" onClick={() => mudarStatus(o.id, 'em_andamento')}>Iniciar</button>
                  )}
                  {o.status === 'em_andamento' && (
                    <button className="btn btn-sm"
                            style={{background:'rgba(30,164,101,.1)', color:'#10b981', border:'1px solid rgba(30,164,101,.2)'}}
                            onClick={() => mudarStatus(o.id, 'concluida')}>Concluir</button>
                  )}
                  {o.status === 'concluida' && (
                    <button className="btn btn-secondary btn-sm" onClick={() => mudarStatus(o.id, 'aberta')}>Reabrir</button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </main>

      {showModal && (
        <div style={{position:'fixed', inset:0, background:'rgba(0,0,0,.65)', display:'flex',
                     alignItems:'center', justifyContent:'center', zIndex:200}}
             onClick={() => setShowModal(false)}>
          <div className="card" style={{width:'440px', maxWidth:'92vw', padding:'24px'}} onClick={e => e.stopPropagation()}>
            <h2 style={{fontSize:'16px', fontWeight:700, marginBottom:'4px'}}>Nova pendencia</h2>
            <p style={{fontSize:'12px', color:'var(--text-muted)', marginBottom:'16px'}}>
              Para visita de maquina use Intervencoes. Aqui entra o que nao e visita.
            </p>
            <div style={{display:'flex', flexDirection:'column', gap:'12px'}}>
              <div>
                <label style={{fontSize:'12px', fontWeight:600, display:'block', marginBottom:'4px'}}>O que precisa acontecer *</label>
                <input className="input" value={form.titulo} onChange={e => setForm({...form, titulo:e.target.value})}
                       placeholder="Comprar epoxi, obter aprovacao, enviar amostra..." />
              </div>
              <div className="two-col" style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'12px'}}>
                <div>
                  <label style={{fontSize:'12px', fontWeight:600, display:'block', marginBottom:'4px'}}>Responsavel</label>
                  <select className="input select" value={form.responsavel} onChange={e => setForm({...form, responsavel:e.target.value})}>
                    {RESPONSAVEIS.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{fontSize:'12px', fontWeight:600, display:'block', marginBottom:'4px'}}>Prazo</label>
                  <input className="input" type="date" value={form.prazo} onChange={e => setForm({...form, prazo:e.target.value})} />
                </div>
              </div>
              <div className="two-col" style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'12px'}}>
                <div>
                  <label style={{fontSize:'12px', fontWeight:600, display:'block', marginBottom:'4px'}}>Prioridade</label>
                  <select className="input select" value={form.prioridade} onChange={e => setForm({...form, prioridade:e.target.value})}>
                    <option value="alta">Alta</option>
                    <option value="media">Media</option>
                    <option value="baixa">Baixa</option>
                  </select>
                </div>
                <div>
                  <label style={{fontSize:'12px', fontWeight:600, display:'block', marginBottom:'4px'}}>Ativo (opcional)</label>
                  {form.asset_type === 'transformer' ? (
                    <select className="input select" value={form.transformer_id} onChange={e => setForm({...form, transformer_id:e.target.value})}>
                      <option value="">Nenhum</option>
                      {transformers.map(t => <option key={t.id} value={t.id}>{t.identificacao || t.numero_serie}</option>)}
                    </select>
                  ) : (
                    <select className="input select" value={form.gearbox_id} onChange={e => setForm({...form, gearbox_id:e.target.value})}>
                      <option value="">Nenhum</option>
                      {gearboxes.map(g => <option key={g.id} value={g.id}>{g.identificacao || g.numero_serie}</option>)}
                    </select>
                  )}
                </div>
              </div>
              <div>
                <label style={{fontSize:'12px', fontWeight:600, display:'block', marginBottom:'4px'}}>Observacao</label>
                <input className="input" value={form.observacao} onChange={e => setForm({...form, observacao:e.target.value})}
                       placeholder="Lead time, numero do documento, condicao..." />
              </div>
            </div>
            <div style={{display:'flex', gap:'8px', justifyContent:'flex-end', marginTop:'18px'}}>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>Cancelar</button>
              <button className="btn btn-primary btn-sm" onClick={criar} disabled={salvando}>
                {salvando ? 'Salvando...' : 'Criar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
