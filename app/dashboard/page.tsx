'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/useAuth'
import Sidebar from '@/components/Sidebar'
import MapaDaFrota from '@/components/MapaDaFrota'
import { getFleetStatus, FAIXA_LABEL, FAIXA_BADGE, dataCurta, type FleetRow } from '@/lib/interventions'

// ---------------------------------------------------------------------
// Dashboard
//
// A porta de entrada responde uma pergunta so: o que exige acao hoje, e
// quanto da frota ainda nao foi medida. Contador de ativos e de analises
// nao responde nenhuma das duas — por isso sairam.
//
// A tendencia de H2 que ficava aqui nunca aparecia: ela exige duas coletas
// da mesma maquina, e nenhuma maquina tem duas ainda. Em vez de sumir em
// silencio, o cartao de cobertura diz o que falta para ela existir.
// ---------------------------------------------------------------------

const COR_FAIXA: Record<string, string> = {
  sem: 'rgba(148,163,184,.22)',
  segue: '#10b981',
  tratar: '#d97706',
  substituir: '#dc2626',
}

const hoje = () => new Date().toISOString().slice(0, 10)

export default function Dashboard() {
  const { user, subId, company, loading, isAdmin, modulos, supabase } = useAuth()
  const [frota, setFrota] = useState<FleetRow[]>([])
  const [recent, setRecent] = useState<any[]>([])
  const [pendencias, setPendencias] = useState<any[]>([])
  const [alertas, setAlertas] = useState(0)
  const [gbHealth, setGbHealth] = useState<any[]>([])
  const [dataLoading, setDataLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    if (!subId) return
    Promise.all([
      getFleetStatus(supabase, subId),
      supabase.from('lab_analyses').select('*, transformers(id,identificacao)').eq('subscription_id', subId).order('created_at', {ascending:false}).limit(5),
      supabase.from('service_orders').select('*').eq('subscription_id', subId).neq('status', 'concluida'),
      supabase.from('alerts').select('id', {count:'exact', head:true}).eq('subscription_id', subId).eq('resolved', false),
      supabase.from('gearboxes').select('*').eq('subscription_id', subId).order('health_score', {ascending:true}).limit(6),
    ]).then(([f, rec, pend, al, gb]: any) => {
      setFrota(f || [])
      setRecent(rec.data || [])
      setPendencias(pend.data || [])
      setAlertas(al.count || 0)
      setGbHealth(gb.data || [])
      setDataLoading(false)
    })
  }, [subId])

  if (loading || (subId && dataLoading)) return (
    <div className="loading-screen"><div className="spinner" /><span className="loading-text">Carregando OilSense...</span></div>
  )

  const total = frota.length
  const comLaudo = frota.filter(m => m.ultima_faixa).length
  const foraDeCriterio = frota.filter(m => m.ultima_faixa && m.ultima_faixa !== 'segue')
  const comReparo = frota.filter(m => m.pontos_estancados > 0 && !foraDeCriterio.includes(m))
  const atrasadas = pendencias.filter(p => p.prazo && p.prazo < hoje())
  const pct = total ? Math.round((comLaudo / total) * 100) : 0

  // Fila de excecao: o que exige decisao, antes de qualquer outra coisa.
  const excecoes = [
    ...foraDeCriterio.map(m => ({ m, motivo: 'Laudo fora de criterio — ' + FAIXA_LABEL[m.ultima_faixa!].toLowerCase() })),
    ...comReparo.map(m => ({ m, motivo: m.pontos_estancados + ' ponto(s) estancado(s) — reparo a confirmar' })),
  ]

  const cartoes = [
    { label:'Cobertura da frota', valor: total ? comLaudo + ' / ' + total : '--',
      cor: pct >= 100 ? '#10b981' : '#3b82f6', bg:'rgba(59,130,246,.08)', icone:'⬡', href:'/plano' },
    { label:'Fora de criterio', valor: String(foraDeCriterio.length),
      cor: foraDeCriterio.length ? '#ef4444' : '#10b981',
      bg: foraDeCriterio.length ? 'rgba(239,68,68,.08)' : 'rgba(30,164,101,.08)', icone:'△', href:'/analyses' },
    { label:'Alertas abertos', valor: String(alertas),
      cor: alertas ? '#f87171' : '#10b981',
      bg: alertas ? 'rgba(239,68,68,.08)' : 'rgba(30,164,101,.08)', icone:'△', href:'/alerts' },
    { label:'Pendencias atrasadas', valor: String(atrasadas.length),
      cor: atrasadas.length ? '#fbbf24' : '#10b981',
      bg: atrasadas.length ? 'rgba(245,158,11,.08)' : 'rgba(30,164,101,.08)', icone:'⚙', href:'/orders' },
  ]

  const scoreColor = (s:number) => s >= 85 ? '#10b981' : s >= 70 ? '#fbbf24' : '#ef4444'
  const mostrarRedutores = (modulos as any)?.redutores !== false

  return (
    <div className="app-layout">
      <Sidebar email={user?.email} company={company} isAdmin={isAdmin} alertCount={alertas} />
      <main className="main-content">
        <header className="page-header">
          <div>
            <h1 className="page-title">Ola, {company || user?.email?.split('@')[0]}!</h1>
            <p className="page-subtitle">
              {total === 0
                ? 'Importe os primeiros laudos para comecar o monitoramento'
                : comLaudo === 0
                  ? total + ' aerogeradores cadastrados, nenhum com laudo ainda'
                  : pct + '% da frota medida. ' + (total - comLaudo) + ' maquinas ainda sem laudo.'}
            </p>
          </div>
          <button className="btn btn-primary btn-sm" onClick={()=>router.push('/import')}>
            Importar Laudos
          </button>
        </header>

        <div className="page-body">
          <div className="stat-grid">
            {cartoes.map(s => (
              <div key={s.label} className="stat-card" onClick={()=>router.push(s.href)}>
                <div className="stat-icon" style={{background:s.bg}}>
                  <span style={{color:s.cor,fontSize:'13px'}}>{s.icone}</span>
                </div>
                <div className="stat-value" style={{color:s.cor}}>{s.valor}</div>
                <div className="stat-label">{s.label}</div>
              </div>
            ))}
          </div>

          {excecoes.length > 0 && (
            <div className="card card-lg" style={{marginTop:'16px', marginBottom:'16px'}}>
              <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'4px'}}>
                <span style={{fontSize:'12px', fontWeight:700, textTransform:'uppercase', letterSpacing:'.08em'}}>
                  Exige decisao
                </span>
                <button className="btn btn-secondary btn-sm" onClick={()=>router.push('/plano')}>Ver o plano</button>
              </div>
              <div style={{fontSize:'12px', color:'var(--text-muted)', marginBottom:'12px'}}>
                Maquinas com assunto aberto. Tudo o mais pode esperar a proxima campanha.
              </div>
              {excecoes.map(({m, motivo}) => (
                <div key={m.transformer_id} className="row-item" style={{marginBottom:'6px'}}
                     onClick={()=>router.push('/assets/' + m.transformer_id)}>
                  <div style={{flex:1, minWidth:0}}>
                    <div style={{fontSize:'13px', fontWeight:600, marginBottom:'2px'}}>{m.identificacao}</div>
                    <div style={{fontSize:'11px', color:'var(--text-muted)'}}>
                      {motivo}{m.ultima_coleta ? ' · coleta ' + dataCurta(m.ultima_coleta) : ''}
                    </div>
                  </div>
                  {m.ultima_faixa && (
                    <span className={'badge ' + FAIXA_BADGE[m.ultima_faixa]} style={{flexShrink:0}}>
                      {FAIXA_LABEL[m.ultima_faixa]}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {frota.length > 0 && (
            <MapaDaFrota
              frota={frota}
              titulo="Frota por condicao do fluido"
              explicacao={'Quadrado apagado e maquina sem laudo nenhum. Clique em qualquer aerogerador ' +
                          'para abrir a ficha dele.'}
              cor={m => COR_FAIXA[m.ultima_faixa || 'sem']}
              rotulo={m => [
                m.identificacao,
                m.ultima_faixa ? FAIXA_LABEL[m.ultima_faixa] : 'sem laudo',
                m.ultima_coleta ? 'coleta ' + dataCurta(m.ultima_coleta) : '',
              ].filter(Boolean).join(' \u00b7 ')}
              destacar={m => m.ultima_faixa === 'substituir'}
              aoClicar={m => router.push('/assets/' + m.transformer_id)}
              legenda={[
                { cor: COR_FAIXA.sem,        rotulo: 'Sem laudo' },
                { cor: COR_FAIXA.segue,      rotulo: 'Segue em operacao' },
                { cor: COR_FAIXA.tratar,     rotulo: 'Tratamento indicado' },
                { cor: COR_FAIXA.substituir, rotulo: 'Substituicao do fluido' },
              ]}
            />
          )}

          <div className="two-col">
            <div className="card card-lg">
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'16px'}}>
                <span style={{fontSize:'12px',fontWeight:'700',textTransform:'uppercase',letterSpacing:'.08em'}}>Ultimas analises</span>
                <button className="btn btn-secondary btn-sm" onClick={()=>router.push('/analyses')}>Ver todas</button>
              </div>
              {recent.length === 0 ? (
                <div className="empty-state" style={{padding:'28px'}}>
                  <div className="empty-title">Nenhuma analise importada</div>
                  <div className="empty-text">Importe os laudos para ver os resultados aqui</div>
                </div>
              ) : recent.map(a => (
                <div key={a.id} className="row-item" style={{padding:'9px 12px',marginBottom:'4px',cursor:'pointer'}}
                     onClick={()=>router.push(a.transformers?.id ? '/analyses?transformer=' + a.transformers.id : '/analyses')}>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:'13px',fontWeight:'600',marginBottom:'2px',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                      {a.transformers?.identificacao||'Transformador'}
                    </div>
                    <div style={{fontSize:'11px',color:'var(--text-muted)'}}>
                      laudo {a.numero_laudo || '-'} · {dataCurta(a.data_coleta)} · {a.oil_type||'Mineral'}
                    </div>
                  </div>
                  {a.faixa && <span className={'badge ' + FAIXA_BADGE[a.faixa as 'segue']}>{FAIXA_LABEL[a.faixa as 'segue']}</span>}
                </div>
              ))}
            </div>

            <div className="card card-lg">
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'16px'}}>
                <span style={{fontSize:'12px',fontWeight:'700',textTransform:'uppercase',letterSpacing:'.08em'}}>Pendencias abertas</span>
                <button className="btn btn-secondary btn-sm" onClick={()=>router.push('/orders')}>Ver todas</button>
              </div>
              {pendencias.length === 0 ? (
                <div className="empty-state" style={{padding:'28px'}}>
                  <div className="empty-title">Nenhuma pendencia aberta</div>
                  <div className="empty-text">Material a comprar, aprovacao a obter, documento a emitir</div>
                </div>
              ) : pendencias.slice(0, 6).map(p => {
                const venceu = p.prazo && p.prazo < hoje()
                return (
                  <div key={p.id} className="row-item" style={{padding:'9px 12px',marginBottom:'4px',cursor:'pointer'}}
                       onClick={()=>router.push('/orders')}>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:'13px',fontWeight:'600',marginBottom:'2px',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                        {p.titulo}
                      </div>
                      <div style={{fontSize:'11px',color:'var(--text-muted)'}}>
                        {p.responsavel || 'sem responsavel'} · {p.prazo ? dataCurta(p.prazo) : 'sem prazo'}
                      </div>
                    </div>
                    {venceu && (
                      <span style={{fontSize:'10px',fontWeight:700,padding:'2px 7px',borderRadius:'4px',
                                    background:'rgba(239,68,68,.12)',color:'#ef4444',flexShrink:0}}>ATRASADA</span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {mostrarRedutores && (
            <div className="card card-lg" style={{marginTop:'16px'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'16px'}}>
                <span style={{fontSize:'12px',fontWeight:'700',textTransform:'uppercase',letterSpacing:'.08em'}}>Saude dos redutores</span>
                <button className="btn btn-secondary btn-sm" onClick={()=>router.push('/gearboxes')}>Ver todos</button>
              </div>
              {gbHealth.length === 0 ? (
                <div className="empty-state" style={{padding:'28px'}}>
                  <div className="empty-title">Nenhum redutor cadastrado</div>
                  <div className="empty-text">Importe laudos de oleo lubrificante para cadastrar redutores</div>
                </div>
              ) : (
                <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))',gap:'14px'}}>
                  {gbHealth.map(g => {
                    const score = g.health_score || 0
                    const color = scoreColor(score)
                    return (
                      <div key={g.id} style={{cursor:'pointer'}} onClick={()=>router.push('/lube-analyses?gearbox='+g.id)}>
                        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'5px'}}>
                          <span style={{fontSize:'13px',fontWeight:'500'}}>{g.identificacao||g.numero_serie}</span>
                          <div style={{display:'flex',alignItems:'center',gap:'8px'}}>
                            <span style={{fontSize:'13px',fontWeight:'700',color}}>{score}</span>
                            <span className={'badge badge-' + (g.status||'normal')} style={{fontSize:'10px',padding:'1px 7px'}}>{g.status||'normal'}</span>
                          </div>
                        </div>
                        <div className="health-bar-wrap">
                          <div className="health-bar-fill" style={{width:score+'%', background:color}} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
